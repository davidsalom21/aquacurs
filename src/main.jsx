import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
// Lletres de l'app servides per la mateixa app (funcionen sense connexió i no depenen de Google)
import "@fontsource/outfit/latin-400.css"; import "@fontsource/outfit/latin-500.css"; import "@fontsource/outfit/latin-600.css";
import "@fontsource/outfit/latin-700.css"; import "@fontsource/outfit/latin-800.css";
import "@fontsource/inter/latin-400.css"; import "@fontsource/inter/latin-500.css"; import "@fontsource/inter/latin-600.css"; import "@fontsource/inter/latin-700.css";

import Mudanca, { NOVA, esVella, esIcona } from "./mudanca.jsx";

const root = ReactDOM.createRoot(document.getElementById("root"));
const posaApp = () => root.render(<React.StrictMode><App /></React.StrictMode>);
// Adreça antiga (*.vercel.app): en el navegador es passa sola a aquacurs.com; des de la icona antiga s'explica com canviar-la
if (esVella() && !esIcona()) location.replace(NOVA + location.pathname + location.search + location.hash);
else if (esVella()) {
  let seguir = false; try { seguir = sessionStorage.getItem("aquacurs:seguir-vella") === "1"; } catch {}
  if (seguir) posaApp();
  else root.render(<Mudanca onSeguir={() => { try { sessionStorage.setItem("aquacurs:seguir-vella", "1"); } catch {} posaApp(); }} />);
} else posaApp();
