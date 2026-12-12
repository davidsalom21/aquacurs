// Registre d'enviaments (coordinació): una línia per enviament, amb el missatge,
// els destinataris i si els ha arribat (estat d'entrega de Resend).
import React, { useState, useEffect } from "react";
import { Loader2, ChevronDown, ChevronRight, RefreshCw, Mail, Award, Megaphone } from "lucide-react";
import { fetchEnviaments, fetchDestinataris, comprovarEntrega } from "./db.js";

const TIPUS = {
  diploma: { nom: "Diplomes", c: "#2f6f9f", icon: Award },
  avis: { nom: "Avís", c: "#12B0A0", icon: Mail },
  avis_general: { nom: "Avís general", c: "#b7791f", icon: Megaphone },
};
const ESTAT = {
  enviat: ["Enviat", "#5a6670"], sent: ["Enviat", "#5a6670"], queued: ["En cua", "#5a6670"], scheduled: ["Programat", "#5a6670"],
  delivered: ["Lliurat", "#1f7a6f"], opened: ["Obert", "#1f7a6f"], clicked: ["Obert", "#1f7a6f"],
  delivery_delayed: ["Endarrerit", "#b7791f"],
  bounced: ["Rebotat: adreça incorrecta", "#c4452a"], failed: ["No s'ha pogut enviar", "#c4452a"],
  complained: ["Marcat com a correu brossa", "#c4452a"], suppressed: ["Bloquejat (rebots anteriors)", "#c4452a"],
};
const fmt = (d) => new Date(d).toLocaleString("ca-ES", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Detall({ e, students }) {
  const [dest, setDest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [totaLlista, setTotaLlista] = useState(false);
  const general = e.tipus === "avis_general";
  const carregar = async () => { try { setDest(await fetchDestinataris(e.id)); } catch (x) { setErr(x.message); } };
  useEffect(() => { if (!general) carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const comprova = async () => {
    setBusy(true); setErr("");
    try { await comprovarEntrega(e.id); await carregar(); } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const nom = (sid) => (students.find((s) => s.id === sid) || {}).nom || "Alumne ja donat de baixa";
  const resum = dest ? dest.reduce((a, d) => { const k = ESTAT[d.estat] ? ESTAT[d.estat][0] : "Enviat"; a[k] = (a[k] || 0) + 1; return a; }, {}) : null;
  return (
    <div style={{ padding: "4px 14px 14px", fontSize: ".83rem" }}>
      {e.missatge ? (
        <div style={{ background: "var(--surface)", borderRadius: 10, padding: "10px 12px", whiteSpace: "pre-wrap", lineHeight: 1.5, marginBottom: 10 }}>{e.missatge}</div>
      ) : e.tipus === "diploma" ? (
        <div style={{ color: "var(--muted)", marginBottom: 10 }}>Correu estàndard del diploma, amb el PDF adjunt.</div>
      ) : null}
      {e.resposta != null && <div style={{ color: "var(--muted)", marginBottom: 8 }}>{e.resposta ? "Les famílies podien respondre (a l'adreça de la piscina)." : "Sense resposta: el correu indicava que es dirigiren a recepció."}</div>}
      {general && !totaLlista && (
        <div style={{ color: "var(--muted)" }}>
          Enviament massiu a <b style={{ color: "var(--ink)" }}>{e.n} famílies</b>. De l'entrega dels avisos generals se n'encarrega Resend (a «Broadcasts»).
          {" "}<button className="sn-btn sn-btn-ghost" style={{ padding: ".25rem .6rem", fontSize: ".75rem" }} onClick={() => { setTotaLlista(true); carregar(); }}>Veure la llista</button>
        </div>
      )}
      {(!general || totaLlista) && (
        <>
          {!dest && !err && <div className="flex items-center gap-2" style={{ color: "var(--muted)" }}><Loader2 size={14} className="animate-spin" /> Carregant…</div>}
          {dest && (
            <>
              <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 8 }}>
                {Object.entries(resum).map(([k, v]) => <span key={k} className="sn-pill" style={{ fontSize: ".7rem" }}>{k}: {v}</span>)}
                {!general && dest.some((d) => d.resend_id) && (
                  <button className="sn-btn sn-btn-ghost" style={{ padding: ".25rem .6rem", fontSize: ".75rem" }} disabled={busy} onClick={comprova}>
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Comprovar l'entrega
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gap: 2, maxHeight: 320, overflow: "auto" }}>
                {dest.map((d, i) => {
                  const [t, c] = ESTAT[d.estat] || (general ? ["Enviat", "#5a6670"] : ["Enviat", "#5a6670"]);
                  return (
                    <div key={i} className="flex items-center justify-between gap-2" style={{ padding: "5px 0", borderTop: i ? "1px solid var(--surface)" : "none" }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600 }}>{d.student_id ? nom(d.student_id) : "—"}</div>
                        <div style={{ fontSize: ".72rem", color: "var(--muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.destinatari}</div>
                      </div>
                      {!general && <span style={{ fontSize: ".72rem", fontWeight: 600, color: c, flexShrink: 0 }}>{t}</span>}
                    </div>
                  );
                })}
              </div>
              {!general && <div style={{ fontSize: ".72rem", color: "var(--muted)", marginTop: 8 }}>«Lliurat» vol dir que el servidor de correu de la família l'ha acceptat; pot haver anat a la carpeta de correu brossa.</div>}
            </>
          )}
        </>
      )}
      {err && <div style={{ color: "var(--coral)", marginTop: 6 }}>{err}</div>}
    </div>
  );
}

export default function Registre({ students }) {
  const [llista, setLlista] = useState(null);
  const [mes, setMes] = useState(true);
  const [obert, setObert] = useState(null);
  const [filtre, setFiltre] = useState("");
  const [err, setErr] = useState("");
  const carrega = async (offset = 0) => {
    try {
      const d = await fetchEnviaments(offset, 30);
      setLlista((p) => (offset ? [...(p || []), ...d] : d)); setMes(d.length === 30);
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { carrega(0); }, []);
  const vis = (llista || []).filter((e) => !filtre || e.tipus === filtre);
  return (
    <div>
      <p style={{ color: "var(--muted)", fontSize: ".84rem", marginBottom: 10 }}>Tots els correus enviats a les famílies des de l'app: avisos, avisos generals i diplomes.</p>
      <div className="flex gap-1.5 flex-wrap mb-3">
        {[["", "Tots"], ["avis", "Avisos"], ["avis_general", "Avisos generals"], ["diploma", "Diplomes"]].map(([k, l]) => (
          <button key={k} className="sn-pill" style={{ border: "none", cursor: "pointer", padding: ".35rem .8rem", background: filtre === k ? "var(--deep)" : "#fff", color: filtre === k ? "#fff" : "var(--deep)" }} onClick={() => setFiltre(k)}>{l}</button>
        ))}
      </div>
      {err && <div style={{ color: "var(--coral)", fontSize: ".85rem" }}>{err}</div>}
      {!llista && !err && <div className="flex items-center gap-2" style={{ color: "var(--muted)" }}><Loader2 size={16} className="animate-spin" /> Carregant…</div>}
      {llista && vis.length === 0 && <div className="sn-card" style={{ background: "#fff", padding: 16, color: "var(--muted)", fontSize: ".88rem" }}>Encara no s'ha enviat res.</div>}
      <div style={{ display: "grid", gap: 8 }}>
        {vis.map((e) => {
          const T = TIPUS[e.tipus] || TIPUS.avis; const I = T.icon; const op = obert === e.id;
          return (
            <div key={e.id} className="sn-card" style={{ background: "#fff", overflow: "hidden", borderLeft: `4px solid ${T.c}` }}>
              <div className="sn-row flex items-start gap-2" style={{ padding: "10px 14px", cursor: "pointer" }} onClick={() => setObert(op ? null : e.id)}>
                <I size={16} color={T.c} style={{ marginTop: 2, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: ".9rem" }}>{e.assumpte || T.nom}</div>
                  <div style={{ fontSize: ".75rem", color: "var(--muted)" }}>
                    {T.nom} · {e.n} famíli{e.n === 1 ? "a" : "es"} · {fmt(e.at)}{e.per ? ` · ${e.per}` : ""}
                  </div>
                </div>
                {op ? <ChevronDown size={16} color="var(--muted)" /> : <ChevronRight size={16} color="var(--muted)" />}
              </div>
              {op && <Detall e={e} students={students} />}
            </div>
          );
        })}
      </div>
      {llista && mes && <button className="sn-btn sn-btn-ghost w-full justify-center" style={{ marginTop: 10 }} onClick={() => carrega(llista.length)}>Veure'n més</button>}
    </div>
  );
}
