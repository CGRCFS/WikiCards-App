/* Poké Arena : moteur (données, combat, partie). Aucun affichage ici : voir poke-ui.js. */
(function () {
  "use strict";
  const W = typeof window !== "undefined" ? window : globalThis, D = W.POKE_DATA, MON = D.mon, SET = D.set;
  const TYPES = ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"];
  const TFR = { normal: "Normal", fire: "Feu", water: "Eau", electric: "Électrik", grass: "Plante", ice: "Glace", fighting: "Combat", poison: "Poison", ground: "Sol", flying: "Vol", psychic: "Psy", bug: "Insecte", rock: "Roche", ghost: "Spectre", dragon: "Dragon", dark: "Ténèbres", steel: "Acier", fairy: "Fée" };
  const TCOL = { normal: "#9fa19f", fire: "#e62829", water: "#2980ef", electric: "#fac000", grass: "#3fa129", ice: "#3dcef3", fighting: "#ff8000", poison: "#9141cb", ground: "#915121", flying: "#81b9ef", psychic: "#ef4179", bug: "#91a119", rock: "#afa981", ghost: "#704170", dragon: "#5060e1", dark: "#624d4e", steel: "#60a1b8", fairy: "#ef70ef" };
  // table des types : [super efficace, peu efficace, sans effet]
  const CH = { normal: ["", "rock steel", "ghost"], fire: ["grass ice bug steel", "fire water rock dragon", ""], water: ["fire ground rock", "water grass dragon", ""], electric: ["water flying", "electric grass dragon", "ground"], grass: ["water ground rock", "fire grass poison flying bug dragon steel", ""], ice: ["grass ground flying dragon", "fire water ice steel", ""], fighting: ["normal ice rock dark steel", "poison flying psychic bug fairy", "ghost"], poison: ["grass fairy", "poison ground rock ghost", "steel"], ground: ["fire electric poison rock steel", "grass bug", "flying"], flying: ["grass fighting bug", "electric rock steel", ""], psychic: ["fighting poison", "psychic steel", "dark"], bug: ["grass psychic dark", "fire fighting poison flying ghost steel fairy", ""], rock: ["fire ice flying bug", "fighting ground steel", ""], ghost: ["psychic ghost", "dark", "normal"], dragon: ["dragon", "steel", "fairy"], dark: ["psychic ghost", "fighting dark fairy", ""], steel: ["ice rock fairy", "fire water electric steel", ""], fairy: ["fighting dragon dark", "fire poison steel", ""] };
  const EFF = {}; TYPES.forEach(a => { EFF[a] = {}; const c = CH[a].map(s => s.split(" ")); TYPES.forEach(d => { EFF[a][d] = c[0].includes(d) ? 1 : c[1].includes(d) ? -1 : c[2].includes(d) ? -9 : 0; }); });
  const THT = SET.types || null;   // thème à types propres : EFF[attaque][jeton du défenseur]
  if (THT) { Object.assign(TFR, THT.fr); Object.assign(TCOL, THT.col); Object.keys(THT.eff).forEach(a => { EFF[a] = THT.eff[a]; }); }
  const effm = (at, dts) => { const E = EFF[at]; if (!E) return 1; let e = 0; for (const d of dts || []) { const v = E[d] || 0; if (v === -9) return .5; e += v; } return Math.pow(1.25, e); };
  const stOf = t => (THT ? (THT.st || {})[t] : t === "ice" ? "gel" : t === "electric" ? "para" : null) || "dodo", psnOf = t => !THT && t === "poison";

  // lignées du set, puis variantes liées à une amélioration (jamais en boutique, elles partagent la réserve de leur lignée d'origine)
  const LINES = SET.lines.map((l, k) => Object.assign({ k }, l)), VAR = {};
  (SET.variants || []).forEach(v => { const b = LINES.find(l => !l.hid && l.ids[0] === v.of); VAR[v.key] = LINES.length; LINES.push(Object.assign({}, v, { k: LINES.length, base: b.k, hid: true })); });
  const SHOP = LINES.filter(l => !l.hid), pk = k => LINES[k].base != null ? LINES[k].base : k, CT = [1, 2, 3, 4, 5, 7], CI = c => c >= 7 ? 5 : c - 1, maxRk = l => l.maxRk || 3;
  const ITEM = {}, COMPK = [], ARTK = [], FULLK = [], RECIPE = {};
  D.items.forEach(i => { ITEM[i.id] = i; if (i.comp) COMPK.push(i.id); if (i.art) ARTK.push(i.id); if (i.mk) FULLK.push(i.id); if (i.mk) RECIPE[i.mk.slice().sort().join("+")] = i.id; });
  const formId = (l, rk) => l.ids[l.fr ? l.fr[Math.min(rk, l.fr.length) - 1] : Math.min(rk, l.ids.length) - 1];
  const monOf = x => MON[formId(LINES[x.l], x.rk)];
  const canEvo = x => { const l = LINES[x.l]; return x.rk < maxRk(l) && formId(l, x.rk + 1) !== formId(l, x.rk); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- statistiques ----------
  // rôles repris de TFT : ils fixent le gabarit du Pokémon et sa façon de gagner des PP
  const ROLE = {
    tank: { n: "Tank", hp: 1.3, atk: .8, pw: .75, def: [44, 5], as: .6, mana: 5, d: "5 PP par attaque, gagne des PP en encaissant des dégâts, ciblé en priorité." },
    fighter: { n: "Combattant", hp: 1.04, atk: .98, pw: .9, def: [32, 4], as: .7, mana: 10, d: "10 PP par attaque, se soigne de 8 à 20 % des dégâts infligés selon l'étape." },
    assassin: { n: "Assassin", hp: .87, atk: 1.08, pw: 1.05, def: [25, 3], as: .75, mana: 10, d: "10 PP par attaque, bondit sur la ligne arrière au début du combat, moins souvent ciblé." },
    marksman: { n: "Tireur", hp: .8, atk: 1.1, pw: 1.05, def: [18, 2], as: .75, mana: 10, d: "10 PP par attaque, attaque à distance." },
    caster: { n: "Lanceur", hp: .8, atk: .8, pw: 1.38, def: [18, 2], as: .7, mana: 7, d: "7 PP par attaque et 2 PP par seconde, attaque à distance." },
    specialist: { n: "Spécialiste", hp: .9, atk: .8, pw: 1.15, def: [20, 2], as: .7, mana: 0, d: "Ne gagne pas de PP en attaquant : sa jauge se remplit toute seule." }
  };
  const RANGED = { marksman: 1, caster: 1, specialist: 1 }, FVAMP = [8, 8, 8, 10, 12, 15, 18, 20];
  const HPB = [620, 720, 830, 980, 1150, 1500], ATB = [46, 50, 55, 62, 72, 92], PWB = [125, 145, 170, 205, 270, 360], RKH = [1, 1.8, 3.24, 5.2, 8.5], RKA = [1, 1.5, 2.25, 3.2, 4.6];
  const MMAX = { strike: 60, aoe: 80, nova: 70, line: 80, chain: 75, drain: 60, heal: 70, healall: 100, shield: 60, shieldhit: 70, stun: 70, sleep: 100, dot: 75, dash: 70, multi: 65, buffhit: 60, selfheal: 90, buffall: 110, metro: 100 };
  function statOf(l, rk) {
    const b = MON[l.ids[l.ids.length - 1]].bs, avg = b.reduce((a, c) => a + c, 0) / 6, n = i => clamp(b[i] / avg, .5, 1.6), c = CI(l.c), phys = b[1] >= b[3], R = ROLE[l.role], d = R.def[0] + R.def[1] * c, pm = l.pow ? l.pow[Math.min(rk, l.pow.length) - 1] : 1;
    return { role: l.role, hpm: Math.round(HPB[c] * R.hp * (.88 + .12 * n(0)) * RKH[rk - 1] * pm), atk: ATB[c] * R.atk * RKA[rk - 1] * pm, pw: PWB[c] * R.pw * RKA[rk - 1] * pm, def: Math.round(d + 8 * (n(2) - 1)), sdf: Math.round(d + 8 * (n(4) - 1)), as: clamp(R.as * (.9 + .1 * n(5)), .5, .95), r: l.r || (RANGED[l.role] ? 4 : 1), phys, mmax: l.mm || MMAX[l.mv[1]] || 80 };
  }
  const pct = v => Math.round(v * 100) + " %";
  function mvDesc(mv, type, pw) {
    const N = c => Array.isArray(pw) ? pw.map(v => Math.round(v * c)).join(" / ") : Math.round(pw * c), p = N(mv[2]), q = pct(mv[2]), x = mv[3], st = ({ gel: "gèle", para: "paralyse", dodo: "endort" })[stOf(type)], dt = psnOf(type) ? "empoisonne" : "brûle";
    return ({ strike: `Inflige ${p} dégâts à sa cible.`, aoe: `Inflige ${p} dégâts à sa cible et aux ennemis voisins.`, nova: `Inflige ${p} dégâts à tous les ennemis autour de lui.`, line: `Rayon : ${p} dégâts à tous les ennemis sur la ligne.`, chain: `Inflige ${p} dégâts, puis rebondit sur ${x} ennemis.`, drain: `Inflige ${p} dégâts et se soigne de ${pct(x)} des dégâts infligés.`, heal: `Rend ${p} PV à l'allié le plus blessé.`, healall: `Rend ${N(mv[2] * .6)} PV à tous les alliés.`, shield: `Gagne un bouclier de ${q} de ses PV max.`, shieldhit: `Inflige ${p} dégâts et gagne un bouclier de ${pct(x)} de ses PV max.`, stun: `Inflige ${p} dégâts et étourdit la cible ${x} s.`, sleep: `Inflige ${p} dégâts à la cible et à ses voisins, et les ${st} ${x} s.`, dot: `Inflige ${p} dégâts à la cible et à ses voisins, et les ${dt} ${x} s.`, dash: `Bondit sur l'ennemi le plus éloigné et lui inflige ${p} dégâts.`, multi: `Frappe ${x} fois, ${p} dégâts par coup.`, buffhit: `Inflige ${p} dégâts et gagne ${pct(x)} d'attaque jusqu'à la fin du combat.`, selfheal: `Récupère ${q} de ses PV max.`, buffall: `Tous les alliés gagnent ${q} d'attaque et de vitesse pendant 5 s.`, metro: `Sa jauge se remplit en 4 s, puis il lance une capacité au hasard : zone, éclairs, rayon, sommeil ou soin (puissance ${p}).` })[mv[1]] || "";
  }

  // ---------- synergies : celles du set (dresseurs, équipes…) et les classes. Les types ne servent qu'aux forces et faiblesses.
  const MYS = [["Brume", v => `l'équipe esquive ${v} % des attaques de base`, [15, 25, 40]], ["Malédiction", v => `les ennemis perdent ${v} % de leurs PV max dès le début`, [8, 14, 22]], ["Distorsion", v => `l'équipe gagne ${v} % de vitesse d'attaque`, [20, 35, 55]], ["Clairvoyance", v => `l'équipe commence avec ${v} PP`, [20, 35, 50]], ["Soif", v => `l'équipe se soigne de ${v} % des dégâts infligés`, [10, 18, 30]], ["Égide", v => `l'équipe reçoit un bouclier de ${v} % de ses PV max`, [15, 25, 40]]];
  const LET = ["Attaque : +15 % d'attaque", "Bouclier : 12 % des PV max en bouclier", "Critique : +20 % de coups critiques", "Défense : +25 Déf. et Déf. Spé.", "Énergie : +20 PP au départ", "Frénésie : +15 % de vitesse d'attaque", "Gel : les ennemis commencent gelés", "Harmonie : l'équipe récupère 1,5 % de ses PV par seconde"];
  const LORE = {
    sacha: ["Sacha", "#e6492d", [2, 4, 6, 8], [1, 2, 3, 5], (v, i) => `Jamais vaincu : ${v > 1 ? "les " + v + " premiers Pokémon de Sacha mis K.O. à chaque combat se relèvent" : "le premier Pokémon de Sacha mis K.O. à chaque combat se relève"} avec ${[30, 40, 50, 70][i]} % de ses PV.`],
    rocket: ["Team Rocket", "#7b3fa0", [2, 4, 6, 8], [15, 25, 40, 60], (v, i) => `Vers d'autres cieux : mis K.O., un Pokémon de la Team Rocket explose et inflige ${v} % de ses PV max aux ennemis ${i >= 2 ? "proches" : "voisins"}.${i ? ` Chaque victoire contre un dresseur vole ${i} or.` : ""}`],
    ligue: ["Maîtres de la Ligue", "#c9a227", [2, 4, 6, 8], [20, 35, 55, 80], (v, i) => `Ton Champion gagne ${v} % de PV, d'attaque et de puissance.${i === 0 ? " Tu reçois un Badge de Champion à poser sur le Pokémon de ton choix." : i === 2 ? " Tu reçois un second Badge de Champion." : ""}`],
    mystere: ["Mystère", "#5c6bc0", [2, 4, 6], [1, 2, 3], v => `Un effet mystère de niveau ${v} est tiré au hasard à chaque combat et annoncé au début : ${MYS.map(m => m[0]).join(", ")}.`],
    alphabet: ["Alphabet", "#607d8b", [1], [1], () => "Zarbi tire une lettre à chaque combat. Chaque lettre donne un bonus différent à toute l'équipe, plus fort selon le rang de Zarbi."],
    film: ["Héros de film", "#d81b60", [2, 3, 4], [10, 20, 35], v => `Entrée en scène : toute l'équipe commence avec un bouclier de ${v} % de ses PV max, et les Héros gagnent ${Math.round(v * 1.5)} % de puissance.`],
    centre: ["Centre Pokémon", "#ec6fa0", [2, 4, 6, 8], [8, 14, 20, 28], (v, i) => `Toutes les 4 s, l'allié le plus blessé récupère ${v} % de ses PV max.${i >= 2 ? ` Chaque combat gagné te rend ${i >= 3 ? 2 : 1} PV de joueur.` : ""}`],
    vgc: ["VGC", "#00897b", [2, 4, 6, 8], [1.2, 1.6, 2, 2.5], (v, i) => `Abri : en passant sous 50 % de PV, un Pokémon VGC bloque tous les dégâts pendant ${v} s (une fois).${i >= 1 ? ` Bluff : sa première attaque étourdit la cible ${[0, 1, 1.5, 2][i]} s.` : ""}${i >= 2 ? ` Vent Arrière : toute l'équipe gagne ${i >= 3 ? 35 : 20} % de vitesse d'attaque pendant 8 s.` : ""}`],
    rattata: ["Rattata Challenge", "#8e6bbf", [2, 4, 6, 8], [15, 35, 60, 100], v => `Chaque Rattata sur le terrain compte. Les Rattata gagnent ${v} % de PV et d'attaque.`]
  };
  Object.assign(LORE, {
    starter: ["Starters", "#4c9a42", [2, 4, 6, 8], [8, 16, 26, 40], (v, i) => `Engrais, Brasier, Torrent : les Starters gagnent ${v} % de PV. Sous 40 % de PV, ils infligent ${[20, 35, 50, 75][i]} % de dégâts en plus.`],
    royal: ["Royauté", "#c9a227", [2, 4, 6], [15, 25, 40], (v, i) => `Couronne : au début du combat, ton Pokémon Royauté le plus fort est couronné et gagne ${v} % de PV et d'attaque. Tant qu'il tient debout, toute l'équipe inflige ${[5, 10, 16][i]} % de dégâts en plus.`],
    dojo: ["Dojo", "#b23c2c", [2, 4, 6], [6, 10, 15], v => `Enchaînement : chaque attaque de suite d'un élève du Dojo sur la même cible fait ${v} % de dégâts en plus (5 fois au plus).`],
    forge: ["Forge", "#6f8092", [2, 4, 6, 8], [4, 7, 10, 14], v => `Acier trempé : les Forgerons gagnent ${v} % de PV et d'attaque, et autant en plus pour chaque objet qu'ils portent.`],
    cauchemar: ["Cauchemar", "#5e4f95", [2, 4, 6], [1, 2, 3], (v, i) => `Trou Noir : au début du combat, ${v > 1 ? v + " ennemis au hasard s'endorment" : "un ennemi au hasard s'endort"} ${String([2.5, 3, 3.5][i]).replace(".", ",")} s. Mauvais Rêve : pendant ce sommeil, ils perdent 5 % de leurs PV max par seconde.`],
    concours: ["Concours", "#d1699c", [2, 4, 6, 8], [4, 7, 10, 15], v => `Encouragements : quand un Pokémon de Concours lance sa capacité, tous les autres alliés gagnent ${v} PP.`],
    titan: ["Titans", "#5641cc", [2, 4, 6], [5, 8, 12], v => `Montée en puissance : toutes les 4 s, les Titans infligent ${v} % de dégâts en plus (6 fois au plus).`],
    toxik: ["Toxiques", "#8e43a1", [2, 4, 6], [.5, .8, 1.2], (v, i) => `Venin : les coups des Toxiques empoisonnent 4 s (${String(v).replace(".", ",")} % des PV max par seconde, cumulable 3 fois).${i >= 1 ? " Les ennemis empoisonnés reçoivent 40 % de soins en moins." : ""}`],
    savant: ["Savants", "#d1497a", [2, 4, 6], [15, 30, 50], (v, i) => `Téléportation : au début du combat, ${i >= 2 ? "les 2 ennemis les plus en retrait sont échangés avec leur première ligne" : "l'ennemi le plus en retrait est échangé avec un ennemi de première ligne"}. Les Savants gagnent ${v} % de puissance.`],
    abysse: ["Abysses", "#3a84d6", [2, 4, 6], [3, 5, 8], v => `Marée : toutes les 6 s, une vague frappe tous les ennemis de ${v} % de leurs PV max.`],
    fanfare: ["Fanfare", "#d9a400", [2, 3, 4], [2, 3, 5], v => `Crescendo : toutes les 3 s, toute l'équipe gagne ${v} % de vitesse d'attaque (8 fois au plus).`],
    mitose: ["Mitose", "#3f9fb0", [2, 4, 6, 8], [10, 25, 45, 70], v => `Chaque Nucléos sur le terrain compte. Les Nucléos gagnent ${v} % de PV et d'attaque.`]
  });
  // ---------- set 3 (rules = 3) : règles façon TFT récent. Synergies toutes nouvelles, unités à débloquer, améliorations par paliers ----------
  const R3 = SET.rules === 3, LVREQ = R3 ? { legende: 9 } : {}, frn = v => String(v).replace(".", ",");
  Object.assign(LORE, {
    fossile: ["Fossiles", "#b08d57", [2, 4, 6], [4, 7, 12], v => `Pouvoir Antique : chaque capacité lancée par un Fossile donne ${v} % de dégâts et ${frn(v / 2)} % de vitesse d'attaque à tous tes Fossiles jusqu'à la fin du combat (8 fois au plus).`],
    glouton: ["Gloutons", "#d9822b", [2, 4, 6], [10, 18, 28], v => `Festin : quand un Glouton met un ennemi K.O., il le dévore. Il récupère 20 % de ses PV et gagne ${v} % de PV max et d'attaque jusqu'à la fin du combat.`],
    recif: ["Récif", "#2a9fd6", [3, 5, 7, 9], [14, 22, 30, 40], v => `Banc : un Pokémon du Récif subit ${v} % de dégâts en moins tant qu'un autre Pokémon du Récif se trouve sur une case voisine.`],
    brasier: ["Brasier", "#e0452a", [2, 4, 6, 8], [3, 6, 9, 13], v => `Braises : chaque coup d'un Brasier pose une braise sur sa cible. À 4 braises, elles explosent : ${v} % des PV max de la cible, pour elle et les ennemis voisins.`],
    jungle: ["Jungle", "#3f9b4b", [2, 4, 6], [1, 2, 3], (v, i) => `Vampigraine : au début du combat, ${v > 1 ? v + " ennemis reçoivent" : "un ennemi reçoit"} une graine. Pendant 12 s, elle lui retire ${frn([1.5, 2.5, 3.5][i])} % de ses PV max par seconde et les rend à ton Pokémon le plus blessé. Si son porteur tombe avant, la graine saute sur un autre ennemi.`],
    hante: ["Hantés", "#6a5aa8", [2, 4, 6], [1.5, 3, 4.5], v => `Dernier souffle : mis K.O., un Hanté reste debout ${frn(v)} s de plus, insensible aux dégâts, avant de disparaître.`],
    machine: ["Chantier", "#7d8b99", [2, 4, 6], [12, 20, 30], v => `Blindage : les Pokémon du Chantier ont un bouclier de ${v} % de leurs PV max, reconstruit toutes les 6 s.`],
    sorcier: ["Sorcellerie", "#b04fb8", [2, 3, 4, 5], [18, 28, 40, 55], v => `Maléfice : un ennemi touché par la capacité d'un Sorcier subit ${v} % de dégâts en plus, de toutes les sources, pendant 6 s.`],
    horde: ["Horde", "#a8894a", [3, 5, 7], [4, 6, 8], v => `L'union fait la force : chaque membre de la Horde sur le terrain donne ${v} % de PV et d'attaque à tous les membres.`],
    dormeur: ["Dormeurs", "#7f8fc9", [2, 4], [20, 50], v => `Sieste : les Dormeurs passent les 3 premières secondes endormis et intouchables, en récupérant leurs PV. Ils se réveillent avec leurs PP pleins et ${v} % de dégâts en plus.`],
    glacier: ["Glaciaire", "#5fc3dc", [2, 4, 6], [8, 12, 18], v => `Givre : chaque coup d'un Glaciaire ralentit la cible de ${v} % (3 fois au plus). Au quatrième coup, elle gèle 1,5 s.`],
    voltage: ["Voltage", "#e6b800", [2, 4, 6], [60, 100, 200], v => `Dynamo : toutes les 3 capacités lancées par ton équipe, la foudre frappe 2 ennemis au hasard pour ${v} % de la puissance du lanceur.`],
    legende: ["Légendes", "#d4af37", [1, 2, 3, 4], [15, 30, 50, 80], v => `Actif seulement au niveau 9. Les Légendes gagnent ${v} % de PV, d'attaque et de puissance, et toute l'équipe inflige ${frn(v / 5)} % de dégâts en plus.`]
  });
  const CLASSES3 = {
    rempart: ["Rempart", "#4f7fb8", [2, 4, 6], [15, 28, 45], v => `Épines : les Remparts gagnent ${v} Déf. et Déf. Spé. et renvoient ${v} % des dégâts des attaques de base qu'ils encaissent.`],
    briseur: ["Briseur", "#c0562f", [2, 4, 6], [5, 8, 12], v => `Brise-garde : chaque attaque d'un Briseur retire ${v} Déf. et Déf. Spé. à sa cible (5 fois au plus).`],
    chasseur: ["Chasseur", "#8a3f5c", [2, 3, 4], [40, 70, 110], v => `Embuscade : le premier coup d'un Chasseur sur chaque ennemi est critique et inflige ${v} % de dégâts en plus.`],
    artilleur: ["Artilleur", "#2f9e6b", [2, 4, 6], [45, 75, 120], v => `Obus : toutes les 3 attaques, un Artilleur tire un obus qui inflige ${v} % de son attaque à la cible et aux ennemis voisins.`],
    arcaniste: ["Arcaniste", "#7a55d1", [2, 4, 6], [25, 40, 75], v => `Écho : après sa capacité, un Arcaniste la relance une seconde fois à ${v} % de sa puissance.`],
    soigneur: ["Soigneur", "#d1699c", [2, 3, 4], [3, 5, 7], v => `Aura : chaque seconde, les alliés sur une case voisine d'un Soigneur récupèrent ${frn(v)} % de leurs PV max.`],
    duelliste: ["Duelliste", "#c9a227", [2, 4], [30, 60], v => `Solitaire : sans allié sur une case voisine, un Duelliste gagne ${v} % de vitesse d'attaque et ${v / 3} % de vol de vie.`],
    mastodonte: ["Mastodonte", "#8d6e4c", [2, 4], [15, 25], (v, i) => `Les Mastodontes gagnent ${v} % de PV max, et leurs attaques infligent ${frn([1.5, 2.5][i])} % de leurs PV max en dégâts supplémentaires.`]
  };
  // améliorations du set 3 : [nom, icône, texte, { t: palier 1 argent, 2 or, 3 prisme }]
  const AUG3 = {
    a_gold1: ["Tirelire", "nugget", "Gagne 10 or tout de suite.", { t: 1 }],
    ball: ["Poké Ball", "poke-ball", "Une relance gratuite de la boutique à chaque manche.", { t: 1 }],
    tm: ["Capsule Technique", "tm-normal", "Gagne 2 composants au hasard.", { t: 1 }],
    candy: ["Poussière d'Étoile", "star-piece", "Gagne 10 points d'expérience tout de suite.", { t: 1 }],
    a_first: ["Première ligne", "protective-pads", "Tes Pokémon du premier rang gagnent 18 % de PV. Ceux du dernier rang gagnent 15 % d'attaque et de puissance.", { t: 1 }],
    a_sitrus: ["Panier de baies", "oran-berry", "Chaque allié récupère 25 % de ses PV en passant sous 40 % (une fois par combat).", { t: 1 }],
    a_thrill: ["Soif de victoire", "shell-bell", "Chaque K.O. rend 20 % de ses PV max à celui qui l'inflige.", { t: 1 }],
    a_bench: ["Banc de touche", "poke-doll", "Chaque Pokémon sur ton banc donne 2 % d'attaque et de puissance à ton équipe.", { t: 1 }],
    a_item1: ["Bien équipés", "soothe-bell", "Tes Pokémon qui portent au moins un objet gagnent 150 PV et 10 % de vitesse d'attaque.", { t: 1 }],
    a_noitem: ["Mains libres", "everstone", "Tes Pokémon sans objet gagnent 25 % de PV, 15 % d'attaque et de puissance.", { t: 1 }],
    a_spoils: ["Prime de match", "luxury-ball", "+2 or à chaque victoire contre un dresseur, +1 or à chaque défaite.", { t: 1 }],
    a_unl1: ["Passe-droit", "old-rod", "Débloque tout de suite une unité verrouillée de coût 3 ou moins, au hasard.", { t: 1 }],
    a_speed: ["Départ canon", "quick-claw", "Toute l'équipe gagne 35 % de vitesse d'attaque pendant les 6 premières secondes.", { t: 1 }],
    a_mana: ["Petit creux", "leppa-berry", "Toute l'équipe commence le combat avec 20 PP.", { t: 1 }],
    a_star: ["Vedette", "star-sweet", "Ton Pokémon qui a le plus d'étoiles (le plus cher en cas d'égalité) gagne 25 % de PV, 20 % d'attaque et de puissance.", { t: 1 }],
    a_low: ["Dos au mur", "focus-band", "Tant que tu as moins de 50 PV de joueur, ton équipe inflige 18 % de dégâts en plus.", { t: 1 }],
    a_crit: ["Œil de lynx", "scope-lens", "Toute l'équipe : +15 % de coups critiques, qui font 20 % de dégâts en plus.", { t: 1 }],
    a_wall: ["Mur de fer", "iron", "Toute l'équipe commence avec un bouclier de 20 % de ses PV max.", { t: 1 }],
    a_plume: ["Poids plume", "pretty-wing", "Tes Pokémon de coût 1 et 2 gagnent 20 % de PV et 30 % de vitesse d'attaque.", { t: 1 }],
    a_range: ["Longue portée", "zoom-lens", "Tes Pokémon qui attaquent à distance gagnent 1 case de portée et 10 % de dégâts.", { t: 1 }],
    a_gold2: ["Maxi Pépite", "big-nugget", "Gagne 22 or tout de suite.", { t: 2 }],
    a_hedge: ["Compte épargne", "coin-case", "Gagne 8 or. Tes intérêts montent jusqu'à 8 or par manche au lieu de 5.", { t: 2 }],
    a_trade2: ["Marché ouvert", "great-ball", "2 relances gratuites de la boutique à chaque manche.", { t: 2 }],
    a_ticket: ["Ticket d'or", "gold-bottle-cap", "Chaque relance payée a 40 % de chances d'être remboursée.", { t: 2 }],
    a_lvl: ["Grand bond", "exp-candy-l", "Gagne 16 points d'expérience tout de suite, puis 2 de plus à chaque manche.", { t: 2 }],
    forge: ["Forge", "metal-coat", "Reçois une Enclume d'objets : 1 objet complet parmi 4.", { t: 2 }],
    relic: ["Trésor", "relic-gold", "Reçois une Enclume d'artefacts : 1 artefact parmi 3.", { t: 2 }],
    a_comp: ["Caisse de composants", "tm-steel", "Gagne 3 composants au hasard.", { t: 2 }],
    a_pandora: ["Boîte de Pandore", "odd-keystone", "Au début de chaque manche, les Pokémon de ton banc se changent en d'autres Pokémon du même coût.", { t: 2 }],
    a_twin: ["Jumeaux", "destiny-knot", "Si tu alignes exactement 2 exemplaires du même Pokémon, tous deux gagnent 30 % de PV, d'attaque et de puissance.", { t: 2 }],
    a_trait: ["Polyvalents", "prism-scale", "Chaque synergie active donne 4 % de dégâts et 3 % de PV à toute ton équipe.", { t: 2 }],
    a_none: ["Électrons libres", "smoke-ball", "Tes Pokémon dont aucune synergie n'est active gagnent 45 % de PV et 45 % de vitesse d'attaque.", { t: 2 }],
    a_ascend: ["Ascension", "sun-stone", "Après 12 s de combat, ton équipe inflige 45 % de dégâts en plus.", { t: 2 }],
    a_burnall: ["Terre brûlée", "charcoal", "Au début du combat, tous les ennemis brûlent 8 s : 1,5 % de leurs PV max par seconde et 40 % de soins en moins.", { t: 2 }],
    a_stun: ["Effet de surprise", "bright-powder", "Au début du combat, tous les ennemis sont étourdis 1,2 s.", { t: 2 }],
    a_second: ["Second souffle", "revival-herb", "À 10 s de combat, chaque allié récupère 40 % de ses PV manquants.", { t: 2 }],
    a_vamp: ["Soif", "big-root", "Toute l'équipe se soigne de 12 % des dégâts qu'elle inflige.", { t: 2 }],
    a_carry: ["Chef de file", "kings-rock", "Ton Pokémon le plus cher gagne 40 % de PV, d'attaque et de puissance.", { t: 2 }],
    a_item2: ["Suréquipés", "macho-brace", "Chaque objet complet donne en plus 8 % de PV et d'attaque à son porteur.", { t: 2 }],
    a_battery: ["Batterie", "cell-battery", "Après chaque capacité, tes Pokémon récupèrent 25 PP.", { t: 2 }],
    a_guard: ["Garde rapprochée", "protector", "Au début du combat, chaque Tank donne à ses voisins un bouclier de 25 % de ses propres PV max.", { t: 2 }],
    a_dupe: ["Clonage", "quick-powder", "Reçois un exemplaire de ton Pokémon le plus cher.", { t: 2 }],
    a_unl2: ["Passe-partout", "good-rod", "Débloque tout de suite 2 unités verrouillées de coût 4 ou moins, au hasard.", { t: 2 }],
    revive: ["Rappel", "revive", "Le premier allié mis K.O. à chaque combat revient avec 40 % de ses PV.", { t: 2 }],
    a_exile: ["Avant-poste", "eject-button", "Un allié sans voisin au début du combat commence avec un bouclier de 35 % de ses PV max.", { t: 2 }],
    a_patient: ["Patience", "lagging-tail", "Chaque manche passée sans relancer la boutique rapporte 3 or.", { t: 2 }],
    a_gold3: ["Trésor enfoui", "relic-crown", "Gagne 45 or tout de suite.", { t: 3 }],
    macho: ["Nouvelle recrue", "macho-brace", "Une place de plus sur le terrain.", { t: 3 }],
    a_lvlup: ["Montée en grade", "exp-candy-xl", "Gagne un niveau tout de suite, puis 4 points d'expérience de plus à chaque manche.", { t: 3 }],
    a_radiant: ["Salle des trésors", "relic-statue", "Reçois 2 Enclumes d'artefacts.", { t: 3 }],
    a_fullkit: ["Arsenal", "metal-powder", "Reçois 2 Enclumes d'objets complets et 8 or.", { t: 3 }],
    a_double: ["Double tranchant", "razor-claw", "Ton équipe inflige 35 % de dégâts en plus, mais en subit 15 % de plus.", { t: 3 }],
    a_immortal: ["Increvables", "focus-sash", "Chaque allié survit une fois à un coup fatal avec 1 PV, puis devient intouchable 1 s.", { t: 3 }],
    a_fullmana: ["Coup d'envoi", "power-herb", "Toute l'équipe commence le combat avec ses PP au maximum et gagne 25 % de puissance.", { t: 3 }],
    a_egg: ["Œuf d'or", "lucky-egg", "Dans 6 manches, l'œuf éclot : 60 or et une Enclume d'artefacts.", { t: 3 }],
    a_freeroll: ["Boutique en folie", "ultra-ball", "4 relances gratuites de la boutique à chaque manche.", { t: 3 }],
    a_cruel: ["Pacte", "toxic-orb", "Acheter de l'expérience te coûte 3 PV de joueur au lieu de 4 or.", { t: 3 }],
    a_wish: ["Vœu", "wishing-piece", "Reçois un Pokémon 2 étoiles de coût 4 au hasard et un composant.", { t: 3 }],
    a_unl3: ["Clé d'or", "super-rod", "Débloque tout de suite 4 unités verrouillées au hasard, dont une de coût 5 ou plus.", { t: 3 }],
    a_tiny: ["Cœur vaillant", "heart-scale", "Tu gagnes 40 PV de joueur, et ton équipe 10 % de PV.", { t: 3 }],
    a_tailor: ["Tailleur", "reaper-cloth", "Reçois les écussons des 2 synergies les plus présentes sur ton terrain.", { t: 3 }],
    a_storm: ["Tempête", "thunder-stone", "Toutes les 5 s, la foudre frappe l'ennemi qui a le plus de PV : 12 % de ses PV max, et il est étourdi 0,5 s.", { t: 3 }],
    a_tide: ["Marée montante", "wave-incense", "À chaque manche, ton équipe gagne 2 % de dégâts en plus, pour toute la partie.", { t: 3 }],
    a_three: ["Trois étoiles", "comet-shard", "Tes Pokémon 3 étoiles gagnent 50 % de PV, d'attaque et de puissance.", { t: 3 }],
    a_mirror: ["Reflet", "shiny-stone", "Au début du combat, un reflet de ton Pokémon le plus fort apparaît, avec 70 % de ses PV et de son attaque.", { t: 3 }]
  };
  const EMB3 = { fossile: "rock-gem", glouton: "normal-gem", recif: "water-gem", brasier: "fire-gem", jungle: "grass-gem", hante: "ghost-gem", machine: "steel-gem", sorcier: "psychic-gem", horde: "ground-gem", dormeur: "fairy-gem", glacier: "ice-gem", voltage: "electric-gem", legende: "dragon-gem",
    rempart: "iron-plate", briseur: "fist-plate", chasseur: "dread-plate", artilleur: "sky-plate", arcaniste: "mind-plate", soigneur: "pixie-plate", duelliste: "draco-plate", mastodonte: "earth-plate" };
  // un set ne garde que les synergies d'histoire que ses lignées utilisent
  { const U = new Set(); SET.lines.concat(SET.variants || []).forEach(l => (l.syn || []).forEach(k => U.add(k))); Object.keys(LORE).forEach(k => { if (!U.has(k)) delete LORE[k]; }); }
  if (SET.lore) Object.keys(LORE).forEach(k => { const o = SET.lore[k]; if (!o) { delete LORE[k]; return; } const d = o.d || []; LORE[k] = [o.n, o.col, o.th || LORE[k][2], o.v || LORE[k][3], (v, i) => String(d[Math.min(i, d.length - 1)] || "").replace(/\{v\}/g, String(v).replace(".", ","))]; });
  const SYN = {}, SYNT = {}, TCNT = {}, LOREK = Object.keys(LORE);
  // classes : une par lignée, elles comptent comme les types
  const CLASSES1 = {
    gardien: ["Gardien", "#4f7fb8", [2, 4, 6], [12, 25, 45], v => `Toute l'équipe gagne ${v} Déf. et Déf. Spé. (le double pour les Gardiens).`],
    colosse: ["Colosse", "#a0522d", [2, 4, 6], [15, 30, 55], v => `Les Colosses gagnent ${v} % de PV max.`],
    bagarreur: ["Bagarreur", "#d9622b", [2, 4, 6], [4, 7, 11], v => `Chaque attaque d'un Bagarreur lui donne ${v} % de vitesse d'attaque (8 fois max).`],
    predateur: ["Prédateur", "#b03a48", [2, 4, 6], [20, 35, 50], v => `Les Prédateurs infligent ${v} % de dégâts en plus aux cibles sous 50 % de PV.`],
    ombre: ["Ombre", "#5b4a8a", [2, 4], [30, 60], v => `Après un K.O., une Ombre devient intouchable 1 s et gagne ${v} % de vitesse d'attaque pendant 4 s.`],
    sniper: ["Sniper", "#2f9e6b", [2, 4], [8, 15], v => `Les Snipers infligent ${v} % de dégâts en plus par case qui les sépare de la cible.`],
    survolte: ["Survolté", "#d4a800", [2, 3], [30, 60], v => `Après chaque capacité, un Survolté gagne ${v} % de vitesse d'attaque pendant 4 s.`],
    mage: ["Mage", "#7a55d1", [2, 4, 6], [20, 45, 80], v => `Les Mages gagnent ${v} % de puissance de capacité.`],
    soutien: ["Soutien", "#d1699c", [2, 4, 6], [15, 25, 40], v => `Toute l'équipe commence le combat avec ${v} PP.`]
  };
  const CLASSES = R3 ? CLASSES3 : CLASSES1, CLK = Object.keys(CLASSES);
  [[LORE, LOREK], [CLASSES, CLK]].forEach(([O, K]) => K.forEach(k => { const c = O[k]; TFR[k] = c[0]; TCOL[k] = c[1]; SYNT[k] = c[2]; SYN[k] = [c[3], c[4]]; TCNT[k] = LINES.filter(l => (O === CLASSES ? !l.hid && l.cl === k : (l.syn || []).includes(k) && (l.multi === k || !l.hid))).length; }));
  function traitsOf(units, badges) {
    const seen = new Set(), n = {};
    units.forEach(x => { if (x.wild || x.l == null) return; const l = LINES[x.l]; if (l.multi) n[l.multi] = (n[l.multi] || 0) + 1; if (seen.has(pk(x.l))) return; seen.add(pk(x.l)); (l.syn || []).forEach(k => { if (k !== l.multi) n[k] = (n[k] || 0) + 1; }); if (l.cl) n[l.cl] = (n[l.cl] || 0) + 1; });
    (badges || []).forEach(b => { const k = b.slice(0, 4) === "emb_" ? b.slice(4) : null; if (k && SYNT[k]) n[k] = (n[k] || 0) + 1; });
    return n;
  }
  const tier = (t, n) => { let i = -1; (SYNT[t] || []).forEach((v, j) => { if (n >= v) i = j; }); return i; };
  const tval = (t, n) => { const i = tier(t, n); return i < 0 ? 0 : SYN[t][0][i]; };

  // ---------- plateau hexagonal ----------
  const ROWS = 8, COLS = 7, DT = .05;
  const NB = [[[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]], [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]]];
  const hd = (r1, c1, r2, c2) => { const x1 = c1 - (r1 - (r1 & 1)) / 2, x2 = c2 - (r2 - (r2 & 1)) / 2, dx = x2 - x1, dz = r2 - r1; return Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dx + dz)); };
  const dist = (a, b) => hd(a.R, a.C, b.R, b.C);
  const inB = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
  const hx = (R, C) => [C + .5 * (R & 1), R * .866];
  const rng32 = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ---------- combat ----------
  let UID = 0;
  function mkU(S, side, x, T) {
    let u;
    if (x.wild) { const m = MON[x.wild]; u = { wild: true, role: x.boss ? "tank" : "fighter", pw: x.atk * 2.2, boss: !!x.boss, mid: x.wild, name: x.name || m.n, types: m.t, cost: x.boss ? 5 : 1, rk: 1, hpm: x.hp, atk: x.atk, def: x.boss ? 45 : 20, sdf: x.boss ? 45 : 20, as: x.as || .65, r: x.rg || 1, phys: true, mmax: x.boss ? 100 : 0, mv: x.mv || (x.boss ? ["Colère", "nova", 1.5] : null), syn: [], it: [] }; }
    else { const l = LINES[x.l], mid = formId(l, x.rk); u = Object.assign(statOf(l, x.rk), { l: x.l, mid, name: MON[mid].n, types: MON[mid].t, cost: l.c, rk: x.rk, mv: l.mv, cl: l.cl, syn: l.syn || [], sp: l.sp, champ: !!x.champ, it: (x.it || []).slice(), leap: l.role === "assassin", evo: canEvo(x), ref: x }); }
    Object.assign(u, { id: ++UID, side, alive: true, ap: 1, crit: .1, critd: 1.5, vamp: 0, dodge: 0, mana: 0, sh: 0, kos: 0, amp: 1, red: 0, flat: 0, fx: {}, sy: {}, bf: [], next: 0, busy: 0, stun: 0, untarg: 0, burn: 0, burnV: 0, psn: 0, psnN: 0, psnV: 0, iceT: 0, hits: 0, dealt: 0, taken: 0, healed: 0, act: "idle", actT: 0, dir: side ? 0 : 4 });
    u.atype = (x.wild ? MON[x.wild].at : LINES[x.l].at || MON[u.mid].at) || u.types[0];
    let dm = 1;
    u.it.forEach(id => { const I = ITEM[id]; if (!I) return; const s = I.st || {}; if (I.fx) u.fx[I.fx] = 1; if ((I.fx === "evio" || I.fx === "evio2") && u.evo) dm = 2; u.hpm += s.hp || 0; u.atk *= 1 + (s.atk || 0) / 100; u.ap += (s.ap || 0) / 100; u.as *= 1 + (s.as || 0) / 100; u.mana += s.mana || 0; u.crit += (s.crit || 0) / 100; u.vamp += (s.vamp || 0) / 100; u.dodge += (s.dodge || 0) / 100; u._d = (u._d || 0) + (s.def || 0); u._s = (u._s || 0) + (s.sdf || 0); });
    u.def += (u._d || 0) * (u.fx.evio || u.fx.evio2 ? dm : 1); u.sdf += (u._s || 0) * (u.fx.evio || u.fx.evio2 ? dm : 1);
    if (u.fx.orb) u.amp *= 1.15; if (u.fx.wide) u.r += 2;
    if (u.fx.orb2) u.amp *= 1.3; if (u.fx.critd) u.critd = 2.2; if (u.fx.evio2) u.red += .12; if (u.fx.leap) u.leap = true; if (u.fx.cloak) u.untarg = 4;
    u.mpa = ROLE[u.role].mana; if (u.role === "fighter" && !u.wild) u.vamp += FVAMP[Math.min(T.st || 1, FVAMP.length - 1)] / 100;
    // synergies, classes et améliorations de l'équipe
    const n = T.syn, ti = k => tier(k, n[k] || 0), v = k => tval(k, n[k] || 0), inS = k => u.syn.includes(k) && ti(k) >= 0, hc = k => u.cl === k && ti(k) >= 0, B = T.badges || [];
    if (!u.wild) {
      let sh = 0;
      if (u.champ) { const b = 1 + (ti("ligue") >= 0 ? v("ligue") : 20) / 100; u.hpm *= b; u.atk *= b; u.pw *= b; }
      if (v("film")) { sh += v("film") / 100; if (inS("film")) u.ap += v("film") * 1.5 / 100; }
      if (inS("vgc")) { u.sy.abri = v("vgc"); if (ti("vgc") >= 1) u.sy.bluff = [0, 1, 1.5, 2][ti("vgc")]; }
      if (ti("vgc") >= 2) u.bf.push({ k: "as", v: ti("vgc") >= 3 ? .35 : .2, until: 8 });
      if (inS("rocket")) { u.sy.rocket = v("rocket"); u.sy.rocketR = ti("rocket") >= 2 ? 2 : 1; }
      if (inS("rattata")) { u.hpm *= 1 + v("rattata") / 100; u.atk *= 1 + v("rattata") / 100; }
      if (inS("mitose")) { u.hpm *= 1 + v("mitose") / 100; u.atk *= 1 + v("mitose") / 100; }
      if (inS("starter")) { u.hpm *= 1 + v("starter") / 100; u.sy.starter = [20, 35, 50, 75][ti("starter")]; }
      if (inS("dojo")) u.sy.dojo = v("dojo"); if (inS("concours")) u.sy.concours = v("concours"); if (inS("titan")) u.sy.titan = v("titan");
      if (inS("forge")) { const m = 1 + v("forge") / 100 * (1 + u.it.length); u.hpm *= m; u.atk *= m; }
      if (inS("toxik")) u.sy.poison = Math.max(u.sy.poison || 0, v("toxik")); if (inS("savant")) u.ap += v("savant") / 100;
      if (B.includes("charcoal")) u.sy.fire = Math.max(u.sy.fire || 0, 1); if (B.includes("ice")) u.sy.ice = Math.max(u.sy.ice || 0, 6); if (B.includes("battery")) u.sy.electric = Math.max(u.sy.electric || 0, 1); if (B.includes("barb")) u.sy.poison = Math.max(u.sy.poison || 0, .4);
      if (B.includes("tag")) u.sy.ghost = Math.max(u.sy.ghost || 0, 2); if (B.includes("water")) u.sy.water = Math.max(u.sy.water || 0, 4); if (B.includes("zoom") && u.r > 1) u.r += 1; if (B.includes("focus")) u.fb = 1;
      if (T.mys != null) { const m = MYS[T.mys][2][ti("mystere")]; if (T.mys === 0) u.dodge += m / 100; else if (T.mys === 2) u.as *= 1 + m / 100; else if (T.mys === 3) u.mana += m; else if (T.mys === 4) u.vamp += m / 100; else if (T.mys === 5) sh += m / 100; }
      if (T.let != null) { const m = T.letM, L = T.let; if (L === 0) u.atk *= 1 + .15 * m; else if (L === 1) sh += .12 * m; else if (L === 2) u.crit += .2 * m; else if (L === 3) { u.def += 25 * m; u.sdf += 25 * m; } else if (L === 4) u.mana += 20 * m; else if (L === 5) u.as *= 1 + .15 * m; else if (L === 7) u.regen = 1.5 * m; }
      if (v("gardien")) { const g = v("gardien") * (u.cl === "gardien" ? 2 : 1); u.def += g; u.sdf += g; }
      if (hc("colosse")) u.hpm *= 1 + v("colosse") / 100;
      if (hc("mage")) u.ap += v("mage") / 100;
      if (v("soutien")) u.mana += v("soutien");
      ["bagarreur", "predateur", "ombre", "sniper", "survolte"].forEach(k => { if (hc(k)) u.sy[k] = v(k); });
      if (B.includes("xatk")) u.atk *= 1.12; if (B.includes("xdef")) { u.def += 20; u.sdf += 20; } if (B.includes("xspd")) u.as *= 1.12; if (B.includes("dire")) u.crit += .15;
      if (B.includes("xspa")) u.ap += .15; if (B.includes("guard")) u.red += .08; if (B.includes("eff")) u.effb = 1; if (B.includes("regen")) u.regenB = 1;
      if (B.includes("small") && u.cost <= 2) { u.hpm *= 1.25; u.atk *= 1.25; } if (B.includes("big") && u.cost >= 4) { u.hpm *= 1.12; u.atk *= 1.12; }
      if (B.includes("tankb") && u.role === "tank") u.hpm *= 1.2; if (B.includes("fightb") && (u.role === "fighter" || u.role === "assassin")) u.atk *= 1.15; if (B.includes("shootb") && u.role === "marksman") u.as *= 1.15; if (B.includes("castb") && u.role === "caster") u.ap += .2;
      if (R3) sh += s3U(u, x, T, n, ti, v, inS, hc, B);
      u.hpm = Math.round(u.hpm); if (B.includes("potion")) sh += .12; u.sh += u.hpm * sh;
      if (u.sp === "disg") u.disg = 1; if (u.sp === "illu") u.untarg = 2 + u.rk; if (u.sp === "unown" && T.let) u.mid = "201" + "abcdefgh"[T.let];
    }
    if (u.fx.herb && u.mmax) u.mana = u.mmax;
    u.hp = u.hpm; u.R = side ? 3 - x.r : 4 + x.r; u.C = side ? 6 - x.c : x.c; u.pR = u.R; u.pC = u.C; u.mvp = 1;
    return u;
  }
  function mkTeam(units, badges, st, cx) {
    const T = { units, badges: badges || [], st: st || 1, syn: traitsOf(units, badges), cx: cx || {} };
    Object.keys(LVREQ).forEach(k => { if (T.syn[k] && (T.cx.lvl || 0) < LVREQ[k]) T.syn[k] = 0; });
    if (R3) T.cx.act = Object.keys(T.syn).filter(k => SYNT[k] && tier(k, T.syn[k]) >= 0).length;
    return T;
  }
  function simInit(A, B, seed, rec) {
    const S = { t: 0, units: [], grid: {}, q: [], ev: [], rec: !!rec, rng: rng32(seed || 1), over: false, win: null, tick: 0, teams: [A, B], rev: [A.badges.includes("revive"), B.badges.includes("revive")], pay: [0, 0], milk: [0, 0], sacha: [null, null], centre: [0, 0], crown: [null, null], maree: [0, 0], fan: [0, 0], fanN: [0, 0], toxH: [false, false], notes: [] };
    [A, B].forEach((T, side) => { const n = T.syn, tm = tier("mystere", n.mystere || 0), z = T.units.find(x => !x.wild && LINES[x.l].sp === "unown");
      T.mys = tm >= 0 ? Math.floor(S.rng() * MYS.length) : null; T.let = z ? Math.floor(S.rng() * LET.length) : null; T.letM = z ? [1, 1.5, 2][Math.min(z.rk, 3) - 1] : 0;
      if (T.mys != null) S.notes.push({ side, s: "Mystère · " + MYS[T.mys][0] + " : " + MYS[T.mys][1](MYS[T.mys][2][tm]) }); if (z) S.notes.push({ side, s: "Zarbi tire la lettre " + "ABCDEFGH"[T.let] + " · " + LET[T.let] });
      const ts = tier("sacha", n.sacha || 0); if (ts >= 0) S.sacha[side] = { n: [1, 2, 3, 5][ts], p: [.3, .4, .5, .7][ts] }; S.centre[side] = tval("centre", n.centre || 0); });
    [A, B].forEach((T, side) => T.units.forEach(x => { const u = mkU(S, side, x, T); while (S.grid[u.R + "," + u.C]) u.C = (u.C + 1) % COLS; S.grid[u.R + "," + u.C] = u; u.pR = u.R; u.pC = u.C; S.units.push(u); }));
    S.units.forEach(u => {
      if (u.fx.clay) S.units.filter(a => a.side === u.side && dist(a, u) <= 1).forEach(a => { a.sh += a.hpm * .2; });
      if (u.fx.share) S.units.filter(a => a.side === u.side && a !== u && dist(a, u) <= 1).forEach(a => { a.atk *= 1.15; a.as *= 1.15; });
      if (u.fx.claw) u.bf.push({ k: "as", v: .6, until: 5 });
    });
    // Métamorph copie l'ennemi le plus proche (pas un boss)
    S.units.filter(u => u.sp === "ditto").forEach(u => { const e = S.units.filter(q => q.side !== u.side && !q.boss && q.sp !== "ditto").sort((a, b) => dist(a, u) - dist(b, u))[0]; if (!e) return; const k = [.8, 1, 1.25][Math.min(u.rk, 3) - 1]; Object.assign(u, { mid: e.mid, name: "Métamorph (" + e.name + ")", types: e.types, atype: e.atype, role: e.role, hpm: Math.round(e.hpm * k), atk: e.atk * k, pw: e.pw * k, def: e.def, sdf: e.sdf, as: e.as, r: e.r, phys: e.phys, mmax: e.mmax, mv: e.mv, mpa: e.mpa, leap: false }); u.hp = u.hpm; });
    [A, B].forEach((T, side) => { const F = S.units.filter(u => u.side !== side);
      if (T.mys === 1) { const m = MYS[1][2][tier("mystere", T.syn.mystere || 0)]; F.forEach(u => { u.hp -= u.hpm * m / 100 * (u.boss ? .3 : 1); }); }
      if (T.let === 6) F.forEach(u => status(S, u, "gel", 1.2 * T.letM)); });
    // synergies du set 2 : couronne, marée, crescendo, trou noir, téléportation
    [A, B].forEach((T, side) => { const n = T.syn, mine = S.units.filter(u => u.side === side && !u.wild), F = S.units.filter(u => u.side !== side);
      const tr = tier("royal", n.royal || 0); if (tr >= 0) { const c = mine.filter(u => u.syn.includes("royal")).sort((a, b) => b.rk - a.rk || b.cost - a.cost || b.hpm - a.hpm || a.id - b.id)[0]; if (c) { const m = 1 + tval("royal", n.royal) / 100; c.hpm = Math.round(c.hpm * m); c.hp = c.hpm; c.atk *= m; c.crown = 1; S.crown[side] = { u: c, a: [5, 10, 16][tr] }; S.notes.push({ side, s: "Royauté · " + c.name + " porte la couronne" }); } }
      S.maree[side] = tval("abysse", n.abysse || 0); S.fan[side] = tval("fanfare", n.fanfare || 0); S.toxH[side] = tier("toxik", n.toxik || 0) >= 1;
      const tc = tier("cauchemar", n.cauchemar || 0); if (tc >= 0 && F.length) { const L = F.slice(), by = mine.find(u => u.syn.includes("cauchemar")) || mine[0], Z = []; for (let i = 0; i < [1, 2, 3][tc] && L.length; i++) { const e = L.splice(Math.floor(S.rng() * L.length), 1)[0]; status(S, e, "dodo", [2.5, 3, 3.5][tc]); if (e.stun > 0) { e.nm = e.stun; e.nmBy = by; Z.push(e.name); } } if (Z.length) S.notes.push({ side, s: "Cauchemar · Trou Noir endort " + Z.join(", ") }); }
      const tv = tier("savant", n.savant || 0); if (tv >= 0) { const dep = u => side ? u.R - 4 : 3 - u.R;
        for (let i = 0; i < (tv >= 2 ? 2 : 1); i++) { const L = F.filter(u => !u.boss && !u.tp), back = L.slice().sort((a, b) => dep(b) - dep(a) || (RANGED[b.role] ? 1 : 0) - (RANGED[a.role] ? 1 : 0) || a.id - b.id)[0], front = L.slice().sort((a, b) => dep(a) - dep(b) || (b.role === "tank" ? 1 : 0) - (a.role === "tank" ? 1 : 0) || a.id - b.id)[0]; if (!back || !front || dep(back) <= dep(front)) break;
          const r = back.R, c = back.C; back.R = front.R; back.C = front.C; front.R = r; front.C = c; S.grid[back.R + "," + back.C] = back; S.grid[front.R + "," + front.C] = front; back.pR = back.R; back.pC = back.C; front.pR = front.R; front.pC = front.C; back.tp = front.tp = 1; S.notes.push({ side, s: "Savants · " + back.name + " est téléporté en première ligne" }); } } });
    s3Init(S, A, B);
    return S;
  }
  const ev = (S, e) => { if (S.rec) S.ev.push(e); };
  const later = (S, d, fn) => S.q.push({ t: S.t + d, fn });
  const foes = (S, u) => S.units.filter(e => e.alive && e.side !== u.side), allies = (S, u) => S.units.filter(e => e.alive && e.side === u.side);
  const tgtable = (S, e) => e.alive && e.untarg <= S.t;
  const bsum = (S, u, k) => { let v = 0; for (const b of u.bf) if (b.k === k && b.until > S.t) v += b.v; return v; };
  const ATK = (S, u) => u.atk * (1 + bsum(S, u, "atk")), AS = (S, u) => u.as * Math.max(.3, 1 + bsum(S, u, "as") + (u.bstk || 0) * (u.sy.bagarreur || 0) / 100);
  function heal(S, u, v, by) { if (!u.alive || v <= 0) return; if (u.fx.root) v *= 1.6; if (u.psnH > S.t) v *= .5; if (u.fx.oversh) { const ov = v - (u.hpm - u.hp); if (ov > 0) u.sh = Math.min(u.hpm * .3, u.sh + ov); } if (u.psn > S.t && S.toxH[1 - u.side]) v *= .6; if (u.burn > S.t) v *= .6; if (S.t > 30) v *= .5; v = Math.min(v, u.hpm - u.hp); if (v <= 0) return; u.hp += v; if (by) by.healed += v; ev(S, { k: "heal", u: u.id, v }); }
  function status(S, t, k, d) { if (!t.alive) return; if (t.fx.goggles) { ev(S, { k: "txt", u: t.id, s: "Immunisé" }); return; } if (t.boss) d *= .4; t.stun = Math.max(t.stun, S.t + d); t.stk = k; ev(S, { k: "status", u: t.id, s: k, d }); }
  function dmg(S, src, t, amt, o) {
    o = o || {}; if (!t.alive || amt <= 0 || t.inv > S.t) return 0;
    if (t.disg && !o.dot) { t.disg = 0; t.mid = "778b"; ev(S, { k: "txt", u: t.id, s: "Déguisement !" }); return 0; }
    if (o.basic) { if (t.fx.balloon && S.t < 5) { ev(S, { k: "txt", u: t.id, s: "Raté" }); return 0; } if (t.dodge && S.rng() < t.dodge) { ev(S, { k: "txt", u: t.id, s: "Esquive" }); if (t.fx.dodgeheal) heal(S, t, t.hpm * .06, t); return 0; } }
    let crit = false, m = 1;
    if (!o.dot) {
      if (S.rng() < src.crit) { crit = true; amt *= src.critd; }
      if (src.sy.embu && !src.embS[t.id]) { src.embS[t.id] = 1; if (!crit) { crit = true; amt *= src.critd; } amt *= 1 + src.sy.embu / 100; }
      m = effm(o.type || src.atype, t.types); if (m > 1 && src.fx.belt) m *= 1.3; if (m > 1 && src.effb) m *= 1.25; amt *= m;
      if (o.basic && src.sy.masto) amt += src.hpm * src.sy.masto / 100;
      amt *= 100 / (100 + Math.max(0, src.phys ? t.def : t.sdf) * (src.fx.pierce ? .4 : 1)); amt *= src.amp;
      if (o.move) { if (src.fx.giant && t.hp > t.hpm * .6) amt *= 1.3; if (t.fx.magres) amt *= .65; }
      if (src.fx.flame2 && t.burn > S.t) amt *= 1.2; if (src.fx.abshield && src.sh > 0) amt *= 1.3;
      if (src.sy.starter && src.hp < src.hpm * .4) amt *= 1 + src.sy.starter / 100;
      if (o.basic && (src.sy.dojo || src.fx.metro)) { if (src.cT === t.id) src.cN = Math.min(5, (src.cN || 0) + 1); else { src.cT = t.id; src.cN = 0; } amt *= 1 + src.cN * ((src.sy.dojo || 0) + (src.fx.metro ? 10 : 0)) / 100; }
      { const cr = S.crown[src.side]; if (cr && cr.u.alive) amt *= 1 + cr.a / 100; }
      if (src.sy.sniper) amt *= 1 + dist(src, t) * src.sy.sniper / 100; if (src.sy.predateur && t.hp < t.hpm * .5) amt *= 1 + src.sy.predateur / 100; amt = Math.max(1, amt - t.flat);
    }
    amt *= 1 - t.red; if (S.t > 30) amt *= 1 + (S.t - 30) * .08;
    if (t.hexT > S.t) amt *= 1 + t.hexV / 100;
    if (t.sy.recif && S.units.some(a => a.alive && a.side === t.side && a !== t && a.sy.recif && dist(a, t) <= 1)) amt *= 1 - t.sy.recif / 100;
    if (t.sh > 0) { const a = Math.min(t.sh, amt); t.sh -= a; amt -= a; if (a > 0) ev(S, { k: "sh", u: t.id }); }
    if (amt > 0 && t.fb && !t.fbU && amt >= t.hp) { t.fbU = 1; if (S.rng() < .25) { amt = t.hp - 1; t.untarg = S.t + .6; ev(S, { k: "txt", u: t.id, s: "Bandeau !" }); } }
    if (amt > 0 && t.fx.sash && !t.sashed && amt >= t.hp) { t.sashed = 1; amt = t.hp - 1; t.untarg = S.t + 1; ev(S, { k: "txt", u: t.id, s: "Ceinture Force !" }); }
    if (amt > 0 && t.sy.abri && !t.abriU && t.hp - amt < t.hpm * .5) { t.abriU = 1; t.inv = S.t + t.sy.abri; amt = Math.max(0, t.hp - t.hpm * .5); ev(S, { k: "txt", u: t.id, s: "Abri !" }); ev(S, { k: "fx", f: "shield", a: t.id, b: t.id, type: "normal" }); }
    if (amt >= t.hp && amt > 0) {   // coups fatals : Ceinture Force du set 3, Increvables, Dernier souffle des Hantés
      if (t.fx.sash2 && !t.sashed) { t.sashed = 1; amt = t.hp - 1; t.untarg = S.t + 2; later(S, .05, () => heal(S, t, t.hpm * .3, t)); ev(S, { k: "txt", u: t.id, s: "Ceinture Force !" }); }
      else if (t.agI && !t.agIU) { t.agIU = 1; amt = t.hp - 1; t.untarg = S.t + 1; ev(S, { k: "txt", u: t.id, s: "Increvable !" }); }
      else if (t.sy.hante && !t.gst) { t.gst = 1; amt = t.hp - 1; t.inv = S.t + t.sy.hante; t.gT = S.t + t.sy.hante; ev(S, { k: "txt", u: t.id, s: "Dernier souffle" }); }
    }
    t.hp -= amt; src.dealt += amt; t.taken += amt;
    if (!o.dot) { if (t.role === "tank") t.mana = Math.min(t.mmax, t.mana + Math.min(15, amt / t.hpm * 80)); t.hurtT = S.t; }
    ev(S, { k: "dmg", u: t.id, v: amt, crit, m, dot: !!o.dot });
    if (!o.dot && src.alive) {
      if (src.vamp || src.soloV) heal(S, src, amt * (src.vamp + (src.soloV || 0)), src);
      const cl = t.fx.clear;
      if (src.sy.braise && t.alive) { t.brz = (t.brz || 0) + 1; if (t.brz >= 4) { t.brz = 0; const d = t.hpm * src.sy.braise / 100 * (t.boss ? .25 : 1); ev(S, { k: "fx", f: "ring", r: 1.5, type: "fire", a: src.id, b: t.id }); near(S, foes(S, src), t.R, t.C, 1).forEach(e => dmg(S, src, e, e.boss ? Math.min(d, e.hpm * .02) : d, { dot: true })); } }
      if (o.move && src.sy.hex && !cl) { t.hexV = Math.max(t.hexT > S.t ? t.hexV : 0, src.sy.hex); t.hexT = S.t + 6; }
      if (src.sy.givre && t.alive && !cl) { t.gvN = (t.gvN || 0) + 1; if (t.gvN >= 4) { t.gvN = 0; t.bf = t.bf.filter(b => !b.gv); status(S, t, "gel", 1.5); } else t.bf.push({ k: "as", v: -src.sy.givre / 100, until: S.t + 4, gv: 1 }); }
      if (src.fx.flame2 && !cl) { t.burn = S.t + 4; t.burnV = Math.max(t.burnV, 2); t.burnBy = src; }
      if (o.move && src.fx.sludge2 && !cl) { t.psn = S.t + 6; t.psnN = 3; t.psnV = Math.max(t.psnV, 1.5); t.psnBy = src; t.psnH = S.t + 6; }
      if (crit && src.fx.bleed && !cl) { t.bleed = S.t + 3; t.bleedBy = src; }
      if ((crit || m > 1) && t.fx.enigma && S.t >= (t.enT || 0)) { t.enT = S.t + 2; heal(S, t, t.hpm * .12, t); }
      if (o.basic && !o.re) {
        if (src.sy.brise && !cl && (t.brN || 0) < 5) { t.brN = (t.brN || 0) + 1; t.def -= src.sy.brise; t.sdf -= src.sy.brise; }
        if (src.sy.obus) { src.obN = (src.obN || 0) + 1; if (src.obN % 3 === 0) { ev(S, { k: "fx", f: "ring", r: 1.5, type: src.atype, a: src.id, b: t.id }); near(S, foes(S, src), t.R, t.C, 1).forEach(e => dmg(S, src, e, ATK(S, src) * src.sy.obus / 100, { re: 1 })); } }
        if (src.fx.cleave) near(S, foes(S, src), t.R, t.C, 1).forEach(e => { if (e !== t) dmg(S, src, e, ATK(S, src) * .5, { re: 1 }); });
        if (src.fx.flinch2 && S.rng() < .25) status(S, t, "étourdi", 1);
        if (t.sy.epine && src.alive) dmg(S, t, src, amt * t.sy.epine / 100, { dot: true });
        if (t.fx.thorns2 && src.r <= 1 && src.alive) dmg(S, t, src, src.hpm * .06 * (src.boss ? .1 : 1), { dot: true });
      }
      if (src.sy.fire || src.fx.flame) { t.burn = S.t + 3; t.burnV = Math.max(t.burnV, src.sy.fire || 1); t.burnBy = src; }
      if (src.sy.poison || (o.move && src.fx.sludge)) { t.psn = S.t + 4; t.psnN = Math.min(3, (t.psnN || 0) + 1); t.psnV = Math.max(t.psnV, src.sy.poison || .8); t.psnBy = src; }
      if (o.basic) {
        if (src.sy.ice && S.t > t.iceT && S.rng() < src.sy.ice / 100) { t.iceT = S.t + 3; status(S, t, "gel", 1); }
        if (src.fx.flinch && S.rng() < .15) status(S, t, "peur", .8);
        if (t.fx.thorns && src.r <= 1 && !o.re) dmg(S, t, src, t.hpm * .04, { dot: true });
      }
      if (m > 1 && t.fx.policy && !t.pol) { t.pol = 1; t.atk *= 1.5; t.ap += .5; ev(S, { k: "txt", u: t.id, s: "Vulné-Assurance !" }); }
    }
    if (t.alive && t.hp > 0) {
      if (t.fx.sitrus && !t.sit && t.hp < t.hpm * .5) { t.sit = 1; heal(S, t, t.hpm * .3, t); }
      if (t.fx.sitrus2 && !t.sit2 && t.hp < t.hpm * .5) { t.sit2 = 1; heal(S, t, t.hpm * .45, t); t.as *= 1.3; }
      if (t.agS && !t.agSU && t.hp < t.hpm * .4) { t.agSU = 1; heal(S, t, t.hpm * .25, t); }
      if (t.fx.eject && !t.ejU && t.hp < t.hpm * .35) { t.ejU = 1; t.untarg = S.t + 2; heal(S, t, t.hpm * .3, t); const f = freeNear(S, t.side ? 0 : ROWS - 1, t.C); if (f) place(S, t, f[0], f[1], true); ev(S, { k: "txt", u: t.id, s: "Bouton Fuite !" }); }
      if (t.sy.ghost && !t.gh && t.hp < t.hpm * .4) { t.gh = 1; t.untarg = S.t + t.sy.ghost; heal(S, t, t.hpm * t.sy.ghost * .08, t); ev(S, { k: "txt", u: t.id, s: "Disparaît…" }); }
    }
    if (t.hp <= 0) kill(S, t, src);
    return amt;
  }
  function kill(S, t, src) {
    const sa = S.sacha[t.side]; if (sa && sa.n > 0 && !t.wild && t.syn.includes("sacha")) { sa.n--; t.hp = t.hpm * sa.p; t.untarg = S.t + 1; t.burn = t.psn = 0; ev(S, { k: "txt", u: t.id, s: "Jamais vaincu !" }); return; }
    if (S.rev[t.side] && !t.wild && !t.gst && !t.clone) { S.rev[t.side] = false; t.hp = t.hpm * .4; t.untarg = S.t + 1; t.burn = t.psn = 0; ev(S, { k: "txt", u: t.id, s: "Rappel !" }); return; }
    if (src && src !== t) src.kos++; t.alive = false; t.hp = 0; if (S.grid[t.R + "," + t.C] === t) delete S.grid[t.R + "," + t.C]; ev(S, { k: "faint", u: t.id });
    if (t.sy.rocket) { ev(S, { k: "fx", f: "ring", self: 1, r: t.sy.rocketR + .5, type: "poison", a: t.id, b: t.id }); ev(S, { k: "txt", u: t.id, s: "Vers d'autres cieux !" }); near(S, foes(S, t), t.R, t.C, t.sy.rocketR).forEach(e => dmg(S, t, e, t.hpm * t.sy.rocket / 100, { dot: true })); }
    if (src && src.alive && src.sp === "bond") src.mana = src.mmax;
    if (t.seed) { const sd = t.seed, e = S.units.filter(q => q.alive && q.side === t.side && !q.seed)[0]; t.seed = null; if (e) e.seed = sd; }
    if (t.fx.ash) S.units.forEach(a => { if (a.alive && a.side === t.side) { heal(S, a, a.hpm * .3, t); ev(S, { k: "fx", f: "heal", a: a.id, b: a.id, type: "fire" }); } });
    if (src && src !== t && src.alive) {
      if (t.fx.knot) dmg(S, t, src, src.hpm * .4 * (src.boss ? .1 : 1), { dot: true });
      if (src.sy.glou) { const m = 1 + src.sy.glou / 100; src.hpm = Math.round(src.hpm * m); src.atk *= m; heal(S, src, src.hpm * .2, src); ev(S, { k: "txt", u: src.id, s: "Miam !" }); }
      if (src.agT) heal(S, src, src.hpm * .2, src);
      if (src.fx.reset) { src.mana = src.mmax; src.atk *= 1.12; } if (src.fx.claw2) src.bf.push({ k: "as", v: 1, until: S.t + 3 });
      if (src.fx.luck && S.luck && S.luck[src.side] < 3) { S.luck[src.side]++; S.pay[src.side]++; ev(S, { k: "txt", u: src.id, s: "+1 or" }); }
    }
    if (src && src.alive && src.sy.ombre) { src.untarg = Math.max(src.untarg, S.t + 1); src.bf.push({ k: "as", v: src.sy.ombre / 100, until: S.t + 4 }); }
  }
  const near = (S, list, R, C, r) => list.filter(e => hd(e.R, e.C, R, C) <= r);
  function freeNear(S, R, C) { let best = null, bd = 99; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { if (S.grid[r + "," + c]) continue; const d = hd(r, c, R, C); if (d >= 1 && d < bd) { bd = d; best = [r, c]; } } return best; }
  function place(S, u, r, c, jump) { if (S.grid[u.R + "," + u.C] === u) delete S.grid[u.R + "," + u.C]; u.pR = u.R; u.pC = u.C; u.R = r; u.C = c; S.grid[r + "," + c] = u; u.mvp = 0; u.mvd = jump ? .28 : .3; u.jump = !!jump; }
  function cast(S, u, t) {
    const mv = u.mv, lock = .55; u.mana = Math.max(u.fx.elixir ? 20 : 0, u.fx.elixir2 ? 30 : 0, u.agB ? 25 : 0);
    if (u.fx.elixir2) S.units.forEach(a => { if (a.alive && a.side === u.side && a !== u && a.mmax && dist(a, u) <= 1) a.mana = Math.min(a.mmax, a.mana + 12); });
    if (u.fx.spray) u.ap += .18;
    if (!u.echoing) {
      if (u.sy.fos) allies(S, u).forEach(a => { if (a.sy.fos && (a.foN || 0) < 8) { a.foN = (a.foN || 0) + 1; a.amp *= 1 + a.sy.fos / 100; a.as *= 1 + a.sy.fos / 200; } });
      const vv = S.volt ? S.volt[u.side] : 0; if (vv && !u.wild) { S.dyn[u.side]++; if (S.dyn[u.side] % 3 === 0) later(S, .35, () => { const L = shuf(foes(S, u), S.rng).slice(0, 2); L.forEach(e => dmg(S, u, e, u.pw * vv / 100, { type: "electric" })); if (L.length) ev(S, { k: "fx", f: "chain", a: u.id, b: L[0].id, type: "electric", ids: L.map(e => e.id) }); }); }
      if (u.sy.echo) later(S, .9, () => { if (!u.alive || u.stun > S.t) return; const ap = u.ap, mn = u.mana; u.echoing = 1; u.ap = ap * u.sy.echo / 100; cast(S, u, u.tgt && u.tgt.alive ? u.tgt : t); u.mana = mn; later(S, .35, () => { u.ap += ap - ap * u.sy.echo / 100; u.echoing = 0; }); });
    } u.busy = S.t + lock; u.act = "cast"; u.actT = S.t; u.actD = lock; u.next = Math.max(u.next, S.t + lock);
    ev(S, { k: "cast", u: u.id, n: mv[0] }); if (u.sp === "payday" && S.pay[u.side] < 2) { S.pay[u.side]++; ev(S, { k: "txt", u: u.id, s: "+1 or" }); }
    if (u.sp === "milk" && S.milk[u.side] < 2) { S.milk[u.side]++; ev(S, { k: "txt", u: u.id, s: "+1 PV" }); }
    if (u.sy.concours) allies(S, u).forEach(a => { if (a !== u && a.mmax) a.mana = Math.min(a.mmax, a.mana + u.sy.concours); }); if (u.sy.survolte) u.bf.push({ k: "as", v: u.sy.survolte / 100, until: S.t + 4 });
    later(S, .3, () => {
      if (!u.alive) return; let P = u.pw * mv[2] * u.ap, x = mv[3], k = mv[1]; const F = foes(S, u), O = { move: true };
      if (k === "metro") { const o = [["aoe", 0, 1], ["chain", 4, .9], ["line", 0, 1.1], ["sleep", 1.5, .6], ["healall", 0, 1.3]][Math.floor(S.rng() * 5)]; k = o[0]; x = o[1]; P *= o[2]; }
      if (!t || !t.alive || !tgtable(S, t)) { t = F.filter(e => tgtable(S, e)).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (!t && !["heal", "healall", "shield", "selfheal", "buffall"].includes(k)) return; }
      const fxE = (kind, o) => ev(S, Object.assign({ k: "fx", f: kind, type: u.atype, a: u.id, b: t ? t.id : 0 }, o || {}));
      if (k === "strike") { fxE("hit"); dmg(S, u, t, P, O); }
      else if (k === "aoe") { fxE("ring", { r: 1.5 }); near(S, F, t.R, t.C, 1).forEach(e => dmg(S, u, e, P, O)); }
      else if (k === "nova") { fxE("ring", { self: 1, r: u.boss ? 2.5 : 1.5 }); near(S, F, u.R, u.C, u.boss ? 2 : 1).forEach(e => dmg(S, u, e, P, O)); }
      else if (k === "line") { const [ax, ay] = hx(u.R, u.C), [bx, by] = hx(t.R, t.C), L = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / L, dy = (by - ay) / L; fxE("beam", { dx, dy }); F.forEach(e => { const [ex, ey] = hx(e.R, e.C), pr = (ex - ax) * dx + (ey - ay) * dy, pd = Math.abs((ex - ax) * dy - (ey - ay) * dx); if (pr > 0 && pr < 7 && pd < .6) dmg(S, u, e, P, O); }); }
      else if (k === "chain") { const hit = [t]; let cur = t, p = P; dmg(S, u, t, p, O); for (let i = 0; i < x; i++) { const nx = F.filter(e => e.alive && !hit.includes(e) && dist(e, cur) <= 3).sort((a, b) => dist(a, cur) - dist(b, cur))[0]; if (!nx) break; p *= .85; hit.push(nx); dmg(S, u, nx, p, O); cur = nx; } fxE("chain", { ids: hit.map(e => e.id) }); }
      else if (k === "drain") { fxE("hit"); const d = dmg(S, u, t, P, O); heal(S, u, d * x, u); }
      else if (k === "heal") { const a = allies(S, u).sort((p, q) => p.hp / p.hpm - q.hp / q.hpm)[0]; if (a) { heal(S, a, P, u); ev(S, { k: "fx", f: "heal", a: a.id, b: a.id, type: u.atype }); } }
      else if (k === "healall") allies(S, u).forEach(a => { heal(S, a, P * .6, u); ev(S, { k: "fx", f: "heal", a: a.id, b: a.id, type: u.atype }); });
      else if (k === "shield") { u.sh += u.hpm * mv[2] * u.ap; ev(S, { k: "fx", f: "shield", a: u.id, b: u.id, type: u.atype }); }
      else if (k === "shieldhit") { fxE("hit"); dmg(S, u, t, P, O); u.sh += u.hpm * x * u.ap; ev(S, { k: "fx", f: "shield", a: u.id, b: u.id, type: u.atype }); }
      else if (k === "stun") { fxE("hit"); dmg(S, u, t, P, O); status(S, t, "étourdi", x); }
      else if (k === "sleep") { fxE("ring", { r: 1.5 }); near(S, F, t.R, t.C, 1).forEach(e => { dmg(S, u, e, P, O); status(S, e, stOf(u.atype), x); }); }
      else if (k === "dot") { fxE("ring", { r: 1.5 }); const ps = psnOf(u.atype); near(S, F, t.R, t.C, 1).forEach(e => { dmg(S, u, e, P, O); if (!e.alive) return; if (ps) { e.psn = S.t + x; e.psnN = 3; e.psnV = Math.max(e.psnV, 1); e.psnBy = u; } else { e.burn = S.t + x; e.burnV = Math.max(e.burnV, 2); e.burnBy = u; } }); }
      else if (k === "dash") { const far = F.filter(e => tgtable(S, e)).sort((a, b) => dist(b, u) - dist(a, u))[0] || t, fr = NB[far.R & 1].map(([dr, dc]) => [far.R + dr, far.C + dc]).filter(([r, c]) => inB(r, c) && !S.grid[r + "," + c])[0]; if (fr && dist(far, u) > 1) place(S, u, fr[0], fr[1], true); u.tgt = far; later(S, .25, () => { if (u.alive && far.alive) { ev(S, { k: "fx", f: "hit", a: u.id, b: far.id, type: u.atype }); dmg(S, u, far, P, O); } }); }
      else if (k === "multi") for (let i = 0; i < x; i++) later(S, i * .14, () => { const e = t.alive ? t : foes(S, u).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (u.alive && e) { ev(S, { k: "fx", f: "hit", a: u.id, b: e.id, type: u.atype }); dmg(S, u, e, P, O); } });
      else if (k === "buffhit") { fxE("hit"); dmg(S, u, t, P, O); u.atk *= 1 + x; ev(S, { k: "fx", f: "shield", a: u.id, b: u.id, type: u.atype }); }
      else if (k === "selfheal") { heal(S, u, u.hpm * mv[2] * u.ap, u); ev(S, { k: "fx", f: "heal", a: u.id, b: u.id, type: u.atype }); }
      else if (k === "buffall") allies(S, u).forEach(a => { a.bf.push({ k: "atk", v: mv[2], until: S.t + 5 }, { k: "as", v: mv[2], until: S.t + 5 }); ev(S, { k: "fx", f: "shield", a: a.id, b: a.id, type: u.atype }); });
    });
  }
  function attack(S, u, t) {
    const as = AS(S, u), lock = Math.min(.45, .55 / as), ranged = u.r > 1, d = lock * .5 + (ranged ? dist(u, t) * .06 : 0);
    u.next = S.t + 1 / as; u.busy = S.t + lock; u.act = "atk"; u.actT = S.t; u.actD = lock; u.hits++; if (u.sy.bagarreur && (u.bstk || 0) < 8) u.bstk = (u.bstk || 0) + 1; if (u.fx.rage && (u.rgN || 0) < 12) { u.rgN = (u.rgN || 0) + 1; u.as *= 1.05; }
    if (ranged) ev(S, { k: "proj", a: u.id, b: t.id, t0: S.t + lock * .5, t1: S.t + d, type: u.atype });
    later(S, d, () => {
      if (!u.alive && !ranged) return; if (u.sy.bluff && !u.bluffU && t.alive) { u.bluffU = 1; status(S, t, "peur", u.sy.bluff); } dmg(S, u, t, ATK(S, u), { basic: true }); if (u.alive) u.mana = Math.min(u.mmax, u.mana + u.mpa + (u.fx.shojin ? 6 : 0));
      if (u.alive && u.fx.dbl && t.alive && S.rng() < .35) later(S, .12, () => { if (u.alive && t.alive) { ev(S, { k: "fx", f: "hit", a: u.id, b: t.id, type: u.atype }); dmg(S, u, t, ATK(S, u), { basic: true }); } });
      if (u.alive && u.sy.electric && u.hits % 3 === 0) { const L = foes(S, u).sort((a, b) => dist(a, t) - dist(b, t)).slice(0, u.sy.electric); L.forEach(e => dmg(S, u, e, ATK(S, u) * .6, { type: "electric" })); if (L.length) ev(S, { k: "fx", f: "chain", a: u.id, b: L[0].id, type: "electric", ids: L.map(e => e.id) }); }
    });
  }
  function moveToward(S, u, t) {
    // parcours en largeur vers la case libre la plus proche d'où la cible est à portée
    const st = u.R + "," + u.C, prev = { [st]: null }, Q = [[u.R, u.C]]; let goal = null;
    for (let i = 0; i < Q.length && !goal; i++) { const [r, c] = Q[i]; for (const [dr, dc] of NB[r & 1]) { const nr = r + dr, nc = c + dc, k = nr + "," + nc; if (!inB(nr, nc) || k in prev || S.grid[k]) continue; prev[k] = r + "," + c; if (hd(nr, nc, t.R, t.C) <= u.r) { goal = k; break; } Q.push([nr, nc]); } }
    let k = goal; if (!k) { let bd = dist(u, t); for (const [dr, dc] of NB[u.R & 1]) { const nr = u.R + dr, nc = u.C + dc; if (inB(nr, nc) && !S.grid[nr + "," + nc] && hd(nr, nc, t.R, t.C) < bd) { bd = hd(nr, nc, t.R, t.C); k = nr + "," + nc; } } if (!k) return; }
    else while (prev[k] !== st) k = prev[k];
    const [r, c] = k.split(",").map(Number); place(S, u, r, c); u.act = "walk"; u.face = [r, c];
  }
  function step(S) {
    S.t += DT; S.tick++;
    if (S.q.length) { const due = S.q.filter(e => e.t <= S.t); if (due.length) { S.q = S.q.filter(e => e.t > S.t); due.forEach(e => e.fn()); } }
    if (!S.leapt && S.t >= .3) { S.leapt = true; S.units.filter(u => u.alive && u.leap).forEach(u => { const F = foes(S, u); if (!F.length) return; const far = F.sort((a, b) => dist(b, u) - dist(a, u))[0], fr = NB[far.R & 1].map(([dr, dc]) => [far.R + dr, far.C + dc]).filter(([r, c]) => inB(r, c) && !S.grid[r + "," + c]).sort((a, b) => (u.side ? b[0] - a[0] : a[0] - b[0]))[0]; if (fr) { place(S, u, fr[0], fr[1], true); u.tgt = far; u.busy = S.t + .3; } }); }
    const sec = S.tick % 20 === 0, two = S.tick % 40 === 0;
    if (S.tick % 80 === 0) [0, 1].forEach(sd => { if (!S.centre[sd]) return; const a = S.units.filter(u => u.alive && u.side === sd && u.hp < u.hpm).sort((p, q) => p.hp / p.hpm - q.hp / q.hpm)[0]; if (a) { heal(S, a, a.hpm * S.centre[sd] / 100, a); ev(S, { k: "fx", f: "heal", a: a.id, b: a.id, type: "fairy" }); } });
    if (S.tick % 120 === 0) [0, 1].forEach(sd => { const v = S.maree[sd]; if (!v) return; const m = S.units.find(u => u.alive && u.side === sd && u.syn.includes("abysse")); if (!m) return; ev(S, { k: "fx", f: "ring", self: 1, r: 4.5, type: "water", a: m.id, b: m.id }); foes(S, m).forEach(e => dmg(S, m, e, e.hpm * v / 100 * (e.boss ? .25 : 1), { dot: true })); });
    if (S.tick % 60 === 0) [0, 1].forEach(sd => { const v = S.fan[sd]; if (!v || S.fanN[sd] >= 8) return; S.fanN[sd]++; S.units.forEach(u => { if (u.alive && u.side === sd) u.as *= 1 + v / 100; }); });
    if (S.tick % 120 === 0) S.units.forEach(u => { if (u.alive && u.sy.mach) u.sh = Math.max(u.sh, u.hpm * u.sy.mach / 100); });
    if (S.tick % 80 === 0) S.units.forEach(u => { if (u.alive && u.sy.titan && (u.tiN || 0) < 6) { u.tiN = (u.tiN || 0) + 1; u.amp *= 1 + u.sy.titan / 100; } });
    if (S.storm && S.tick % 100 === 0) S.storm.forEach(sd => { const by = S.units.find(u => u.alive && u.side === sd), e = S.units.filter(u => u.alive && u.side !== sd && tgtable(S, u)).sort((a, b) => b.hp - a.hp)[0]; if (!by || !e) return; ev(S, { k: "fx", f: "chain", a: by.id, b: e.id, type: "electric", ids: [e.id] }); dmg(S, by, e, e.hpm * .12 * (e.boss ? .25 : 1), { dot: true }); status(S, e, "para", .5); });
    for (const u of S.units) {
      if (!u.alive) continue;
      if (u.gT && S.t >= u.gT) { u.inv = 0; u.gT = 0; kill(S, u, null); continue; }
      if (u.mvp < 1) u.mvp = Math.min(1, u.mvp + DT / u.mvd);
      if (sec) {
        if (u.fx.clear) { u.burn = 0; u.psn = 0; }
        if (u.zz) heal(S, u, u.hpm * .05, u);
        if (u.fx.regen2) heal(S, u, u.hpm * .03, u); if (u.fx.dew && u.mmax) u.mana = Math.min(u.mmax, u.mana + 4);
        if (u.fx.orb2 && u.hp > u.hpm * .05) u.hp -= u.hpm * .015;
        if (u.sy.aura) S.units.forEach(a => { if (a.alive && a.side === u.side && a !== u && a.hp < a.hpm && dist(a, u) <= 1) heal(S, a, a.hpm * u.sy.aura / 100, u); });
        if (u.sy.solo) { const alone = !S.units.some(a => a.alive && a.side === u.side && a !== u && dist(a, u) <= 1); u.soloV = alone ? u.sy.solo / 300 : 0; if (alone) u.bf.push({ k: "as", v: u.sy.solo / 100, until: S.t + 1.04 }); }
        if (u.seed && S.t > 12) u.seed = null; if (u.seed) { const sd = u.seed, d = dmg(S, sd.by, u, u.hpm * sd.v / 100 * (u.boss ? .25 : 1), { dot: true }), a = S.units.filter(q => q.alive && q.side === sd.by.side && q.hp < q.hpm).sort((p, q) => p.hp / p.hpm - q.hp / q.hpm)[0]; if (a && d > 0) heal(S, a, d, sd.by); if (!u.alive) continue; }
        if (u.bleed > S.t) { dmg(S, u.bleedBy || u, u, u.hpm * .03 * (u.boss ? .25 : 1), { dot: true }); if (!u.alive) continue; }
        if (u.fx.goggles) { u.burn = 0; u.psn = 0; }
        if (u.nm > S.t) { dmg(S, u.nmBy || u, u, u.hpm * .05 * (u.boss ? .25 : 1), { dot: true }); if (!u.alive) continue; }
        if (u.regen) heal(S, u, u.hpm * u.regen / 100, u); if (u.regenB && S.t <= 8) heal(S, u, u.hpm * .02, u);
        if (u.fx.regen) heal(S, u, u.hpm * .015, u);
        const cap = u.boss ? .25 : 1;
        if (u.burn > S.t) dmg(S, u.burnBy || u, u, u.hpm * u.burnV / 100 * cap, { dot: true }); else u.burnV = 0;
        if (u.alive && u.psn > S.t) dmg(S, u.psnBy || u, u, u.hpm * u.psnV * u.psnN / 100 * cap, { dot: true }); else { u.psnN = 0; u.psnV = 0; }
        if (!u.alive) continue;
      }
      if (two && u.sy.water && u.mmax) u.mana = Math.min(u.mmax, u.mana + u.sy.water);
      if (sec && u.mmax) { if (u.role === "caster") u.mana = Math.min(u.mmax, u.mana + 2); else if (u.role === "specialist") u.mana = Math.min(u.mmax, u.mana + 25); }
      if (u.stun > S.t) { u.act = "stun"; continue; }
      if (u.busy > S.t || u.mvp < 1) continue;
      if (u.act !== "idle") { u.act = "idle"; u.actT = S.t; }
      let t = u.tgt;
      if (!t || !tgtable(S, t) || dist(u, t) > u.r) { const F = foes(S, u).filter(e => tgtable(S, e)); if (!F.length) continue; let bd = 99; t = null; for (const e of F) { const d = dist(u, e) + (e.role === "tank" ? -.3 : e.role === "assassin" ? .3 : 0) + (e.sp === "taunt" || e.fx.taunt ? -1.6 : 0); if (d < bd || (d === bd && e.id < t.id)) { bd = d; t = e; } } u.tgt = t; }
      if (dist(u, t) <= u.r) { u.face = [t.R, t.C]; if (u.mv && u.mana >= u.mmax) cast(S, u, t); else if (S.t >= u.next) attack(S, u, t); }
      else moveToward(S, u, t);
    }
    const a = S.units.some(u => u.alive && u.side === 0), b = S.units.some(u => u.alive && u.side === 1);
    if (!a || !b) { S.over = true; S.win = a ? 0 : b ? 1 : -1; }
    else if (S.t >= 45) { S.over = true; const f = s => { const L = S.units.filter(u => u.side === s); return L.reduce((x, u) => x + (u.alive ? u.hp : 0), 0) / Math.max(1, L.reduce((x, u) => x + u.hpm, 0)); }; S.win = f(0) > f(1) ? 0 : f(1) > f(0) ? 1 : -1; S.timeout = true; }
  }
  function simRun(A, B, seed) { const S = simInit(A, B, seed); let n = 0; while (!S.over && n++ < 1200) step(S); return S; }

  // ---------- set 3 : effets des synergies et des améliorations sur une unité (appelé par mkU) ; renvoie une part de bouclier ----------
  function s3U(u, x, T, n, ti, v, inS, hc, B) {
    let sh = 0; const cx = T.cx || {}, has = id => B.includes(id);
    if (inS("fossile")) u.sy.fos = v("fossile"); if (inS("glouton")) u.sy.glou = v("glouton"); if (inS("recif")) u.sy.recif = v("recif"); if (inS("brasier")) u.sy.braise = v("brasier");
    if (inS("hante")) u.sy.hante = v("hante"); if (inS("machine")) { u.sy.mach = v("machine"); sh += v("machine") / 100; } if (inS("sorcier")) u.sy.hex = v("sorcier");
    if (inS("horde")) { const m = 1 + v("horde") * (n.horde || 0) / 100; u.hpm *= m; u.atk *= m; }
    if (inS("dormeur")) u.sy.dodo = v("dormeur"); if (inS("glacier")) u.sy.givre = v("glacier");
    if (ti("legende") >= 0) { u.amp *= 1 + v("legende") / 500; if (u.syn.includes("legende")) { const m = 1 + v("legende") / 100; u.hpm *= m; u.atk *= m; u.pw *= m; } }
    if (hc("rempart")) { u.def += v("rempart"); u.sdf += v("rempart"); u.sy.epine = v("rempart"); }
    if (hc("briseur")) u.sy.brise = v("briseur"); if (hc("chasseur")) { u.sy.embu = v("chasseur"); u.embS = {}; } if (hc("artilleur")) u.sy.obus = v("artilleur");
    if (hc("arcaniste")) u.sy.echo = v("arcaniste"); if (hc("soigneur")) u.sy.aura = v("soigneur"); if (hc("duelliste")) u.sy.solo = v("duelliste");
    if (hc("mastodonte")) { u.hpm *= 1 + v("mastodonte") / 100; u.sy.masto = [1.5, 2.5][ti("mastodonte")]; }
    // améliorations
    const row = x.r || 0, full = u.it.filter(id => ITEM[id] && ITEM[id].mk).length, act = cx.act || 0;
    if (has("a_first")) { if (row === 0) u.hpm *= 1.18; if (row === 3) { u.atk *= 1.15; u.ap += .15; } }
    if (has("a_sitrus")) u.agS = 1; if (has("a_thrill")) u.agT = 1; if (has("a_immortal")) u.agI = 1; if (has("a_battery")) u.agB = 1;
    if (has("a_bench")) { const m = 1 + .02 * (cx.bn || 0); u.atk *= m; u.ap += .02 * (cx.bn || 0); }
    if (has("a_item1") && u.it.length) { u.hpm += 150; u.as *= 1.1; }
    if (has("a_noitem") && !u.it.length) { u.hpm *= 1.25; u.atk *= 1.15; u.ap += .15; }
    if (has("a_speed")) u.bf.push({ k: "as", v: .35, until: 6 }); if (has("a_mana")) u.mana += 20;
    if (has("a_low") && (cx.php || 100) < 50) u.amp *= 1.18;
    if (has("a_crit")) { u.crit += .15; u.critd += .2; } if (has("a_wall")) sh += .2;
    if (has("a_plume") && u.cost <= 2) { u.hpm *= 1.2; u.as *= 1.3; }
    if (has("a_range") && u.r > 1) { u.r += 1; u.amp *= 1.1; }
    if (has("a_twin") && T.units.filter(y => !y.wild && pk(y.l) === pk(x.l)).length === 2) { u.hpm *= 1.3; u.atk *= 1.3; u.ap += .3; }
    if (has("a_trait")) { u.amp *= 1 + .04 * act; u.hpm *= 1 + .03 * act; }
    if (has("a_none") && !(ti(u.cl) >= 0) && !u.syn.some(k => ti(k) >= 0)) { u.hpm *= 1.45; u.as *= 1.45; }
    if (has("a_vamp")) u.vamp += .12; if (has("a_item2") && full) { u.hpm *= 1 + .08 * full; u.atk *= 1 + .08 * full; }
    if (has("a_double")) { u.amp *= 1.35; u.red -= .15; } if (has("a_fullmana")) { u.ap += .25; u.agM = 1; }
    if (has("a_tiny")) u.hpm *= 1.1; if (has("a_tide")) u.amp *= 1 + .02 * (cx.tide || 0);
    if (has("a_three") && u.rk >= 3) { u.hpm *= 1.5; u.atk *= 1.5; u.ap += .5; }
    return sh;
  }
  // début du combat : objets et synergies qui dépendent du placement, améliorations d'équipe
  function s3Init(S, A, B) {
    S.dyn = [0, 0]; S.volt = [0, 0]; S.luck = [0, 0];
    S.units.forEach(u => {
      const nb = () => S.units.filter(a => a.side === u.side && a !== u && dist(a, u) <= 1);
      if (u.fx.clay2) { const f = () => S.units.filter(a => a.alive && a.side === u.side && dist(a, u) <= 1).forEach(a => { a.sh += a.hpm * .3; ev(S, { k: "fx", f: "shield", a: a.id, b: a.id, type: "normal" }); }); f(); later(S, 12, () => { if (u.alive) f(); }); }
      if (u.fx.claw2) u.bf.push({ k: "as", v: 1, until: 6 });
      if (u.fx.abshield) u.sh += u.hpm * .4;
      if (u.fx.boost) { u.bf.push({ k: "atk", v: .5, until: 10 }); u.ap += .5; later(S, 10, () => { u.ap -= .5; }); }
      if (u.fx.redcard) { const e = S.units.filter(q => q.side !== u.side).sort((a, b) => dist(a, u) - dist(b, u) || a.id - b.id)[0]; if (e) { status(S, e, "étourdi", 2.5); e.hp -= e.hpm * .2 * (e.boss ? .25 : 1); ev(S, { k: "txt", u: e.id, s: "Carton Rouge !" }); } }
      if (u.agM && u.mmax) u.mana = u.mmax;
      if (u.sy.dodo) { u.stun = 3; u.stk = "dodo"; u.untarg = 3; u.zz = 1; later(S, 3, () => { u.zz = 0; if (!u.alive) return; u.mana = u.mmax; u.amp *= 1 + u.sy.dodo / 100; ev(S, { k: "txt", u: u.id, s: "Bien dormi !" }); }); }
    });
    [A, B].forEach((T, side) => { const n = T.syn, mine = S.units.filter(u => u.side === side && !u.wild), F = S.units.filter(u => u.side !== side), has = id => T.badges.includes(id);
      S.volt[side] = tval("voltage", n.voltage || 0);
      const tj = tier("jungle", n.jungle || 0); if (tj >= 0 && F.length && mine.length) { const L = F.slice(), by = mine.find(u => u.syn.includes("jungle")) || mine[0]; for (let i = 0; i <= tj && L.length; i++) { const e = L.splice(Math.floor(S.rng() * L.length), 1)[0]; e.seed = { by, v: [1.5, 2.5, 3.5][tj] }; } S.notes.push({ side, s: "Jungle · " + (tj + 1) + " Vampigraine" + (tj ? "s" : "") + " semée" + (tj ? "s" : "") }); }
      if (!mine.length) return;
      const best = f => mine.slice().sort(f)[0], up = (u, h, a) => { u.hpm = Math.round(u.hpm * h); u.hp = u.hpm; u.atk *= a; u.ap += a - 1; };
      if (has("a_star")) up(best((a, b) => b.rk - a.rk || b.cost - a.cost || a.id - b.id), 1.25, 1.2);
      if (has("a_carry")) up(best((a, b) => b.cost - a.cost || b.rk - a.rk || a.id - b.id), 1.4, 1.4);
      if (has("a_ascend")) later(S, 12, () => { S.units.forEach(u => { if (u.alive && u.side === side) u.amp *= 1.45; }); const u = mine.find(q => q.alive); if (u) ev(S, { k: "txt", u: u.id, s: "Ascension !" }); });
      if (has("a_burnall")) F.forEach(e => { if (e.fx.clear || e.fx.goggles) return; e.burn = 8; e.burnV = Math.max(e.burnV, 1.5); e.burnBy = mine[0]; });
      if (has("a_stun")) F.forEach(e => status(S, e, "étourdi", 1.2));
      if (has("a_second")) later(S, 10, () => S.units.forEach(u => { if (u.alive && u.side === side) { heal(S, u, (u.hpm - u.hp) * .4, u); ev(S, { k: "fx", f: "heal", a: u.id, b: u.id, type: "grass" }); } }));
      if (has("a_guard")) mine.filter(u => u.role === "tank").forEach(u => S.units.filter(a => a.side === side && a !== u && dist(a, u) <= 1).forEach(a => { a.sh += u.hpm * .25; }));
      if (has("a_exile")) mine.forEach(u => { if (!S.units.some(a => a.side === side && a !== u && dist(a, u) <= 1)) u.sh += u.hpm * .35; });
      if (has("a_storm")) S.storm = (S.storm || []).concat([side]);
      if (has("a_mirror")) { const o = best((a, b) => b.hpm * b.atk - a.hpm * a.atk || a.id - b.id), f = freeNear(S, o.R, o.C); if (f && o.ref) { const c = mkU(S, side, Object.assign({}, o.ref, { r: 0, c: 0 }), T); c.hpm = Math.round(c.hpm * .7); c.hp = c.hpm; c.atk *= .7; c.pw *= .7; c.name = "Reflet de " + o.name; c.clone = 1; c.ref = null; c.R = f[0]; c.C = f[1]; c.pR = c.R; c.pC = c.C; S.grid[c.R + "," + c.C] = c; S.units.push(c); } }
    });
  }
  // ---------- set 3 : unités à débloquer ----------
  const LOCKED = SHOP.filter(l => l.lock), ofW = (x, w) => LINES[pk(x.l)].ids[0] === w, s3s = p => p.s3 || (p.s3 = { ko: 0, dead: 0, mk: 0, rr: 0, rrR: 0, norr: 0, boss: 0, cr: 0, kb: {}, f: {}, sold: {}, nu: [], g: [], tide: 0 });
  function ulProg(p, l) {
    const m = l.lock, s = s3s(p), O = owned(p), isArt = id => ITEM[id] && ITEM[id].art;
    switch (m.t) {
      case "dead": return [s.dead, m.n]; case "bench": return [p.bench.filter(Boolean).length, m.n]; case "trait": return [s.f[l.k] || 0, m.x || 1]; case "faint": case "losewith": return [s.f[l.k] || 0, m.n];
      case "noroll": return [s.norr, m.n]; case "reroll": return [s.rr, m.n]; case "boss": return [s.boss, m.n]; case "craft": return [s.cr, m.n]; case "ko": return [s.ko, m.n]; case "multiko": return [s.mk, m.n];
      case "hp": return [p.hp <= m.n ? 1 : 0, 1]; case "streak": return [Math.max(0, m.s > 0 ? p.streak : -p.streak), m.n]; case "gold": return [Math.min(p.gold, m.n), m.n];
      case "full": return [p.board.reduce((a, x) => a + x.it.filter(id => ITEM[id] && ITEM[id].mk).length, 0), m.n]; case "koby": return [s.kb[m.w] || 0, m.n];
      case "star": { const a = O.some(x => ofW(x, m.w) && x.rk >= m.rk) ? 1 : 0; return m.lvl ? [a + (p.lvl >= m.lvl ? 1 : 0), 2] : [a, 1]; }
      case "art": return [p.items.filter(isArt).length + O.reduce((a, x) => a + x.it.filter(isArt).length, 0), m.n];
      case "items": return [O.reduce((a, x) => ofW(x, m.w) ? Math.max(a, x.it.length) : a, 0), m.n]; case "sell": return [(s.sold[m.w] || 0) >= m.rk ? 1 : 0, 1];
      case "artOn": return [O.some(x => ofW(x, m.w) && x.it.some(isArt)) ? 1 : 0, 1];
    }
    return [0, 1];
  }
  const isUnl = (p, k) => !LINES[k].lock || !!(p.unl && p.unl[k]);
  function unlock(p, k) { if (isUnl(p, k)) return false; (p.unl = p.unl || {})[k] = 1; const s = s3s(p); s.nu.push(k); s.g.push(k); return true; }
  function ulCheck(p) { if (!R3 || !p || p.dead) return []; const out = []; LOCKED.forEach(l => { if (isUnl(p, l.k)) return; const [a, b] = ulProg(p, l); if (a >= b && unlock(p, l.k)) out.push(l.k); }); return out; }
  // après un combat : ce que les missions ont besoin de savoir
  function s3After(p, T, S, side, won, pvp) {
    const s = s3s(p), U = S.units.filter(u => u.side === side && !u.wild && !u.clone), on = w => p.board.some(x => ofW(x, w));
    U.forEach(u => { s.ko += u.kos; s.mk = Math.max(s.mk, u.kos); if (!u.alive) s.dead++; const w = u.l != null ? LINES[pk(u.l)].ids[0] : null; if (w != null) s.kb[w] = (s.kb[w] || 0) + u.kos; });
    if (G.info.boss != null && won) s.boss++;
    LOCKED.forEach(l => { const m = l.lock; if (isUnl(p, l.k)) return;
      if (m.t === "trait" && (T.syn[m.k] || 0) >= m.n && (!m.w || on(m.w)) && (!m.win || won)) s.f[l.k] = (s.f[l.k] || 0) + 1;
      if (m.t === "faint" && U.some(u => u.l != null && LINES[pk(u.l)].ids[0] === m.w && !u.alive)) s.f[l.k] = (s.f[l.k] || 0) + 1;
      if (m.t === "losewith" && !won && on(m.w)) s.f[l.k] = (s.f[l.k] || 0) + 1; });
    if (pvp && p.badges.includes("a_spoils")) p.gold += won ? 2 : 1;
    ulCheck(p);
  }
  function s3Unlock(p, n, maxC, minC) { const L = shuf(LOCKED.filter(l => !isUnl(p, l.k) && l.c <= (maxC || 9) && l.c >= (minC || 0)), G.rng).slice(0, n); L.forEach(l => unlock(p, l.k)); return L.length; }
  // début de manche d'un joueur : améliorations au long cours et suivi des missions
  function s3Round(p) {
    const s = s3s(p), B = p.badges;
    if (G.round > 0) { s.norr = s.rrR ? 0 : s.norr + 1; if (!s.rrR && B.includes("a_patient")) p.gold += 3; s.rrR = 0; }
    if (B.includes("a_lvl")) addXp(p, 2); if (B.includes("a_lvlup")) addXp(p, 4); if (B.includes("a_tide")) s.tide++;
    if (s.egg != null && G.round >= s.egg) { s.egg = null; p.gold += 60; p.items.push("anvil_art"); s.hatch = 1; }
    if (B.includes("a_pandora")) { p.bench.forEach((x, i) => { if (!x) return; const c = LINES[x.l].c, L = SHOP.filter(l => l.c === c && l.k !== pk(x.l) && isUnl(p, l.k) && !l.multi && G.pool[l.k] >= Math.pow(3, x.rk - 1)); if (!L.length) return; giveBack(x); const l = pick(L, G.rng); x.l = l.k; x.rk = Math.min(x.rk, maxRk(l)); G.pool[l.k] -= Math.pow(3, x.rk - 1); }); merge(p); }
    p.free = B.includes("a_freeroll") ? 4 : B.includes("a_trade2") ? 2 : B.includes("ball") ? 1 : 0;
    ulCheck(p);
  }
  function s3Take(p, id) {
    const s = s3s(p), give = (n, id2) => { for (let i = 0; i < n; i++) p.items.push(id2 || pick(COMPK, G.rng)); };
    if (id === "a_gold1") p.gold += 10; if (id === "a_gold2") p.gold += 22; if (id === "a_gold3") p.gold += 45; if (id === "a_hedge") p.gold += 8;
    if (id === "a_lvl") addXp(p, 16); if (id === "a_lvlup" && p.lvl < 9) addXp(p, XPN[p.lvl - 1] - p.xp); if (id === "a_comp") give(3);
    if (id === "a_radiant") give(2, "anvil_art"); if (id === "a_fullkit") { give(2, "anvil_full"); p.gold += 8; }
    if (id === "a_unl1") s3Unlock(p, 1, 3); if (id === "a_unl2") s3Unlock(p, 2, 4); if (id === "a_unl3") { s3Unlock(p, 1, 9, 5); s3Unlock(p, 3); }
    if (id === "a_tiny") p.hp += 40; if (id === "a_egg") s.egg = G.round + 6;
    if (id === "a_dupe") { const x = owned(p).slice().sort((a, b) => LINES[b.l].c - LINES[a.l].c || b.rk - a.rk)[0]; if (x) { const k = pk(x.l); if (G.pool[k] > 0) G.pool[k]--; addUnit(p, k); } }
    if (id === "a_wish") { const L = SHOP.filter(l => l.c === 4 && isUnl(p, l.k) && G.pool[l.k] >= 3); if (L.length) { const l = pick(L, G.rng); for (let i = 0; i < 3; i++) { G.pool[l.k]--; addUnit(p, l.k); } } give(1); }
    if (id === "a_tailor") { const T = traitsOf(p.board, []); Object.keys(T).filter(k => SYNT[k] && !LVREQ[k] && !p.badges.includes("emb_" + k)).sort((a, b) => T[b] - T[a]).slice(0, 2).forEach(k => p.badges.push("emb_" + k)); }
    if (id === "a_freeroll") p.free = Math.max(p.free, 4); if (id === "a_trade2") p.free = Math.max(p.free, 2);
    ulCheck(p);
  }
  // les 3 choix d'amélioration de la partie : le palier de chaque choix est le même pour tous les joueurs
  const AGPAT = [[1, 1, 2], [1, 2, 2], [1, 2, 2], [2, 2, 2], [2, 2, 2], [1, 2, 3], [2, 2, 3], [2, 2, 3], [2, 3, 3], [1, 3, 3], [3, 2, 3], [3, 3, 3]];
  function s3Offer(p, tierN, seen) {
    const T = traitsOf(p.board, p.badges), ok = b => !p.badges.includes(b) && !(seen || []).includes(b) && BADGE[b][3] && BADGE[b][3].t === tierN, all = Object.keys(BADGE).filter(ok);
    const emb = all.filter(b => b.slice(0, 4) === "emb_" && (T[b.slice(4)] || 0) >= 1), rest = shuf(all.filter(b => b.slice(0, 4) !== "emb_" && (b.slice(0, 5) !== "a_unl" || LOCKED.some(l => !isUnl(p, l.k)))), G.rng);
    const opts = emb.length && G.rng() < .45 ? [pick(emb, G.rng)].concat(rest.slice(0, 2)) : rest.slice(0, 3); return shuf(opts, G.rng);
  }
  function rerollChoice(p) { const c = p.choices[0]; if (!c || c.k !== "badge" || !c.rr) return false; c.seen = (c.seen || []).concat(c.opts); const o = s3Offer(p, c.tier, c.seen); if (o.length < 2) return false; c.opts = o; c.rr--; return true; }
  // ---------- partie ----------
  const ODDS = [[100, 0, 0, 0, 0, 0], [100, 0, 0, 0, 0, 0], [75, 25, 0, 0, 0, 0], [55, 30, 15, 0, 0, 0], [45, 33, 20, 2, 0, 0], [30, 40, 25, 5, 0, 0], [19, 30, 35, 15, 1, 0], [15, 20, 32, 30, 3, 0], [10, 15, 25, 34, 15, 1]];
  const XPN = [2, 2, 6, 10, 20, 36, 56, 80], POOLN = [22, 20, 17, 10, 9, 3], STDMG = [0, 0, 2, 4, 6, 9, 13, 18, 25];
  const BOTN = SET.bots || ["Sacha", "Ondine", "Pierre", "Régis", "Flora", "Max", "Aurore", "Barbara", "Tcheren", "Bianca", "Iris", "Nikolaï"];
  const BADGE = {
    nugget: ["Pépite", "nugget", "Gagne 12 or tout de suite."], bank: ["Boîte Jetons", "coin-case", "Les intérêts montent jusqu'à 7 or par manche au lieu de 5."],
    xatk: ["Attaque +", "x-attack", "Toute l'équipe : +12 % d'attaque."], xdef: ["Défense +", "x-defense", "Toute l'équipe : +20 Défense et Défense Spé."], xspd: ["Vitesse +", "x-speed", "Toute l'équipe : +12 % de vitesse d'attaque."], xspa: ["Spécial +", "x-sp-atk", "Toute l'équipe : +15 % de puissance de capacité."],
    guard: ["Garde Spé", "guard-spec", "Toute l'équipe subit 8 % de dégâts en moins."], dire: ["Muscle +", "dire-hit", "Toute l'équipe : +15 % de coups critiques."],
    potion: ["Potion", "potion", "Toute l'équipe commence avec un bouclier de 12 % de ses PV max."], regen: ["Lait Meumeu", "moomoo-milk", "Toute l'équipe récupère 2 % de ses PV max par seconde pendant les 8 premières secondes."],
    revive: ["Rappel", "revive", "Le premier allié mis K.O. à chaque combat revient avec 40 % de ses PV."], eff: ["Lunettes Noires", "black-glasses", "Tes coups super efficaces font 25 % de dégâts en plus."],
    small: ["Petit mais costaud", "tiny-mushroom", "Tes Pokémon de coût 1 et 2 gagnent 25 % de PV et d'attaque."], big: ["Poids lourds", "big-mushroom", "Tes Pokémon de coût 4 et plus gagnent 12 % de PV et d'attaque."],
    tankb: ["Ceinture Noire", "black-belt", "Tes Tanks gagnent 20 % de PV."], fightb: ["Bandeau Muscle", "muscle-band", "Tes Combattants et Assassins gagnent 15 % d'attaque."], shootb: ["Bec Pointu", "sharp-beak", "Tes Tireurs gagnent 15 % de vitesse d'attaque."], castb: ["Encens Bizarre", "odd-incense", "Tes Lanceurs gagnent 20 % de puissance de capacité."],
    ball: ["Poké Ball", "poke-ball", "Une relance gratuite de la boutique à chaque manche."], reroll: ["Chrono Ball", "timer-ball", "4 relances gratuites à utiliser pendant cette manche."],
    macho: ["Bracelet Macho", "macho-brace", "Une place de plus sur le terrain."], tm: ["Capsule Technique", "tm-normal", "Gagne 2 composants au hasard."],
    forge: ["Forge", "metal-coat", "Reçois une Enclume d'objets : 1 objet complet parmi 4."], relic: ["Trésor", "relic-gold", "Reçois une Enclume d'artefacts : 1 artefact parmi 3."],
    bell: ["Grelot Zen", "soothe-bell", "+2 points d'expérience à chaque manche."], candy: ["Poussière d'Étoile", "star-piece", "Gagne 10 points d'expérience tout de suite."],
    charcoal: ["Charbon", "charcoal", "Les coups de ton équipe brûlent la cible 3 s : 1 % de ses PV max par seconde et 40 % de soins en moins."],
    ice: ["Glace Éternelle", "never-melt-ice", "Les attaques de base de ton équipe ont 6 % de chances de geler la cible 1 s."],
    battery: ["Pile", "cell-battery", "Toutes les 3 attaques, chaque allié lance un éclair sur l'ennemi le plus proche de sa cible (60 % d'une attaque)."],
    barb: ["Pic Venin", "poison-barb", "Les coups de ton équipe empoisonnent la cible 4 s : 0,4 % de ses PV max par seconde, cumulable 3 fois."],
    tag: ["Rune Sort", "spell-tag", "Sous 40 % de PV, chaque allié disparaît 2 s et récupère 16 % de ses PV (une fois par combat)."],
    water: ["Eau Mystique", "mystic-water", "Toute l'équipe gagne 4 PP toutes les 2 secondes."],
    zoom: ["Lentille Zoom", "zoom-lens", "Tes Pokémon qui attaquent à distance gagnent 1 case de portée."],
    focus: ["Bandeau", "focus-band", "Chaque allié a 1 chance sur 4 de survivre à son premier coup fatal avec 1 PV."],
    pearl: ["Grande Perle", "big-pearl", "Gagne 4 or tout de suite, puis 1 or de plus à chaque manche."],
    heal: ["Hyper Potion", "hyper-potion", "Tu récupères 12 PV de joueur."], winner: ["Luxe Ball", "luxury-ball", "+2 or à chaque victoire contre un dresseur."], loser: ["Mouchoir Soie", "silk-scarf", "+2 or à chaque combat perdu."],
    pika: ["Le Pikachu de Sacha", "light-ball", "Ton Pikachu refuse d'évoluer en Raichu. À 2 et 3 étoiles il gagne 40 % de statistiques, devient un Assassin et fonce sur l'ennemi avec Électacle.", { hero: "pika", need: 172 }],
    miaouss: ["Le Miaouss de la Team Rocket", "amulet-coin", "Ton Miaouss reste Miaouss. Il gagne 45 % de statistiques et sa capacité Jackpot rapporte 1 or (2 par combat au plus).", { hero: "miaouss", need: 52 }],
    sachanobi: ["Sachanobi", "water-stone", "Ton Amphinobi devient Sachanobi : +40 % de statistiques, un Sheauriken Géant de zone, et ses PP se remplissent à chaque K.O.", { hero: "sachanobi", need: 656 }],
    rattata: ["Rattata Challenge", "rare-candy", "Ta boutique ne propose plus que des Rattata, en nombre illimité. Chaque Rattata sur le terrain renforce les autres, et ils peuvent monter à 4 et 5 étoiles.", { hero: "rattata", need: 19 }],
    tutetekri: ["Tutétékri", "dusk-stone", "Ton Tutafeh prend sa forme de Galar et évolue en Tutétékri : +25 % de statistiques et un Mur Runique qui le protège.", { hero: "tutetekri", need: 562 }]
  };
  ["fire-gem", "poison-gem", "dragon-gem", "ghost-gem", "fairy-gem", "normal-gem", "water-gem"].forEach((g, i) => { const k = ["sacha", "rocket", "ligue", "mystere", "film", "centre", "vgc"][i]; if (!LORE[k]) return; BADGE["emb_" + k] = ["Écusson " + LORE[k][0], g, `Compte comme un Pokémon ${LORE[k][0]} de plus sur ton terrain.`]; });
  ["steel-gem", "rock-gem", "fighting-gem", "dark-gem", "psychic-gem", "grass-gem", "electric-gem", "ice-gem", "flying-gem"].forEach((g, i) => { const k = CLK[i]; if (R3 || !CLASSES[k]) return; BADGE["emb_" + k] = ["Écusson " + CLASSES[k][0], g, `Compte comme un ${CLASSES[k][0]} de plus sur ton terrain.`]; });
  Object.entries({ starter: "meadow-plate", royal: "draco-plate", dojo: "fist-plate", forge: "iron-plate", cauchemar: "dread-plate", concours: "pixie-plate", titan: "stone-plate", toxik: "toxic-plate", savant: "mind-plate", abysse: "splash-plate" }).forEach(([k, g]) => { if (LORE[k]) BADGE["emb_" + k] = ["Écusson " + LORE[k][0], g, `Compte comme un Pokémon ${LORE[k][0]} de plus sur ton terrain.`]; });
  if (SET.badges) Object.keys(SET.badges).forEach(k => { if (BADGE[k]) BADGE[k][0] = SET.badges[k]; });
  if (SET.heroes) { Object.keys(BADGE).forEach(k => { if (BADGE[k][3] && BADGE[k][3].hero) delete BADGE[k]; }); SET.heroes.forEach(h => { BADGE[h.key] = [h.n, h.img, h.d, { hero: h.key, need: h.need }]; }); }
  if (R3) { Object.keys(BADGE).forEach(k => delete BADGE[k]); Object.assign(BADGE, AUG3); [[LORE, LOREK], [CLASSES, CLK]].forEach(([O, K]) => K.forEach(k => { if (!LVREQ[k]) BADGE["emb_" + k] = ["Écusson " + O[k][0], EMB3[k] || "normal-gem", `Compte comme un Pokémon ${O[k][0]} de plus sur ton terrain.`, { t: 2 }]; })); }
  const badgeOK = (p, b) => { const o = BADGE[b][3]; return !o || !o.need || owned(p).some(x => LINES[pk(x.l)].ids[0] === o.need); };
  const BADGER = [3, 10, 16];
  let G = null;
  const AVK = Object.keys(MON).filter(k => MON[k].av && k.slice(-1) !== "s");
  // butin : les joueurs le ramassent sur le terrain avec leur Pokémon, les bots le prennent tout de suite
  function collect(p, i) { const o = (p.orbs || []).splice(i, 1)[0]; if (!o) return null; if (o.id) p.items.push(o.id); else p.gold += o.g || 0; return o; }
  function collectAll(p) { while (p.orbs && p.orbs.length) collect(p, 0); }
  const SAVEV = "4:" + SET.name + ":" + LINES.length;
  const grng = () => { let a = G.rs = G.rs + 0x6D2B79F5 | 0, t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const strip = p => JSON.parse(JSON.stringify(p, (k, v) => k === "evos" || k === "ref" ? undefined : v));
  function save() { return JSON.stringify(G, (k, v) => ["rng", "me", "fights", "info", "evos", "ref"].includes(k) ? undefined : v); }
  function load(str) { let o; try { o = JSON.parse(str); } catch (_) { return null; } if (!o || o.v !== SAVEV || !o.players || o.multi) return null; G = o; G.rng = grng; G.me = G.players[0]; G.info = roundInfo(G.round); G.phase = o.phase === "post" ? "post" : "plan"; G.players.forEach(p => { p.evos = []; }); return G; }
  // côté invité en multijoueur : copie locale de la partie, reçue de l'hôte
  function setG(o, cid) { G = o; G.rng = grng; G.rs = (Date.now() ^ (Math.random() * 1e9)) | 0; G.multi = true; G.info = roundInfo(G.round); G.me = G.players.find(p => p.cid === cid) || null; return G; }
  function recount() { SHOP.forEach(l => { G.pool[l.k] = POOLN[CI(l.c)]; }); G.players.forEach(p => { if (p.dead) return; owned(p).forEach(x => { if (!LINES[x.l].multi) G.pool[pk(x.l)] = Math.max(0, G.pool[pk(x.l)] - Math.pow(3, x.rk - 1)); }); if (p.ratt == null) p.shop.forEach(k => { if (k != null) G.pool[k] = Math.max(0, G.pool[k] - 1); }); }); }
  function applyState(p, st) { ["board", "bench", "items", "gold", "lvl", "xp", "shop", "badges", "free", "hero", "ratt", "ch1", "ch2", "orbs", "lock", "unl", "s3"].forEach(k => { if (st[k] !== undefined) p[k] = st[k]; }); p.choices = []; p.evos = []; }
  const pick = (L, R) => L[Math.floor(R() * L.length)];
  const shuf = (L, R) => { L = L.slice(); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
  const newPlayer = (id, name, bot) => ({ id, name, bot, hp: 100, gold: 0, lvl: 1, xp: 0, board: [], bench: Array(9).fill(null), items: [], shop: [], streak: 0, badges: [], choices: [], dead: false, place: 0, free: 0, last: null });
  function newGame(o) {
    o = o || {}; const seed = o.seed || (Date.now() & 0x7fffffff);
    G = { v: SAVEV, seed, rs: seed, rng: grng, round: -1, players: [], pool: {}, phase: "plan", diff: o.diff || 1, multi: !!o.humans };
    const names = shuf(BOTN, grng), H = o.humans || [{ name: o.name || "Toi" }];
    SHOP.forEach(l => { G.pool[l.k] = POOLN[CI(l.c)]; });
    H.slice(0, 8).forEach((h, i) => { const p = newPlayer(i, h.name, false); p.cid = h.cid || null; p.av = MON[h.av || o.av] ? (h.av || o.av) : AVK[0]; G.players.push(p); });
    for (let i = G.players.length; i < 8; i++) { const p = newPlayer(i, names[i - 1], true); p.ai = G.diff < 1 ? 0 : 5; p.av = pick(AVK, grng) + (grng() < .12 ? "s" : ""); if (!MON[p.av]) p.av = AVK[0]; G.players.push(p); }
    // set 3 : paliers des 3 améliorations de la partie, et un Pokémon de coût 1 offert à chacun
    if (R3) { G.agT = pick(AGPAT, grng); G.players.forEach(p => { p.unl = {}; s3s(p); const L = SHOP.filter(l => l.c === 1 && !l.lock && G.pool[l.k] > 0); if (L.length) { const l = pick(L, grng); G.pool[l.k]--; addUnit(p, l.k); p.gift = l.k; } }); }
    G.me = G.players.find(p => o.me && p.cid === o.me) || G.players[0]; roundStart(); return G;
  }
  // manches : 3 combats sauvages, puis des étapes de 6 (5 combats entre joueurs, puis un boss)
  const roundInfo = i => { if (i < 3) return { st: 1, k: i + 1, pve: i, n: 3 }; const st = 2 + Math.floor((i - 3) / 6), k = (i - 3) % 6 + 1; return { st, k, n: 6, boss: k === 6 ? st - 2 : null, safari: k === 4 }; };
  const cap = p => p.lvl + (p.badges.includes("macho") ? 1 : 0);
  const owned = p => p.board.concat(p.bench.filter(Boolean));
  function rollShop(p) {
    if (p.ratt != null) { p.shop = Array(5).fill(p.ratt); return; }
    p.shop.forEach(k => { if (k != null) G.pool[k]++; }); p.shop = [];
    const od = ODDS[p.lvl - 1];
    for (let i = 0; i < 5; i++) { let r = G.rng() * 100, c = 0; while (c < 5 && r >= od[c]) { r -= od[c]; c++; } let L = []; for (let cc = c; cc >= 0 && !L.length; cc--) SHOP.forEach(l => { if (l.c === CT[cc] && isUnl(p, l.k)) for (let n = 0; n < G.pool[l.k]; n++) L.push(l.k); }); if (!L.length) { p.shop.push(null); continue; } const k = pick(L, G.rng); G.pool[k]--; p.shop.push(k); }
    // une unité tout juste débloquée arrive dans la boutique suivante
    // (les plus chères attendent que le joueur ait le niveau : 5 pour un coût 4, 7 pour un coût 5, 9 pour un coût 7)
    if (p.s3 && p.s3.g.length) { const rdy = p.s3.g.filter(k => p.lvl >= ({ 4: 5, 5: 7, 7: 9 }[LINES[k].c] || 1)).slice(0, 2); p.s3.g = p.s3.g.filter(k => !rdy.includes(k)); rdy.forEach((k, i) => { if (G.pool[k] <= 0) return; if (p.shop[i] != null) G.pool[p.shop[i]]++; p.shop[i] = k; G.pool[k]--; }); }
  }
  const heroK = (p, k) => p.hero && p.hero[k] != null ? p.hero[k] : k;
  const giveBack = x => { if (!LINES[x.l].multi) G.pool[pk(x.l)] += Math.pow(3, x.rk - 1); };
  // lignées dont la forme évoluée dépend des objets portés : plus d'objets offensifs, plus de défensifs, ou égalité
  function evoBy(x) { const b = LINES[pk(x.l)], e = b.evoBy; if (!e) return; let o = 0, d = 0; x.it.forEach(id => { const s = (ITEM[id] || {}).st || {}; if (s.atk || s.ap || s.as || s.crit || s.vamp) o++; if (s.hp || s.def || s.sdf || s.dodge) d++; }); x.l = o > d && VAR[e.atk] != null ? VAR[e.atk] : d > o && VAR[e.def] != null ? VAR[e.def] : b.k; }
  function merge(p) {
    let did = null, again = true;
    while (again) { again = false; const L = owned(p), by = {}; L.forEach(x => { const gk = LINES[pk(x.l)].evoBy ? pk(x.l) : x.l; if (x.rk < maxRk(LINES[x.l])) (by[gk + ":" + x.rk] = by[gk + ":" + x.rk] || []).push(x); });
      for (const k in by) if (by[k].length >= 3) { const g = by[k].sort((a, b) => (p.board.includes(b) ? 1 : 0) - (p.board.includes(a) ? 1 : 0)).slice(0, 3), keep = g[0]; g.slice(1).forEach(x => { x.it.forEach(id => { if (keep.it.length < 3) keep.it.push(id); else p.items.push(id); }); const bi = p.board.indexOf(x); if (bi >= 0) p.board.splice(bi, 1); else p.bench[p.bench.indexOf(x)] = null; if (x.champ) keep.champ = true; }); const was = formId(LINES[keep.l], keep.rk); keep.rk++; evoBy(keep); did = { x: keep, from: was, to: formId(LINES[keep.l], keep.rk) }; (p.evos = p.evos || []).push(did); again = true; break; } }
    return did;
  }
  function addUnit(p, l, it) { const base = l; l = heroK(p, l); const i = p.bench.indexOf(null), x = { l, rk: 1, it: it || [], r: 0, c: 0 }; if (i >= 0) p.bench[i] = x; else if (p.board.length < cap(p)) { const f = freeCell(p, !!RANGED[LINES[l].role]); x.r = f[0]; x.c = f[1]; p.board.push(x); } else { p.gold += LINES[l].c; G.pool[pk(base)]++; return null; } merge(p); return x; }
  function freeCell(p, back) { const rows = back ? [3, 2, 1, 0] : [0, 1, 2, 3], cols = [3, 2, 4, 1, 5, 0, 6]; for (const r of rows) for (const c of cols) if (!p.board.some(x => x.r === r && x.c === c)) return [r, c]; return [0, 0]; }
  function buy(p, i) {
    const k0 = p.shop[i]; if (k0 == null) return false; const k = heroK(p, k0), l = LINES[k]; if (p.gold < l.c) return false;
    const full = p.bench.indexOf(null) < 0, pair = owned(p).filter(x => x.l === k && x.rk === 1).length >= 2;
    if (full && !pair && p.board.length >= cap(p)) return false;
    p.gold -= l.c; p.shop[i] = p.ratt != null ? p.ratt : null;
    if (full && !pair) { const f = freeCell(p, !!RANGED[l.role]); p.board.push({ l: k, rk: 1, it: [], r: f[0], c: f[1] }); }
    else if (full) { const x = { l: k, rk: 1, it: [], r: 0, c: 0 }; p.bench.push(x); merge(p); p.bench = p.bench.filter((b, j) => j < 9 || b).slice(0, 9); while (p.bench.length < 9) p.bench.push(null); }
    else { p.bench[p.bench.indexOf(null)] = { l: k, rk: 1, it: [], r: 0, c: 0 }; merge(p); }
    ulCheck(p); return true;
  }
  const sellVal = x => { const c = LINES[x.l].c, n = Math.pow(3, x.rk - 1); return x.rk === 1 ? c : c * n - 1; };
  function sell(p, x) { if (R3) { const s = s3s(p), w = LINES[pk(x.l)].ids[0]; s.sold[w] = Math.max(s.sold[w] || 0, x.rk); } p.items.push(...x.it); x.it = []; if (x.champ) { p.items.push("champ"); x.champ = false; } const bi = p.board.indexOf(x); if (bi >= 0) p.board.splice(bi, 1); else { const i = p.bench.indexOf(x); if (i < 0) return; p.bench[i] = null; } p.gold += sellVal(x); giveBack(x); ulCheck(p); }
  function addXp(p, v) { if (p.lvl >= 9) return; p.xp += v; while (p.lvl < 9 && p.xp >= XPN[p.lvl - 1]) { p.xp -= XPN[p.lvl - 1]; p.lvl++; } if (p.lvl >= 9) p.xp = 0; }
  function buyXp(p) { if (p.lvl >= 9) return false; if (p.badges.includes("a_cruel")) { if (p.hp <= 3) return false; p.hp -= 3; } else { if (p.gold < 4) return false; p.gold -= 4; } addXp(p, 4); ulCheck(p); return true; }
  function reroll(p) { if (p.free > 0) p.free--; else { if (p.gold < 2) return false; p.gold -= 2; if (p.badges.includes("a_ticket") && G.rng() < .4) p.gold += 2; } if (R3) { const s = s3s(p); s.rr++; s.rrR++; ulCheck(p); } rollShop(p); return true; }
  const income = (p, ri) => { const base = ri < 4 ? Math.min(5, 2 + ri) : 5, s = Math.abs(p.streak); return base + Math.min(p.badges.includes("a_hedge") ? 8 : p.badges.includes("bank") ? 7 : 5, Math.floor(p.gold / 10)) + (s >= 5 ? 3 : s >= 4 ? 2 : s >= 2 ? 1 : 0) + (p.badges.includes("pearl") ? 1 : 0); };
  // objets
  function equip(p, x, id) {
    const I = ITEM[id]; if (!I || I.anvil) return false;
    if (I.use === "champ") { if (x.champ) return false; x.champ = true; return true; }
    if (I.use) { if (x.rk >= maxRk(LINES[x.l])) return false; const was = formId(LINES[x.l], x.rk); x.rk++; evoBy(x); (p.evos = p.evos || []).push({ x, from: was, to: formId(LINES[x.l], x.rk) }); return true; }
    if (I.comp) { const j = x.it.findIndex(o => ITEM[o].comp); if (j >= 0) { x.it[j] = RECIPE[[x.it[j], id].sort().join("+")]; if (R3) s3s(p).cr++; return true; } }
    if (x.it.length >= 3) return false; x.it.push(id); return true;
  }
  function takeItems(p, x) { if (!x.it.length) return false; p.items.push(...x.it); x.it = []; return true; }
  function craft(p, i, j) { const a = p.items[i], b = p.items[j]; if (i === j || !a || !b || !ITEM[a].comp || !ITEM[b].comp) return null; const f = RECIPE[[a, b].sort().join("+")]; p.items = p.items.filter((_, k) => k !== i && k !== j); p.items.push(f); if (R3) { s3s(p).cr++; ulCheck(p); } return f; }
  function fillBoard(p) { while (p.board.length < cap(p) && p.bench.some(Boolean)) { let j = p.bench.findIndex(x => x && !p.board.some(b => b.l === x.l)); if (j < 0) j = p.bench.findIndex(Boolean); const x = p.bench[j], f = freeCell(p, !!RANGED[LINES[x.l].role]); p.bench[j] = null; x.r = f[0]; x.c = f[1]; p.board.push(x); } }
  function giveItem(p, x, idx) { const id = p.items[idx]; if (id == null || !equip(p, x, id)) return false; p.items.splice(idx, 1); ulCheck(p); return true; }
  function openAnvil(p, idx) { const I = ITEM[p.items[idx]]; if (!I || !I.anvil) return false; p.items.splice(idx, 1); p.choices.unshift({ k: "anvil", kind: I.anvil, opts: shuf(I.anvil === "comp" ? COMPK : I.anvil === "art" ? ARTK : FULLK, G.rng).slice(0, I.anvil === "full" ? 4 : 3) }); return true; }
  // carrousel : un Pokémon de plus que de joueurs, chacun tient un objet, le joueur le plus mal en point choisit d'abord
  function mkCar() { const inf = G.info, alive = G.players.filter(p => !p.dead), cs = inf.st <= 2 ? [1, 2, 3] : inf.st === 3 ? [2, 3, 4] : [3, 4, 5], L = shuf(SHOP.filter(l => cs.includes(l.c) && !l.lock && G.pool[l.k] > 0), G.rng).slice(0, Math.min(9, alive.length + 1)), key = {}; alive.forEach(p => { key[p.id] = p.hp + G.rng() * .5; });
    return { opts: L.map(l => ({ l: l.k, it: pick(inf.st >= 4 ? FULLK : COMPK, G.rng), by: null })), order: alive.slice().sort((a, b) => key[a.id] - key[b.id]).map(p => p.id), turn: 0, done: !L.length }; }
  function carPick(pid, i) { const C = G.car; if (!C || C.done || C.order[C.turn] !== pid) return false; const o = C.opts[i]; if (!o || o.by != null) return false; const p = G.players.find(q => q.id === pid); o.by = pid; if (G.pool[o.l] > 0) G.pool[o.l]--; if (!addUnit(p, o.l, [o.it])) p.items.push(o.it); C.turn++; if (C.turn >= C.order.length || !C.opts.some(x => x.by == null)) C.done = true; return true; }
  function carBot(pid) { const C = G.car, p = G.players.find(q => q.id === pid), free = C.opts.map((o, i) => [o, i]).filter(([o]) => o.by == null); if (!free.length) { C.done = true; return -1; } const own = free.filter(([o]) => owned(p).some(x => x.l === o.l)); let best = (own.length ? own : free).sort((a, b) => LINES[b[0].l].c - LINES[a[0].l].c)[0];
    if (p.bot && smart(p)) { kuse(p); const cur = bestBoard(p, owned(p), cap(p), .35); let bv = -1e9; free.forEach(e => { const o = e[0], x = { l: o.l, rk: 1, it: [] }, B2 = cur.B.concat([x]); let iv = 0; p.board.forEach(y => { iv = Math.max(iv, istr(o.it, LINES[y.l].role)); }); const v = tscore(B2, p.badges, .35) / Math.max(.01, cur.v) + (owned(p).some(y => pk(y.l) === pk(o.l)) ? .15 : 0) + iv * .8; if (v > bv) { bv = v; best = e; } }); }
    carPick(pid, best[1]); return best[1]; }
  const carTurn = () => G && G.car && !G.car.done ? G.players.find(p => p.id === G.car.order[G.car.turn]) : null;
  function takeBadge(p, id) {
    if (p.badges.includes(id)) return; p.badges.push(id); const o = BADGE[id][3] || {};
    if (id === "nugget") p.gold += 12; if (id === "tm") for (let i = 0; i < 2; i++) p.items.push(pick(COMPK, G.rng)); if (id === "candy") addXp(p, 10); if (id === "heal") p.hp = Math.min(100, p.hp + 12); if (id === "forge") p.items.push("anvil_full"); if (id === "relic") p.items.push("anvil_art"); if (id === "reroll") p.free += 4; if (id === "pearl") p.gold += 4;
    if (R3) s3Take(p, id);
    if (o.hero) { const vk = VAR[o.hero], bk = LINES[vk].base; (p.hero = p.hero || {})[bk] = vk; owned(p).forEach(x => { if (x.l === bk) x.l = vk; }); if (LINES[vk].multi) { p.shop.forEach(k => { if (k != null) G.pool[k]++; }); p.ratt = bk; p.shop = Array(5).fill(bk); } merge(p); }
  }
  function ligueCheck(p) { const t = tier("ligue", traitsOf(p.board, p.badges).ligue || 0); let n = 0; if (t >= 0 && !p.ch1) { p.ch1 = 1; p.items.push("champ"); n++; } if (t >= 2 && !p.ch2) { p.ch2 = 1; p.items.push("champ"); n++; } return n; }
  function choose(p, i) {
    const c = p.choices.shift(); if (!c) return; const o = c.opts[Math.max(0, Math.min(c.opts.length - 1, i))];
    if (c.k === "badge") takeBadge(p, o); else if (c.k === "art" || c.k === "anvil") p.items.push(o); else if (c.k === "safari") { if (G.pool[o.l] > 0) G.pool[o.l]--; addUnit(p, o.l, [o.it]) || p.items.push(o.it); }
  }
  function roundStart() {
    G.round++; G.info = roundInfo(G.round); G.phase = "plan"; const inf = G.info;
    if (G.multi) { G.players.forEach(p => { if (!p.lock || p.bot || p.ratt != null) p.shop = []; }); recount(); }
    if (inf.boss != null) G.boss = pick(SET.boss[inf.st <= 3 ? "facile" : inf.st <= 5 ? "moyen" : inf.st <= 7 ? "difficile" : "ultime"], G.rng);
    G.next = []; if (inf.pve == null && inf.boss == null) { const L = shuf(G.players.filter(p => !p.dead), G.rng).map(p => p.id); for (let i = 0; i + 1 < L.length; i += 2) G.next.push([L[i], L[i + 1], 0]); if (L.length % 2) G.next.push([L[L.length - 1], pick(L.slice(0, -1), G.rng), 1]); }
    G.players.forEach(p => {
      if (p.dead) return;
      if (G.round > 0) { p.gold += income(p, G.round); addXp(p, 2 + (p.badges.includes("bell") ? 2 : 0)); owned(p).forEach(x => x.it.forEach(id => { if (id === "egg") addXp(p, 2); if (id === "nugget") p.gold++; })); } else p.gold = 2;
      p.free = p.badges.includes("ball") ? 1 : 0; if (R3) s3Round(p); if (!p.lock || p.bot) rollShop(p);
      if (R3 && BADGER.includes(G.round)) { const tn = (G.agT || [2, 2, 2])[BADGER.indexOf(G.round)]; p.choices.push({ k: "badge", tier: tn, rr: 1, opts: s3Offer(p, tn) }); }
      else if (BADGER.includes(G.round)) { const all = Object.keys(BADGE).filter(b => !p.badges.includes(b) && badgeOK(p, b)), her = all.filter(b => BADGE[b][3] && BADGE[b][3].hero), rest = shuf(all.filter(b => !her.includes(b)), G.rng); p.choices.push({ k: "badge", opts: her.length && G.rng() < .6 ? [pick(her, G.rng)].concat(rest.slice(0, 2)) : rest.slice(0, 3) }); }
      if (p.bot) ligueCheck(p);
      if (p.bot) for (let k = p.items.length - 1; k >= 0; k--) if (ITEM[p.items[k]].anvil) { openAnvil(p, k); }
      if (p.bot) { while (p.choices.length) choose(p, botPick(p)); botTurn(p); if (R3) ulCheck(p); }
    });
    G.car = inf.safari ? mkCar() : null;
  }
  // ---------- bots ----------
  // ---------- bots : « Facile » garde l'ancienne logique, « Normale » et « Difficile » jouent une vraie partie
  function botPick(p) {
    kuse(p); const c = p.choices[0], cf = bcf(p); if (!c || !smart(p)) return Math.floor(G.rng() * (c ? c.opts.length : 3));
    if (c.k === "anvil" || c.k === "art") { let bi = 0, bv = -1; c.opts.forEach((id, i) => { let v = G.rng() * .01; p.board.forEach(x => { v = Math.max(v, istr(id, LINES[x.l].role) * (ITEM[id].mk ? 1 : .6)); }); if (v > bv) { bv = v; bi = i; } }); return bi; }
    if (c.k === "safari") { const cur = bestBoard(p, owned(p), cap(p), .35); let bi = 0, bv = -1e9; c.opts.forEach((o, i) => { const own = owned(p).some(x => pk(x.l) === pk(o.l)), B2 = cur.B.concat([{ l: o.l, rk: 1, it: [] }]), v = (own ? .3 : 0) + tscore(B2, p.badges, .35) / Math.max(.01, cur.v); if (v > bv) { bv = v; bi = i; } }); return bi; }
    if (c.k !== "badge") return Math.floor(G.rng() * c.opts.length);
    const T = traitsOf(p.board, p.badges), U = owned(p), sc = b => { const o = BADGE[b][3] || {}; if (o.hero) return 9; if (b.slice(0, 4) === "emb_") { const k = b.slice(4), n = T[k] || 0; return SYNT[k].includes(n + 1) ? 10 : n ? 4 : 1; }
      if (b === "macho") return 12;
      if (R3) { if (/^a_(gold|hedge|lvl|trade|ticket|egg|patient|comp|spoils)/.test(b)) return G.round < 10 ? 6.5 : 3; if (/^a_unl/.test(b)) return 6; if (["a_none", "a_cruel", "a_pandora", "a_exile"].includes(b)) return 1.5; if (b === "a_tailor") return 9; if (BADGE[b][3] && BADGE[b][3].t === 3) return 7; return 5.5; }
      const role = { tankb: ["tank"], fightb: ["fighter", "assassin"], shootb: ["marksman"], castb: ["caster"] }[b]; if (role) return p.board.filter(x => role.includes(LINES[x.l].role)).length * 2.2;
      if (b === "small") return U.filter(x => LINES[x.l].c <= 2).length * 1.2; if (b === "big") return U.filter(x => LINES[x.l].c >= 4).length * 2;
      if (["nugget", "bank", "bell", "candy", "winner", "loser", "ball", "pearl"].includes(b)) return G.round < 10 ? 6 : 2.5; if (b === "macho") return 8; if (b === "heal") return p.hp < 50 ? 8 : 2; return 5; };
    let bi = 0, bv = -1; c.opts.forEach((b, i) => { const v = sc(b) + G.rng() * .5; if (v > bv) { bv = v; bi = i; } }); return bi;
  }
  // ce que le bot attend de la manche : le terrain actuel de son prochain adversaire, ou les Pokémon sauvages
  function formation(p) {
    const tank = x => LINES[x.l].role === "tank", back = x => !!RANGED[LINES[x.l].role], fr = p.board.filter(x => !back(x)).sort((a, b) => (tank(a) ? 0 : 1) - (tank(b) ? 0 : 1)), bk = p.board.filter(back), C = [3, 2, 4, 1, 5, 0, 6];
    fr.forEach((x, i) => { x.r = i < 7 ? 0 : 1; x.c = C[i % 7]; }); bk.forEach((x, i) => { x.r = i < 7 ? 3 : 2; x.c = C[i % 7]; });
  }
  const smart = p => G.diff >= 1 && p.ai !== 0;
  function botTurn(p) { return smart(p) ? botPlan(p) : botOld(p); }
  // Facile : l'ancienne logique. Normale : le bot qui construit une équipe. Difficile : le même, qui connaît en plus le set et observe les autres terrains.
  const BCFG = { 1: { noK: 1, nocont: 1 }, 2: {} }, bcf = p => p.cfg || BCFG[G.diff > 1 ? 2 : 1];
  // ---------- ce que les bots savent du set : mesuré par des combats simulés (poke/learn.js), aucun avantage en jeu ----------
  const SETH = (() => { const t = JSON.stringify([D.set, D.items, ROLE, SYNT, HPB, ATB, PWB, RKH, RKA]); let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h.toString(36); })();
  const KN = (() => { const k = typeof window !== "undefined" && window.POKE_KNOW; if (k && k.h !== SETH && typeof console !== "undefined") console.warn("Poké Arena : poke-know.js ne correspond plus au set, relancer node poke/learn.js"); return k && k.h === SETH ? k : null; })();
  const lgt = v => { const q = Math.min(.985, Math.max(.5, v / 100)); return Math.exp(Math.log(q / (1 - q)) / 9); };
  const mkT = K => { const o = {}; Object.keys(SYNT).forEach(t => { let last = 1; o[t] = SYNT[t].map((n, i) => { const m = K && K.t && K.t[t] && K.t[t][i], v = m != null && m !== 50 ? lgt(m) : [1.06, 1.14, 1.25, 1.35][i] || 1.35; last = Math.max(last, v); return last; }); }); return o; };
  const TMULK = mkT(KN), TMUL0 = mkT(null); let KX = KN, TMUL = TMULK, FAV = null, CONT = null;
  // chaque bot a ses synergies préférées (une d'histoire, une de classe) : les équipes diffèrent d'un bot à l'autre, comme entre joueurs
  const FAVL = Object.keys(LORE).filter(t => SHOP.filter(l => (l.syn || []).includes(t)).length >= 6), FAVC = Object.keys(CLASSES).filter(t => SHOP.filter(l => l.cl === t).length >= 5);
  const kuse = p => { const cf = bcf(p), off = cf.noK; KX = off ? null : KN; TMUL = off ? TMUL0 : TMULK; if (!p.fav && p.bot) p.fav = [pick(FAVL, G.rng), pick(FAVC, G.rng)]; FAV = cf.nofav ? null : p.fav || null;
    // observation des autres terrains : une lignée que beaucoup de joueurs se disputent sera dure à faire évoluer, elle vaut moins
    CONT = null; if (!cf.nocont && G && G.players) { CONT = {}; G.players.forEach(q => { if (q === p || q.dead) return; const seen = {}; owned(q).forEach(x => { const k = pk(x.l); if (!seen[k]) { seen[k] = 1; CONT[k] = (CONT[k] || 0) + 1; } }); }); } };
  const STRC = [1, 1.17, 1.29, 1.58, 1.71, 2.24];
  const istr = (id, role) => { const I = ITEM[id]; if (!I) return 0; if (I.mk) return KX && KX.i && KX.i[id] ? Math.max(.03, .19 * (KX.i[id][role] - 50) / 18) : .19; return I.comp ? .08 : .1; };
  const ustr = x => { const l = LINES[x.l]; let it = 0; x.it.forEach(id => { it += istr(id, l.role); }); return STRC[CI(l.c)] * Math.pow(1.64, x.rk - 1) * Math.min(1.3, Math.max(.8, (KX && KX.u && KX.u[pk(x.l)]) || 1)) * (l.hid ? 1.15 : 1) * (x.champ ? 1.25 : 1) * (1 + it) * (CONT && x.rk < 3 ? 1 - Math.min(.3, (CONT[pk(x.l)] || 0) * (KX ? .06 : .03)) : 1); };
  // force estimée d'une équipe : somme des Pokémon × paliers de synergie réellement atteints (soft : crédit partiel à un Pokémon du palier suivant)
  function tscore(U, badges, soft) {
    if (!U.length) return 0; const T = traitsOf(U, badges); let s = 0, fr = 0, m = 1; U.forEach(x => { s += ustr(x); if (!RANGED[LINES[x.l].role]) fr++; });
    for (const t in T) { const n = T[t], i = tier(t, n); if (!TMUL[t]) continue; const f = FAV && FAV.includes(t) ? 1.7 : 1; if (i >= 0) m *= 1 + (TMUL[t][i] - 1) * f; if (soft) { const nx = SYNT[t][i + 1]; if (nx != null && n === nx - 1) m *= 1 + (TMUL[t][i + 1] / (i >= 0 ? TMUL[t][i] : 1) - 1) * soft * f; } }
    const n = U.length; if (n >= 3) { if (!fr) m *= .6; else if (fr < n / 3) m *= .85; else if (fr === n && n >= 4) m *= .93; }
    return s * m;
  }
  function bestBoard(p, U, n, soft) {
    const pool = U.slice().sort((a, b) => ustr(b) - ustr(a)), B = pool.splice(0, n); let cur = tscore(B, p.badges, soft), ok = true, g = 0;
    while (ok && g++ < 5) { ok = false; for (let i = 0; i < B.length; i++) for (let j = 0; j < pool.length; j++) { const a = B[i]; B[i] = pool[j]; const v = tscore(B, p.badges, soft); if (v > cur * 1.001) { cur = v; pool[j] = a; ok = true; } else B[i] = a; } }
    return { B, rest: pool, v: cur };
  }
  // le bot qui construit une équipe : il vise des paliers de synergie, garde ce qui y mène et revend le reste
  function botPlan(p) {
    kuse(p);
    const cf = bcf(p), st = G.info.st, r = G.round + (cf.early || 0), SOFT = cf.soft != null ? cf.soft : .35;
    const cnt = k => owned(p).reduce((a, x) => a + (pk(x.l) === pk(k) ? Math.pow(3, x.rk - 1) : 0), 0);
    const lvlT = r < 3 ? 3 : r < 6 ? 4 : r < 9 ? 5 : r < 13 ? 6 : r < 19 ? 7 : r < 26 ? 8 : 9, FL = cf.fl || [10, 20, 30], floor = p.hp < (cf.panic || 35) ? 0 : st <= 2 ? FL[0] : st === 3 ? FL[1] : FL[2];
    const gain = (cur, key, rk) => { const x = { l: key, rk, it: [] }; let v = 0; if (cur.B.length < cap(p)) v = tscore(cur.B.concat([x]), p.badges, SOFT); else for (let j = 0; j < cur.B.length; j++) { const o = cur.B[j]; cur.B[j] = x; v = Math.max(v, tscore(cur.B, p.badges, SOFT)); cur.B[j] = o; } return v / Math.max(.01, cur.v) - 1; };
    let rolls = cf.rolls || 6, guard = 0;
    while (guard++ < 60) {
      let did = false; const cur = bestBoard(p, owned(p), cap(p), SOFT);
      p.shop.forEach((k, i) => { if (k == null) return; const key = heroK(p, k), l = LINES[key], c = l.c; if (p.gold < c) return; const have = cnt(k), spare = p.gold - c, bn = p.bench.filter(Boolean).length; let want;
        if (have > 0) want = have < 9 && (cur.B.some(x => pk(x.l) === pk(k)) || have % 3 === 2 || spare >= floor);
        else { const g = gain(cur, key, 1); want = g > .1 || (g > .025 && spare >= floor * .5) || (bn < 5 && spare >= floor && gain(cur, key, 2) > .08); }
        if (want && buy(p, i)) did = true; });
      if (p.lvl < lvlT && p.lvl < 9 && p.gold >= 4 && (p.gold - 4 >= floor || p.lvl < lvlT - 1)) { buyXp(p); did = true; }
      else if (rolls > 0 && p.gold - 2 >= floor && (p.gold >= 50 || p.hp < 60 || owned(p).some(x => x.rk < 3 && cnt(x.l) % 3 === 2) || owned(p).length < cap(p))) { rolls--; reroll(p); did = true; }
      if (!did) break;
    }
    // l'équipe : la meilleure trouvée avec ou sans crédit partiel, jugée sur les paliers réellement atteints
    const choix = () => { const a = bestBoard(p, owned(p), cap(p), 0), b = bestBoard(p, owned(p), cap(p), SOFT); return tscore(b.B, p.badges, 0) > a.v ? b : a; };
    let fin = choix();
    // le banc : on garde les paires, ce qui servira au niveau suivant et ce qui rapproche d'un palier
    const nextB = bestBoard(p, owned(p), cap(p) + 1, SOFT).B; let sold = false;
    fin.rest.slice().forEach(x => { const pair = owned(p).filter(y => y !== x && pk(y.l) === pk(x.l) && y.rk === x.rk).length >= 1 && x.rk < maxRk(LINES[x.l]), keep = pair || nextB.includes(x) || (LINES[x.l].c >= 4 && x.rk === 1 && p.bench.filter(Boolean).length <= 5);
      if (!keep) { sell(p, x); sold = true; } });
    if (sold) fin = choix();
    p.board = fin.B; p.bench = Array(9).fill(null); fin.rest.slice(0, 9).forEach((x, i) => { p.bench[i] = x; });
    botItems(p); formation(p);
    p.evos = [];
  }
  // objets : chaque objet va au Pokémon du terrain à qui il profite le plus, et les composants forment la meilleure recette
  function botItems(p) {
    const role = x => LINES[x.l].role, val = (id, x) => istr(id, role(x)) * ustr(x) / (1 + x.it.reduce((a, o) => a + istr(o, role(x)), 0)); let g = 0;
    while (p.items.length && g++ < 40) {
      const ai = p.items.findIndex(id => ITEM[id].anvil); if (ai >= 0) { openAnvil(p, ai); choose(p, botPick(p)); continue; }
      const ui = p.items.findIndex(id => ITEM[id].use); if (ui >= 0) { const id = p.items[ui], B = p.board.slice().sort((a, b) => ustr(b) - ustr(a)), t = ITEM[id].use === "champ" ? B.find(x => !x.champ) : B.find(x => x.rk < maxRk(LINES[x.l])); p.items.splice(ui, 1); if (t) equip(p, t, id); else { p.items.push(id); if (p.items.every(o => ITEM[o].use)) break; } continue; }
      let best = null; const C = p.items.map((id, i) => [id, i]).filter(([id]) => ITEM[id].comp), F = p.items.map((id, i) => [id, i]).filter(([id]) => !ITEM[id].comp && !ITEM[id].anvil && !ITEM[id].use);
      const tryB = (v, f) => { if (!best || v > best[0]) best = [v, f]; };
      F.forEach(([id, i]) => p.board.forEach(x => { if (x.it.length < 3) tryB(val(id, x), () => giveItem(p, x, i)); }));
      C.forEach(([id, i]) => { p.board.forEach(x => { const j = x.it.findIndex(o => ITEM[o].comp); if (j >= 0) { const f = RECIPE[[x.it[j], id].sort().join("+")]; tryB(val(f, x) * 1.05, () => giveItem(p, x, i)); } });
        C.forEach(([id2, i2]) => { if (i2 <= i) return; const f = RECIPE[[id, id2].sort().join("+")]; p.board.forEach(x => { if (x.it.length < 3) tryB(val(f, x), () => { craft(p, i, i2); return giveItem(p, x, p.items.length - 1); }); }); }); });
      if (!best && C.length === 1) p.board.forEach(x => { if (x.it.length < 3) tryB(val(C[0][0], x), () => giveItem(p, x, C[0][1])); });
      if (!best || !best[1]()) break;
    }
  }
  function arrange(p) {
    const all = owned(p).sort((a, b) => LINES[b.l].c * Math.pow(3, b.rk - 1) * 1.01 - LINES[a.l].c * Math.pow(3, a.rk - 1)), n = cap(p);
    p.board = all.slice(0, n); const rest = all.slice(n); p.bench = Array(9).fill(null); rest.slice(0, 9).forEach((x, i) => { p.bench[i] = x; }); rest.slice(9).forEach(x => { p.gold += sellVal(x); giveBack(x); p.items.push(...x.it); });
    const fr = p.board.filter(x => !RANGED[LINES[x.l].role]).sort((a, b) => (LINES[a.l].role === "tank" ? 0 : 1) - (LINES[b.l].role === "tank" ? 0 : 1)), bk = p.board.filter(x => !fr.includes(x)), cols = [3, 2, 4, 1, 5, 0, 6];
    fr.forEach((x, i) => { x.r = i < 7 ? 0 : 1; x.c = cols[i % 7]; }); bk.forEach((x, i) => { x.r = i < 7 ? 3 : 2; x.c = cols[i % 7]; });
  }
  function botOld(p) {
    const d = G.diff, st = G.info.st, want = k => owned(p).some(x => x.l === k), keep = st <= 2 ? 10 : st === 3 ? 20 : 30;
    let guard = 0;
    while (guard++ < 30) {
      let did = false;
      p.shop.forEach((k, i) => { if (k == null) return; const l = LINES[k], T = traitsOf(p.board, p.badges), syn = (l.syn || []).some(t => T[t]) || !!T[l.cl], have = want(k) || (syn && owned(p).length < cap(p) + 2 && p.gold - l.c >= keep * .5), room = owned(p).length < cap(p) + 4; if (p.gold >= l.c && (have || (room && (p.gold - l.c >= keep * (d > 1 ? .5 : 1) || owned(p).length < cap(p))))) { if (buy(p, i)) did = true; } });
      if (p.lvl < 9 && p.gold >= keep + 8 + (d < 1 ? 12 : 0) && (p.lvl < st + 2)) { buyXp(p); did = true; }
      else if (p.gold >= keep + 12 + (d < 1 ? 15 : 0)) { reroll(p); did = true; }
      if (!did) break;
    }
    arrange(p);
    // objets : assemble et équipe ses meilleurs Pokémon
    let g = 0; while (p.items.length && g++ < 20) { const L = p.board.filter(x => x.it.length < 3 || x.it.some(o => ITEM[o].comp)); if (!L.length) break; const id = p.items[0]; if (ITEM[id].use) { const t = ITEM[id].use === "champ" ? p.board.find(x => !x.champ) : p.board.filter(x => x.rk < maxRk(LINES[x.l]))[0]; if (t) equip(p, t, id); p.items.shift(); continue; } const t = L.find(x => ITEM[id].comp && x.it.some(o => ITEM[o].comp)) || L.find(x => x.it.length < 3); if (!t || !equip(p, t, id)) break; p.items.shift(); }
    p.evos = [];
  }
  // ---------- déroulement d'une manche ----------
  const teamOf = p => mkTeam(p.board.map(x => ({ l: x.l, rk: x.rk, it: x.it.slice(), r: x.r, c: x.c, champ: !!x.champ, ref: x })), p.badges, G.info.st, { lvl: p.lvl, bn: p.bench.filter(Boolean).length, php: p.hp, tide: p.s3 ? p.s3.tide : 0 });
  function pveTeam(inf) {
    const U = [], put = (id, n, o) => { for (let i = 0; i < n; i++) U.push(Object.assign({ wild: id, r: 0, c: 0 }, o)); };
    if (inf.boss != null) { const B = G.boss || SET.boss.facile[0], i = Math.min(inf.boss, BHP.length - 1), m = 1 + Math.max(0, inf.boss - (BHP.length - 1)) * .35; put(B.id, 1, { boss: 1, hp: Math.round(BHP[i] * m), atk: BAT[i] * m, rg: ["line", "aoe", "chain", "sleep", "dot"].includes(B.mv[1]) ? 4 : 1, as: .7, mv: B.mv }); put(SET.adds[inf.boss % SET.adds.length], Math.min(3, 1 + (inf.boss >> 1)), { hp: 500 + 250 * inf.st, atk: 40 + 12 * inf.st }); }
    else SET.pve[inf.pve].forEach(([id, n]) => put(id, n, { hp: 260 + 110 * inf.pve, atk: 22 + 9 * inf.pve }));
    const cols = [3, 2, 4, 1, 5, 0, 6]; U.forEach((x, i) => { x.r = x.boss ? 1 : 0; x.c = x.boss ? 3 : cols[(i - (U[0].boss ? 1 : 0) + 1) % 7]; });
    return mkTeam(U, []);
  }
  const BHP = [7000, 13500, 26000, 40000, 58000, 78000, 100000, 125000], BAT = [160, 235, 350, 460, 590, 720, 870, 1040];
  function prepareFights() {
    const inf = G.info, alive = G.players.filter(p => !p.dead); G.fights = []; alive.forEach(collectAll);
    if (inf.pve != null || inf.boss != null) alive.forEach(p => G.fights.push({ a: p, b: null, A: teamOf(p), B: pveTeam(inf), seed: Math.floor(G.rng() * 1e9) }));
    else { const P_ = id => G.players.find(p => p.id === id); (G.next || []).forEach(([a, b, gh]) => { const pa = P_(a), pb = P_(b); if (!pa || pa.dead || !pb) return; G.fights.push({ a: pa, b: pb, ghost: !!gh || pb.dead, A: teamOf(pa), B: teamOf(pb), seed: Math.floor(G.rng() * 1e9) }); }); }
    if (!G.multi) G.fights.forEach(f => { if (f.b === G.me && !f.ghost) { [f.a, f.b] = [f.b, f.a]; [f.A, f.B] = [f.B, f.A]; } });
    G.phase = "fight"; return G.fights.find(f => f.a === G.me);
  }
  const nextFoe = p => { if (!G || !G.next) return null; for (const [a, b, gh] of G.next) { if (a === p.id) return G.players.find(q => q.id === b); if (b === p.id && !gh) return G.players.find(q => q.id === a); } return null; };
  function loot(p, inf, won) {
    const got = []; let gold = 0;
    if (inf.pve != null) { got.push(pick(COMPK, G.rng)); if (inf.pve === 2) got.push(pick(COMPK, G.rng)); gold += 1; }
    else if (inf.boss != null) { if (won) { got.push("anvil_art", inf.st >= 4 ? "anvil_full" : "anvil_comp"); gold += 3; } else got.push("anvil_comp"); }
    if (p.bot) { p.items.push(...got); p.gold += gold; } else { p.orbs = (p.orbs || []).concat(got.map(id => ({ id })), gold ? [{ g: gold }] : []); } return got;
  }
  function resolveFight(f, S) {
    const inf = G.info, surv = s => S.units.filter(u => u.alive && u.side === s).length, hit = (p, n) => { const d = STDMG[Math.min(inf.st, STDMG.length - 1)] + n; p.hp -= d; p.last = { won: false, dmg: d }; p.streak = p.streak > 0 ? -1 : p.streak - 1; if (p.badges.includes("loser")) p.gold += 2; };
    const win = p => { p.last = { won: true }; p.streak = p.streak < 0 ? 1 : p.streak + 1; if (f.b) p.gold += 1; if (p.board.some(x => x.it.includes("coin"))) p.gold += 2; const T = p === f.a ? f.A : f.B, tr = tier("rocket", T.syn.rocket || 0), tc = tier("centre", T.syn.centre || 0); if (f.b) { if (tr >= 1) p.gold += tr; if (p.badges.includes("winner")) p.gold += 2; } if (tc >= 2) p.hp = Math.min(100, p.hp + (tc >= 3 ? 2 : 1)); };
    if (S.win === 0) { win(f.a); if (f.b && !f.ghost) hit(f.b, surv(0)); } else if (S.win === 1) { hit(f.a, f.b ? surv(1) : Math.min(3, surv(1))); if (f.b && !f.ghost) win(f.b); } else { hit(f.a, 0); if (f.b && !f.ghost) hit(f.b, 0); }
    f.a.gold += S.pay[0]; if (f.b && !f.ghost) f.b.gold += S.pay[1];
    if (S.milk[0] && f.a.hp > 0) f.a.hp = Math.min(100, f.a.hp + S.milk[0]); if (S.milk[1] && f.b && !f.ghost && f.b.hp > 0) f.b.hp = Math.min(100, f.b.hp + S.milk[1]);
    if (!f.b) { f.loot = loot(f.a, inf, S.win === 0); f.a.last.loot = f.loot; }
    if (R3) { s3After(f.a, f.A, S, 0, S.win === 0, !!f.b); if (f.b && !f.ghost) s3After(f.b, f.B, S, 1, S.win === 1, true); }
  }
  function roundEnd() {
    const before = G.players.filter(p => !p.dead).length; let out = G.players.filter(p => !p.dead && p.hp <= 0).sort((a, b) => a.hp - b.hp);
    out.forEach((p, i) => { p.dead = true; p.hp = 0; p.place = before - i; owned(p).forEach(x => { giveBack(x); }); p.board = []; p.bench = Array(9).fill(null); });
    const alive = G.players.filter(p => !p.dead);
    if ((G.multi ? !alive.some(p => !p.bot) : G.me.dead) || alive.length <= 1) { alive.sort((a, b) => b.hp - a.hp).forEach((p, i) => { p.place = i + 1; }); G.phase = "over"; return; }
    G.players.forEach(p => { if (p.bot && !p.dead) while (p.choices.length) choose(p, Math.floor(G.rng() * 3)); });
    roundStart();
  }
  function resolveOthers(mine) { G.fights.forEach(f => { if (f === mine) return; const S = simRun(f.A, f.B, f.seed); f.S = S; resolveFight(f, S); }); }

  W.PokeCore = { takeBadge, R3, LVREQ, LOCKED, ulProg, ulCheck, isUnl, rerollChoice, s3s, SETH, KN, tscore, bestBoard, ustr, AVK, collect, collectAll, LORE, LOREK, MYS, LET, CH, SHOP, VAR, CT, CI, pk, maxRk, heroK, ligueCheck, badgeOK, get boss() { return G && G.boss; }, FULLK, openAnvil, carPick, carBot, carTurn, CLASSES, CLK, takeItems, craft, fillBoard, nextFoe, SAVEV, ROLE, RANGED, TYPES, TFR, TCOL, effm, EFF, LINES, MON, SET, ITEM, COMPK, ARTK, RECIPE, BADGE, SYN, SYNT, TCNT, formId, monOf, canEvo, statOf, mvDesc, traitsOf, tier, tval, ROWS, COLS, DT, hd, hx, simInit, simRun, step, mkTeam, teamOf, newGame, save, load, setG, strip, recount, applyState, roundInfo, cap, owned, rollShop, merge, buy, sell, sellVal, buyXp, reroll, income, equip, giveItem, choose, prepareFights, resolveFight, resolveOthers, roundEnd, pveTeam, freeCell, XPN, ODDS, get G() { return G; } };
})();
