/* Eina temporal: comprova amb OCR que el nom de l'anvers de cada diploma enviat coincideix amb l'alumne.
   Protegida amb una clau d'un sol ús (configuracio 'diag_token'). Guarda només text a diag_diplomes. S'esborrarà després. */
import { adminClient } from "../lib/supa.js";
import { primerJpeg, retallNom, ocr, distancia, nJpeg, grisos, conteNom } from "../lib/ocrnom.js";

const API = "https://api.resend.com";
export default async function handler(req, res) {
  const admin = adminClient(); const KEY = process.env.RESEND_API_KEY;
  if (!admin || !KEY) return res.status(500).json({ error: "config" });
  const { data: cfg } = await admin.from("configuracio").select("valor").eq("clau", "diag_token").maybeSingle();
  const tok = cfg && cfg.valor && cfg.valor.token;
  if (!tok || String(req.query.k || "") !== tok) return res.status(404).json({ error: "no" });
  const env = Number(req.query.e || 0), des = Number(req.query.des || 0), quants = Math.min(Number(req.query.n || 20), 30);
  const { data: tots } = await admin.from("correus_enviats").select("id, student_id, resend_id, at").eq("enviament_id", env).order("at").order("id");
  const noms = {};
  for (const r of tots || []) { const { data: st } = await admin.from("students").select("nom").eq("id", r.student_id).maybeSingle(); noms[r.id] = st ? st.nom : ""; }
  const fets = [];
  for (let i = des; i < Math.min((tots || []).length, des + quants); i++) {
    const r = tots[i]; const nom = noms[r.id];
    let text = null, estat = "ok", dOk = null, millor = null, dMillor = null;
    try {
      const l = await fetch(`${API}/emails/${r.resend_id}/attachments`, { headers: { Authorization: `Bearer ${KEY}` } });
      const lj = await l.json().catch(() => ({})); const att = (lj.data || [])[0];
      if (!l.ok || !att) throw new Error(`adjunts ${l.status}`);
      const pdf = Buffer.from(await (await fetch(att.download_url || att.url)).arrayBuffer());
      if (req.query.cara === "2") {
        // Revers: es llig la pàgina sencera i es mira quins noms hi apareixen
        const j2 = nJpeg(pdf, 2); if (!j2) throw new Error("sense revers");
        const t = await ocr(grisos(j2));
        text = t.replace(/\s+/g, " ").trim().slice(0, 300);
        const ok = conteNom(t, nom);
        const altres = tots.filter((x) => noms[x.id] !== nom && conteNom(t, noms[x.id])).map((x) => noms[x.id]);
        dOk = ok ? 0 : 1; millor = altres.join(", ") || null; dMillor = altres.length;
        await admin.from("diag_diplomes").upsert({ correu_id: r.id, ord: i + 1, nom, ocr: text, d_ok: dOk, millor, d_millor: dMillor, estat });
        fets.push(i + 1); continue;
      }
      const jpg = primerJpeg(pdf); if (!jpg) throw new Error("sense imatge");
      text = (await ocr(retallNom(jpg))).replace(/\s+/g, " ").trim();
      dOk = distancia(text, nom);
      // Amb quin alumne de tot l'enviament s'assembla més el que s'ha llegit?
      for (const x of tots) { const d = distancia(text, noms[x.id]); if (dMillor == null || d < dMillor) { dMillor = d; millor = noms[x.id]; } }
    } catch (e) { estat = String(e.message || e).slice(0, 200); }
    await admin.from("diag_diplomes").upsert({ correu_id: r.id, ord: i + 1, nom, ocr: text, d_ok: dOk, millor, d_millor: dMillor, estat });
    fets.push(i + 1);
  }
  return res.status(200).json({ fets });
}
