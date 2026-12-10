/* ============================================================
   Jocs i finals propis d'AquaCurs (no són dels llibres de metodologia).
   Completen el banc perquè el generador de sessions sempre tinga opcions,
   també quan no es tria material. Al generador ixen marcats com a «Proposta AquaCurs».
   part: "escalfament" | "joc" | "final" · nivells: subnivells dels llibres · material: claus del banc
   ============================================================ */
const N = ["nadons"];
const P = ["nadons_alt", "infants_baix"];
const G = ["infants_mig", "infants_alt", "xiq_iniciacio", "xiq_mitja", "xiq_perfecc"];

const L = [
  // ---------- Nadons amb pares: jocs ----------
  ["joc", N, [], "El tren: les famílies en fila, cada pare o mare agafa l'espatla del de davant i el tren recorre la piscina fent sorolls i parades a cada «estació»."],
  ["joc", N, [], "L'ascensor: pugem el nadó per damunt de l'aigua i el baixem a poc a poc fins a l'altura del pit, mirant-nos a la cara i cantant."],
  ["joc", N, [], "Bombolles: el pare o la mare bufa bombolles a l'aigua davant del nadó perquè les mire, les toque i intente imitar-lo."],
  ["joc", N, [], "Rotllana d'esquitxos: en cercle, cantem una cançó i a cada tornada esquitxem l'aigua amb les mans del nadó."],
  ["joc", N, [], "Onades: tots els pares es mouen alhora cap a un costat i cap a l'altre fent onades suaus, i els nadons les noten al cos."],
  ["joc", N, ["pilota"], "Passa la pilota: en rotllana, el nadó empeny o toca la pilota abans que la família la passe a la següent."],
  ["joc", N, ["matalafeta"], "Passeig en barqueta: el nadó, assegut o estirat damunt de la matalafeta, i el pare o la mare l'empeny per la piscina fent onades suaus."],
  ["joc", N, ["xurro"], "Cavallet: el nadó damunt d'un xurro com si fora un cavall i el pare o la mare el passeja per la piscina, canviant de velocitat."],

  // ---------- Nadons alt i Infants baix: jocs ----------
  ["joc", P, [], "Semàfor: el monitor diu un color; en verd fan patades fortes, en groc a poc a poc i en roig es queden quiets flotant amb el seu material."],
  ["joc", P, [], "Simó diu: «Simó diu… fer bombolles, esquitxar, tocar-se el cap, ficar la cara». Només ho fan si davant diu «Simó diu»."],
  ["joc", P, [], "Els peixets i el tauró: els xiquets són peixets i el monitor el tauró; quan crida «tauró!» han d'anar ràpid a la paret."],
  ["joc", P, [], "Pilla-pilla de les granotes: el monitor és la granota i intenta tocar-los mentre fugen fent patades; qui és tocat l'ajuda a pillar."],
  ["joc", P, [], "Estàtues: mentre canta el monitor es mouen per l'aigua; quan para, es queden quiets com una estàtua (flotant o agafats a la vora)."],
  ["joc", P, ["pilota"], "Passa la pilota: en rotllana es passen la pilota amb les mans; qui la deixa caure fa cinc patades fortes."],
  ["joc", P, ["joguets"], "Rescat de joguets: repartim joguets per la superfície i els han de portar d'un en un fins a la paret."],
  ["joc", P, ["xurro"], "Cavallets: cada xiquet damunt del seu xurro com si fora un cavall i fan una carrera fins a la paret contrària."],
  ["joc", P, ["taula"], "Taxi: un xiquet fa de taxi empenyent la taula amb patades i porta un joguet o un company agafat fins a la paret."],

  // ---------- Nadons alt i Infants baix: final ----------
  ["final", P, [], "Salts des de la vora: cada xiquet salta (assegut o de peu, segons el nivell) i torna nadant a la paret; als que encara no van sols els rebem."],
  ["final", P, [], "Salt de la granota: ajupits a la vora, salten «com una granota» cap al monitor i tornen nadant a la paret."],
  ["final", P, [], "Salt a la rotllana: els companys fan un cercle a l'aigua i, d'un en un, salten des de la vora al mig del cercle."],
  ["final", P, [], "Joc lliure de comiat: tres minuts de joc lliure amb el seu material i ens acomiadem cantant la cançó de la piscina."],
  ["final", P, ["matalafeta"], "Pont de matalafetes: caminen a gatons per damunt d'una fila de matalafetes i al final salten a l'aigua."],
  ["final", P, ["taula"], "Surf: de genolls damunt de la taula, el monitor l'empeny i han d'aguantar l'equilibri fins que cauen a l'aigua."],
  ["final", P, ["xurro"], "Salt del xurro: el monitor posa un xurro davant de la vora i han de saltar per damunt d'ell a l'aigua."],

  // ---------- Infants mig/alt i Xiquets: últims 5 minuts ----------
  ["joc", G, [], "Pilla-pilla nadant: un para i ha de tocar els companys; qui és tocat es queda quiet amb les cames obertes fins que un company passa per baix bussejant."],
  ["joc", G, [], "Relleus per equips: dos equips; cada xiquet fa un llarg (crol, esquena o l'estil que diga el monitor) i dona el relleu tocant la mà del company."],
  ["joc", G, [], "Tauró i peixets: el tauró al mig de la piscina; els peixets han de creuar d'una paret a l'altra sense ser tocats. Els tocats també es fan taurons."],
  ["joc", G, [], "Imitacions: el monitor diu un animal (dofí, cocodril, granota, foca, pingüí) i han de nadar imitant-lo."],
  ["joc", G, [], "El túnel: fan una fila amb les cames obertes i l'últim passa bussejant per baix de tots fins a ser el primer."],
  ["joc", G, [], "Sincronitzada: per parelles o trios inventen una figura (estrella, voltereta, cama amunt) i la presenten a la resta."],
  ["joc", G, [], "Salts lliures: cada xiquet tria un salt des de la vora (de peus, bomba, de cap, girant) i torna nadant al seu lloc."],
  ["joc", G, [], "Marco Polo: un xiquet amb els ulls tancats diu «Marco» i els altres responen «Polo»; ha de trobar-los guiant-se per la veu."],
  ["joc", G, ["pilota"], "Waterpolo sense porteries: dos equips es passen la pilota i fan punt quan toquen la paret contrària amb ella."],
  ["joc", G, ["pilota"], "La patata calenta: en rotllana es passen la pilota ràpidament; qui la té quan el monitor diu «cremada!» fa una voltereta."],
  ["joc", G, ["aros"], "Busseig pels aros: posem aros de xurro a la superfície i han de passar bussejant per dins de tots sense tocar-los."],
  ["joc", G, ["aros", "pilota"], "Diana: llancen la pilota i han d'encertar dins d'un aro de xurro que flota; cada encert és un punt per a l'equip."],
  ["joc", G, ["taula"], "Carrera de taules: per parelles, un empeny la taula amb patades i l'altre va estirat damunt; a meitat de piscina canvien."],

  // ---------- Escalfaments sense material ----------
  ["escalfament", G, [], "Agafats a la vora: deu bombolles llargues ficant tota la cara i, en acabant, deu segons de patades fortes. Repetir tres vegades."],
  ["escalfament", G, [], "Nadar dos llargs suaus a l'estil que vulguen, fixant-se a fer bones respiracions."],
  ["escalfament", P, [], "Asseguts a la vora fem patades: primer a poc a poc, després fort fent molta escuma, i acabem amb bombolles."],
];

export const JOCS_EXTRA = L.map(([part, nivells, material, text], i) => ({ id: `aq${i + 1}`, part, nivells, material, text, origen: "Proposta AquaCurs" }));
