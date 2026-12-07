/* ============================================================
   Observacions automàtiques del diploma
   Es construeixen a partir de les notes de cada ítem:
     · obertura segons el nivell global (mitjana)
     · punts forts concrets (ítems amb 4, o amb 3 si no n'hi ha cap de 4)
     · actitud / gaudi a l'aigua
     · què cal seguir treballant (ítems amb 1 o 2)
   Cada alumne té la seua pròpia combinació de frases (llavor = codi de l'alumne),
   de manera que dos xiquets amb notes semblants no reben el mateix text, però
   el text d'un xiquet no canvia cada vegada que s'obri. El botó «Un altre text»
   prova una altra combinació (variant).
   Les frases eviten el gènere gramatical (no sabem si és xic o xica).
   ============================================================ */

// v: frase verbal (punt fort) · n: nom (per a «seguir treballant …») · a: és d'actitud
const SKILLS = [
  [/actitud participativa/, { a: 1, v: ["participa amb moltes ganes en totes les activitats", "s'implica en tots els exercicis que proposem"], n: "la participació en les activitats" }],
  [/content i sense plorar/, { a: 1, v: ["ve a les classes amb alegria i sense plors", "arriba a la piscina amb ganes i de bon humor"], n: "l'adaptació a l'entrada a classe" }],
  [/actitud relaxada/, { a: 1, v: ["està a l'aigua amb tranquil·litat i confiança", "fa els exercicis amb calma i sense tensió"], n: "la relaxació dins de l'aigua" }],
  [/mínim estat de relaxació/, { a: 1, v: ["està a l'aigua amb tranquil·litat i confiança"], n: "la relaxació dins de l'aigua" }],
  [/mantenir l'atenció/, { a: 1, v: ["manté l'atenció durant tota la sessió", "escolta i segueix molt bé les explicacions"], n: "l'atenció durant les explicacions" }],
  [/gaudeix/, { a: 1, v: ["gaudeix moltíssim a l'aigua", "s'ho passa d'allò més bé a l'aigua"], n: "la confiança i el gaudi a l'aigua" }],
  [/companys/, { a: 1, v: ["es relaciona molt bé amb la resta del grup", "té una relació molt bona amb els companys"], n: "la relació amb els companys" }],
  [/pare\/mare/, { fam: 1 }],
  [/progressió durant el curs/, { prog: 1 }],
  [/flotar amb ajuda/, { v: ["flota amb seguretat amb l'ajuda del material"], n: "la flotació amb material" }],
  [/patades de forma autònoma/, { v: ["fa les patades de manera autònoma", "mou les cames amb força i autonomia"], n: "la patada" }],
  [/mobilitza els braços/, { v: ["mou bé els braços durant els exercicis"], n: "el moviment de braços" }],
  [/es submergeix/, { v: ["es submergeix amb total confiança", "posa el cap davall l'aigua sense cap por"], n: "les immersions" }],
  [/flotació dorsal/, { v: ["aguanta la flotació d'esquena", "sura d'esquena amb seguretat"], n: "la flotació d'esquena" }],
  [/hidrodinàmica ventral/, { v: ["manté una bona posició de panxa avall"], n: "la posició hidrodinàmica de panxa avall" }],
  [/hidrodinàmica dorsal/, { v: ["manté una bona posició d'esquena"], n: "la posició hidrodinàmica d'esquena" }],
  [/hidrodinàmica/, { v: ["manté una bona posició hidrodinàmica", "llisca amb el cos ben estirat"], n: "la posició hidrodinàmica" }],
  [/coordinació dels moviments braços-cames/, { v: ["coordina braços i cames", "combina bé el moviment de braços i cames"], n: "la coordinació de braços i cames" }],
  [/iniciació estils natatoris/, { v: ["ha començat a conéixer el crol, l'esquena i la braça"], n: "la iniciació als estils" }],
  [/respiració estàtica/, { v: ["controla molt bé la respiració", "bufa i aguanta l'aire sense problemes"], n: "el control de la respiració" }],
  [/respiració dinàmica bilateral/, { v: ["respira pels dos costats sense perdre el ritme"], n: "la respiració bilateral" }],
  [/respiració dinàmica/, { v: ["respira traient i clavant el cap mentre avança", "coordina la respiració amb el moviment"], n: "la respiració mentre nada" }],
  [/distàncies curtes sense material/, { v: ["nada distàncies curtes sense material", "és capaç de nadar trams curts sense material"], n: "la natació sense material" }],
  [/elementals de cames/, { v: ["fa bé els moviments bàsics de cames"], n: "els moviments bàsics de cames" }],
  [/elementals de braços/, { v: ["fa bé els moviments bàsics de braços"], n: "els moviments bàsics de braços" }],
  [/braços-cames en estil crol/, { v: ["coordina braços i cames nadant a crol"], n: "la coordinació del crol" }],
  [/braços-cames en estil esquena/, { v: ["coordina braços i cames nadant d'esquena"], n: "la coordinació de l'esquena" }],
  [/iniciació estil de braça/, { v: ["ha començat amb bon peu la braça"], n: "la iniciació a la braça" }],
  [/exercicis amb xurro/, { v: ["fa tot tipus d'exercicis amb el xurro"], n: "els exercicis amb xurro" }],
  [/batuda de cames/, { v: ["fa una bona batuda de cames", "té una batuda de cames molt eficaç"], n: "la batuda de cames" }],
  [/braçada correcta en totes les fases/, { v: ["fa una braçada correcta en totes les fases"], n: "les fases de la braçada" }],
  [/correcte moviment de braços/, { v: ["fa un bon moviment de braços"], n: "el moviment de braços" }],
  [/surten de l'aigua/, { v: ["trau bé els braços de l'aigua en la braçada"], n: "el recobrament dels braços fora de l'aigua" }],
  [/braç surt estirat/, { v: ["trau el braç ben estirat en cada braçada"], n: "l'eixida del braç estirat" }],
  [/sense enfonsar el cap/, { v: ["nada sense enfonsar el cap"], n: "la posició del cap" }],
  [/coordina els moviments de cames i braços/, { v: ["coordina molt bé cames i braços"], n: "la coordinació de cames i braços" }],
  [/25m/, { v: ["nada 25 metres sense parar"], n: "la resistència per a nadar 25 metres seguits" }],
  [/50m/, { v: ["nada 50 metres sense parar"], n: "la resistència per a nadar 50 metres seguits" }],
  [/viratge/, { v: ["fa el viratge correctament"], n: "el viratge" }],
  [/rolido/, { v: ["fa bé el rolido del cos"], n: "el rolido del cos" }],
  [/patada de braça/, { v: ["es propulsa bé amb la patada de braça"], n: "la patada de braça" }],
  [/patada de papallona/, { v: ["es propulsa bé amb la patada de papallona"], n: "la patada de papallona" }],
  [/respiració correctament/, { v: ["respira correctament"], n: "la respiració" }],
  [/ondulatori/, { v: ["fa un bon moviment ondulatori"], n: "el moviment ondulatori" }],
];
const SECCIO = { Crol: "en crol", Esquena: "en esquena", Braça: "en braça", Papallona: "en papallona" };

function skillOf(desc) {
  const d = desc.toLowerCase();
  for (const [re, s] of SKILLS) if (re.test(d)) return s;
  return null;
}

// Generador pseudoaleatori estable (mateixa llavor → mateix text)
function rng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
function shuffle(r, arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function llista(a) { return a.length > 1 ? a.slice(0, -1).join(", ") + " i " + a[a.length - 1] : (a[0] || ""); }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// «de» + nom: d'Iker, de Bruno
const deNom = (n) => (/^[aeiouàèéíòóúh]/i.test(n) ? "d'" : "de ") + n;

const OBERTURA = {
  A: [
    "{N} ha fet un trimestre excel·lent.",
    "Quin trimestre més bo ha fet {N}!",
    "{N} ha tingut una evolució magnífica aquest trimestre.",
    "El treball {deN} aquest trimestre ha sigut molt bo.",
    "{N} ha superat amb nota els objectius d'aquest trimestre.",
  ],
  B: [
    "{N} ha fet un bon trimestre i ha anat consolidant els objectius del nivell.",
    "{N} ha treballat amb constància i s'hi nota.",
    "Bon trimestre {deN}, amb una evolució molt positiva.",
    "{N} ha avançat de manera constant al llarg del trimestre.",
    "Aquest trimestre {N} ha fet passos ferms en el seu aprenentatge.",
  ],
  C: [
    "{N} ha anat avançant a poc a poc aquest trimestre.",
    "{N} està en ple procés d'aprenentatge i cada sessió fa un pas més.",
    "Aquest trimestre {N} ha anat agafant confiança i fent progressos.",
    "{N} va avançant al seu ritme i ja s'hi veuen els primers resultats.",
  ],
  D: [
    "{N} està en els inicis del nivell i té molt de camí per davant.",
    "Aquest trimestre {N} ha començat a familiaritzar-se amb els objectius del nivell.",
    "{N} està fent els primers passos en aquest nivell, al seu ritme.",
  ],
};
const FORTS = [
  "Destaca especialment perquè {L}.",
  "Ens ha agradat molt veure com {L}.",
  "Ha demostrat que {L}.",
  "Sobretot, {L}.",
];
const FORTS_3 = [
  "Ja {L}.",
  "Ha millorat i ara {L}.",
  "A hores d'ara {L}.",
];
const ACTITUD = [
  "A més, {L}.",
  "També cal dir que {L}.",
  "I, a més, {L}.",
];
const MILLORA = [
  "De cara al pròxim trimestre, seguirem treballant {L}.",
  "El pròxim repte serà millorar {L}.",
  "Ara convé continuar practicant {L}.",
  "Encara hem de seguir reforçant {L}.",
  "Pròximament posarem l'atenció en {L}.",
];
const AFINAR = [
  "Ara toca afinar {L}.",
  "Encara pot polir {L}.",
];
const TANCA_A = [
  "Té una base molt bona per a seguir avançant.",
  "Pot afrontar nous reptes amb molta confiança.",
  "Seguim així!",
  "Estem molt contents de la seua evolució.",
];
const TANCA = [
  "Amb una mica més de pràctica, ho aconseguirà.",
  "Anem pel bon camí!",
  "Seguim treballant junts!",
];
const TANCA_D = [
  "Amb paciència i constància, anirà avançant.",
  "Cada sessió suma, i ho anirem aconseguint pas a pas.",
  "L'acompanyarem en cada pas.",
  "Confiem que, amb pràctica, els resultats arribaran.",
];
const FAMILIA = [
  "L'acompanyament de la família a l'aigua ha ajudat molt.",
  "La complicitat amb la família dins de l'aigua ha sigut clau.",
];
const PROG_BONA = [
  "La seua progressió ha sigut molt notable.",
  "Ha millorat moltíssim des del principi.",
];

const MILLORES = [
  "Respecte al trimestre anterior, ha millorat {L}.",
  "Des del trimestre passat ha fet un bon salt en {L}.",
  "Ha millorat clarament {L} respecte al trimestre anterior.",
];
const MAX = 360; // caràcters: el diploma admet unes 5 línies

/**
 * @param level  nivell del grup
 * @param scores { itemId: 1..4 }
 * @param items  ítems del nivell (amb .s per a seccions)
 * @param opts   { nom, seed, variant }
 */
export function generarObservacions(level, scores, items, opts = {}) {
  const ev = [];
  let seccio = null;
  for (const it of items) {
    if (it.s) { seccio = it.s; continue; }
    if (!it.id || scores[it.id] == null) continue;
    const sk = skillOf(it.d);
    if (!sk) continue;
    ev.push({ it, sk, n: scores[it.id], sec: SECCIO[seccio] || "" });
  }
  const totes = items.filter((x) => x.id && scores[x.id] != null);
  if (totes.length === 0) return "";
  const avg = totes.reduce((a, x) => a + scores[x.id], 0) / totes.length;
  const band = avg >= 3.5 ? "A" : avg >= 2.8 ? "B" : avg >= 2 ? "C" : "D";
  const r = rng(`${opts.seed ?? ""}|${level}|${opts.variant || 0}`);
  const N = (opts.nom || "").trim() || "L'alumne";
  const nomOk = !!(opts.nom || "").trim();

  // No afegim «en braça» si la frase ja parla de la braça
  const teEstil = (txt, sec) => { const w = sec.replace(/^en /, ""); return new RegExp(`(^|[\\s'])${w}($|[\\s,.])`, "i").test(txt); };
  const ambSec = (txt, sec) => (sec && !teEstil(txt, sec) ? `${txt} ${sec}` : txt);
  const vf = (e) => ambSec(pick(r, e.sk.v), e.sec);
  const nf = (e) => ambSec(e.sk.n, e.sec);
  // Ajunta «la batuda de cames en crol» + «… en esquena» → «la batuda de cames en crol i en esquena»
  const nfLlista = (es) => {
    const g = [];
    for (const e of es) {
      const o = g.find((x) => x.n === e.sk.n);
      if (o && e.sec && !teEstil(e.sk.n, e.sec)) o.secs.push(e.sec); else g.push({ n: e.sk.n, secs: e.sec && !teEstil(e.sk.n, e.sec) ? [e.sec] : [] });
    }
    return g.map((x) => (x.secs.length ? `${x.n} ${llista(x.secs)}` : x.n));
  };
  const uniq = (arr, key) => { const s = new Set(); return arr.filter((x) => { const k = key(x); if (s.has(k)) return false; s.add(k); return true; }); };

  const tec = ev.filter((e) => e.sk.v && !e.sk.a);
  const act = ev.filter((e) => e.sk.a);
  const fam = ev.find((e) => e.sk.fam);
  const prog = ev.find((e) => e.sk.prog);

  // Punts forts: primer els 4; si no n'hi ha, els 3
  const forts4 = uniq(shuffle(r, tec.filter((e) => e.n >= 4)), (e) => e.sk.n + e.sec);
  const forts3 = uniq(shuffle(r, tec.filter((e) => e.n === 3)), (e) => e.sk.n + e.sec);
  // A millorar: els més baixos primer (els bloquejants abans)
  const febles = uniq(shuffle(r, [...tec, ...act].filter((e) => e.n <= 2)).sort((a, b) => a.n - b.n || (b.it.b ? 1 : 0) - (a.it.b ? 1 : 0)), (e) => e.sk.n + e.sec);
  const actBona = uniq(shuffle(r, act.filter((e) => e.n >= 3 && e.sk.v)), (e) => e.sk.n);

  const frases = [];
  let ob = pick(r, OBERTURA[band]).replace("{N}", N).replace("{deN}", deNom(N));
  if (!nomOk) ob = ob.replace("El treball de L'alumne", "El seu treball").replace("Bon trimestre de L'alumne", "Bon trimestre");
  frases.push({ t: cap(ob), p: 0 });

  // Comparació amb el trimestre anterior (2n i 3r trimestre)
  const millors = opts.prev ? uniq(shuffle(r, [...tec, ...act].filter((e) => e.sk.n && opts.prev[e.it.id] != null && e.n > opts.prev[e.it.id])), (e) => e.sk.n + e.sec) : [];
  if (millors.length) frases.push({ t: pick(r, MILLORES).replace("{L}", llista(nfLlista(millors.slice(0, 3)).slice(0, 2))), p: 1 });
  const pForts = millors.length ? 2 : 1;

  if (forts4.length) {
    frases.push({ t: pick(r, FORTS).replace("{L}", llista(forts4.slice(0, 2).map(vf))), p: pForts });
  } else if (forts3.length && band !== "D") {
    frases.push({ t: pick(r, FORTS_3).replace("{L}", llista(forts3.slice(0, 2).map(vf))), p: 2 });
  } else if (forts3.length) {
    frases.push({ t: "Ja " + vf(forts3[0]) + ".", p: 2 });
  }

  if (actBona.length && !(band === "A" && forts4.length >= 2 && r() < 0.4)) {
    frases.push({ t: pick(r, ACTITUD).replace("{L}", llista(actBona.slice(0, band === "D" ? 2 : 1).map(vf))), p: 3 });
  }
  if (fam && fam.n >= 3) frases.push({ t: pick(r, FAMILIA), p: 4 });
  if (prog && prog.n >= 4 && band !== "A") frases.push({ t: pick(r, PROG_BONA), p: 4 });

  if (febles.length) {
    // fins a 3 ítems, però com a molt 2 coses diferents després d'ajuntar estils
    frases.push({ t: pick(r, MILLORA).replace("{L}", llista(nfLlista(febles.slice(0, 3)).slice(0, 2))), p: 1 });
    if (band === "D" || band === "C") frases.push({ t: pick(r, TANCA_D), p: 5 });
  } else if (band === "A") {
    frases.push({ t: pick(r, TANCA_A), p: 5 });
  } else if (forts3.length) {
    const afi = forts3.filter((e) => !forts4.includes(e)).slice(-1);
    frases.push({ t: afi.length ? pick(r, AFINAR).replace("{L}", nf(afi[0])) : pick(r, TANCA), p: 5 });
  } else {
    frases.push({ t: pick(r, TANCA), p: 5 });
  }

  // Si no hi cap al diploma, traiem primer les frases menys importants
  let out = frases;
  const len = (fs) => fs.map((f) => f.t).join(" ").length;
  for (const p of [5, 4, 3, 2]) {
    if (len(out) <= MAX) break;
    out = out.filter((f) => f.p !== p);
  }
  return out.map((f) => f.t).join(" ").replace(/\s+/g, " ").trim();
}
