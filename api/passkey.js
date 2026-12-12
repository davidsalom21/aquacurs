/* ============================================================
   Funció serverless de Vercel: entrar amb Face ID / empremta (WebAuthn).
   - reg-options / reg-verify: qui ja ha entrat amb el codi activa Face ID en este mòbil.
   - login-options / login-verify: entrar sense codi. Si la cara (o l'empremta) és correcta,
     el servidor crea un enllaç d'un sol ús i l'app el canvia per una sessió normal.
   La cara mai ix del mòbil: el servidor només guarda una clau pública.
   ============================================================ */
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { adminClient, getCaller } from "../lib/supa.js";

const CADUCA_MS = 5 * 60 * 1000;

function origenDe(req) {
  const origin = String(req.headers.origin || "");
  let u; try { u = new URL(origin); } catch { return null; }
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(":")[0];
  if (u.hostname !== host) return null;           // la petició ha de vindre de la mateixa web
  return { origin, rpID: u.hostname };
}
async function nouRepte(admin, repte, userId) {
  await admin.from("passkey_reptes").delete().lt("created_at", new Date(Date.now() - CADUCA_MS).toISOString());
  const { data, error } = await admin.from("passkey_reptes").insert({ repte, user_id: userId || null }).select("id").single();
  if (error) throw new Error("No s'ha pogut preparar.");
  return data.id;
}
async function agafaRepte(admin, id) {
  if (!id) return null;
  const { data } = await admin.from("passkey_reptes").delete().eq("id", id).select("repte, user_id, created_at").maybeSingle();
  if (!data || Date.now() - new Date(data.created_at).getTime() > CADUCA_MS) return null;
  return data;
}

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Mètode no permés." }); }
  const admin = adminClient();
  if (!admin) return res.status(500).json({ error: "El servidor no està configurat." });
  const o = origenDe(req);
  if (!o) return res.status(400).json({ error: "Origen no vàlid." });
  const b = req.body || {};
  try {
    /* ---------- Activar en este mòbil (cal haver entrat amb el codi) ---------- */
    if (b.action === "reg-options" || b.action === "reg-verify") {
      const caller = await getCaller(req, admin);
      if (!caller) return res.status(401).json({ error: "La sessió ha caducat. Torna a entrar." });
      if (b.action === "reg-options") {
        const { data: ja } = await admin.from("passkeys").select("id, transports").eq("user_id", caller.id);
        const opts = await generateRegistrationOptions({
          rpName: "AquaCurs", rpID: o.rpID, userName: caller.nom, userDisplayName: caller.nom,
          userID: new TextEncoder().encode(caller.id), attestationType: "none",
          excludeCredentials: (ja || []).map((k) => ({ id: k.id, transports: k.transports || undefined })),
          authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
        });
        const repteId = await nouRepte(admin, opts.challenge, caller.id);
        return res.status(200).json({ options: opts, repteId });
      }
      const r = await agafaRepte(admin, b.repteId);
      if (!r || r.user_id !== caller.id) return res.status(400).json({ error: "Ha passat massa temps. Torna-ho a provar." });
      const v = await verifyRegistrationResponse({ response: b.response, expectedChallenge: r.repte, expectedOrigin: o.origin, expectedRPID: o.rpID, requireUserVerification: true });
      if (!v.verified || !v.registrationInfo) return res.status(400).json({ error: "No s'ha pogut activar." });
      const c = v.registrationInfo.credential;
      const { error } = await admin.from("passkeys").upsert({
        id: c.id, user_id: caller.id, public_key: isoBase64URL.fromBuffer(c.publicKey), counter: c.counter || 0,
        transports: c.transports || null, dispositiu: String(b.dispositiu || "").slice(0, 80) || null,
      });
      if (error) return res.status(500).json({ error: "No s'ha pogut guardar." });
      return res.status(200).json({ ok: true, credId: c.id });
    }

    /* ---------- Entrar amb Face ID ---------- */
    if (b.action === "login-options") {
      const login = String(b.login || "").trim().toLowerCase();
      const { data: p } = await admin.from("profiles").select("id, actiu").eq("login", login).maybeSingle();
      const { data: keys } = p && p.actiu ? await admin.from("passkeys").select("id, transports").eq("user_id", p.id) : { data: [] };
      const ids = b.credId ? (keys || []).filter((k) => k.id === b.credId) : (keys || []);
      if (!ids.length) return res.status(404).json({ error: "Este mòbil ja no té l'entrada amb la cara activada. Entra amb el codi.", cap: true });
      const opts = await generateAuthenticationOptions({ rpID: o.rpID, userVerification: "required", allowCredentials: ids.map((k) => ({ id: k.id, transports: k.transports || undefined })) });
      const repteId = await nouRepte(admin, opts.challenge, p.id);
      return res.status(200).json({ options: opts, repteId });
    }
    if (b.action === "login-verify") {
      const r = await agafaRepte(admin, b.repteId);
      if (!r) return res.status(400).json({ error: "Ha passat massa temps. Torna-ho a provar." });
      const credId = b.response && b.response.id;
      const { data: k } = await admin.from("passkeys").select("*").eq("id", credId).maybeSingle();
      if (!k || k.user_id !== r.user_id) return res.status(400).json({ error: "Este mòbil ja no té l'entrada amb la cara activada. Entra amb el codi.", cap: true });
      const v = await verifyAuthenticationResponse({
        response: b.response, expectedChallenge: r.repte, expectedOrigin: o.origin, expectedRPID: o.rpID, requireUserVerification: true,
        credential: { id: k.id, publicKey: isoBase64URL.toBuffer(k.public_key), counter: Number(k.counter) || 0, transports: k.transports || undefined },
      });
      if (!v.verified) return res.status(401).json({ error: "No s'ha pogut comprovar." });
      await admin.from("passkeys").update({ counter: v.authenticationInfo.newCounter, last_used_at: new Date().toISOString() }).eq("id", k.id);
      const { data: p } = await admin.from("profiles").select("login, actiu").eq("id", k.user_id).maybeSingle();
      if (!p || !p.actiu) return res.status(403).json({ error: "Este compte està desactivat." });
      const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: p.login });
      if (error || !link?.properties?.hashed_token) return res.status(500).json({ error: "No s'ha pogut obrir la sessió." });
      return res.status(200).json({ tokenHash: link.properties.hashed_token });
    }
    return res.status(400).json({ error: "Acció desconeguda." });
  } catch (e) {
    return res.status(400).json({ error: e && e.message ? e.message : "Error." });
  }
}
