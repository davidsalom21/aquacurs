/* Eina temporal: revisa els diplomes ja enviats d'un enviament.
   Per a cada correu, baixa el PDF adjunt de Resend, retalla la zona del nom de l'anvers
   i la guarda (menuda) a la taula diag_diplomes per a poder comprovar si el nom coincideix.
   Protegida amb una clau d'un sol ús guardada a configuracio ('diag_token'). S'esborrarà després. */
import jpeg from "jpeg-js";
import { adminClient } from "../lib/supa.js";

const API = "https://api.resend.com";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Primera imatge JPEG (DCTDecode) del PDF = anvers (pàgina 1)
function primerJpeg(buf) {
  const s = buf.toString("latin1");
  const i = s.indexOf("/DCTDecode");
  if (i < 0) return null;
  const st = s.indexOf("stream", i);
  let a = st + 6; if (s[a] === "\r") a++; if (s[a] === "\n") a++;
  const b = s.indexOf("endstream", a);
  return buf.subarray(a, b);
}
function retall(jpg) {
  const img = jpeg.decode(jpg, { useTArray: true, maxMemoryUsageInMB: 512 });
  const { width: W, height: H, data } = img;
  const x0 = Math.round(W * 0.12), x1 = Math.round(W * 0.88), y0 = Math.round(H * 0.29), y1 = Math.round(H * 0.47);
  const k = Math.max(1, Math.round((x1 - x0) / 560));          // reduïm a ~560 px d'ample
  const w = Math.floor((x1 - x0) / k), h = Math.floor((y1 - y0) / k);
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y0 + y * k) * W + (x0 + x * k)) * 4, di = (y * w + x) * 4;
    out[di] = data[si]; out[di + 1] = data[si + 1]; out[di + 2] = data[si + 2]; out[di + 3] = 255;
  }
  return jpeg.encode({ data: out, width: w, height: h }, 60).data;
}

export default async function handler(req, res) {
  const admin = adminClient(); const KEY = process.env.RESEND_API_KEY;
  if (!admin || !KEY) return res.status(500).json({ error: "config" });
  const { data: cfg } = await admin.from("configuracio").select("valor").eq("clau", "diag_token").maybeSingle();
  const tok = cfg && cfg.valor && cfg.valor.token;
  if (!tok || String(req.query.k || "") !== tok) return res.status(404).json({ error: "no" });
  const env = Number(req.query.e || 0); const des = Number(req.query.des || 0); const quants = Math.min(Number(req.query.n || 25), 40);
  const { data: rows } = await admin.from("correus_enviats").select("id, student_id, destinatari, resend_id, at").eq("enviament_id", env).order("at").range(des, des + quants - 1);
  const fets = [];
  for (const r of rows || []) {
    let estat = "ok", img = null;
    try {
      if (!r.resend_id) throw new Error("sense id");
      const l = await fetch(`${API}/emails/${r.resend_id}/attachments`, { headers: { Authorization: `Bearer ${KEY}` } });
      const lj = await l.json().catch(() => ({}));
      const att = (lj.data || [])[0];
      if (!l.ok || !att) throw new Error(`adjunts ${l.status} ${JSON.stringify(lj).slice(0, 150)}`);
      const url = att.download_url || att.url;
      const pdf = Buffer.from(await (await fetch(url)).arrayBuffer());
      const jpg = primerJpeg(pdf); if (!jpg) throw new Error("sense imatge");
      img = Buffer.from(retall(jpg)).toString("base64");
    } catch (e) { estat = String(e.message || e).slice(0, 300); }
    const { data: st } = await admin.from("students").select("nom").eq("id", r.student_id).maybeSingle();
    await admin.from("diag_diplomes").upsert({ correu_id: r.id, student_id: r.student_id, nom: st ? st.nom : null, at: r.at, estat, img });
    fets.push({ id: r.id, estat });
    await sleep(300);
  }
  return res.status(200).json({ fets: fets.length, errors: fets.filter((f) => f.estat !== "ok").map((f) => f.estat).slice(0, 5) });
}
