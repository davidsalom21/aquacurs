// Finestra que, després d'entrar amb el codi al mòbil, ofereix entrar amb Face ID / empremta
import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { IconCara } from "./icones.jsx";
import { nomBio, preparaActivar, activar, marcaNoPreguntar } from "./faceid.js";

export default function FaceIdOferta({ login, desDeMenu, onClose }) {
  const [prep, setPrep] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [fet, setFet] = useState(false);
  useEffect(() => { preparaActivar().then(setPrep).catch((e) => setErr(e.message)); }, []);
  const si = async () => {
    if (!prep || busy) return;
    setBusy(true); setErr("");
    try { await activar(login, prep); setFet(true); setTimeout(onClose, 1400); }
    catch (e) { setErr(e.message); setBusy(false); preparaActivar().then(setPrep).catch(() => {}); }
  };
  const b = nomBio();
  return (
    <div style={{ position: "fixed", inset: 0, background: "#07313acc", zIndex: 70, display: "grid", placeItems: "center", padding: 18 }}>
      <div className="sn-card" style={{ background: "#fff", padding: 22, maxWidth: 380, width: "100%", textAlign: "center" }}>
        <div style={{ width: 64, height: 64, borderRadius: 20, margin: "0 auto 14px", background: "linear-gradient(160deg,#dff5f1,#c9ece6)", display: "grid", placeItems: "center", boxShadow: "inset 0 0 0 1px #b9e2db" }}>
          <IconCara size={38} weight="duotone" color="#0a7f73" />
        </div>
        {fet ? (
          <div className="sn-display" style={{ fontWeight: 800, fontSize: "1.2rem" }}>Fet! La pròxima vegada entraràs amb {b}.</div>
        ) : (
          <>
            <div className="sn-display" style={{ fontWeight: 800, fontSize: "1.2rem", marginBottom: 6 }}>Vols entrar amb {b}?</div>
            <p style={{ color: "var(--muted)", fontSize: ".88rem", lineHeight: 1.5, marginBottom: 16 }}>
              Només en este mòbil. La pròxima vegada no caldrà escriure el codi. {b === "Face ID" ? "La cara" : "L'empremta"} es queda al mòbil: l'app no la veu ni la guarda.
            </p>
            {err && <div style={{ color: "var(--coral)", fontSize: ".84rem", marginBottom: 10 }}>{err}</div>}
            <button className="sn-btn sn-btn-primary w-full justify-center" disabled={!prep || busy} onClick={si}>
              {(!prep && !err) || busy ? <Loader2 size={16} className="animate-spin" /> : <IconCara size={19} weight="duotone" />} Sí, activa {b}
            </button>
            <button className="sn-btn sn-btn-ghost w-full justify-center" style={{ marginTop: 8 }} onClick={onClose}>Ara no</button>
            {!desDeMenu && (
              <button style={{ marginTop: 12, background: "none", border: "none", color: "var(--muted)", fontSize: ".8rem", textDecoration: "underline", cursor: "pointer" }} onClick={() => { marcaNoPreguntar(login); onClose(); }}>
                No tornar a preguntar
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
