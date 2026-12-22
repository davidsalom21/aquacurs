/* ============================================================
   Connexió amb Supabase: sessió, càrrega de dades i sincronització.
   L'app continua treballant amb la mateixa forma de dades que abans
   (students[], evals{ "25-26:id": {...} }); este mòdul compara cada
   canvi amb l'estat anterior i el desa a la base de dades.
   ============================================================ */
import { createClient } from "@supabase/supabase-js";

export const SEASON = "26-27";
// Trimestre actiu (1, 2 o 3): el tria coordinació i es llig en carregar les dades
export let TRIMESTRE = 1;
// Notes del trimestre anterior de cada alumne (només lectura): { sid: { trimestre, scores, ... } }
export const PREV_EVALS = {};

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabaseConfigured = Boolean(URL && KEY);
export const supabase = supabaseConfigured
  ? createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "aquacurs-auth" } })
  : null;

/* ---------------- Sessió ---------------- */
export async function fetchLoginList() {
  const { data, error } = await supabase.rpc("login_list");
  if (error) throw new Error("No s'ha pogut carregar la llista d'usuaris. Comprova la connexió.");
  return data || [];
}
export async function signIn(login, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: login, password });
  if (error) throw new Error(/invalid/i.test(error.message) ? "El codi no és correcte." : error.message);
  return data.session;
}
export async function signOut() { try { await supabase.auth.signOut(); } catch {} }
export async function changePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(/same/i.test(error.message) ? "El codi nou ha de ser diferent de l'actual." : error.message);
}
export async function fetchMyProfile(uid) {
  const { data, error } = await supabase.from("profiles").select("id, nom, rol, login, actiu").eq("id", uid).maybeSingle();
  if (error) throw new Error("No s'ha pogut carregar el teu perfil.");
  return data;
}
export async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || "";
}

/* ---------------- Conversió fila ⇄ app ---------------- */
export const rowToStudent = (r) => ({
  id: r.id, nom: r.nom, email: r.email || "", naixement: r.naixement || "", grupId: r.grup_id,
  dies: r.dies && r.dies.length ? r.dies : null,            // null = tots els dies del grup
  monitorNotes: r.monitor_notes || null,                    // qui li posa les notes (null = monitor del grup)
  observacions: r.observacions || "",
  ...(r.baixa ? { baixa: r.baixa } : {}),
});
const studentToRow = (s, withId = true) => ({
  ...(withId ? { id: s.id } : {}),
  nom: s.nom, email: s.email || "", naixement: s.naixement || null, grup_id: s.grupId ?? null, baixa: s.baixa || null,
  dies: s.dies && s.dies.length ? s.dies : null, monitor_notes: s.monitorNotes || null, observacions: s.observacions || "",
});
export const rowToGroup = (g) => ({
  id: g.id, nivell: g.nivell, dia: g.dia, hora: g.hora, monitor: g.monitor || "",
  codi: g.codi || "", monitors: (g.monitors && g.monitors.length ? g.monitors : (g.monitor ? [g.monitor] : [])),
  capacitat: g.capacitat ?? null, diesSetmana: g.dies_setmana || [], horaInici: g.hora_inici || "", horaFi: g.hora_fi || "",
  numsDia: g.numeros_dia || {},
});
const groupToRow = (g) => ({
  id: g.id, nivell: g.nivell, dia: g.dia || "", hora: g.hora || "",
  monitor: (g.monitors && g.monitors[0]) || g.monitor || null,
  monitors: g.monitors && g.monitors.length ? g.monitors : (g.monitor ? [g.monitor] : []),
  codi: g.codi || "", capacitat: g.capacitat ?? null, dies_setmana: g.diesSetmana || [],
  hora_inici: g.horaInici || "", hora_fi: g.horaFi || "",
});
export const evalKey = (sid) => `${SEASON}:${sid}`;
const rowToEval = (r) => {
  const e = { scores: r.scores || {}, monitor: r.monitor || "" };
  if (r.override) e.override = r.override;
  if (r.comment !== null && r.comment !== undefined) e.comment = r.comment;
  if (r.ready) { e.ready = true; e.readyAt = r.ready_at; }
  if (r.sent_at) { e.sentAt = r.sent_at; e.sentTo = r.sent_to || ""; }
  if (r.sense_notes) e.senseNotes = true;   // este trimestre no se li posen notes ni se li envia diploma
  return e;
};
const evalToRow = (sid, e) => ({
  season: SEASON, trimestre: TRIMESTRE, student_id: sid,
  scores: e.scores || {}, override: e.override || null,
  comment: "comment" in e ? (e.comment ?? "") : null,
  ready: !!e.ready, ready_at: e.ready ? (e.readyAt || new Date().toISOString()) : null,
  sent_at: e.sentAt || null, sent_to: e.sentTo || null, monitor: e.monitor || null,
});

async function selectAll(table, columns, build) {
  const out = []; const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(columns).range(from, from + PAGE - 1);
    if (build) q = build(q);
    const { data, error } = await q;
    if (error) throw new Error(`No s'han pogut carregar les dades (${table}).`);
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

/* Correus de famílies que reboten (adreça que no existeix…). Es comparen per adreça. */
export const REBOTATS = new Map();
export const correuRebotat = (email) => REBOTATS.get((email || "").trim().toLowerCase()) || null;

/** Carrega grups, alumnes, avaluacions i (per a coordinació) la llista de perfils. */
export async function fetchAll(rol) {
  const isCoord = rol === "coord_nat" || rol === "coord_gen" || rol === "control";
  const isRecepcio = rol === "recepcio";
  TRIMESTRE = await fetchTrimestreActiu();
  const [groups, students, evals, profiles, extras, rebots] = await Promise.all([
    selectAll("groups", "id, nivell, dia, hora, monitor, codi, monitors, capacitat, dies_setmana, hora_inici, hora_fi, numeros_dia", (q) => q.order("id")),
    selectAll("students", "id, nom, email, naixement, grup_id, baixa, dies, monitor_notes, observacions", (q) => q.order("id")),
    isRecepcio ? Promise.resolve([]) : selectAll("evaluations", "student_id, trimestre, scores, override, comment, ready, ready_at, sent_at, sent_to, monitor, sense_notes", (q) => q.eq("season", SEASON)),
    isCoord ? selectAll("profiles", "id, nom, rol, login, actiu", (q) => q.order("nom")) : Promise.resolve([]),
    selectAll("inscripcions_extra", "student_id, grup_id, dies"),
    isCoord || isRecepcio ? selectAll("correus_rebotats", "email, motiu, detectat").catch(() => []) : Promise.resolve([]),
  ]);
  REBOTATS.clear();
  rebots.forEach((r) => REBOTATS.set(r.email.toLowerCase(), r));
  const ev = {};
  for (const k of Object.keys(PREV_EVALS)) delete PREV_EVALS[k];
  evals.forEach((r) => {
    const t = r.trimestre || 1;
    if (t === TRIMESTRE) ev[evalKey(r.student_id)] = rowToEval(r);
    else if (t < TRIMESTRE) {
      const cur = PREV_EVALS[r.student_id];
      const e = rowToEval(r);
      if (Object.keys(e.scores).length && (!cur || cur.trimestre < t)) PREV_EVALS[r.student_id] = { ...e, trimestre: t };
    }
  });
  // Trimestre nou: les notes de l'anterior apareixen ja posades (sense guardar fins que el monitor les revisa)
  for (const [sid, p] of Object.entries(PREV_EVALS)) {
    const k = evalKey(+sid);
    if (!ev[k]) ev[k] = { scores: { ...p.scores }, monitor: p.monitor || "", copiat: p.trimestre };
  }
  return {
    groups: groups.map(rowToGroup),
    students: students.map(rowToStudent),
    evals: ev,
    profiles,
    extras: extras.map((e) => ({ studentId: e.student_id, grupId: e.grup_id, dies: e.dies && e.dies.length ? e.dies : null })),
  };
}

/* ---------------- Inscripcions extra (alumne a dos grups) ---------------- */
export async function saveExtra(e) {
  const { error } = await supabase.from("inscripcions_extra").upsert({ student_id: e.studentId, grup_id: e.grupId, dies: e.dies && e.dies.length ? e.dies : null });
  if (error) throw new Error("No s'ha pogut guardar el segon grup: " + error.message);
}
export async function deleteExtra(studentId, grupId) {
  const { error } = await supabase.from("inscripcions_extra").delete().eq("student_id", studentId).eq("grup_id", grupId);
  if (error) throw new Error("No s'ha pogut llevar el segon grup: " + error.message);
}

/* ---------------- Llista d'espera ---------------- */
export async function fetchEspera() {
  const { data, error } = await supabase.from("llista_espera").select("*").order("created_at");
  if (error) throw new Error("No s'ha pogut carregar la llista d'espera.");
  return data || [];
}
export async function addEspera(row) {
  const { data, error } = await supabase.from("llista_espera").insert(row).select("*").single();
  if (error) throw new Error("No s'ha pogut afegir a la llista d'espera: " + error.message);
  return data;
}
export async function deleteEspera(id) {
  const { error } = await supabase.from("llista_espera").delete().eq("id", id);
  if (error) throw new Error("No s'ha pogut llevar de la llista d'espera: " + error.message);
}

/* ---------------- Assistència ---------------- */
export async function fetchLlistaGrup(gid) {
  const { data, error } = await supabase.rpc("llista_grup", { gid });
  if (error) throw new Error("No s'ha pogut carregar la llista del grup.");
  return (data || []).map((r) => ({ id: r.student_id, nom: r.nom, dies: r.dies && r.dies.length ? r.dies : null, extra: r.extra, baixa: r.baixa }));
}
/** Sessions validades (data + grup) entre dues dates (YYYY-MM-DD). */
export async function fetchSessions(from, to) {
  const { data, error } = await supabase.from("assistencia_sessions").select("data, grup_id, validat_per, validat_at, corregit_per, corregit_at").gte("data", from).lte("data", to);
  if (error) throw new Error("No s'ha pogut carregar l'assistència.");
  return data || [];
}
export async function fetchAssistencia(gid, dia) {
  const { data, error } = await supabase.from("assistencia").select("student_id, present").eq("grup_id", gid).eq("data", dia);
  if (error) throw new Error("No s'ha pogut carregar l'assistència.");
  return data || [];
}
export async function fetchAssistenciaRang(from, to) {
  const out = []; const PAGE = 1000;
  for (let i = 0; ; i += PAGE) {
    const { data, error } = await supabase.from("assistencia").select("data, grup_id, student_id, present").gte("data", from).lte("data", to).range(i, i + PAGE - 1);
    if (error) throw new Error("No s'ha pogut carregar l'assistència.");
    out.push(...data); if (data.length < PAGE) break;
  }
  return out;
}
export async function validarAssistencia(gid, dia, presents, absents) {
  const { error } = await supabase.rpc("validar_assistencia", { gid, dia, presents, absents });
  if (error) throw new Error(error.message || "No s'ha pogut validar l'assistència.");
}

/* ---------------- Grups (coordinació) ---------------- */
export async function saveGroup(g) {
  const { error } = await supabase.from("groups").upsert(groupToRow(g));
  if (error) throw new Error("No s'ha pogut guardar el grup: " + error.message);
}
export async function saveGroups(list) {
  for (let i = 0; i < list.length; i += 500) {
    const chunk = list.slice(i, i + 500).map(groupToRow);
    const { error } = await supabase.from("groups").upsert(chunk);
    if (error) throw new Error("No s'han pogut guardar els grups: " + error.message);
  }
}

/* ---------------- Sincronització automàtica ---------------- */
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const studentFields = (s) => [s.nom, s.email || "", s.naixement || "", s.grupId ?? null, s.baixa || null, s.dies || null, s.monitorNotes || null, s.observacions || ""];

// canManage = coordinació o recepció (poden modificar alumnes). Els monitors només envien
// avisos de baixa i el monitor de notes (amb funcions del servidor).
export function createSync({ canManage: isCoord, onStatus, onStudentIdAssigned }) {
  const pendingStudentUpserts = new Map(); // id -> student
  const pendingStudentDeletes = new Set();
  const pendingBaixa = new Map();          // id -> baixa|null (monitors)
  const pendingEvals = new Map();          // sid -> eval
  const pendingNotesMon = new Map();       // id -> nom|null (monitors)
  const pendingInserts = [];               // alumnes nous (id temporal negatiu)
  let timer = null, busy = false, failures = 0, lastError = "";

  const pendingCount = () => pendingStudentUpserts.size + pendingStudentDeletes.size + pendingBaixa.size + pendingNotesMon.size + pendingEvals.size + pendingInserts.length;
  const report = (state) => onStatus && onStatus({ state, pending: pendingCount(), error: lastError });
  const schedule = (ms = 500) => { clearTimeout(timer); timer = setTimeout(flush, ms); report("pending"); };

  async function flush() {
    if (busy) { schedule(300); return; }
    if (!pendingCount()) { report("saved"); return; }
    busy = true; report("saving");
    try {
      // 1) alumnes nous creats a mà
      while (pendingInserts.length) {
        const s = pendingInserts[0];
        const { data, error } = await supabase.from("students").insert(studentToRow(s, false)).select("id").single();
        if (error) throw error;
        pendingInserts.shift();
        const ev = pendingEvals.get(s.id); pendingEvals.delete(s.id);
        onStudentIdAssigned && onStudentIdAssigned(s.id, data.id);
        if (ev) pendingEvals.set(data.id, ev);
      }
      // 2) esborrats
      if (pendingStudentDeletes.size) {
        const ids = [...pendingStudentDeletes];
        const { error } = await supabase.from("students").delete().in("id", ids);
        if (error) throw error;
        ids.forEach((id) => pendingStudentDeletes.delete(id));
      }
      // 3) alumnes modificats o importats
      if (pendingStudentUpserts.size) {
        const rows = [...pendingStudentUpserts.values()].map((s) => studentToRow(s));
        for (let i = 0; i < rows.length; i += 500) {
          const { error } = await supabase.from("students").upsert(rows.slice(i, i + 500));
          if (error) throw error;
        }
        rows.forEach((r) => pendingStudentUpserts.delete(r.id));
      }
      // 4) avisos de baixa (monitors)
      for (const [id, info] of [...pendingBaixa]) {
        const { error } = await supabase.rpc("set_baixa", { sid: id, info });
        if (error) throw error;
        pendingBaixa.delete(id);
      }
      // 4b) monitor de notes (monitors en grups amb dos monitors)
      for (const [id, nom] of [...pendingNotesMon]) {
        const { error } = await supabase.rpc("set_monitor_notes", { sid: id, monitor_nom: nom });
        if (error) throw error;
        pendingNotesMon.delete(id);
      }
      // 5) avaluacions
      if (pendingEvals.size) {
        const entries = [...pendingEvals].filter(([sid]) => sid > 0);
        const rows = entries.map(([sid, e]) => evalToRow(sid, e));
        for (let i = 0; i < rows.length; i += 500) {
          const { error } = await supabase.from("evaluations").upsert(rows.slice(i, i + 500), { onConflict: "season,trimestre,student_id" });
          if (error) throw error;
        }
        entries.forEach(([sid, e]) => { if (pendingEvals.get(sid) === e) pendingEvals.delete(sid); });
      }
      failures = 0; lastError = "";
      busy = false;
      if (pendingCount()) schedule(200); else report("saved");
    } catch (err) {
      busy = false; failures++;
      lastError = err?.message || "Error de connexió";
      const permanent = err && (err.code === "42501" || err.code === "23503" || err.code === "P0001" || /row-level security/i.test(err.message || ""));
      if (permanent || failures >= 5) {
        // No té sentit reintentar: es descarta i s'avisa
        pendingStudentUpserts.clear(); pendingStudentDeletes.clear(); pendingBaixa.clear(); pendingNotesMon.clear(); pendingEvals.clear(); pendingInserts.length = 0;
        failures = 0;
        report("error");
      } else {
        report("retrying");
        clearTimeout(timer); timer = setTimeout(flush, 3000 * failures);
      }
    }
  }

  return {
    pendingCount,
    flushNow: () => { clearTimeout(timer); return flush(); },
    studentsChanged(prev, next) {
      const P = new Map(prev.map((s) => [s.id, s])); const N = new Map(next.map((s) => [s.id, s]));
      for (const [id, s] of N) {
        const old = P.get(id);
        if (!old) {
          if (id < 0) pendingInserts.push(s);
          else if (isCoord) pendingStudentUpserts.set(id, s);
        } else if (!same(studentFields(old), studentFields(s))) {
          if (isCoord) pendingStudentUpserts.set(id, s);
          else {
            if (!same(old.baixa || null, s.baixa || null)) pendingBaixa.set(id, s.baixa || null);
            if ((old.monitorNotes || null) !== (s.monitorNotes || null)) pendingNotesMon.set(id, s.monitorNotes || null);
          }
        }
      }
      for (const id of P.keys()) if (!N.has(id) && id > 0 && isCoord) { pendingStudentDeletes.add(id); pendingStudentUpserts.delete(id); pendingEvals.delete(id); }
      if (pendingCount()) schedule(300);
    },
    evalsChanged(prev, next) {
      for (const k of Object.keys(next)) {
        if (prev[k] !== next[k] && !same(prev[k], next[k])) {
          const sid = +k.split(":")[1];
          if (Number.isFinite(sid)) pendingEvals.set(sid, next[k]);
        }
      }
      if (pendingCount()) schedule(600);
    },
  };
}

/* ---------------- Gestió d'usuaris (via funció de servidor) ---------------- */
export async function adminUsers(action, payload) {
  const token = await getAccessToken();
  let res;
  try {
    res = await fetch("/api/admin-users", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch { throw new Error("Sense connexió amb el servidor."); }
  let data = {}; try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || `Error del servidor (${res.status})`);
  return data;
}

/* ---------------- Metodologia (contingut privat a Supabase) ---------------- */
let metoCache = null;
export async function fetchMetodologia() {
  if (metoCache) return metoCache;
  const { data, error } = await supabase.from("metodologia").select("contingut").eq("clau", "contingut").maybeSingle();
  if (error) throw new Error("No s'ha pogut carregar la metodologia.");
  if (!data) throw new Error("Encara no s'ha carregat el contingut de metodologia a la base de dades.");
  metoCache = data.contingut;
  return metoCache;
}

/* ---------------- Missatges interns ---------------- */
export async function fetchUsuaris() {
  const { data, error } = await supabase.rpc("llista_usuaris");
  if (error) throw new Error("No s'ha pogut carregar la llista de persones.");
  return data || [];
}
export async function fetchMissatges() {
  const { data, error } = await supabase.from("missatges")
    .select("id, de, de_nom, assumpte, text, resposta_a, created_at, esborrat_remitent_at, missatges_destinataris(user_id, nom, llegit_at, esborrat_at)")
    .order("created_at", { ascending: false }).limit(400);
  if (error) throw new Error("No s'han pogut carregar els missatges.");
  return (data || []).map((m) => ({ ...m, dest: m.missatges_destinataris || [] }));
}
export async function countNoLlegits(uid) {
  const { count, error } = await supabase.from("missatges_destinataris").select("missatge_id", { count: "exact", head: true }).eq("user_id", uid).is("llegit_at", null).is("esborrat_at", null);
  if (error) return 0;
  return count || 0;
}
export async function enviarMissatge(destinataris, assumpte, cos, resposta) {
  const { data, error } = await supabase.rpc("enviar_missatge", { destinataris, assumpte, cos, resposta: resposta || null });
  if (error) throw new Error(error.message || "No s'ha pogut enviar el missatge.");
  return data;
}
export async function esborrarMissatges(ids) {
  const { error } = await supabase.rpc("esborrar_missatges", { ids });
  if (error) throw new Error("No s'han pogut esborrar els missatges.");
}
export async function marcarLlegit(mid) {
  await supabase.rpc("marcar_llegit", { mid });
}

/* ---------------- Trimestre actiu ---------------- */
export async function fetchTrimestreActiu() {
  const { data, error } = await supabase.from("configuracio").select("valor").eq("clau", "trimestre_actiu").maybeSingle();
  if (error || !data) return 1;
  const t = +data.valor;
  return t === 2 || t === 3 ? t : 1;
}
export async function setTrimestreActiu(t) {
  const { error } = await supabase.from("configuracio").upsert({ clau: "trimestre_actiu", valor: t, updated_at: new Date().toISOString() });
  if (error) throw new Error("No s'ha pogut canviar el trimestre: " + error.message);
}

/* ---------------- Històric d'alumnes ---------------- */
export async function cercaHistoric(q) {
  const { data, error } = await supabase.rpc("cerca_historic", { q });
  if (error) throw new Error("No s'ha pogut fer la cerca.");
  return data || [];
}
export async function fetchHistoric(sid) {
  const { data, error } = await supabase.rpc("historic_alumne", { sid });
  if (error) throw new Error("No s'ha pogut carregar l'històric.");
  return data || { temporades: [], canvis: [], diplomes: [] };
}
export async function tancarTemporada(resultats, diplomes, esborrar) {
  const { data, error } = await supabase.rpc("tancar_temporada", { p_season: SEASON, resultats, diplomes, esborrar: !!esborrar });
  if (error) throw new Error("No s'ha pogut tancar la temporada: " + error.message);
  return data;
}

/** Envia a TeseraSport els nivells recomanats (substitueix l'enviament anterior) */
export async function publicarNivells(llista, per) {
  const { data, error } = await supabase.rpc("publicar_nivells", { p_season: SEASON, p_dades: llista, p_per: per || null });
  if (error) throw new Error("No s'han pogut enviar els nivells: " + error.message);
  return data;
}

/* ---------------- Correus i avisos a les famílies (coordinació) ---------------- */
export async function fetchCorreusAvui() {
  const { data, error } = await supabase.rpc("correus_avui");
  if (error || !data) return { enviats: 0, limit: 100 };
  return data;
}
export async function fetchFaltes(minim = 5) {
  const { data, error } = await supabase.rpc("faltes_seguides", { minim });
  if (error) throw new Error("No s'han pogut carregar les faltes.");
  return data || [];
}
/** Últim avís enviat a cada alumne: { sid: { at, assumpte } } */
export async function fetchUltimsAvisos() {
  const out = {}; const PAGE = 1000;
  for (let i = 0; ; i += PAGE) {
    const { data, error } = await supabase.from("correus_enviats").select("student_id, at, assumpte").in("tipus", ["avis", "avis_general"]).order("at", { ascending: false }).range(i, i + PAGE - 1);
    if (error) break;
    for (const r of data) if (r.student_id && !out[r.student_id]) out[r.student_id] = { at: r.at, assumpte: r.assumpte };
    if (data.length < PAGE) break;
  }
  return out;
}
export async function fetchConfig(claus) {
  const { data } = await supabase.from("configuracio").select("clau, valor").in("clau", claus);
  const o = {}; (data || []).forEach((r) => { o[r.clau] = r.valor; }); return o;
}
export async function saveConfig(clau, valor) {
  const { error } = await supabase.from("configuracio").upsert({ clau, valor, updated_at: new Date().toISOString() });
  if (error) throw new Error("No s'ha pogut guardar: " + error.message);
}
async function postApi(path, body) {
  const token = await getAccessToken();
  let res;
  try {
    res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  } catch { throw new Error("Sense connexió amb el servidor."); }
  let data = {}; try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || `Error del servidor (${res.status})`);
  return data;
}
/** Avís general per Broadcast: prepara la llista de Resend a poc a poc i després l'envia.
 *  families: [{ email, nom }] · alumnes: [{ studentId, to }] · onProgress(fets, total) */
export async function enviarAvisGeneral({ families, alumnes, subject, message, onProgress, permetreResposta = true }) {
  let total = null, baixes = 0; const skip = [];
  for (let i = 0; i < 80; i++) {
    let r, err;
    // Cada pas es reintenta fins a 3 vegades (la connexió o Resend poden fallar puntualment)
    for (let k = 0; k < 3; k++) {
      try { r = await postApi("/api/send-broadcast", { action: "sync", families, skip }); err = null; break; }
      catch (e) { err = e; if (/sessió|Només coordinació|1\.000/.test(e.message)) break; await new Promise((ok) => setTimeout(ok, 2000 * (k + 1))); }
    }
    if (err) throw err;
    if (total == null) total = r.queden;
    baixes = r.baixes || 0;
    for (const e of r.saltades || []) if (!skip.includes(e)) skip.push(e);
    if (onProgress) onProgress(total - r.queden, total);
    if (!r.queden) break;
  }
  if (onProgress) onProgress(total || 0, total || 0, true);
  await postApi("/api/send-broadcast", { action: "send", subject, message, alumnes, permetreResposta, nFamilies: families.length });
  return { baixes, saltades: skip };
}
export async function enviarAvis({ recipients, subject, message, permetreResposta = true }) {
  const token = await getAccessToken();
  let res;
  try {
    res = await fetch("/api/send-notice", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ recipients, subject, message, permetreResposta }) });
  } catch { const e = new Error("Sense connexió amb el servidor."); e.status = 0; throw e; }
  let data = {}; try { data = await res.json(); } catch {}
  if (!res.ok) { const e = new Error(data.error || `Error del servidor (${res.status})`); e.status = res.status; e.restants = data.restants; throw e; }
  return data;
}

/* ---------------- Registre d'enviaments (coordinació) ---------------- */
export async function fetchEnviaments(offset = 0, limit = 30) {
  const { data, error } = await supabase.from("enviaments").select("id, at, tipus, assumpte, missatge, per, n, resposta").order("at", { ascending: false }).range(offset, offset + limit - 1);
  if (error) throw new Error("No s'ha pogut carregar el registre.");
  return data || [];
}
export async function fetchDestinataris(enviamentId) {
  const { data, error } = await supabase.from("correus_enviats").select("student_id, destinatari, estat, resend_id").eq("enviament_id", enviamentId).order("id").limit(500);
  if (error) throw new Error("No s'han pogut carregar els destinataris.");
  return data || [];
}
export async function comprovarEntrega(enviamentId) {
  return postApi("/api/email-status", { enviamentId });
}
