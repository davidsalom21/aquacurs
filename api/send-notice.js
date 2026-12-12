/* ============================================================
   Funció serverless de Vercel: avisos de coordinació a les famílies per correu (Resend).
   Cada família rep el seu propi correu (no veu les adreces de les altres).
   Només coordinació. Màxim 100 destinataris per petició i respecta el límit diari configurat.
   ============================================================ */
import { adminClient, getCaller, isCoordRole } from "../lib/supa.js";
import { EMAIL_RE, mailConfig, sentToday, logSent, registraEnviament } from "../lib/correus.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clip = (s, n) => String(s ?? "").trim().slice(0, n);

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Mètode no permés." }); }
  const { RESEND_API_KEY, MAIL_FROM } = process.env;
  const admin = adminClient();
  if (!RESEND_API_KEY || !MAIL_FROM || !admin) return res.status(500).json({ error: "El servidor no està configurat (falten variables d'entorn a Vercel)." });
  const caller = await getCaller(req, admin);
  if (!caller) return res.status(401).json({ error: "La sessió ha caducat. Torna a entrar." });
  if (!isCoordRole(caller.rol)) return res.status(403).json({ error: "Només coordinació pot enviar avisos." });

  const body = req.body || {};
  const subject = clip(body.subject, 150);
  const message = clip(body.message, 5000);
  const list = Array.isArray(body.recipients) ? body.recipients.slice(0, 100) : [];
  const recipients = list
    .map((r) => ({ to: clip(r.to, 254), studentId: Number.isInteger(r.studentId) ? r.studentId : null, alumne: clip(r.alumne, 80) }))
    .filter((r) => EMAIL_RE.test(r.to));
  if (!subject || !message) return res.status(400).json({ error: "Falta l'assumpte o el missatge." });
  if (!recipients.length) return res.status(400).json({ error: "No hi ha cap adreça de correu vàlida." });

  const cfg = await mailConfig(admin);
  const restants = cfg.limit - (await sentToday(admin));
  if (restants <= 0) return res.status(429).json({ error: `Límit diari de ${cfg.limit} correus arribat. Es podran enviar més demà`, restants: 0 });
  if (recipients.length > restants) return res.status(429).json({ error: `Hui només es poden enviar ${restants} correus més (límit de ${cfg.limit} al dia).`, restants });

  const resposta = body.permetreResposta !== false;
  const fill = (t, r) => t.replace(/\{alumne\}/g, r.alumne || "el vostre fill/a");
  const payloads = recipients.map((r) => {
    const txt = fill(message, r);
    const p = {
      from: MAIL_FROM,
      to: [r.to],
      subject: fill(subject, r),
      text: `${txt}\n\nPiscina Municipal de Carcaixent${resposta ? "" : "\n\nEste correu no admet respostes. Per a qualsevol dubte, adreceu-vos a la recepció de la piscina."}`,
      html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#23303a;max-width:560px">${esc(txt).replace(/\n/g, "<br>")}<p style="color:#5a6670;margin-top:18px">Piscina Municipal de Carcaixent</p>${resposta ? "" : `<p style="color:#9aa5ad;font-size:12px">Este correu no admet respostes. Per a qualsevol dubte, adreceu-vos a la recepció de la piscina.</p>`}</div>`,
    };
    if (resposta && cfg.replyTo) p.reply_to = cfg.replyTo;
    return p;
  });

  let r;
  try {
    r = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(payloads),
    });
  } catch {
    return res.status(502).json({ error: "No s'ha pogut contactar amb el servici de correu." });
  }
  let data = {};
  try { data = await r.json(); } catch {}
  if (!r.ok) {
    const msg = data.message || data.error || `Error ${r.status}`;
    return res.status(r.status === 429 ? 429 : 502).json({ error: r.status === 429 ? `Límit d'enviaments: ${msg}` : `Resend: ${msg}` });
  }
  const eid = await registraEnviament(admin, { tipus: "avis", assumpte: subject, missatge: message, per: caller.nom, n: recipients.length, resposta, lot: clip(body.lot, 80) || null });
  const ids = Array.isArray(data.data) ? data.data.map((d) => d && d.id) : [];
  await logSent(admin, recipients.map((x, i) => ({ tipus: "avis", student_id: x.studentId, destinatari: x.to, assumpte: fill(subject, x), per: caller.nom, enviament_id: eid, resend_id: ids[i] || null, estat: "enviat" })));
  return res.status(200).json({ ok: true, enviats: recipients.length });
}
