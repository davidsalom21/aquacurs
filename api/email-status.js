/* ============================================================
   Funció serverless de Vercel: estat d'entrega dels correus d'un enviament (Resend).
   Consulta a Resend els correus individuals (diplomes i avisos) d'un enviament que encara
   no tenen un estat final i el guarda (lliurat, rebotat, marcat com a correu brossa…).
   Només coordinació.
   ============================================================ */
import { adminClient, getCaller, isCoordRole } from "../lib/supa.js";

const FINALS = new Set(["delivered", "bounced", "complained", "failed", "suppressed", "opened", "clicked"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Mètode no permés." }); }
  const { RESEND_API_KEY } = process.env;
  const admin = adminClient();
  if (!RESEND_API_KEY || !admin) return res.status(500).json({ error: "El servidor no està configurat." });
  const caller = await getCaller(req, admin);
  if (!caller) return res.status(401).json({ error: "La sessió ha caducat. Torna a entrar." });
  if (!isCoordRole(caller.rol)) return res.status(403).json({ error: "Només coordinació." });

  const eid = Number((req.body || {}).enviamentId);
  if (!Number.isInteger(eid)) return res.status(400).json({ error: "Falta l'enviament." });
  const { data: rows } = await admin.from("correus_enviats").select("id, resend_id, estat").eq("enviament_id", eid).not("resend_id", "is", null).limit(400);
  const pendents = (rows || []).filter((r) => !FINALS.has(r.estat)).slice(0, 40);
  for (const r of pendents) {
    try {
      const x = await fetch(`https://api.resend.com/emails/${encodeURIComponent(r.resend_id)}`, { headers: { Authorization: `Bearer ${RESEND_API_KEY}` } });
      if (x.ok) {
        const d = await x.json();
        if (d.last_event) await admin.from("correus_enviats").update({ estat: d.last_event }).eq("id", r.id);
      }
    } catch { /* es tornarà a provar la pròxima vegada */ }
    await sleep(110);
  }
  return res.status(200).json({ ok: true, revisats: pendents.length, queden: Math.max(0, (rows || []).filter((r) => !FINALS.has(r.estat)).length - pendents.length) });
}
