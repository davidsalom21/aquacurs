/* Entrar amb Face ID / empremta (només en mòbils). La cara no ix mai del mòbil. */
import { startRegistration, startAuthentication } from "@simplewebauthn/browser";
import { supabase, getAccessToken } from "./db.js";

const ua = () => (typeof navigator !== "undefined" ? navigator.userAgent : "");
export const esIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
export const esMobil = () => esIOS() || /Android/i.test(ua());
export const nomBio = () => (esIOS() ? "Face ID" : "l'empremta");

/** Només en mòbil i si el mòbil té Face ID / empremta configurat */
export async function potFaceId() {
  try {
    if (!esMobil() || !window.PublicKeyCredential || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch { return false; }
}

const K = (login) => "aquacurs:fid:" + String(login || "").toLowerCase();
const KNO = (login) => "aquacurs:fid-no:" + String(login || "").toLowerCase();
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} };
export const credDe = (login) => get(K(login));
export const noPreguntar = (login) => get(KNO(login)) === "1";
export const marcaNoPreguntar = (login, v = true) => set(KNO(login), v ? "1" : null);

async function api(body, token) {
  let res;
  try {
    res = await fetch("/api/passkey", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  } catch { throw new Error("Sense connexió amb el servidor."); }
  let d = {}; try { d = await res.json(); } catch {}
  if (!res.ok) { const e = new Error(d.error || `Error del servidor (${res.status})`); e.cap = !!d.cap; throw e; }
  return d;
}
const cancelat = (e) => e && (e.name === "NotAllowedError" || e.name === "AbortError");

/* ---------- Activar (cal tindre sessió) ---------- */
export async function preparaActivar() {
  const token = await getAccessToken();
  const d = await api({ action: "reg-options" }, token);
  return { ...d, token };
}
export async function activar(login, prep) {
  let resp;
  try { resp = await startRegistration({ optionsJSON: prep.options }); }
  catch (e) { if (e && e.name === "InvalidStateError") { /* ja estava activat en este mòbil */ } throw cancelat(e) ? new Error("S'ha cancel·lat.") : e; }
  const d = await api({ action: "reg-verify", repteId: prep.repteId, response: resp, dispositiu: esIOS() ? "iPhone/iPad" : "Android" }, prep.token);
  set(K(login), d.credId); marcaNoPreguntar(login, false);
  return true;
}
export async function desactivar(login) {
  const id = credDe(login);
  set(K(login), null);
  if (id) { try { await supabase.from("passkeys").delete().eq("id", id); } catch {} }
}

/* ---------- Entrar ---------- */
export async function preparaEntrar(login) {
  return api({ action: "login-options", login, credId: credDe(login) });
}
export async function entrar(login, prep) {
  let resp;
  try { resp = await startAuthentication({ optionsJSON: prep.options }); }
  catch (e) { throw cancelat(e) ? new Error("S'ha cancel·lat. Pots tornar-ho a provar o escriure el codi.") : e; }
  let d;
  try { d = await api({ action: "login-verify", repteId: prep.repteId, response: resp }); }
  catch (e) { if (e.cap) set(K(login), null); throw e; }
  let { data, error } = await supabase.auth.verifyOtp({ token_hash: d.tokenHash, type: "magiclink" });
  if (error || !data?.session) ({ data, error } = await supabase.auth.verifyOtp({ token_hash: d.tokenHash, type: "email" }));
  if (error || !data?.session) throw new Error("No s'ha pogut obrir la sessió. Entra amb el codi.");
  return data.session;
}
export function oblida(login) { set(K(login), null); }
