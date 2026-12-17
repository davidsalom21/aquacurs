// Correus de famílies que reboten: es marquen en roig i coordinació/recepció en veuen la llista
// per a demanar l'adreça correcta. En canviar el correu de l'alumne, deixa d'eixir.
import React, { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Pencil } from "lucide-react";
import { correuRebotat } from "./db.js";

const ROIG = "#c4452a";

/** Línia del correu d'un alumne: en roig si falta o si rebota. */
export function Correu({ email, buit = "sense correu", style }) {
  const e = (email || "").trim();
  const r = e && correuRebotat(e);
  if (!e) return <span style={{ color: "var(--coral)", ...style }}>{buit}</span>;
  if (!r) return <span style={style}>{e}</span>;
  return (
    <span style={{ color: ROIG, fontWeight: 600, ...style }} title={r.motiu || "Este correu rebota"}>
      <AlertTriangle size={11} style={{ display: "inline", verticalAlign: "-1px", marginRight: 3 }} />
      {e} · rebota, cal demanar-lo
    </span>
  );
}

/** Llista de famílies amb el correu que rebota (agrupades per adreça). */
export function PanelRebots({ students, desc, onEditar, plegat = false }) {
  const [obert, setObert] = useState(!plegat);
  const fam = new Map();
  for (const s of students) {
    if (s.baixa && !s.baixa.dubte) continue;
    const r = correuRebotat(s.email);
    if (!r) continue;
    const k = s.email.trim().toLowerCase();
    if (!fam.has(k)) fam.set(k, { email: s.email.trim(), r, alumnes: [] });
    fam.get(k).alumnes.push(s);
  }
  const llista = [...fam.values()].sort((a, b) => a.alumnes[0].nom.localeCompare(b.alumnes[0].nom));
  if (!llista.length) return null;
  return (
    <div className="sn-card mb-3" style={{ background: "#fff", border: `1.5px solid ${ROIG}55`, overflow: "hidden" }}>
      <button onClick={() => setObert(!obert)} className="flex items-center justify-between gap-2" style={{ width: "100%", padding: "10px 14px", background: "#e76f5114", color: ROIG, fontWeight: 700, fontSize: ".88rem", textAlign: "left" }}>
        <span><AlertTriangle size={15} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{llista.length} famíli{llista.length === 1 ? "a" : "es"} amb el correu que rebota</span>
        {obert ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {obert && (
        <>
          <div style={{ padding: "8px 14px", fontSize: ".78rem", color: "var(--muted)" }}>
            Estes adreces no existeixen o estan mal escrites: no els arriben ni els avisos ni els diplomes. Demaneu el correu correcte i canvieu-lo en la fitxa de l'alumne; en guardar-lo, deixarà d'eixir ací.
          </div>
          {llista.map((f) => (
            <div key={f.email} style={{ padding: "8px 14px", borderTop: "1px solid var(--line)" }}>
              <div style={{ fontSize: ".76rem", color: ROIG, fontWeight: 600, wordBreak: "break-all" }}>{f.email}</div>
              {f.alumnes.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2" style={{ marginTop: 3 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: ".86rem" }}>{s.nom}</div>
                    {desc && <div style={{ fontSize: ".74rem", color: "var(--muted)" }}>{desc(s)}</div>}
                  </div>
                  {onEditar && <button className="sn-btn sn-btn-ghost" style={{ padding: ".3rem .55rem", fontSize: ".74rem", flexShrink: 0 }} onClick={() => onEditar(s)}><Pencil size={12} /> Canviar correu</button>}
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
