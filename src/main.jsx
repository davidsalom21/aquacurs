import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
// Lletres de l'app servides per la mateixa app (funcionen sense connexió i no depenen de Google)
import "@fontsource/outfit/latin-400.css"; import "@fontsource/outfit/latin-500.css"; import "@fontsource/outfit/latin-600.css";
import "@fontsource/outfit/latin-700.css"; import "@fontsource/outfit/latin-800.css";
import "@fontsource/inter/latin-400.css"; import "@fontsource/inter/latin-500.css"; import "@fontsource/inter/latin-600.css"; import "@fontsource/inter/latin-700.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
