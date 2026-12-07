// Històric d'alumnes: temporades, grups, monitors, canvis de grup i diplomes (sense notes)
import React, { useState, useEffect } from "react";
import { Search, Loader2, ChevronLeft, History, ArrowRight, FileText } from "lucide-react";
import { cercaHistoric, fetchHistoric, SEASON } from "./db.js";

const TRIM = { 1: "1r trimestre", 2: "2n trimestre", 3: "3r trimestre" };
const DIA = { dl: "dilluns", dm: "dimarts", dx: "dimecres", dj: "dijous", dv: "divendres", ds: "dissabte" };
const fmt = (d) => (d ? new Date(d).toLocaleDateString("ca-ES", { day: "numeric", month: "short", year: "numeric" }) : "");
const norm = (t) => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const nomesDies = (d) => (d && d.length ? " · només " + d.map((x) => DIA[x] || x).join(" i ") : "");

function GrupLinia({ g, dies, monitors, segon, resultat }) {
  return (
    <div style={{ padding: "8px 0", borderTop: "1px solid var(--surface)" }}>
      <div style={{ fontWeight: 600, fontSize: ".9rem" }}>{g.nivell || "Grup"}{segon && <span className="sn-pill" style={{ marginLeft: 6, fontSize: ".62rem", background: "#2f6f9f14", color: "#2f6f9f" }}>2n grup</span>}</div>
      <div style={{ fontSize: ".8rem", color: "var(--muted)" }}>
        {g.id ? `${g.id} · ` : ""}{g.dia} {g.hora}{nomesDies(dies)} · {monitors && monitors.length ? monitors.join(" i ") : "sense monitor"}
      </div>
      {resultat && <div style={{ fontSize: ".8rem", marginTop: 3, fontWeight: 600, color: "var(--deep)" }}>Final de temporada: {resultat}</div>}
    </div>
  );
}

export default function Historic({ students, groupById, groupMonitors, extras, DiplomaView }) {
  const [dipObert, setDipObert] = useState(null);   // { dip, season }
  const [q, setQ] = useState("");
  const [antics, setAntics] = useState([]);
  const [sel, setSel] = useState(null);        // { id, nom }
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  // Alumnes actuals: cerca immediata. Antics (només a l'històric): cerca al servidor.
  const nq = norm(q.trim());
  const actuals = nq.length < 2 ? [] : students.filter((s) => norm(s.nom).includes(nq) || String(s.id) === q.trim()).slice(0, 30);
  useEffect(() => {
    if (nq.length < 3) { setAntics([]); return; }
    let off = false;
    const t = setTimeout(async () => {
      try { const r = await cercaHistoric(q.trim()); if (!off) setAntics(r.filter((x) => !x.actual)); } catch { /* sense històric */ }
    }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [nq]); // eslint-disable-line react-hooks/exhaustive-deps

  const obrir = async (a) => {
    setSel(a); setData(null); setErr(""); setLoading(true);
    try { setData(await fetchHistoric(a.id)); } catch (e) { setErr(e.message); }
    setLoading(false);
  };

  if (sel) {
    const st = students.find((s) => s.id === sel.id);
    const g = st ? groupById(st.grupId) : null;
    const seg = st ? extras.filter((e) => e.studentId === st.id) : [];
    const temporades = data ? data.temporades : [];
    const perSeason = {};
    temporades.forEach((t) => { (perSeason[t.season] = perSeason[t.season] || []).push(t); });
    const diplomes = data ? data.diplomes : [];
    const dipDe = (season) => diplomes.filter((d) => d.season === season);
    const DipList = ({ season }) => {
      const ds = dipDe(season);
      if (!ds.length) return <div style={{ fontSize: ".8rem", color: "var(--muted)", paddingTop: 6 }}>Cap diploma registrat.</div>;
      return ds.map((d) => (
        <div key={d.trimestre} style={{ fontSize: ".8rem", paddingTop: 5 }}>
          <b>{TRIM[d.trimestre]}</b>: {d.sent_at ? `enviat el ${fmt(d.sent_at)} a ${d.sent_to}` : d.ready_at ? "diploma llest, pendent d'enviar" : "notes en curs"}{d.monitor ? ` · ${d.monitor}` : ""}
        </div>
      ));
    };
    return (
      <div>
        <button className="sn-btn sn-btn-ghost mb-3" onClick={() => { setSel(null); setData(null); }}><ChevronLeft size={16} /> Tornar</button>
        <div className="sn-card" style={{ background: "#fff", padding: 16 }}>
          <div className="sn-display" style={{ fontWeight: 700, fontSize: "1.15rem" }}>{st ? st.nom : sel.nom}</div>
          <div style={{ fontSize: ".8rem", color: "var(--muted)", marginTop: 2 }}>
            Codi {sel.id}{st && st.naixement ? ` · naix. ${fmt(st.naixement)}` : ""}{st && st.email ? ` · ${st.email}` : ""}{!st ? " · ja no està inscrit" : ""}
          </div>
          {loading && <div className="flex items-center gap-2" style={{ marginTop: 12, color: "var(--muted)" }}><Loader2 size={16} className="animate-spin" /> Carregant…</div>}
          {err && <div style={{ marginTop: 12, color: "var(--coral)", fontSize: ".85rem" }}>{err}</div>}
        </div>

        {st && (
          <div className="sn-card" style={{ background: "#fff", padding: 16, marginTop: 12 }}>
            <div style={{ fontWeight: 700 }}>Inscripció actual <span style={{ fontWeight: 500, color: "var(--muted)", fontSize: ".8rem" }}>(temporada {SEASON})</span></div>
            {g ? <GrupLinia g={g} dies={st.dies} monitors={groupMonitors(g)} /> : <div style={{ fontSize: ".85rem", color: "var(--muted)", paddingTop: 6 }}>Sense grup</div>}
            {seg.map((e) => { const g2 = groupById(e.grupId); return g2 ? <GrupLinia key={e.grupId} g={g2} dies={e.dies} monitors={groupMonitors(g2)} segon /> : null; })}
            {data && data.canvis.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: ".78rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>Canvis de grup</div>
                {data.canvis.map((c, i) => (
                  <div key={i} style={{ fontSize: ".8rem", paddingTop: 5 }} className="flex items-center gap-1 flex-wrap">
                    <span style={{ color: "var(--muted)" }}>{fmt(c.at)}:</span>
                    <span>{c.de_grup ? `${c.de_grup} ${c.de_nivell || ""} ${c.de_dia || ""} ${c.de_hora || ""}` : "sense grup"}</span>
                    <ArrowRight size={12} />
                    <span>{c.a_grup ? `${c.a_grup} ${c.a_nivell || ""} ${c.a_dia || ""} ${c.a_hora || ""}` : "baixa"}</span>
                    {c.per && <span style={{ color: "var(--muted)" }}>({c.per})</span>}
                  </div>
                ))}
              </div>
            )}
            {data && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: ".78rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em" }}>Diplomes</div>
                <DipList season={SEASON} />
              </div>
            )}
          </div>
        )}

        {Object.keys(perSeason).sort().reverse().map((season) => (
          <div key={season} className="sn-card" style={{ background: "#fff", padding: 16, marginTop: 12 }}>
            <div style={{ fontWeight: 700 }}>Temporada {season}</div>
            {perSeason[season].map((t) => (
              <GrupLinia key={t.grup_id} g={{ id: t.grup_id, nivell: t.nivell, dia: t.dia, hora: t.hora }} dies={t.dies} monitors={t.monitors} segon={t.segon_grup} resultat={t.resultat} />
            ))}
            {(() => {
              const amb = perSeason[season].find((t) => t.diploma);
              const env = (perSeason[season].find((t) => t.enviaments) || {}).enviaments || {};
              return (
                <>
                  {Object.keys(env).sort().map((k) => (
                    <div key={k} style={{ fontSize: ".8rem", paddingTop: 5 }}><b>{TRIM[k]}</b>: enviat el {fmt(env[k].sent_at)} a {env[k].sent_to}</div>
                  ))}
                  {!Object.keys(env).length && <DipList season={season} />}
                  {amb && DiplomaView && (
                    <button className="sn-btn sn-btn-dark" style={{ marginTop: 10, padding: ".45rem .85rem", fontSize: ".82rem" }} onClick={() => setDipObert({ dip: amb.diploma, season })}>
                      <FileText size={15} /> Veure diploma ({TRIM[amb.diploma.trimestre] || "final"})
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        ))}
        {dipObert && DiplomaView && <DiplomaView dip={dipObert.dip} season={dipObert.season} onClose={() => setDipObert(null)} />}
        {data && !st && !temporades.length && <div style={{ marginTop: 12, color: "var(--muted)", fontSize: ".85rem" }}>No hi ha dades d'aquest alumne.</div>}
        {data && st && !temporades.length && (
          <p style={{ marginTop: 12, color: "var(--muted)", fontSize: ".8rem" }}>Les temporades tancades (amb el diploma final) apareixeran ací quan coordinació tanque cada temporada, a partir de la 26-27.</p>
        )}
      </div>
    );
  }

  const llista = [...actuals.map((s) => ({ id: s.id, nom: s.nom, actual: true })), ...antics.map((a) => ({ id: a.student_id, nom: a.nom, actual: false }))];
  return (
    <div>
      <div className="flex items-center gap-2 mb-2"><History size={18} /><h2 className="sn-display" style={{ fontWeight: 700, fontSize: "1.2rem" }}>Històric d'alumnes</h2></div>
      <p style={{ color: "var(--muted)", fontSize: ".84rem", marginBottom: 12 }}>Busca un alumne per a veure les temporades que ha estat inscrit, els grups, els monitors, els canvis de grup i els diplomes enviats.</p>
      <div className="relative" style={{ marginBottom: 12 }}>
        <Search size={16} style={{ position: "absolute", left: 12, top: 12, color: "var(--muted)" }} />
        <input className="sn-input" style={{ paddingLeft: 36 }} placeholder="Nom o codi de l'alumne" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {nq.length >= 2 && !llista.length && <p style={{ color: "var(--muted)", fontSize: ".85rem" }}>Cap alumne trobat.</p>}
      {llista.length > 0 && (
        <div className="sn-card" style={{ background: "#fff", overflow: "hidden" }}>
          {llista.map((a, i) => (
            <div key={a.id} className="sn-row" onClick={() => obrir(a)} style={{ padding: "11px 14px", borderTop: i ? "1px solid var(--line)" : "none" }}>
              <div style={{ fontWeight: 600 }}>{a.nom}</div>
              <div style={{ fontSize: ".78rem", color: "var(--muted)" }}>Codi {a.id}{a.actual ? "" : " · ja no està inscrit"}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
