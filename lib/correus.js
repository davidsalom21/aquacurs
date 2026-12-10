/* Ajudes comunes per als correus: límit diari (pla gratuït de Resend), adreça de resposta i registre. */
export const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

/** Configuració de correu: límit diari i adreça on arriben les respostes de les famílies. */
export async function mailConfig(admin) {
  const { data } = await admin.from("configuracio").select("clau, valor").in("clau", ["limit_correus_dia", "email_resposta"]);
  const get = (k) => (data || []).find((r) => r.clau === k)?.valor;
  const limit = Number(get("limit_correus_dia")) || 100;
  const replyTo = typeof get("email_resposta") === "string" && EMAIL_RE.test(get("email_resposta")) ? get("email_resposta") : (process.env.MAIL_REPLY_TO || "");
  return { limit, replyTo };
}

/** Correus enviats hui (el comptador de Resend es reinicia a les 00:00 UTC). */
export async function sentToday(admin) {
  const d = new Date(); d.setUTCHours(0, 0, 0, 0);
  const { count } = await admin.from("correus_enviats").select("id", { count: "exact", head: true }).neq("tipus", "avis_general").gte("at", d.toISOString());
  return count || 0;
}

export async function logSent(admin, rows) {
  if (rows.length) await admin.from("correus_enviats").insert(rows);
}
