import React, { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { Upload, Check, AlertTriangle, UserPlus, UserMinus, Shuffle, Mail, EyeOff, Link2, HelpCircle, Loader2 } from "lucide-react";
import { supabase, fetchConfig, saveConfig, saveExtra, deleteExtra } from "./db.js";
import { llegirLlibre, comparar } from "./importarDV.js";

const DIA = { dl: "dilluns", dm: "dimarts", dx: "dimecres", dj: "dijous", dv: "divendres", ds: "dissabte" };

/**
 * Importar el llistat d'inscrits de DeporVision i aplicar les diferències.
 * h: ajudes de l'app { groups, groupById, extras (EXTRAS), bump, ocupacio(gid) → { max, cap } }
 */
export default function ImportarDV({ students, setStudents, me, h }) {
  const [fitxer, setFitxer] = useState(null);      // { nom, files }
  const [manuals, setManuals] = useState({});      // codis d'activitat assignats a mà
  const [ignorats, setIgnorats] = useState(new Set());
  const [ultima, setUltima] = useState(null);
  const [tria, setTria] = useState({});            // clau -> false (desmarcat) | "dos" | "canvi"
  const [msg, setMsg] = useState(null);
  const [aplicant, setAplicant] = useState(false);
  const fileRef = useRef();

  useEffect(() => {
    fetchConfig(["dv_codis_manuals", "dv_ignorats", "dv_ultima_importacio"]).then((c) => {
      setManuals(c.dv_codis_manuals || {});
      setIgnorats(new Set(c.dv_ignorats || []));
      setUltima(c.dv_ultima_importacio || null);
    }).catch(() => {});
  }, []);

  const r = useMemo(() => fitxer && comparar({ files: fitxer.files, students, groups: h.groups, extras: h.extras, manuals, ignorats }),
    [fitxer, students, manuals, ignorats, h.groups, h.extras]);

  const llegir = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = XLSX.read(ev.target.result, { type: "array", cellDates: true });
        const files = llegirLlibre(wb, XLSX);
        if (!files.length) { setMsg({ t: "err", m: "No he trobat cap fila amb les columnes CODUSU i CodG. Exporta el llistat de DeporVision amb eixes dues columnes." }); return; }
        setFitxer({ nom: file.name, files }); setTria({}); setMsg(null);
      } catch { setMsg({ t: "err", m: "No s'ha pogut llegir el fitxer. Ha de ser un .xls o .xlsx." }); }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const g = (id) => h.groupById(id);
  const llocText = (l) => { const gr = g(l.grupId); return gr ? `${gr.nivell} · ${gr.dia} ${gr.hora}${l.dies ? ` (només ${l.dies.map((d) => DIA[d] || d).join(" i ")})` : ""}` : `grup ${l.grupId}`; };
  const marcat = (it, perDefecte = true) => (tria[it.clau] === undefined ? perDefecte : tria[it.clau] !== false);
  const opcio = (it) => tria[it.clau] && tria[it.clau] !== true ? tria[it.clau] : (it.tipus === "dos" ? "canvi" : it.tipus);
  const set = (clau, v) => setTria((p) => ({ ...p, [clau]: v }));

  const ignorar = async (clau) => {
    const nou = new Set(ignorats); nou.add(clau); setIgnorats(nou);
    try { await saveConfig("dv_ignorats", [...nou]); } catch (e) { setMsg({ t: "err", m: e.message }); }
  };
  const assignarCodi = async (codg, valor) => {
    if (!valor) return;
    const [grupId, dia] = valor.split("|");
    const nou = { ...manuals, [codg]: { grupId: +grupId, dies: dia ? [dia] : null } };
    setManuals(nou);
    try { await saveConfig("dv_codis_manuals", nou); } catch (e) { setMsg({ t: "err", m: e.message }); }
  };

  // Deixa un alumne amb un grup principal i uns segons grups concrets
  async function posarLlocs(sid, principal, resta) {
    const abans = h.extras.filter((e) => e.studentId === sid);
    for (const e of abans) if (!resta.some((l) => l.grupId === e.grupId) && e.grupId !== principal.grupId) {
      await deleteExtra(sid, e.grupId); h.extras.splice(h.extras.indexOf(e), 1);
    }
    for (const l of resta) {
      const row = { studentId: sid, grupId: l.grupId, dies: l.dies && l.dies.length ? l.dies : null };
      try { await saveExtra(row); }
      catch (e) { // l'alumne encara s'està guardant: s'espera un poc i es torna a provar
        await new Promise((ok) => setTimeout(ok, 1500)); if (h.flush) await h.flush(); await saveExtra(row);
      }
      const i = h.extras.findIndex((e) => e.studentId === sid && e.grupId === l.grupId);
      if (i >= 0) h.extras[i] = row; else h.extras.push(row);
    }
    if (abans.some((e) => e.grupId === principal.grupId)) {
      const i = h.extras.findIndex((e) => e.studentId === sid && e.grupId === principal.grupId);
      if (i >= 0) { await deleteExtra(sid, principal.grupId); h.extras.splice(i, 1); }
    }
  }

  async function aplicar() {
    setAplicant(true); setMsg(null);
    const fet = { altes: 0, baixes: 0, canvis: 0, correus: 0, dubtes: 0, vinculats: 0 };
    try {
      const ara = new Date().toISOString();
      const altes = r.altes.filter((x) => marcat(x));
      const baixes = r.baixes.filter((x) => marcat(x));
      const canvis = r.canvis.filter((x) => marcat(x));
      const correus = r.correus.filter((x) => marcat(x));
      const dubtes = r.baixaDubte.filter((x) => marcat(x));
      // 1) Fitxes d'alumnes (es guarden soles amb la sincronització de l'app)
      const plans = canvis.map((c) => {
        const op = opcio(c);
        return op === "dos" ? { c, principal: c.proposta.principal, resta: c.proposta.resta }
          : op === "canvi" && c.tipus === "dos" ? { c, principal: c.nouGrup || c.dv[0], resta: [] }
          : { c, principal: c.proposta.principal, resta: c.proposta.resta };
      });
      setStudents((prev) => {
        let next = prev.map((s) => {
          const p = plans.find((x) => x.c.alumne.id === s.id);
          let t = s;
          if (p) t = { ...t, grupId: p.principal.grupId, dies: p.principal.dies, ...(p.principal.grupId !== s.grupId ? { monitorNotes: null } : {}) };
          if (baixes.some((b) => b.alumne.id === s.id)) t = { ...t, baixa: { at: ara, per: me.nom, motiu: "No apareix al llistat de DeporVision" } };
          const c = correus.find((x) => x.alumne.id === s.id); if (c) t = { ...t, email: c.email };
          if (dubtes.some((d) => d.alumne.id === s.id)) { const { baixa: _b, ...rest } = t; t = rest; }
          return t;
        });
        next = next.concat(altes.filter((a) => !next.some((s) => s.id === a.alumne.codusu)).map((a) => ({
          id: a.alumne.codusu, nom: a.alumne.nom, email: a.alumne.email || "", naixement: a.alumne.naixement || "",
          grupId: a.llocs[0].grupId, dies: a.llocs[0].dies, observacions: "",
        })));
        return next;
      });
      fet.altes = altes.length; fet.baixes = baixes.length; fet.canvis = canvis.length; fet.correus = correus.length; fet.dubtes = dubtes.length;
      // Primer es guarden les fitxes: un segon grup només es pot guardar si l'alumne ja existeix
      if (h.flush) await h.flush();
      // 2) Segons grups (a part de la fitxa)
      for (const p of plans) await posarLlocs(p.c.alumne.id, p.principal, p.resta);
      for (const a of altes) if (a.llocs.length > 1) await posarLlocs(a.alumne.codusu, a.llocs[0], a.llocs.slice(1));
      // 3) Vincular alumnes donats d'alta a mà amb el seu codi
      const vinc = r.vincular.filter((x) => marcat(x));
      for (const v of vinc) {
        const { error } = await supabase.rpc("vincular_codusu", { manual_id: v.manual.id, codusu: v.alumne.codusu });
        if (error) throw new Error(`No s'ha pogut vincular ${v.manual.nom}: ${error.message}`);
        fet.vinculats++;
      }
      h.bump();
      const resum = `${fet.altes} altes, ${fet.baixes} baixes, ${fet.canvis} canvis de grup o dies, ${fet.correus} correus nous${fet.dubtes ? `, ${fet.dubtes} «Baixa?» resolts` : ""}${fet.vinculats ? `, ${fet.vinculats} vinculats` : ""}`;
      const info = { at: ara, per: me.nom, fitxer: fitxer.nom, resum };
      saveConfig("dv_ultima_importacio", info).catch(() => {});
      setUltima(info);
      setFitxer(null); setTria({});
      setMsg({ t: "ok", m: `Fet: ${resum}.${fet.vinculats ? " Recarrega la pàgina per a veure els alumnes vinculats amb el seu número nou." : ""}` });
    } catch (e) {
      setMsg({ t: "err", m: `No s'ha pogut acabar: ${e.message || "error de connexió"}. El que ja s'ha aplicat es queda; la llista de baix mostra el que falta.` });
    } finally { setAplicant(false); }
  }

  const nMarcats = r ? [...r.altes, ...r.baixes, ...r.canvis, ...r.correus, ...r.baixaDubte, ...r.vincular].filter((x) => marcat(x)).length : 0;
  const card = { background: "#fff", padding: 16, marginBottom: 14 };

  const Fila = ({ it, children, perDefecte = true, pot = true }) => (
    <div className="flex items-start gap-3" style={{ padding: "9px 0", borderTop: "1px solid var(--surface)", fontSize: ".86rem" }}>
      {pot ? <input type="checkbox" checked={marcat(it, perDefecte)} onChange={(e) => set(it.clau, e.target.checked ? true : false)} style={{ marginTop: 3 }} /> : <span style={{ width: 13 }} />}
      <div style={{ flex: 1 }}>{children}</div>
      <button className="sn-btn sn-btn-ghost" style={{ padding: "4px 9px", fontSize: ".74rem" }} onClick={() => ignorar(it.clau)} title="No tornar a mostrar esta diferència"><EyeOff size={13} /> Ignorar</button>
    </div>
  );
  const Seccio = ({ icon: I, titol, color, items, desc, children }) => !items.length ? null : (
    <div className="sn-card sn-shadow" style={card}>
      <div className="flex items-center gap-2" style={{ marginBottom: 4 }}><I size={18} color={color} /><span className="sn-display" style={{ fontWeight: 700 }}>{titol} ({items.length})</span></div>
      {desc && <div style={{ fontSize: ".8rem", color: "var(--muted)", marginBottom: 6 }}>{desc}</div>}
      {children}
    </div>
  );
  const ple = (l) => { const o = h.ocupacio(l.grupId); return o && o.max >= o.cap ? <span className="sn-pill" style={{ marginLeft: 6, fontSize: ".66rem", background: "#f08a5d22", color: "var(--coral)" }}>grup ple ({o.max}/{o.cap})</span> : null; };

  return (
    <div>
      <h2 className="sn-display" style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: 4 }}>Importar de DeporVision</h2>
      <p style={{ color: "var(--muted)", marginBottom: 14, fontSize: ".9rem" }}>
        Puja el llistat d'inscrits als cursets que trau recepció de DeporVision. L'app el compara amb el que hi ha ací i et mostra les altes,
        les possibles baixes i els canvis de grup. No es canvia res fins que no prems «Aplicar».
      </p>

      <div className="sn-card sn-shadow" style={card}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div style={{ fontSize: ".82rem", color: "var(--muted)" }}>
            Columnes necessàries: <b>CODUSU</b> i <b>CodG</b>. Recomanades: nom, cognoms, FECNAC, EMAIL i FECHAINSCRIPCION.
            {ultima && <div style={{ marginTop: 4 }}>Última importació: {new Date(ultima.at).toLocaleString("ca-ES", { dateStyle: "short", timeStyle: "short" })} per {ultima.per} · {ultima.resum}</div>}
          </div>
          <input ref={fileRef} type="file" accept=".xls,.xlsx" onChange={llegir} style={{ display: "none" }} />
          <button className="sn-btn sn-btn-primary" onClick={() => fileRef.current.click()}><Upload size={16} /> Triar el llistat</button>
        </div>
      </div>

      {msg && <div className="sn-card" style={{ background: msg.t === "ok" ? "var(--puja)12" : "var(--coral)12", border: `1px solid ${msg.t === "ok" ? "var(--puja)55" : "var(--coral)55"}`, color: msg.t === "ok" ? "#0a6e5c" : "var(--coral)", padding: "10px 14px", marginBottom: 14, fontSize: ".88rem", display: "flex", gap: 8, alignItems: "center" }}>{msg.t === "ok" ? <Check size={16} /> : <AlertTriangle size={16} />}{msg.m}</div>}

      {r && <>
        <div className="sn-card" style={{ ...card, background: "var(--surface)" }}>
          <b>{fitxer.nom}</b>: {r.total} files, {r.alumnes} alumnes reconeguts.
          {r.ignoratsOcults > 0 && <span style={{ color: "var(--muted)" }}> · {r.ignoratsOcults} diferències ignorades abans no es mostren.</span>}
          {r.grupsSenseDades > 0 && !r.sospitos && <div style={{ fontSize: ".8rem", color: "var(--muted)", marginTop: 4 }}>{r.grupsSenseDades} grups no surten al fitxer: dels seus alumnes no es proposa cap baixa.</div>}
        </div>

        {r.sospitos && <div className="sn-card" style={{ ...card, background: "#E2A23A1c", color: "#8a5a10" }}>
          <AlertTriangle size={15} style={{ display: "inline", marginRight: 6 }} />
          {r.filesDesconegudes} de {r.total} files tenen un número d'activitat que l'app no coneix. Pot ser un llistat d'una altra temporada.
          Mentre siga així no es proposa cap baixa. Assigna els números de baix si són grups d'esta temporada.
        </div>}

        {r.desconeguts.length > 0 && <div className="sn-card sn-shadow" style={card}>
          <div className="flex items-center gap-2" style={{ marginBottom: 4 }}><HelpCircle size={18} color="#8a5a10" /><span className="sn-display" style={{ fontWeight: 700 }}>Números d'activitat que l'app no coneix ({r.desconeguts.length})</span></div>
          <div style={{ fontSize: ".8rem", color: "var(--muted)", marginBottom: 6 }}>Digues a quin grup corresponen i l'app ho recordarà per a la pròxima vegada.</div>
          {r.desconeguts.map((d) => (
            <div key={d.codg} className="flex items-center gap-2 flex-wrap" style={{ padding: "7px 0", borderTop: "1px solid var(--surface)", fontSize: ".85rem" }}>
              <b style={{ width: 52 }}>{d.codg}</b><span style={{ flex: 1, minWidth: 180 }}>{d.descg || "sense descripció"} · {d.n} alumnes</span>
              <select className="sn-input" style={{ maxWidth: 340 }} defaultValue="" onChange={(e) => assignarCodi(d.codg, e.target.value)}>
                <option value="">— A quin grup va? —</option>
                {h.groups.map((gr) => [
                  <option key={gr.id} value={`${gr.id}|`}>{gr.nivell} · {gr.dia} {gr.hora} (tots els dies)</option>,
                  ...(gr.diesSetmana || []).length > 1 ? gr.diesSetmana.map((dd) => <option key={`${gr.id}${dd}`} value={`${gr.id}|${dd}`}>{gr.nivell} · {gr.hora} · només {DIA[dd]}</option>) : [],
                ])}
              </select>
            </div>
          ))}
        </div>}

        <Seccio icon={UserPlus} color="var(--aqua)" titol="Altes noves" items={r.altes} desc="Estan a DeporVision però no a l'app.">
          {r.altes.map((a) => <Fila key={a.clau} it={a}><b>{a.alumne.nom}</b> <span style={{ color: "var(--muted)" }}>#{a.alumne.codusu}{a.alumne.email ? "" : " · sense correu"}</span><div>{a.llocs.map((l, i) => <div key={i}>→ {llocText(l)}{ple(l)}</div>)}</div></Fila>)}
        </Seccio>

        <Seccio icon={UserMinus} color="var(--coral)" titol="Possibles baixes" items={r.baixes} desc="Estan a l'app però ja no surten a DeporVision. Es marquen amb avís de baixa (deixen d'ocupar plaça); esborrar-los continua sent cosa de coordinació.">
          {r.baixes.map((b) => <Fila key={b.clau} it={b}><b>{b.alumne.nom}</b> <span style={{ color: "var(--muted)" }}>#{b.alumne.id}</span><div style={{ color: "var(--muted)" }}>{b.llocs.map(llocText).join(" · ")}</div></Fila>)}
        </Seccio>

        <Seccio icon={Shuffle} color="var(--deep)" titol="Canvis de grup o de dies" items={r.canvis}>
          {r.canvis.map((c) => (
            <Fila key={c.clau} it={c}>
              <b>{c.alumne.nom}</b> <span style={{ color: "var(--muted)" }}>#{c.alumne.id}</span>
              <div style={{ color: "var(--muted)" }}>Ara a l'app: {c.ara.map(llocText).join(" + ")}</div>
              <div>A DeporVision: {c.dv.map((l) => `${llocText(l)}${l.inscripcio ? ` (inscrit el ${l.inscripcio.split("-").reverse().join("/")})` : ""}`).join(" + ")}</div>
              {c.tipus === "dos" && <div className="flex gap-3 flex-wrap" style={{ marginTop: 5, fontSize: ".82rem" }}>
                <label><input type="radio" checked={opcio(c) === "canvi"} onChange={() => set(c.clau, "canvi")} /> Ha canviat de grup: queda només a {llocText(c.nouGrup || c.dv[0])}</label>
                <label><input type="radio" checked={opcio(c) === "dos"} onChange={() => set(c.clau, "dos")} /> Va als dos grups</label>
              </div>}
              {c.nouGrup && ple(c.nouGrup)}
            </Fila>
          ))}
        </Seccio>

        <Seccio icon={Link2} color="var(--aqua)" titol="Alumnes donats d'alta a mà" items={r.vincular} desc="Ja estan a l'app sense codi de DeporVision. Se'ls posa el seu codi i conserven notes i assistència.">
          {r.vincular.map((v) => <Fila key={v.clau} it={v}><b>{v.manual.nom}</b> · número provisional #{v.manual.id} → #{v.alumne.codusu}</Fila>)}
        </Seccio>

        <Seccio icon={Mail} color="var(--aqua)" titol="Correus nous" items={r.correus} desc="Alumnes que a l'app no tenen correu i a DeporVision sí.">
          {r.correus.map((c) => <Fila key={c.clau} it={c}><b>{c.alumne.nom}</b> → {c.email}</Fila>)}
        </Seccio>

        <Seccio icon={HelpCircle} color="#8a5a10" titol="«Baixa?» que continuen inscrits" items={r.baixaDubte} desc="Un monitor va avisar que potser s'havien donat de baixa, però DeporVision encara els té. Si ho marques, es lleva l'avís.">
          {r.baixaDubte.map((d) => <Fila key={d.clau} it={d}><b>{d.alumne.nom}</b> <span style={{ color: "var(--muted)" }}>· avís de {d.alumne.baixa.per || "un monitor"}</span></Fila>)}
        </Seccio>

        <Seccio icon={AlertTriangle} color="var(--coral)" titol="Amb avís de baixa però encara a DeporVision" items={r.avisReapareix} desc="Només per a revisar: potser recepció encara no ha fet la baixa a DeporVision.">
          {r.avisReapareix.map((d) => <Fila key={d.clau} it={d} pot={false}><b>{d.alumne.nom}</b> <span style={{ color: "var(--muted)" }}>· {d.alumne.baixa.motiu || "avís de baixa"}</span></Fila>)}
        </Seccio>

        {nMarcats === 0 && !r.desconeguts.length && <div className="sn-card" style={{ ...card, color: "#0a6e5c" }}><Check size={16} style={{ display: "inline", marginRight: 6 }} />Tot coincideix amb DeporVision.</div>}

        {nMarcats > 0 && <div className="flex gap-2 flex-wrap" style={{ position: "sticky", bottom: 12, background: "var(--bg, #f6f8f9)", padding: "10px 0" }}>
          <button className="sn-btn sn-btn-primary" disabled={aplicant} onClick={aplicar}>{aplicant ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Aplicar {nMarcats} canvis marcats</button>
          <button className="sn-btn sn-btn-ghost" onClick={() => { setFitxer(null); setTria({}); }}>Cancel·lar</button>
        </div>}
      </>}
    </div>
  );
}
