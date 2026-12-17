/* ============================================================
   Importar el llistat de DeporVision i comparar-lo amb AquaCurs.
   - El número d'alumne d'AquaCurs és el codi d'usuari de DeporVision (CODUSU).
   - El número de cada grup és el número d'activitat (CodG) del grup de dos dies;
     els que van un sol dia tenen el seu número a numsDia ({ dl: 6727, dx: 6728 }).
   L'Excel només dona una foto del moment: les baixes es detecten perquè l'alumne
   ja no hi apareix, i els canvis de grup perquè apareix en un altre grup.
   Este fitxer no toca res: només calcula les diferències.
   ============================================================ */

export const MANUAL_DES_DE = 900000; // alumnes donats d'alta a mà (encara sense codi de DeporVision)

const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const titol = (t) => String(t || "").toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

const ALIAS = {
  codusu: ["codusu", "codigo", "cod. usuari", "cod usuari", "codi usuari", "cod. usuario"],
  nom: ["nombre", "nom"],
  cog1: ["apellido1", "cognom1", "primer apellido"],
  cog2: ["apellido2", "cognom2", "segundo apellido"],
  naix: ["fecnac", "fecha nacimiento", "naixement", "data naixement", "nacimiento"],
  email: ["email", "e-mail", "correo", "correu", "mail"],
  codg: ["codg", "cod. grupo", "codi grup", "grupid"],
  identg: ["identg"],
  descg: ["descg", "descripcion", "descripció"],
  insc: ["fechainscripcion", "fecha inscripcion", "fecalta", "fecha alta"],
};

function dataIso(v) {
  if (v == null || v === "") return "";
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  if (typeof v === "number") { // número de sèrie d'Excel
    const d = new Date(Math.round((v - 25569) * 864e5));
    return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : "";
}

/** Llig totes les fulles del llibre i torna les files amb CODUSU i CodG. */
export function llegirLlibre(wb, XLSX) {
  const files = [];
  for (const nom of wb.SheetNames) {
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[nom], { header: 1, raw: true, defval: "" });
    const hi = aoa.findIndex((r) => r.some((c) => ALIAS.codusu.includes(norm(c))));
    if (hi < 0) continue;
    const cap = aoa[hi].map(norm);
    const col = Object.fromEntries(Object.entries(ALIAS).map(([k, al]) => [k, cap.findIndex((c) => al.includes(c))]));
    if (col.codg < 0) continue;
    for (const r of aoa.slice(hi + 1)) {
      const codusu = parseInt(r[col.codusu], 10);
      const codg = parseInt(r[col.codg], 10);
      if (!codusu || !codg) continue;
      const v = (k) => (col[k] >= 0 ? r[col[k]] : "");
      files.push({
        codusu, codg,
        nom: titol([v("nom"), v("cog1"), v("cog2")].map((x) => String(x || "").trim()).filter((x) => x && x !== ".").join(" ")),
        naixement: dataIso(v("naix")),
        email: String(v("email") || "").trim().toLowerCase(),
        identg: String(v("identg") || "").trim(),
        descg: String(v("descg") || "").trim(),
        inscripcio: dataIso(v("insc")),
        fulla: nom,
      });
    }
  }
  return files;
}

/** On va cada número d'activitat: { grupId, dies } o null si no se sap. */
export function mapaCodis(groups, manuals = {}) {
  const m = new Map();
  for (const g of groups) {
    if (g.id > 0) m.set(g.id, { grupId: g.id, dies: null });
    for (const [d, n] of Object.entries(g.numsDia || {})) m.set(+n, { grupId: g.id, dies: [d] });
  }
  for (const [n, v] of Object.entries(manuals)) if (v && v.grupId) m.set(+n, { grupId: v.grupId, dies: v.dies && v.dies.length ? v.dies : null });
  return m;
}

const clauLloc = (l) => `${l.grupId}|${(l.dies || []).join(",")}`;
const mateixLloc = (a, b) => clauLloc(a) === clauLloc(b);
const baixaConfirmada = (s) => !!(s.baixa && !s.baixa.dubte);

/**
 * Compara l'Excel amb AquaCurs.
 * students: alumnes d'AquaCurs; extras: segons grups [{ studentId, grupId, dies }]
 * ignorats: Set de claus que coordinació ha marcat per a no tornar a mostrar.
 */
export function comparar({ files, students, groups, extras, manuals, ignorats = new Set() }) {
  const codis = mapaCodis(groups, manuals);
  const desconeguts = new Map(); // codg -> { codg, descg, n }
  const perAlumne = new Map();   // codusu -> { info, llocs: [{grupId, dies, inscripcio}] }

  for (const f of files) {
    const lloc = codis.get(f.codg);
    if (!lloc) {
      const d = desconeguts.get(f.codg) || { codg: f.codg, descg: f.descg, n: 0 };
      d.n++; desconeguts.set(f.codg, d);
      continue;
    }
    const a = perAlumne.get(f.codusu) || { codusu: f.codusu, nom: f.nom, naixement: f.naixement, email: f.email, llocs: [] };
    if (!a.email && f.email) a.email = f.email;
    const prev = a.llocs.find((l) => l.grupId === lloc.grupId);
    if (prev) {
      // Dos files del mateix grup (p. ex. un dia i l'altre): si sumen tots els dies, va tots els dies
      const g = groups.find((x) => x.id === lloc.grupId);
      const dies = prev.dies && lloc.dies ? [...new Set([...prev.dies, ...lloc.dies])] : null;
      prev.dies = dies && g && (g.diesSetmana || []).every((d) => dies.includes(d)) ? null : dies;
      if (f.inscripcio > (prev.inscripcio || "")) prev.inscripcio = f.inscripcio;
    } else a.llocs.push({ ...lloc, inscripcio: f.inscripcio });
    perAlumne.set(f.codusu, a);
  }
  // Codis d'alumnes que només tenen activitats desconegudes: no es poden comparar
  const ambCodiDesconegut = new Set(files.filter((f) => !codis.get(f.codg)).map((f) => f.codusu));

  const byId = new Map(students.map((s) => [s.id, s]));
  const extrasDe = (sid) => extras.filter((e) => e.studentId === sid).map((e) => ({ grupId: e.grupId, dies: e.dies && e.dies.length ? e.dies : null }));
  const llocsAqua = (s) => [{ grupId: s.grupId, dies: s.dies && s.dies.length ? s.dies : null }, ...extrasDe(s.id)].filter((l) => l.grupId != null);

  const altes = [], baixes = [], canvis = [], vincular = [], correus = [], baixaDubte = [], avisReapareix = [];
  const manualsLliures = students.filter((s) => s.id >= MANUAL_DES_DE);

  for (const a of perAlumne.values()) {
    const s = byId.get(a.codusu);
    const ordenats = [...a.llocs].sort((x, y) => (y.inscripcio || "").localeCompare(x.inscripcio || ""));
    if (!s) {
      // Pot ser un alumne donat d'alta a mà que encara no tenia codi
      const m = manualsLliures.find((x) => norm(x.nom) === norm(a.nom) && (!x.naixement || !a.naixement || x.naixement === a.naixement));
      if (m) { vincular.push({ clau: `vinc:${m.id}:${a.codusu}`, alumne: a, manual: m }); continue; }
      altes.push({ clau: `alta:${a.codusu}:${ordenats.map(clauLloc).join(";")}`, alumne: a, llocs: ordenats });
      continue;
    }
    if (!s.email && a.email) correus.push({ clau: `correu:${s.id}:${a.email}`, alumne: s, email: a.email });
    if (s.baixa && s.baixa.dubte) baixaDubte.push({ clau: `dubte:${s.id}:${s.baixa.at || ""}`, alumne: s });
    if (baixaConfirmada(s)) avisReapareix.push({ clau: `reap:${s.id}:${s.baixa.at || ""}`, alumne: s });

    const ara = llocsAqua(s);
    const iguals = ara.length === ordenats.length && ara.every((l) => ordenats.some((o) => mateixLloc(o, l)));
    if (iguals) continue;
    // Proposta: si continua al seu grup principal, este es queda com a principal; si no, el més recent
    const principal = ordenats.find((o) => o.grupId === s.grupId) || ordenats[0];
    const resta = ordenats.filter((o) => o !== principal);
    const nouGrup = ordenats.find((o) => !ara.some((l) => l.grupId === o.grupId));
    const tipus = ordenats.length > 1 && ara.length < ordenats.length && ordenats.some((o) => ara.some((l) => l.grupId === o.grupId))
      ? "dos"        // a DeporVision està en dos grups i a AquaCurs només en un: canvi o va als dos?
      : ordenats.length === ara.length && ordenats.length === 1 && ordenats[0].grupId === s.grupId
        ? "dies"     // mateix grup, altres dies
        : "canvi";
    canvis.push({
      clau: `canvi:${s.id}:${ordenats.map(clauLloc).join(";")}`, tipus, alumne: s, ara, dv: ordenats,
      proposta: { principal, resta }, nouGrup: nouGrup || null,
    });
  }

  // Només es proposen baixes en grups que surten a l'Excel: si s'exporta només una part
  // (o un fitxer d'una altra temporada), no es dona de baixa ningú dels grups que no hi són.
  const grupsDelFitxer = new Set([...perAlumne.values()].flatMap((a) => a.llocs.map((l) => l.grupId)));
  const filesDesconegudes = [...desconeguts.values()].reduce((n, d) => n + d.n, 0);
  const sospitos = files.length > 0 && filesDesconegudes / files.length > 0.2;
  for (const s of students) {
    if (sospitos) break;
    if (perAlumne.has(s.id) || ambCodiDesconegut.has(s.id)) continue;
    if (!grupsDelFitxer.has(s.grupId)) continue;
    if (baixaConfirmada(s)) continue;          // ja està de baixa
    if (s.id >= MANUAL_DES_DE) continue;       // donat d'alta a mà: encara no pot estar a DeporVision
    baixes.push({ clau: `baixa:${s.id}`, alumne: s, llocs: llocsAqua(s) });
  }

  const fora = (x) => !ignorats.has(x.clau);
  return {
    total: files.length, alumnes: perAlumne.size, sospitos, filesDesconegudes,
    grupsSenseDades: groups.filter((g) => !grupsDelFitxer.has(g.id)).length,
    desconeguts: [...desconeguts.values()].sort((a, b) => b.n - a.n),
    altes: altes.filter(fora), baixes: baixes.filter(fora), canvis: canvis.filter(fora),
    vincular: vincular.filter(fora), correus: correus.filter(fora),
    baixaDubte: baixaDubte.filter(fora), avisReapareix: avisReapareix.filter(fora),
    ignoratsOcults: [altes, baixes, canvis, vincular, correus, baixaDubte, avisReapareix].flat().filter((x) => ignorats.has(x.clau)).length,
  };
}
