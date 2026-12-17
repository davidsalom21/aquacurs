// Avisos de coordinació a les famílies per correu: a tots, a uns quants o a un sol alumne.
// Els alumnes que porten 5 classes seguides o més sense vindre (comptant només les classes
// en què s'ha passat llista) ixen en roig i al principi.
import React, { useState, useEffect, useMemo } from "react";
import { Search, Loader2, Send, Check, AlertTriangle, Mail, Pencil, X, CheckSquare, Square, Bell } from "lucide-react";
import Registre from "./registre.jsx";
import { Correu, PanelRebots } from "./rebots.jsx";
import { fetchCorreusAvui, fetchFaltes, fetchUltimsAvisos, fetchConfig, saveConfig, enviarAvis, enviarAvisGeneral } from "./db.js";

const EMAIL_RE = /^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+'-]+(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
const MIN_FALTES = 5;
const norm = (t) => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fmt = (d) => (d ? new Date(d).toLocaleDateString("ca-ES", { day: "numeric", month: "short" }) : "");

const PLANTILLES = {
  faltes: {
    nom: "Faltes d'assistència",
    assumpte: "{alumne} no està venint a natació",
    text: "Bon dia,\n\nUs escrivim des de la Piscina Municipal de Carcaixent perquè {alumne} no ha vingut a les últimes classes del curs de natació.\n\nVa tot bé? Quan pugueu, passeu per la recepció de la piscina o poseu-vos en contacte amb nosaltres.\n\nMoltes gràcies.",
  },
  general: { nom: "Avís general", assumpte: "", text: "Bon dia,\n\n\n\nMoltes gràcies." },
};

const DIES = [["dl", "Dl", "dilluns"], ["dm", "Dt", "dimarts"], ["dx", "Dc", "dimecres"], ["dj", "Dj", "dijous"], ["dv", "Dv", "divendres"], ["ds", "Ds", "dissabte"]];

export default function Avisos({ students, groupById, grupText, extras = [] }) {
  const [q, setQ] = useState("");
  const [grup, setGrup] = useState("");
  const [nomesFaltes, setNomesFaltes] = useState(false);
  const [dia, setDia] = useState("");            // filtre: alumnes que vénen eixe dia
  const [resposta, setResposta] = useState(false); // per defecte, els avisos no admeten resposta
  const [faltes, setFaltes] = useState({});
  const [avisos, setAvisos] = useState({});
  const [quota, setQuota] = useState({ enviats: 0, limit: 100 });
  const [replyTo, setReplyTo] = useState("");
  const [editReply, setEditReply] = useState(null);
  const [sel, setSel] = useState(() => new Set());
  const [assumpte, setAssumpte] = useState("");
  const [text, setText] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, t }
  const [loading, setLoading] = useState(true);
  const [prog, setProg] = useState(null);
  const [vista, setVista] = useState("enviar"); // "enviar" | "registre" // progrés de la preparació de l'avís general

  const carregar = async () => {
    try {
      const [f, a, qd, cfg] = await Promise.all([fetchFaltes(MIN_FALTES), fetchUltimsAvisos(), fetchCorreusAvui(), fetchConfig(["email_resposta"])]);
      const fm = {}; f.forEach((x) => { fm[x.student_id] = x; });
      setFaltes(fm); setAvisos(a); setQuota(qd);
      setReplyTo(typeof cfg.email_resposta === "string" ? cfg.email_resposta : "");
    } catch (e) { setMsg({ ok: false, t: e.message }); }
    setLoading(false);
  };
  useEffect(() => { carregar(); }, []);

  const grups = useMemo(() => {
    const ids = [...new Set(students.map((s) => s.grupId).filter(Boolean))];
    return ids.map((id) => groupById(id)).filter(Boolean).sort((a, b) => a.id - b.id);
  }, [students]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ve eixe dia? Grup principal (tenint en compte si només ve un dels dos dies) o segon grup
  const vePerDia = (s, d) => {
    const g = groupById(s.grupId);
    if (g && (g.diesSetmana || []).includes(d) && (!s.dies || !s.dies.length || s.dies.includes(d))) return true;
    return extras.some((e) => e.studentId === s.id && (() => { const g2 = groupById(e.grupId); return g2 && (g2.diesSetmana || []).includes(d) && (!e.dies || !e.dies.length || e.dies.includes(d)); })());
  };
  const nq = norm(q.trim());
  const llista = students
    .filter((s) => !nq || norm(s.nom).includes(nq) || norm(s.email).includes(nq) || String(s.id) === q.trim())
    .filter((s) => !grup || String(s.grupId) === grup)
    .filter((s) => !nomesFaltes || faltes[s.id])
    .filter((s) => !dia || vePerDia(s, dia))
    .sort((a, b) => ((faltes[b.id]?.faltes || 0) - (faltes[a.id]?.faltes || 0)) || a.nom.localeCompare(b.nom));
  const ambCorreu = (s) => EMAIL_RE.test((s.email || "").trim());
  const seleccionables = llista.filter(ambCorreu);
  const totsMarcats = seleccionables.length > 0 && seleccionables.every((s) => sel.has(s.id));
  const nFaltes = Object.keys(faltes).filter((id) => students.some((s) => s.id === +id)).length;
  const restants = Math.max(0, quota.limit - quota.enviats);

  const toggle = (id) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const marcarTots = () => setSel((p) => { const n = new Set(p); if (totsMarcats) seleccionables.forEach((s) => n.delete(s.id)); else seleccionables.forEach((s) => n.add(s.id)); return n; });
  const plantilla = (k) => { setAssumpte(PLANTILLES[k].assumpte); setText(PLANTILLES[k].text); setConfirm(false); };
  const nomesUn = (s) => { setSel(new Set([s.id])); if (!text) plantilla(faltes[s.id] ? "faltes" : "general"); setConfirm(false); setTimeout(() => document.getElementById("avis-compose")?.scrollIntoView({ behavior: "smooth" }), 50); };

  const triats = students.filter((s) => sel.has(s.id) && ambCorreu(s));
  // Famílies (adreces) diferents: els germans comparteixen correu
  const families = useMemo(() => {
    const m = new Map();
    for (const s of triats) {
      const e = s.email.trim().toLowerCase(); const n = s.nom.trim().split(/\s+/)[0];
      if (!m.has(e)) m.set(e, { email: e, noms: [] });
      if (!m.get(e).noms.includes(n)) m.get(e).noms.push(n);
    }
    return [...m.values()].map((f) => ({ email: f.email, nom: f.noms.length > 1 ? f.noms.slice(0, -1).join(", ") + " i " + f.noms[f.noms.length - 1] : f.noms[0] }));
  }, [sel, students]); // eslint-disable-line react-hooks/exhaustive-deps
  // A partir de 10 famílies (o si no caben hui): avís general (Broadcast), que no gasta el límit diari.
  // Els avisos a 1-9 famílies (sobretot les faltes) ixen un a un, sense enllaç de baixa.
  const MIN_GENERAL = 10;
  const general = families.length >= MIN_GENERAL || triats.length > restants;
  const enviarGeneral = async () => {
    setBusy(true); setMsg(null); setProg({ fets: 0, total: null });
    try {
      const r = await enviarAvisGeneral({
        families, subject: assumpte, message: text, permetreResposta: resposta,
        alumnes: triats.map((s) => ({ studentId: s.id, to: s.email.trim() })),
        onProgress: (fets, total, enviant) => setProg({ fets, total, enviant }),
      });
      setMsg({ ok: true, t: `Avís general enviat a ${families.length} famíli${families.length === 1 ? "a" : "es"}.${r.baixes ? ` ${r.baixes} s'havien donat de baixa dels avisos generals i no el rebran.` : ""}${r.saltades && r.saltades.length ? ` No s'ha pogut enviar a ${r.saltades.length} adreça/es incorrecta/es: ${r.saltades.join(", ")}.` : ""}` });
      setSel(new Set()); setConfirm(false); window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) { setMsg({ ok: false, t: e.message }); }
    setProg(null); setBusy(false);
    carregar();
  };
  const enviar = async () => {
    if (general) return enviarGeneral();
    setBusy(true); setMsg(null);
    const recipients = triats.map((s) => ({ studentId: s.id, to: s.email.trim(), alumne: s.nom.trim().split(/\s+/)[0] }));
    let fets = 0;
    try {
      for (let i = 0; i < recipients.length; i += 100) {
        const r = await enviarAvis({ recipients: recipients.slice(i, i + 100), subject: assumpte, message: text, permetreResposta: resposta });
        fets += r.enviats || 0;
      }
      setMsg({ ok: true, t: `Avís enviat a ${fets} famíli${fets === 1 ? "a" : "es"}.` });
      setSel(new Set()); setConfirm(false);
    } catch (e) {
      setMsg({ ok: false, t: (fets ? `S'han enviat ${fets}. ` : "") + e.message });
    }
    setBusy(false);
    carregar();
  };

  const guardaReply = async () => {
    const v = (editReply || "").trim();
    if (v && !EMAIL_RE.test(v)) { setMsg({ ok: false, t: "L'adreça de resposta no és vàlida." }); return; }
    try { await saveConfig("email_resposta", v); setReplyTo(v); setEditReply(null); } catch (e) { setMsg({ ok: false, t: e.message }); }
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-1"><Bell size={18} /><h2 className="sn-display" style={{ fontWeight: 700, fontSize: "1.2rem" }}>Avisos a les famílies</h2></div>
      <div className="flex gap-1.5 mb-3">
        <button className={`sn-btn ${vista === "enviar" ? "sn-btn-dark" : "sn-btn-ghost"}`} style={{ padding: ".4rem .8rem", fontSize: ".82rem" }} onClick={() => setVista("enviar")}>Enviar avisos</button>
        <button className={`sn-btn ${vista === "registre" ? "sn-btn-dark" : "sn-btn-ghost"}`} style={{ padding: ".4rem .8rem", fontSize: ".82rem" }} onClick={() => setVista("registre")}>Registre d'enviaments</button>
      </div>
      {vista === "registre" ? <Registre students={students} /> : <>
      <p style={{ color: "var(--muted)", fontSize: ".84rem", marginBottom: 12 }}>Envia un correu a les famílies que tries. En roig, i al principi, els alumnes que porten {MIN_FALTES} classes seguides o més sense vindre (només compten les classes en què s'ha passat llista).</p>

      <div className="sn-card" style={{ background: "#fff", padding: "10px 14px", marginBottom: 12, fontSize: ".82rem", display: "grid", gap: 6 }}>
        <div className="flex items-center gap-2 flex-wrap">
          <Mail size={14} />
          <span>Hui s'han enviat <b>{quota.enviats}</b> de <b>{quota.limit}</b> correus possibles (diplomes i avisos).</span>
          {restants < 20 && <span style={{ color: "var(--coral)", fontWeight: 600 }}>{restants ? `Només en queden ${restants}.` : "Límit d'avui arribat: demà es podrà tornar a enviar."}</span>}
        </div>
        {editReply == null ? (
          <div className="flex items-center gap-2 flex-wrap" style={{ color: "var(--muted)" }}>
            Les respostes de les famílies arriben a: <b style={{ color: replyTo ? "var(--ink)" : "var(--coral)" }}>{replyTo || "cap adreça (posa la de la piscina)"}</b>
            <button className="sn-btn sn-btn-ghost" style={{ padding: ".2rem .5rem", fontSize: ".74rem" }} onClick={() => setEditReply(replyTo)}><Pencil size={12} /> Canviar</button>
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <input className="sn-input" style={{ flex: 1, minWidth: 200, padding: ".4rem .6rem" }} placeholder="correu de la piscina" value={editReply} onChange={(e) => setEditReply(e.target.value)} />
            <button className="sn-btn sn-btn-dark" style={{ padding: ".4rem .7rem", fontSize: ".78rem" }} onClick={guardaReply}><Check size={14} /> Guardar</button>
            <button className="sn-btn sn-btn-ghost" style={{ padding: ".4rem .6rem" }} onClick={() => setEditReply(null)}><X size={14} /></button>
          </div>
        )}
      </div>

      <PanelRebots students={students} desc={grupText} plegat />

      {msg && <div style={{ background: msg.ok ? "#2a9d8f1a" : "#f08a5d1a", color: msg.ok ? "#1f7a6f" : "var(--coral)", borderRadius: 10, padding: "9px 12px", fontSize: ".84rem", marginBottom: 12 }}>{msg.t}</div>}

      <div className="flex gap-2 flex-wrap mb-2">
        <div className="relative" style={{ flex: 1, minWidth: 180 }}>
          <Search size={16} style={{ position: "absolute", left: 12, top: 12, color: "var(--muted)" }} />
          <input className="sn-input" style={{ paddingLeft: 36 }} placeholder="Busca per nom o correu" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="sn-input" style={{ width: "auto" }} value={grup} onChange={(e) => setGrup(e.target.value)}>
          <option value="">Tots els grups</option>
          {grups.map((g) => <option key={g.id} value={g.id}>{g.id} · {g.nivell} · {g.dia} {g.hora}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap mb-2" style={{ fontSize: ".8rem" }}>
        <span style={{ color: "var(--muted)", marginRight: 2 }}>Per dia:</span>
        <button className={`sn-btn ${!dia ? "sn-btn-dark" : "sn-btn-ghost"}`} style={{ padding: ".3rem .6rem", fontSize: ".76rem" }} onClick={() => setDia("")}>Tots</button>
        {DIES.map(([k, l, n]) => (
          <button key={k} title={`Alumnes que vénen el ${n}`} className={`sn-btn ${dia === k ? "sn-btn-dark" : "sn-btn-ghost"}`} style={{ padding: ".3rem .6rem", fontSize: ".76rem" }} onClick={() => { setDia(dia === k ? "" : k); setGrup(""); }}>{l}</button>
        ))}
      </div>
      <div className="flex items-center gap-3 flex-wrap mb-3" style={{ fontSize: ".82rem" }}>
        <button className="sn-btn sn-btn-ghost" style={{ padding: ".35rem .7rem", fontSize: ".8rem" }} disabled={!seleccionables.length} onClick={marcarTots}>
          {totsMarcats ? <CheckSquare size={15} /> : <Square size={15} />} {totsMarcats ? "Desmarcar tots" : `Marcar tots (${seleccionables.length})`}
        </button>
        <label className="flex items-center gap-1.5" style={{ cursor: "pointer", color: nFaltes ? "var(--coral)" : "var(--muted)", fontWeight: nFaltes ? 600 : 400 }}>
          <input type="checkbox" checked={nomesFaltes} onChange={(e) => setNomesFaltes(e.target.checked)} /> Només els que no vénen ({nFaltes})
        </label>
        {sel.size > 0 && <span style={{ color: "var(--muted)" }}>{sel.size} seleccionat{sel.size === 1 ? "" : "s"}</span>}
      </div>

      {loading && <div className="flex items-center gap-2" style={{ color: "var(--muted)", marginBottom: 10 }}><Loader2 size={16} className="animate-spin" /> Carregant faltes…</div>}

      <div className="sn-card" style={{ background: "#fff", overflow: "hidden", marginBottom: 14 }}>
        {llista.length === 0 && <div style={{ padding: 16, color: "var(--muted)", fontSize: ".85rem" }}>Cap alumne.</div>}
        {llista.slice(0, 300).map((s, i) => {
          const f = faltes[s.id]; const ok = ambCorreu(s); const av = avisos[s.id];
          return (
            <div key={s.id} className="flex items-start gap-2" style={{ padding: "9px 12px", borderTop: i ? "1px solid var(--line)" : "none", background: f ? "#e76f5114" : sel.has(s.id) ? "#12B0A00d" : undefined, opacity: ok ? 1 : .6 }}>
              <span onClick={() => ok && toggle(s.id)} style={{ paddingTop: 2, cursor: ok ? "pointer" : "default", color: sel.has(s.id) ? "var(--aqua)" : "var(--muted)" }}>{sel.has(s.id) ? <CheckSquare size={18} /> : <Square size={18} />}</span>
              <div style={{ flex: 1, minWidth: 0 }} onClick={() => ok && toggle(s.id)}>
                <div style={{ fontWeight: 600, fontSize: ".88rem", color: f ? "#c4452a" : "var(--ink)" }}>{s.nom}</div>
                <div style={{ fontSize: ".74rem", color: "var(--muted)" }}>{grupText(s)}</div>
                <div style={{ fontSize: ".74rem", color: ok ? "var(--muted)" : "var(--coral)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ok ? <Correu email={s.email} /> : "sense correu"}</div>
                {f && <div style={{ fontSize: ".75rem", color: "#c4452a", fontWeight: 600, marginTop: 2 }}><AlertTriangle size={12} style={{ display: "inline", verticalAlign: "-2px" }} /> {f.faltes} classes seguides sense vindre (des del {fmt(f.des_de)}){f.ultima_vinguda ? ` · última vegada: ${fmt(f.ultima_vinguda)}` : " · no ha vingut cap dia"}</div>}
                {av && <div style={{ fontSize: ".72rem", color: "#2f6f9f", marginTop: 2 }}>Avisat el {fmt(av.at)}: {av.assumpte}</div>}
              </div>
              {ok && <button className="sn-btn sn-btn-ghost" title="Enviar només a este alumne" style={{ padding: ".3rem .5rem", flexShrink: 0 }} onClick={() => nomesUn(s)}><Mail size={14} /></button>}
            </div>
          );
        })}
        {llista.length > 300 && <div style={{ padding: 10, fontSize: ".78rem", color: "var(--muted)" }}>Es mostren els 300 primers: busca o filtra per grup per a veure'n més.</div>}
      </div>

      {sel.size > 0 && (
        <div id="avis-compose" className="sn-card sn-shadow" style={{ background: "#fff", padding: 14, position: "sticky", bottom: "calc(10px + var(--bnav-h, 0px))" }}>
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <b style={{ fontSize: ".9rem" }}>Avís per a {general ? families.length : triats.length} famíli{(general ? families.length : triats.length) === 1 ? "a" : "es"}</b>
            <div className="flex gap-1.5">
              {Object.entries(PLANTILLES).map(([k, p]) => <button key={k} className="sn-btn sn-btn-ghost" style={{ padding: ".3rem .6rem", fontSize: ".74rem" }} onClick={() => plantilla(k)}>{p.nom}</button>)}
            </div>
          </div>
          <input className="sn-input" style={{ marginBottom: 8 }} placeholder="Assumpte" value={assumpte} onChange={(e) => { setAssumpte(e.target.value); setConfirm(false); }} />
          <textarea className="sn-input" rows={7} style={{ resize: "vertical" }} placeholder="Missatge" value={text} onChange={(e) => { setText(e.target.value); setConfirm(false); }} />
          <div style={{ fontSize: ".74rem", color: "var(--muted)", margin: "6px 0 10px" }}>Escriu <b>{"{alumne}"}</b> i es canviarà pel nom de cada xiquet. Cada família rep el seu correu (no veu les adreces de les altres).{!general && " Si tries 10 famílies o més, s'envia com a avís general."}</div>
          <label className="flex items-center gap-2" style={{ fontSize: ".82rem", marginBottom: 10, cursor: "pointer" }}>
            <input type="checkbox" checked={resposta} onChange={(e) => setResposta(e.target.checked)} />
            Les famílies poden respondre este correu{resposta && !replyTo ? " (posa abans l'adreça de la piscina, a dalt)" : ""}
          </label>
          {!resposta && <div style={{ fontSize: ".76rem", color: "var(--muted)", marginTop: -6, marginBottom: 10 }}>El correu dirà que no admet respostes i que per a dubtes vagen a recepció.</div>}
          {general && (
            <div style={{ fontSize: ".8rem", background: "#2f6f9f12", color: "#22557a", borderRadius: 8, padding: "8px 10px", marginBottom: 10 }}>
              <b>Avís general a {families.length} famíli{families.length === 1 ? "a" : "es"}.</b> S'envia tot de colp com a enviament massiu i no gasta el límit de {quota.limit} correus diaris. Els germans reben un sol correu ({"{alumne}"} posarà els noms de tots dos). Porta al final un enllaç per a donar-se de baixa dels avisos generals (els diplomes els continuaran rebent).
            </div>
          )}
          {prog && <div style={{ fontSize: ".8rem", color: "var(--muted)", marginBottom: 8 }}>{prog.enviant ? "Enviant…" : <>Preparant la llista de famílies{prog.total ? `: ${prog.fets} de ${prog.total}` : "…"} (pot tardar uns minuts; no tanques l'app)</>}</div>}
          {msg && !busy && <div style={{ background: msg.ok ? "#2a9d8f1a" : "#f08a5d1a", color: msg.ok ? "#1f7a6f" : "var(--coral)", borderRadius: 10, padding: "9px 12px", fontSize: ".84rem", marginBottom: 10 }}>{msg.ok ? "" : "No s'ha enviat: "}{msg.t}</div>}
          {!confirm ? (
            <button className="sn-btn sn-btn-primary w-full justify-center" disabled={!assumpte.trim() || !text.trim() || !triats.length} style={{ opacity: assumpte.trim() && text.trim() && triats.length ? 1 : .5 }} onClick={() => setConfirm(true)}>
              <Send size={16} /> {general ? `Enviar avís general a ${families.length} famíli${families.length === 1 ? "a" : "es"}` : `Enviar a ${triats.length} famíli${triats.length === 1 ? "a" : "es"}`}
            </button>
          ) : (
            <div className="flex gap-2">
              <button className="sn-btn sn-btn-primary w-full justify-center" disabled={busy} onClick={enviar}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Confirmar l'enviament</button>
              <button className="sn-btn sn-btn-ghost" onClick={() => setConfirm(false)}>Cancel·lar</button>
            </div>
          )}
        </div>
      )}
      </>}
    </div>
  );
}
