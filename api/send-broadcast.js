/* ============================================================
   Funció serverless de Vercel: avisos generals per «Broadcast» de Resend.
   Per a enviaments a moltes famílies (més de 100): no compten per al límit diari de 100 correus
   del pla gratuït. El pla gratuït de Broadcasts permet fins a 1.000 contactes i enviaments il·limitats.

   Funcionament (el client ho crida en passos curts perquè cada petició dure pocs segons):
     1) action "sync": deixa la llista «AquaCurs» de Resend amb exactament les adreces triades
        (afegeix les que falten i trau les que sobren). Fa com a molt OPS operacions per petició
        i retorna quantes en queden; el client la torna a cridar fins que queden 0.
     2) action "send": crea el broadcast i l'envia a la llista.
   Només coordinació.
   ============================================================ */
import { adminClient, getCaller, isCoordRole } from "../lib/supa.js";
import { EMAIL_RE, mailConfig, logSent, registraEnviament } from "../lib/correus.js";

const API = "https://api.resend.com";
const OPS = 25;            // operacions per petició (≈ 7 s amb la pausa)
const PAUSA = 260;         // ms entre crides: anem a menys de 4 peticions per segon per no topar amb el límit de Resend
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clip = (s, n) => String(s ?? "").trim().slice(0, n);

async function rs(key, method, path, body) {
  for (let intent = 0; ; intent++) {
    const r = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = {}; try { data = await r.json(); } catch {}
    // Massa peticions seguides: espera i torna-ho a provar
    if ((r.status === 429 || r.status >= 500) && intent < 4) {
      const ra = Number(r.headers.get("retry-after"));
      await sleep(ra > 0 ? Math.min(ra, 5) * 1000 : 1000 * (intent + 1));
      continue;
    }
    return { ok: r.ok, status: r.status, data };
  }
}
const errMsg = (x) => {
  const m = x.data?.message || x.data?.error || `Error ${x.status}`;
  if (x.status === 401 || x.status === 403) return `Resend no deixa gestionar contactes amb esta clau (${m}). Cal una clau API amb «Full access».`;
  return `Resend: ${m}`;
};

async function segmentId(key, admin) {
  const { data: cfg } = await admin.from("configuracio").select("valor").eq("clau", "resend_segment_id").maybeSingle();
  if (cfg && typeof cfg.valor === "string" && cfg.valor) return cfg.valor;
  // Busca'n una que es diga «AquaCurs» o crea-la
  const l = await rs(key, "GET", "/segments");
  if (!l.ok) throw new Error(errMsg(l));
  let seg = (l.data.data || []).find((s) => s.name === "AquaCurs");
  if (!seg) {
    const c = await rs(key, "POST", "/segments", { name: "AquaCurs" });
    if (!c.ok) throw new Error(errMsg(c));
    seg = c.data;
  }
  await admin.from("configuracio").upsert({ clau: "resend_segment_id", valor: seg.id, updated_at: new Date().toISOString() });
  return seg.id;
}

async function membres(key, seg) {
  const out = []; let after = null;
  for (let i = 0; i < 30; i++) {
    const q = `/segments/${seg}/contacts?limit=100${after ? `&after=${after}` : ""}`;
    const r = await rs(key, "GET", q);
    if (!r.ok) throw new Error(errMsg(r));
    const d = r.data.data || [];
    out.push(...d);
    if (!r.data.has_more || !d.length) break;
    after = d[d.length - 1].id;
    await sleep(PAUSA);
  }
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Mètode no permés." }); }
  const { RESEND_API_KEY: KEY, MAIL_FROM } = process.env;
  const admin = adminClient();
  if (!KEY || !MAIL_FROM || !admin) return res.status(500).json({ error: "El servidor no està configurat (falten variables d'entorn a Vercel)." });
  const caller = await getCaller(req, admin);
  if (!caller) return res.status(401).json({ error: "La sessió ha caducat. Torna a entrar." });
  if (!isCoordRole(caller.rol)) return res.status(403).json({ error: "Només coordinació pot enviar avisos." });

  const body = req.body || {};
  try {
    const seg = await segmentId(KEY, admin);

    if (body.action === "sync") {
      // families: [{ email, nom }] (nom = nom(s) dels xiquets d'eixa família)
      const fams = (Array.isArray(body.families) ? body.families : [])
        .map((f) => ({ email: clip(f.email, 254).toLowerCase(), nom: clip(f.nom, 120) }))
        .filter((f) => EMAIL_RE.test(f.email));
      const bota = new Set((Array.isArray(body.skip) ? body.skip : []).map((e) => String(e).toLowerCase()));
      for (let i = fams.length - 1; i >= 0; i--) if (bota.has(fams[i].email)) fams.splice(i, 1);
      if (fams.length > 1000) return res.status(400).json({ error: "El pla gratuït de Resend admet com a molt 1.000 contactes." });
      const want = new Map(fams.map((f) => [f.email, f]));
      const ara = await membres(KEY, seg);
      const tenim = new Set(ara.map((c) => (c.email || "").toLowerCase()));
      const afegir = fams.filter((f) => !tenim.has(f.email));
      const traure = ara.filter((c) => !want.has((c.email || "").toLowerCase()));
      const baixes = ara.filter((c) => c.unsubscribed && want.has((c.email || "").toLowerCase())).length;
      let fetes = 0; const saltades = [];
      for (const c of traure) {
        if (fetes >= OPS) break;
        const r = await rs(KEY, "DELETE", `/contacts/${encodeURIComponent(c.id)}/segments/${seg}`);
        if (!r.ok && r.status !== 404) throw new Error(errMsg(r));
        fetes++; await sleep(PAUSA);
      }
      for (const f of afegir) {
        if (fetes >= OPS) break;
        const c = await rs(KEY, "POST", "/contacts", { email: f.email, first_name: f.nom, unsubscribed: false, segments: [{ id: seg }] });
        // Adreça que Resend no accepta: es bota (no para tot l'enviament)
        if (!c.ok && c.status === 422 && /email/i.test(c.data?.message || "")) { saltades.push(f.email); fetes++; await sleep(PAUSA); continue; }
        if (!c.ok) {
          // Ja existia: actualitza el nom i afig-la a la llista
          await sleep(PAUSA);
          await rs(KEY, "PATCH", `/contacts/${encodeURIComponent(f.email)}`, { first_name: f.nom });
          await sleep(PAUSA);
          const a = await rs(KEY, "POST", `/contacts/${encodeURIComponent(f.email)}/segments/${seg}`);
          if (!a.ok && a.status !== 409) throw new Error(errMsg(a));
        }
        fetes++; await sleep(PAUSA);
      }
      const queden = afegir.length + traure.length - fetes;
      return res.status(200).json({ ok: true, queden: Math.max(0, queden), total: fams.length, baixes, saltades });
    }

    if (body.action === "send") {
      const subject = clip(body.subject, 150);
      const message = clip(body.message, 5000);
      if (!subject || !message) return res.status(400).json({ error: "Falta l'assumpte o el missatge." });
      const cfg = await mailConfig(admin);
      const resposta = body.permetreResposta !== false;
      const ALUMNE = "{{{contact.first_name|el vostre fill o filla}}}";
      const txt = message.replace(/\{alumne\}/g, ALUMNE);
      const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#23303a;max-width:560px">${esc(txt).replace(/\n/g, "<br>").replace(/\{\{\{contact\.first_name\|el vostre fill o filla\}\}\}/g, ALUMNE)}<p style="color:#5a6670;margin-top:18px">Piscina Municipal de Carcaixent</p>${resposta ? "" : `<p style="color:#9aa5ad;font-size:12px">Este correu no admet respostes. Per a qualsevol dubte, adreceu-vos a la recepció de la piscina.</p>`}<p style="color:#9aa5ad;font-size:12px;margin-top:24px">Si no voleu rebre més avisos generals de la piscina, <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#9aa5ad">doneu-vos de baixa ací</a>. Els diplomes i els avisos personals us continuaran arribant.</p></div>`;
      const p = {
        segment_id: seg, from: MAIL_FROM, subject: subject.replace(/\{alumne\}/g, "el vostre fill o filla"), html,
        text: `${txt}\n\nPiscina Municipal de Carcaixent${resposta ? "" : "\n\nEste correu no admet respostes. Per a qualsevol dubte, adreceu-vos a la recepció de la piscina."}\n\nPer a no rebre més avisos generals: {{{RESEND_UNSUBSCRIBE_URL}}}`,
        name: `AquaCurs · ${subject}`.slice(0, 100), send: true,
      };
      if (resposta && cfg.replyTo) p.reply_to = cfg.replyTo;
      const r = await rs(KEY, "POST", "/broadcasts", p);
      if (!r.ok) return res.status(502).json({ error: errMsg(r) });
      const nFam = Number.isInteger(body.nFamilies) ? body.nFamilies : null;
      const eid = await registraEnviament(admin, { tipus: "avis_general", assumpte: subject, missatge: message, per: caller.nom, n: nFam || (Array.isArray(body.alumnes) ? new Set(body.alumnes.map((x) => String(x.to || "").toLowerCase())).size : 0), resposta });
      // Registre: una fila per alumne (per a veure «Avisat el …»). No compta per al límit diari.
      const alumnes = (Array.isArray(body.alumnes) ? body.alumnes : []).slice(0, 2000)
        .map((a) => ({ tipus: "avis_general", student_id: Number.isInteger(a.studentId) ? a.studentId : null, destinatari: clip(a.to, 254), assumpte: subject, per: caller.nom, enviament_id: eid }))
        .filter((a) => a.destinatari);
      for (let i = 0; i < alumnes.length; i += 500) await logSent(admin, alumnes.slice(i, i + 500));
      return res.status(200).json({ ok: true, id: r.data.id });
    }

    return res.status(400).json({ error: "Acció desconeguda." });
  } catch (e) {
    // Guarda l'últim error per a poder-lo revisar després
    try { await admin.from("configuracio").upsert({ clau: "error_avis_general", valor: { at: new Date().toISOString(), accio: body.action || null, error: String(e.message || e).slice(0, 500) }, updated_at: new Date().toISOString() }); } catch {}
    return res.status(502).json({ error: e.message || "Error amb Resend." });
  }
}
