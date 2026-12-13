// L'app s'ha mudat a aquacurs.com. En el navegador es passa sola a la nova adreça;
// si s'ha obert des de la icona antiga de la pantalla d'inici, s'explica com posar la nova.
import React, { useState } from "react";
import { esIOS } from "./faceid.js";

export const NOVA = "https://aquacurs.com";
export const esVella = () => /\.vercel\.app$/i.test(location.hostname);
export const esIcona = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

// Estils posats ací mateix: esta pantalla es mostra abans de carregar l'app (i els seus estils)
const F = "'Outfit',system-ui,sans-serif", T = "'Inter',system-ui,sans-serif";
const btn = { display: "flex", justifyContent: "center", alignItems: "center", width: "100%", padding: ".85rem 1rem", borderRadius: 14, fontFamily: F, fontWeight: 700, fontSize: "1rem", cursor: "pointer", textDecoration: "none", boxSizing: "border-box" };
export default function Mudanca({ onSeguir }) {
  const ios = esIOS();
  const [vist, setVist] = useState(false);
  const passos = [
    <>Toca el botó de baix per a obrir <b>aquacurs.com</b>.</>,
    ios ? <>En Safari, toca <b>Compartir</b> (el quadrat amb la fletxa) i després <b>«Afegir a la pantalla d'inici»</b>.</> : <>Al navegador, obri el menú (⋮) i toca <b>«Afegir a la pantalla d'inici»</b> o <b>«Instal·lar l'aplicació»</b>.</>,
    <>Esborra esta icona antiga.</>,
    <>Entra amb el teu codi. Si tenies {ios ? "Face ID" : "Face ID o la huella"}, l'app te'l tornarà a oferir.</>,
  ];
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "#ECF4F2", fontFamily: T, color: "#0E2A30", boxSizing: "border-box" }}>
      <div style={{ background: "#fff", padding: 24, maxWidth: 420, width: "100%", borderRadius: 20, border: "1px solid #d8e7e4", boxShadow: "0 10px 26px -16px rgba(7,49,58,.3)", boxSizing: "border-box" }}>
        <img src="/icon-192.png" alt="" style={{ width: 56, height: 56, borderRadius: 16, marginBottom: 12, display: "block" }} />
        <div style={{ fontFamily: F, fontWeight: 800, fontSize: "1.35rem", marginBottom: 6 }}>L'app té una adreça nova</div>
        <p style={{ color: "#5a6f72", lineHeight: 1.5, margin: "0 0 16px" }}>
          A partir d'ara AquaCurs està a <b style={{ color: "#0E2A30" }}>aquacurs.com</b>. Esta icona obri l'adreça antiga: canvia-la una vegada i ja està.
        </p>
        <div style={{ display: "grid", gap: 10, marginBottom: 18 }}>
          {passos.map((t, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: ".9rem", lineHeight: 1.45 }}>
              <span style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 12, background: "#12B0A022", color: "#0a7f73", display: "grid", placeItems: "center", fontFamily: F, fontWeight: 800, fontSize: ".8rem" }}>{i + 1}</span>
              <span>{t}</span>
            </div>
          ))}
        </div>
        <a href={NOVA} target="_blank" rel="noopener" onClick={() => setVist(true)} style={{ ...btn, background: "linear-gradient(180deg,#1cc2b0,#10a999)", color: "#04332d" }}>Obrir aquacurs.com</a>
        {vist && <p style={{ fontSize: ".8rem", color: "#5a6f72", margin: "10px 0 0" }}>Si s'ha obert dins d'esta finestra, busca l'opció «Obrir en {ios ? "Safari" : "el navegador"}».</p>}
        <button onClick={onSeguir} style={{ ...btn, marginTop: 8, background: "#fff", color: "#0E2A30", border: "1px solid #d8e7e4", fontSize: ".92rem" }}>De moment, continuar ací</button>
      </div>
    </div>
  );
}
