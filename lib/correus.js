/* Ajudes comunes per als correus: límit diari (pla gratuït de Resend), adreça de resposta i registre. */
export const EMAIL_RE = /^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+'-]+(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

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

/** Crea (o, si ja existeix el mateix «lot», reaprofita) l'enviament del registre i en suma «n». Retorna l'id. */
export async function registraEnviament(admin, { tipus, assumpte, missatge = null, per, n = 1, resposta = null, lot = null }) {
  try {
    if (lot) {
      const { data: ja } = await admin.from("enviaments").select("id, n").eq("lot", lot).maybeSingle();
      if (ja) { await admin.from("enviaments").update({ n: ja.n + n }).eq("id", ja.id); return ja.id; }
    }
    const { data, error } = await admin.from("enviaments").insert({ tipus, assumpte, missatge, per, n, resposta, lot }).select("id").single();
    if (error) return null;
    return data.id;
  } catch { return null; }
}
