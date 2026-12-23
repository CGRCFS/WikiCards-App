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
  const effm = (at, dts) => { let e = 0; for (const d of dts) { const v = EFF[at][d]; if (v === -9) return .5; e += v; } return Math.pow(1.25, e); };

  const LINES = SET.lines.map((l, k) => Object.assign({ k }, l));
  const ITEM = {}, COMPK = [], ARTK = [], FULLK = [], RECIPE = {};
  D.items.forEach(i => { ITEM[i.id] = i; if (i.comp) COMPK.push(i.id); if (i.art) ARTK.push(i.id); if (i.mk) FULLK.push(i.id); if (i.mk) RECIPE[i.mk.slice().sort().join("+")] = i.id; });
  const formId = (l, rk) => l.ids[Math.min(rk, l.ids.length) - 1];
  const monOf = x => MON[formId(LINES[x.l], x.rk)];
  const canEvo = x => x.rk < LINES[x.l].ids.length;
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
  const HPB = [620, 720, 830, 980, 1150], ATB = [46, 50, 55, 62, 72], PWB = [125, 145, 170, 205, 270], RKH = [1, 1.8, 3.24], RKA = [1, 1.5, 2.25];
  const MMAX = { strike: 60, aoe: 80, nova: 70, line: 80, chain: 75, drain: 60, heal: 70, healall: 100, shield: 60, shieldhit: 70, stun: 70, sleep: 100, dot: 75, dash: 70, multi: 65, buffhit: 60, selfheal: 90, buffall: 110, metro: 100 };
  function statOf(l, rk) {
    const b = MON[l.ids[l.ids.length - 1]].bs, avg = b.reduce((a, c) => a + c, 0) / 6, n = i => clamp(b[i] / avg, .5, 1.6), c = l.c - 1, phys = b[1] >= b[3], R = ROLE[l.role], d = R.def[0] + R.def[1] * c;
    return { role: l.role, hpm: Math.round(HPB[c] * R.hp * (.88 + .12 * n(0)) * RKH[rk - 1]), atk: ATB[c] * R.atk * RKA[rk - 1], pw: PWB[c] * R.pw * RKA[rk - 1], def: Math.round(d + 8 * (n(2) - 1)), sdf: Math.round(d + 8 * (n(4) - 1)), as: clamp(R.as * (.9 + .1 * n(5)), .5, .95), r: l.r || (RANGED[l.role] ? 4 : 1), phys, mmax: l.mm || MMAX[l.mv[1]] || 80 };
  }
  const pct = v => Math.round(v * 100) + " %";
  function mvDesc(mv, type, pw) {
    const N = c => Array.isArray(pw) ? pw.map(v => Math.round(v * c)).join(" / ") : Math.round(pw * c), p = N(mv[2]), q = pct(mv[2]), x = mv[3], st = type === "ice" ? "gèle" : type === "electric" ? "paralyse" : "endort", dt = type === "poison" ? "empoisonne" : "brûle";
    return ({ strike: `Inflige ${p} dégâts à sa cible.`, aoe: `Inflige ${p} dégâts à sa cible et aux ennemis voisins.`, nova: `Inflige ${p} dégâts à tous les ennemis autour de lui.`, line: `Rayon : ${p} dégâts à tous les ennemis sur la ligne.`, chain: `Inflige ${p} dégâts, puis rebondit sur ${x} ennemis.`, drain: `Inflige ${p} dégâts et se soigne de ${pct(x)} des dégâts infligés.`, heal: `Rend ${p} PV à l'allié le plus blessé.`, healall: `Rend ${N(mv[2] * .6)} PV à tous les alliés.`, shield: `Gagne un bouclier de ${q} de ses PV max.`, shieldhit: `Inflige ${p} dégâts et gagne un bouclier de ${pct(x)} de ses PV max.`, stun: `Inflige ${p} dégâts et étourdit la cible ${x} s.`, sleep: `Inflige ${p} dégâts à la cible et à ses voisins, et les ${st} ${x} s.`, dot: `Inflige ${p} dégâts à la cible et à ses voisins, et les ${dt} ${x} s.`, dash: `Bondit sur l'ennemi le plus éloigné et lui inflige ${p} dégâts.`, multi: `Frappe ${x} fois, ${p} dégâts par coup.`, buffhit: `Inflige ${p} dégâts et gagne ${pct(x)} d'attaque jusqu'à la fin du combat.`, selfheal: `Récupère ${q} de ses PV max.`, buffall: `Tous les alliés gagnent ${q} d'attaque et de vitesse pendant 5 s.`, metro: `Sa jauge se remplit en 4 s, puis il lance une capacité au hasard : zone, éclairs, rayon, sommeil ou soin (puissance ${p}).` })[mv[1]] || "";
  }

  // ---------- synergies de types ----------
  const TCNT = {}; TYPES.forEach(t => { TCNT[t] = LINES.filter(l => l.ids.some(i => MON[i].t.includes(t))).length; });
  const SYNT = {}; TYPES.forEach(t => { const n = TCNT[t]; SYNT[t] = n <= 2 ? [2] : n <= 3 ? [2, 3] : n <= 5 ? [2, 4] : [2, 4, 6]; });
  const SYN = {
    normal: [[8, 16, 28], v => `Toute l'équipe : +${v} % de PV.`], fire: [[1, 2, 3.5], v => `Les Pokémon Feu brûlent leurs cibles : ${v} % des PV max par seconde pendant 3 s, soins réduits.`],
    water: [[4, 8, 14], v => `Toutes les 2 s, toute l'équipe gagne ${v} PP (le double pour les Pokémon Eau).`], electric: [[2, 3, 5], v => `Tous les 3 coups, les Pokémon Électrik déclenchent un éclair qui touche ${v} ennemis.`],
    grass: [[1.5, 3, 5], v => `Les Pokémon Plante récupèrent ${v} % de leurs PV max par seconde.`], ice: [[12, 22, 35], v => `Les attaques des Pokémon Glace ont ${v} % de chances de geler 1 s.`],
    fighting: [[20, 45, 80], v => `Les Pokémon Combat gagnent ${v} % d'attaque.`], poison: [[.6, 1.1, 1.8], v => `Les Pokémon Poison empoisonnent : ${v} % des PV max par seconde, cumulable 3 fois.`],
    ground: [[150, 350, 700], v => `Les Pokémon Sol gagnent ${v} PV et de la Défense.`], flying: [[15, 25, 40], v => `Les Pokémon Vol esquivent ${v} % des attaques de base.`],
    psychic: [[15, 30, 55], v => `Toute l'équipe : +${v} % de puissance de capacité.`], bug: [[15, 35, 60], v => `Les Pokémon Insecte gagnent ${v} % de vitesse d'attaque.`],
    rock: [[30, 60, 110], v => `Les Pokémon Roche gagnent ${v} de Défense et encaissent mieux chaque coup.`], ghost: [[1.5, 2.5, 3.5], v => `Sous 40 % de PV, les Pokémon Spectre deviennent intouchables ${v} s et se soignent (une fois).`],
    dragon: [[25, 45, 70], v => `Les Pokémon Dragon gagnent ${v} % d'attaque et de PV.`], dark: [[15, 30, 50], v => `Les Pokémon Ténèbres : +${v} % de coups critiques, plus violents.`],
    steel: [[20, 35, 55], v => `Les Pokémon Acier commencent avec un bouclier de ${v} % de leurs PV max.`], fairy: [[6, 12, 20], v => `Toute l'équipe subit ${v} % de dégâts en moins.`]
  };
  // classes : une par lignée, elles comptent comme les types
  const CLASSES = {
    gardien: ["Gardien", "#4f7fb8", [2, 4, 6], [12, 25, 45], v => `Toute l'équipe gagne ${v} Déf. et Déf. Spé. (le double pour les Gardiens).`],
    colosse: ["Colosse", "#a0522d", [2, 4, 6], [15, 30, 55], v => `Les Colosses gagnent ${v} % de PV max.`],
    bagarreur: ["Bagarreur", "#d9622b", [2, 4, 6], [4, 7, 11], v => `Chaque attaque d'un Bagarreur lui donne ${v} % de vitesse d'attaque (8 fois max).`],
    predateur: ["Prédateur", "#b03a48", [2, 4], [20, 35, 50], v => `Les Prédateurs infligent ${v} % de dégâts en plus aux cibles sous 50 % de PV.`],
    ombre: ["Ombre", "#5b4a8a", [2, 4], [30, 50, 80], v => `Après un K.O., une Ombre devient intouchable 1 s et gagne ${v} % de vitesse d'attaque pendant 4 s.`],
    sniper: ["Sniper", "#2f9e6b", [2, 4], [8, 12, 18], v => `Les Snipers infligent ${v} % de dégâts en plus par case qui les sépare de la cible.`],
    survolte: ["Survolté", "#d4a800", [2, 3], [30, 45, 70], v => `Après chaque capacité, un Survolté gagne ${v} % de vitesse d'attaque pendant 4 s.`],
    mage: ["Mage", "#7a55d1", [2, 4, 6], [20, 45, 80], v => `Les Mages gagnent ${v} % de puissance de capacité.`],
    soutien: ["Soutien", "#d1699c", [2, 4], [15, 25, 40], v => `Toute l'équipe commence le combat avec ${v} PP.`]
  };
  const CLK = Object.keys(CLASSES); CLK.forEach(k => { const c = CLASSES[k]; TFR[k] = c[0]; TCOL[k] = c[1]; SYNT[k] = c[2]; SYN[k] = [c[3], c[4]]; TCNT[k] = LINES.filter(l => l.cl === k).length; });
  function traitsOf(units) { const seen = new Set(), n = {}; units.forEach(x => { if (x.wild || seen.has(x.l)) return; seen.add(x.l); monOf(x).t.forEach(t => { n[t] = (n[t] || 0) + 1; }); const c = LINES[x.l].cl; if (c) n[c] = (n[c] || 0) + 1; }); return n; }
  const tier = (t, n) => { let i = -1; SYNT[t].forEach((v, j) => { if (n >= v) i = j; }); return i; };
  const tval = (t, n) => { const i = tier(t, n); if (i < 0) return 0; const T = SYNT[t]; return SYN[t][0][T.length < 3 && i === T.length - 1 ? 2 : i]; };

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
    if (x.wild) { const m = MON[x.wild]; u = { wild: true, role: x.boss ? "tank" : "fighter", pw: x.atk * 2.2, boss: !!x.boss, mid: x.wild, name: x.name || m.n, types: m.t, cost: x.boss ? 5 : 1, rk: 1, hpm: x.hp, atk: x.atk, def: x.boss ? 45 : 20, sdf: x.boss ? 45 : 20, as: x.as || .65, r: x.rg || 1, phys: true, mmax: x.boss ? 100 : 0, mv: x.boss ? ["Colère", "nova", 1.5] : null, it: [] }; }
    else { const l = LINES[x.l], mid = formId(l, x.rk); u = Object.assign(statOf(l, x.rk), { l: x.l, mid, name: MON[mid].n, types: MON[mid].t, cost: l.c, rk: x.rk, mv: l.mv, cl: l.cl, it: (x.it || []).slice(), leap: l.role === "assassin", evo: x.rk < l.ids.length, ref: x }); }
    Object.assign(u, { id: ++UID, side, alive: true, ap: 1, crit: .1, critd: 1.5, vamp: 0, dodge: 0, mana: 0, sh: 0, kos: 0, amp: 1, red: 0, flat: 0, fx: {}, sy: {}, bf: [], next: 0, busy: 0, stun: 0, untarg: 0, burn: 0, burnV: 0, psn: 0, psnN: 0, psnV: 0, iceT: 0, hits: 0, dealt: 0, taken: 0, healed: 0, act: "idle", actT: 0, dir: side ? 0 : 4 });
    u.atype = (x.wild ? null : LINES[x.l].at) || u.types[0];
    let dm = 1;
    u.it.forEach(id => { const I = ITEM[id]; if (!I) return; const s = I.st || {}; if (I.fx) u.fx[I.fx] = 1; if (I.fx === "evio" && u.evo) dm = 2; u.hpm += s.hp || 0; u.atk *= 1 + (s.atk || 0) / 100; u.ap += (s.ap || 0) / 100; u.as *= 1 + (s.as || 0) / 100; u.mana += s.mana || 0; u.crit += (s.crit || 0) / 100; u.vamp += (s.vamp || 0) / 100; u.dodge += (s.dodge || 0) / 100; u._d = (u._d || 0) + (s.def || 0); u._s = (u._s || 0) + (s.sdf || 0); });
    u.def += (u._d || 0) * (u.fx.evio ? dm : 1); u.sdf += (u._s || 0) * (u.fx.evio ? dm : 1);
    if (u.fx.orb) u.amp *= 1.15;
    u.mpa = ROLE[u.role].mana; if (u.role === "fighter" && !u.wild) u.vamp += FVAMP[Math.min(T.st || 1, FVAMP.length - 1)] / 100;
    // synergies de l'équipe
    const n = T.syn, has = t => u.types.includes(t) && tier(t, n[t] || 0) >= 0, v = t => tval(t, n[t] || 0);
    if (!u.wild) {
      if (v("normal")) u.hpm *= 1 + v("normal") / 100;
      if (v("psychic")) u.ap += v("psychic") / 100;
      if (v("fairy")) u.red += v("fairy") / 100;
      if (v("water")) u.sy.water = v("water") * (u.types.includes("water") ? 2 : 1);
      ["fire", "electric", "grass", "ice", "poison", "ghost"].forEach(t => { if (has(t)) u.sy[t] = v(t); });
      if (has("fighting")) u.atk *= 1 + v("fighting") / 100;
      if (has("ground")) { u.hpm += v("ground"); u.def += v("ground") / 14; }
      if (has("flying")) u.dodge += v("flying") / 100;
      if (has("bug")) u.as *= 1 + v("bug") / 100;
      if (has("rock")) { u.def += v("rock"); u.flat += v("rock") / 6; }
      if (has("dragon")) { u.atk *= 1 + v("dragon") / 100; u.pw *= 1 + v("dragon") / 100; u.hpm *= 1 + v("dragon") / 100; }
      if (has("dark")) { u.crit += v("dark") / 100; u.critd += v("dark") / 100; }
      const hc = k => u.cl === k && tier(k, n[k] || 0) >= 0;
      if (v("gardien")) { const g = v("gardien") * (u.cl === "gardien" ? 2 : 1); u.def += g; u.sdf += g; }
      if (hc("colosse")) u.hpm *= 1 + v("colosse") / 100;
      if (hc("mage")) u.ap += v("mage") / 100;
      if (v("soutien")) u.mana += v("soutien");
      ["bagarreur", "predateur", "ombre", "sniper", "survolte"].forEach(k => { if (hc(k)) u.sy[k] = v(k); });
      const B = T.badges || [];
      if (B.includes("xatk")) u.atk *= 1.12; if (B.includes("xdef")) { u.def += 20; u.sdf += 20; } if (B.includes("xspd")) u.as *= 1.12; if (B.includes("dire")) u.crit += .15;
      u.hpm = Math.round(u.hpm);
      if (has("steel")) u.sh += u.hpm * v("steel") / 100;
      if (B.includes("potion")) u.sh += u.hpm * .12;
    }
    u.hp = u.hpm; u.R = side ? 3 - x.r : 4 + x.r; u.C = side ? 6 - x.c : x.c; u.pR = u.R; u.pC = u.C; u.mvp = 1;
    return u;
  }
  const mkTeam = (units, badges, st) => ({ units, badges: badges || [], st: st || 1, syn: traitsOf(units) });
  function simInit(A, B, seed, rec) {
    const S = { t: 0, units: [], grid: {}, q: [], ev: [], rec: !!rec, rng: rng32(seed || 1), over: false, win: null, tick: 0, teams: [A, B], rev: [A.badges.includes("revive"), B.badges.includes("revive")] };
    [A, B].forEach((T, side) => T.units.forEach(x => { const u = mkU(S, side, x, T); while (S.grid[u.R + "," + u.C]) u.C = (u.C + 1) % COLS; S.grid[u.R + "," + u.C] = u; u.pR = u.R; u.pC = u.C; S.units.push(u); }));
    S.units.forEach(u => {
      if (u.fx.clay) S.units.filter(a => a.side === u.side && dist(a, u) <= 1).forEach(a => { a.sh += a.hpm * .2; });
      if (u.fx.share) S.units.filter(a => a.side === u.side && a !== u && dist(a, u) <= 1).forEach(a => { a.atk *= 1.15; a.as *= 1.15; });
      if (u.fx.claw) u.bf.push({ k: "as", v: .6, until: 5 });
    });
    return S;
  }
  const ev = (S, e) => { if (S.rec) S.ev.push(e); };
  const later = (S, d, fn) => S.q.push({ t: S.t + d, fn });
  const foes = (S, u) => S.units.filter(e => e.alive && e.side !== u.side), allies = (S, u) => S.units.filter(e => e.alive && e.side === u.side);
  const tgtable = (S, e) => e.alive && e.untarg <= S.t;
  const bsum = (S, u, k) => { let v = 0; for (const b of u.bf) if (b.k === k && b.until > S.t) v += b.v; return v; };
  const ATK = (S, u) => u.atk * (1 + bsum(S, u, "atk")), AS = (S, u) => u.as * (1 + bsum(S, u, "as") + (u.bstk || 0) * (u.sy.bagarreur || 0) / 100);
  function heal(S, u, v, by) { if (!u.alive || v <= 0) return; if (u.burn > S.t) v *= .6; if (S.t > 30) v *= .5; v = Math.min(v, u.hpm - u.hp); if (v <= 0) return; u.hp += v; if (by) by.healed += v; ev(S, { k: "heal", u: u.id, v }); }
  function status(S, t, k, d) { if (!t.alive) return; if (t.boss) d *= .4; t.stun = Math.max(t.stun, S.t + d); t.stk = k; ev(S, { k: "status", u: t.id, s: k, d }); }
  function dmg(S, src, t, amt, o) {
    o = o || {}; if (!t.alive || amt <= 0) return 0;
    if (o.basic) { if (t.fx.balloon && S.t < 5) { ev(S, { k: "txt", u: t.id, s: "Raté" }); return 0; } if (t.dodge && S.rng() < t.dodge) { ev(S, { k: "txt", u: t.id, s: "Esquive" }); return 0; } }
    let crit = false, m = 1;
    if (!o.dot) {
      if (S.rng() < src.crit) { crit = true; amt *= src.critd; }
      m = effm(o.type || src.atype, t.types); if (m > 1 && src.fx.belt) m *= 1.3; amt *= m;
      amt *= 100 / (100 + Math.max(0, src.phys ? t.def : t.sdf)); amt *= src.amp;
      if (src.sy.sniper) amt *= 1 + dist(src, t) * src.sy.sniper / 100; if (src.sy.predateur && t.hp < t.hpm * .5) amt *= 1 + src.sy.predateur / 100; amt = Math.max(1, amt - t.flat);
    }
    amt *= 1 - t.red; if (S.t > 30) amt *= 1 + (S.t - 30) * .08;
    if (t.sh > 0) { const a = Math.min(t.sh, amt); t.sh -= a; amt -= a; if (a > 0) ev(S, { k: "sh", u: t.id }); }
    if (amt > 0 && t.fx.sash && !t.sashed && amt >= t.hp) { t.sashed = 1; amt = t.hp - 1; t.untarg = S.t + 1; ev(S, { k: "txt", u: t.id, s: "Ceinture Force !" }); }
    t.hp -= amt; src.dealt += amt; t.taken += amt;
    if (!o.dot) { if (t.role === "tank") t.mana = Math.min(t.mmax, t.mana + Math.min(15, amt / t.hpm * 80)); t.hurtT = S.t; }
    ev(S, { k: "dmg", u: t.id, v: amt, crit, m, dot: !!o.dot });
    if (!o.dot && src.alive) {
      if (src.vamp) heal(S, src, amt * src.vamp, src);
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
      if (t.sy.ghost && !t.gh && t.hp < t.hpm * .4) { t.gh = 1; t.untarg = S.t + t.sy.ghost; heal(S, t, t.hpm * t.sy.ghost * .08, t); ev(S, { k: "txt", u: t.id, s: "Disparaît…" }); }
    }
    if (t.hp <= 0) kill(S, t, src);
    return amt;
  }
  function kill(S, t, src) {
    if (S.rev[t.side] && !t.wild) { S.rev[t.side] = false; t.hp = t.hpm * .4; t.untarg = S.t + 1; t.burn = t.psn = 0; ev(S, { k: "txt", u: t.id, s: "Rappel !" }); return; }
    if (src && src !== t) src.kos++; t.alive = false; t.hp = 0; if (S.grid[t.R + "," + t.C] === t) delete S.grid[t.R + "," + t.C]; ev(S, { k: "faint", u: t.id });
    if (src && src.alive && src.types.includes("fighting") && !src.wild) heal(S, src, src.hpm * .08, src);
    if (src && src.alive && src.sy.ombre) { src.untarg = Math.max(src.untarg, S.t + 1); src.bf.push({ k: "as", v: src.sy.ombre / 100, until: S.t + 4 }); }
  }
  const near = (S, list, R, C, r) => list.filter(e => hd(e.R, e.C, R, C) <= r);
  function freeNear(S, R, C) { let best = null, bd = 99; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { if (S.grid[r + "," + c]) continue; const d = hd(r, c, R, C); if (d >= 1 && d < bd) { bd = d; best = [r, c]; } } return best; }
  function place(S, u, r, c, jump) { if (S.grid[u.R + "," + u.C] === u) delete S.grid[u.R + "," + u.C]; u.pR = u.R; u.pC = u.C; u.R = r; u.C = c; S.grid[r + "," + c] = u; u.mvp = 0; u.mvd = jump ? .28 : .3; u.jump = !!jump; }
  function cast(S, u, t) {
    const mv = u.mv, lock = .55; u.mana = u.fx.elixir ? 20 : 0; u.busy = S.t + lock; u.act = "cast"; u.actT = S.t; u.actD = lock; u.next = Math.max(u.next, S.t + lock);
    ev(S, { k: "cast", u: u.id, n: mv[0] }); if (u.sy.survolte) u.bf.push({ k: "as", v: u.sy.survolte / 100, until: S.t + 4 });
    later(S, .3, () => {
      if (!u.alive) return; let P = u.pw * mv[2] * u.ap, x = mv[3], k = mv[1]; const F = foes(S, u), O = { move: true };
      if (k === "metro") { const o = [["aoe", 0, 1], ["chain", 4, .9], ["line", 0, 1.1], ["sleep", 1.5, .6], ["healall", 0, 1.3]][Math.floor(S.rng() * 5)]; k = o[0]; x = o[1]; P *= o[2]; }
      if (!t.alive || !tgtable(S, t)) { t = F.filter(e => tgtable(S, e)).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (!t && !["heal", "healall", "shield", "selfheal", "buffall"].includes(k)) return; }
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
      else if (k === "sleep") { fxE("ring", { r: 1.5 }); near(S, F, t.R, t.C, 1).forEach(e => { dmg(S, u, e, P, O); status(S, e, u.atype === "ice" ? "gel" : u.atype === "electric" ? "para" : "dodo", x); }); }
      else if (k === "dot") { fxE("ring", { r: 1.5 }); const ps = u.atype === "poison"; near(S, F, t.R, t.C, 1).forEach(e => { dmg(S, u, e, P, O); if (!e.alive) return; if (ps) { e.psn = S.t + x; e.psnN = 3; e.psnV = Math.max(e.psnV, 1); e.psnBy = u; } else { e.burn = S.t + x; e.burnV = Math.max(e.burnV, 2); e.burnBy = u; } }); }
      else if (k === "dash") { const far = F.filter(e => tgtable(S, e)).sort((a, b) => dist(b, u) - dist(a, u))[0] || t, fr = NB[far.R & 1].map(([dr, dc]) => [far.R + dr, far.C + dc]).filter(([r, c]) => inB(r, c) && !S.grid[r + "," + c])[0]; if (fr && dist(far, u) > 1) place(S, u, fr[0], fr[1], true); u.tgt = far; later(S, .25, () => { if (u.alive && far.alive) { ev(S, { k: "fx", f: "hit", a: u.id, b: far.id, type: u.atype }); dmg(S, u, far, P, O); } }); }
      else if (k === "multi") for (let i = 0; i < x; i++) later(S, i * .14, () => { const e = t.alive ? t : foes(S, u).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (u.alive && e) { ev(S, { k: "fx", f: "hit", a: u.id, b: e.id, type: u.atype }); dmg(S, u, e, P, O); } });
      else if (k === "buffhit") { fxE("hit"); dmg(S, u, t, P, O); u.atk *= 1 + x; ev(S, { k: "fx", f: "shield", a: u.id, b: u.id, type: u.atype }); }
      else if (k === "selfheal") { heal(S, u, u.hpm * mv[2] * u.ap, u); ev(S, { k: "fx", f: "heal", a: u.id, b: u.id, type: u.atype }); }
      else if (k === "buffall") allies(S, u).forEach(a => { a.bf.push({ k: "atk", v: mv[2], until: S.t + 5 }, { k: "as", v: mv[2], until: S.t + 5 }); ev(S, { k: "fx", f: "shield", a: a.id, b: a.id, type: u.atype }); });
    });
  }
  function attack(S, u, t) {
    const as = AS(S, u), lock = Math.min(.45, .55 / as), ranged = u.r > 1, d = lock * .5 + (ranged ? dist(u, t) * .06 : 0);
    u.next = S.t + 1 / as; u.busy = S.t + lock; u.act = "atk"; u.actT = S.t; u.actD = lock; u.hits++; if (u.sy.bagarreur && (u.bstk || 0) < 8) u.bstk = (u.bstk || 0) + 1;
    if (ranged) ev(S, { k: "proj", a: u.id, b: t.id, t0: S.t + lock * .5, t1: S.t + d, type: u.atype });
    later(S, d, () => {
      if (!u.alive && !ranged) return; dmg(S, u, t, ATK(S, u), { basic: true }); if (u.alive) u.mana = Math.min(u.mmax, u.mana + u.mpa);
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
    for (const u of S.units) {
      if (!u.alive) continue;
      if (u.mvp < 1) u.mvp = Math.min(1, u.mvp + DT / u.mvd);
      if (sec) {
        if (u.sy.grass) heal(S, u, u.hpm * u.sy.grass / 100, u);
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
      if (!t || !tgtable(S, t) || dist(u, t) > u.r) { const F = foes(S, u).filter(e => tgtable(S, e)); if (!F.length) continue; let bd = 99; t = null; for (const e of F) { const d = dist(u, e) + (e.role === "tank" ? -.3 : e.role === "assassin" ? .3 : 0); if (d < bd || (d === bd && e.id < t.id)) { bd = d; t = e; } } u.tgt = t; }
      if (dist(u, t) <= u.r) { u.face = [t.R, t.C]; if (u.mv && u.mana >= u.mmax) cast(S, u, t); else if (S.t >= u.next) attack(S, u, t); }
      else moveToward(S, u, t);
    }
    const a = S.units.some(u => u.alive && u.side === 0), b = S.units.some(u => u.alive && u.side === 1);
    if (!a || !b) { S.over = true; S.win = a ? 0 : b ? 1 : -1; }
    else if (S.t >= 45) { S.over = true; const f = s => S.units.filter(u => u.alive && u.side === s).reduce((x, u) => x + u.hp / u.hpm, 0); S.win = f(0) > f(1) ? 0 : f(1) > f(0) ? 1 : -1; S.timeout = true; }
  }
  function simRun(A, B, seed) { const S = simInit(A, B, seed); let n = 0; while (!S.over && n++ < 1200) step(S); return S; }

  // ---------- partie ----------
  const ODDS = [[100, 0, 0, 0, 0], [100, 0, 0, 0, 0], [75, 25, 0, 0, 0], [55, 30, 15, 0, 0], [45, 33, 20, 2, 0], [30, 40, 25, 5, 0], [19, 30, 35, 15, 1], [15, 20, 32, 30, 3], [10, 15, 25, 35, 15]];
  const XPN = [2, 2, 6, 10, 20, 36, 56, 80], POOLN = [22, 20, 17, 10, 9], STDMG = [0, 0, 2, 4, 6, 9, 13, 18, 25];
  const BOTN = ["Sacha", "Ondine", "Pierre", "Régis", "Flora", "Max", "Aurore", "Barbara", "Tcheren", "Bianca", "Iris", "Nikolaï"];
  const BADGE = {
    nugget: ["Pépite", "nugget", "Gagne 12 or tout de suite."], bank: ["Boîte Jetons", "coin-case", "Les intérêts montent jusqu'à 7 or par manche au lieu de 5."],
    xatk: ["Attaque +", "x-attack", "Toute l'équipe : +12 % d'attaque."], xdef: ["Défense +", "x-defense", "Toute l'équipe : +20 Défense et Défense Spé."], xspd: ["Vitesse +", "x-speed", "Toute l'équipe : +12 % de vitesse d'attaque."],
    potion: ["Potion", "potion", "Toute l'équipe commence avec un bouclier de 12 % de ses PV max."], ball: ["Poké Ball", "poke-ball", "Une relance gratuite de la boutique à chaque manche."],
    macho: ["Bracelet Macho", "macho-brace", "Une place de plus sur le terrain."], tm: ["Capsule Technique", "tm-normal", "Gagne 2 composants au hasard."],
    revive: ["Rappel", "revive", "Le premier allié mis K.O. à chaque combat revient avec 40 % de ses PV."], dire: ["Muscle +", "dire-hit", "Toute l'équipe : +15 % de coups critiques."], bell: ["Grelot Zen", "soothe-bell", "+2 points d'expérience à chaque manche."]
  };
  const BADGER = [3, 10, 16];
  let G = null;
  const SAVEV = "2:" + SET.name + ":" + LINES.length;
  const grng = () => { let a = G.rs = G.rs + 0x6D2B79F5 | 0, t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const strip = p => JSON.parse(JSON.stringify(p, (k, v) => k === "evos" || k === "ref" ? undefined : v));
  function save() { return JSON.stringify(G, (k, v) => ["rng", "me", "fights", "info", "evos", "ref"].includes(k) ? undefined : v); }
  function load(str) { let o; try { o = JSON.parse(str); } catch (_) { return null; } if (!o || o.v !== SAVEV || !o.players || o.multi) return null; G = o; G.rng = grng; G.me = G.players[0]; G.info = roundInfo(G.round); G.phase = "plan"; G.players.forEach(p => { p.evos = []; }); return G; }
  // côté invité en multijoueur : copie locale de la partie, reçue de l'hôte
  function setG(o, cid) { G = o; G.rng = grng; G.rs = (Date.now() ^ (Math.random() * 1e9)) | 0; G.multi = true; G.info = roundInfo(G.round); G.me = G.players.find(p => p.cid === cid) || null; return G; }
  function recount() { LINES.forEach(l => { G.pool[l.k] = POOLN[l.c - 1]; }); G.players.forEach(p => { if (p.dead) return; owned(p).forEach(x => { G.pool[x.l] = Math.max(0, G.pool[x.l] - Math.pow(3, x.rk - 1)); }); }); }
  function applyState(p, st) { ["board", "bench", "items", "gold", "lvl", "xp", "shop", "badges", "free"].forEach(k => { if (st[k] !== undefined) p[k] = st[k]; }); p.choices = []; p.evos = []; }
  const pick = (L, R) => L[Math.floor(R() * L.length)];
  const shuf = (L, R) => { L = L.slice(); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
  const newPlayer = (id, name, bot) => ({ id, name, bot, hp: 100, gold: 0, lvl: 1, xp: 0, board: [], bench: Array(9).fill(null), items: [], shop: [], streak: 0, badges: [], choices: [], dead: false, place: 0, free: 0, last: null });
  function newGame(o) {
    o = o || {}; const seed = o.seed || (Date.now() & 0x7fffffff);
    G = { v: SAVEV, seed, rs: seed, rng: grng, round: -1, players: [], pool: {}, phase: "plan", diff: o.diff || 1, multi: !!o.humans };
    const names = shuf(BOTN, grng), H = o.humans || [{ name: o.name || "Toi" }];
    LINES.forEach(l => { G.pool[l.k] = POOLN[l.c - 1]; });
    H.slice(0, 8).forEach((h, i) => { const p = newPlayer(i, h.name, false); p.cid = h.cid || null; G.players.push(p); });
    for (let i = G.players.length; i < 8; i++) G.players.push(newPlayer(i, names[i - 1], true));
    G.me = G.players.find(p => o.me && p.cid === o.me) || G.players[0]; roundStart(); return G;
  }
  // manches : 3 combats sauvages, puis des étapes de 6 (5 combats entre joueurs, puis un boss)
  const roundInfo = i => { if (i < 3) return { st: 1, k: i + 1, pve: i, n: 3 }; const st = 2 + Math.floor((i - 3) / 6), k = (i - 3) % 6 + 1; return { st, k, n: 6, boss: k === 6 ? Math.min(st - 2, SET.boss.length - 1) : null, over: k === 6 ? Math.max(0, st - 2 - (SET.boss.length - 1)) : 0, safari: k === 4 }; };
  const cap = p => p.lvl + (p.badges.includes("macho") ? 1 : 0);
  const owned = p => p.board.concat(p.bench.filter(Boolean));
  function rollShop(p) {
    p.shop.forEach(k => { if (k != null) G.pool[k]++; }); p.shop = [];
    const od = ODDS[p.lvl - 1];
    for (let i = 0; i < 5; i++) { let r = G.rng() * 100, c = 0; while (c < 4 && r >= od[c]) { r -= od[c]; c++; } let L = []; for (let cc = c; cc >= 0 && !L.length; cc--) LINES.forEach(l => { if (l.c === cc + 1) for (let n = 0; n < G.pool[l.k]; n++) L.push(l.k); }); if (!L.length) { p.shop.push(null); continue; } const k = pick(L, G.rng); G.pool[k]--; p.shop.push(k); }
  }
  function merge(p) {
    let did = null, again = true;
    while (again) { again = false; const L = owned(p), by = {}; L.forEach(x => { if (x.rk < 3) (by[x.l + ":" + x.rk] = by[x.l + ":" + x.rk] || []).push(x); });
      for (const k in by) if (by[k].length >= 3) { const g = by[k].sort((a, b) => (p.board.includes(b) ? 1 : 0) - (p.board.includes(a) ? 1 : 0)).slice(0, 3), keep = g[0]; g.slice(1).forEach(x => { x.it.forEach(id => { if (keep.it.length < 3) keep.it.push(id); else p.items.push(id); }); const bi = p.board.indexOf(x); if (bi >= 0) p.board.splice(bi, 1); else p.bench[p.bench.indexOf(x)] = null; }); const was = formId(LINES[keep.l], keep.rk); keep.rk++; did = { x: keep, from: was, to: formId(LINES[keep.l], keep.rk) }; (p.evos = p.evos || []).push(did); again = true; break; } }
    return did;
  }
  function addUnit(p, l, it) { const i = p.bench.indexOf(null), x = { l, rk: 1, it: it || [], r: 0, c: 0 }; if (i >= 0) p.bench[i] = x; else if (p.board.length < cap(p)) { const f = freeCell(p, !!RANGED[LINES[l].role]); x.r = f[0]; x.c = f[1]; p.board.push(x); } else { p.gold += LINES[l].c; G.pool[l]++; return null; } merge(p); return x; }
  function freeCell(p, back) { const rows = back ? [3, 2, 1, 0] : [0, 1, 2, 3], cols = [3, 2, 4, 1, 5, 0, 6]; for (const r of rows) for (const c of cols) if (!p.board.some(x => x.r === r && x.c === c)) return [r, c]; return [0, 0]; }
  function buy(p, i) {
    const k = p.shop[i]; if (k == null) return false; const l = LINES[k]; if (p.gold < l.c) return false;
    const full = p.bench.indexOf(null) < 0, pair = owned(p).filter(x => x.l === k && x.rk === 1).length + p.shop.filter((s, j) => s === k && j !== i).length * 0 >= 2;
    if (full && !pair && p.board.length >= cap(p)) return false;
    p.gold -= l.c; p.shop[i] = null;
    if (full && !pair) { const f = freeCell(p, !!RANGED[l.role]); p.board.push({ l: k, rk: 1, it: [], r: f[0], c: f[1] }); }
    else if (full) { const x = { l: k, rk: 1, it: [], r: 0, c: 0 }; p.bench.push(x); merge(p); p.bench = p.bench.filter((b, j) => j < 9 || b).slice(0, 9); while (p.bench.length < 9) p.bench.push(null); }
    else { p.bench[p.bench.indexOf(null)] = { l: k, rk: 1, it: [], r: 0, c: 0 }; merge(p); }
    return true;
  }
  const sellVal = x => { const c = LINES[x.l].c, n = Math.pow(3, x.rk - 1); return x.rk === 1 ? c : c * n - 1; };
  function sell(p, x) { p.items.push(...x.it); x.it = []; const bi = p.board.indexOf(x); if (bi >= 0) p.board.splice(bi, 1); else { const i = p.bench.indexOf(x); if (i < 0) return; p.bench[i] = null; } p.gold += sellVal(x); G.pool[x.l] += Math.pow(3, x.rk - 1); }
  function addXp(p, v) { if (p.lvl >= 9) return; p.xp += v; while (p.lvl < 9 && p.xp >= XPN[p.lvl - 1]) { p.xp -= XPN[p.lvl - 1]; p.lvl++; } if (p.lvl >= 9) p.xp = 0; }
  function buyXp(p) { if (p.gold < 4 || p.lvl >= 9) return false; p.gold -= 4; addXp(p, 4); return true; }
  function reroll(p) { if (p.free > 0) p.free--; else { if (p.gold < 2) return false; p.gold -= 2; } rollShop(p); return true; }
  const income = (p, ri) => { const base = ri < 4 ? Math.min(5, 2 + ri) : 5, s = Math.abs(p.streak); return base + Math.min(p.badges.includes("bank") ? 7 : 5, Math.floor(p.gold / 10)) + (s >= 5 ? 3 : s >= 4 ? 2 : s >= 2 ? 1 : 0); };
  // objets
  function equip(p, x, id) {
    const I = ITEM[id]; if (!I || I.anvil) return false;
    if (I.use) { if (x.rk >= 3) return false; const was = formId(LINES[x.l], x.rk); x.rk++; (p.evos = p.evos || []).push({ x, from: was, to: formId(LINES[x.l], x.rk) }); return true; }
    if (I.comp) { const j = x.it.findIndex(o => ITEM[o].comp); if (j >= 0) { x.it[j] = RECIPE[[x.it[j], id].sort().join("+")]; return true; } }
    if (x.it.length >= 3) return false; x.it.push(id); return true;
  }
  function takeItems(p, x) { if (!x.it.length) return false; p.items.push(...x.it); x.it = []; return true; }
  function craft(p, i, j) { const a = p.items[i], b = p.items[j]; if (i === j || !a || !b || !ITEM[a].comp || !ITEM[b].comp) return null; const f = RECIPE[[a, b].sort().join("+")]; p.items = p.items.filter((_, k) => k !== i && k !== j); p.items.push(f); return f; }
  function fillBoard(p) { while (p.board.length < cap(p) && p.bench.some(Boolean)) { let j = p.bench.findIndex(x => x && !p.board.some(b => b.l === x.l)); if (j < 0) j = p.bench.findIndex(Boolean); const x = p.bench[j], f = freeCell(p, !!RANGED[LINES[x.l].role]); p.bench[j] = null; x.r = f[0]; x.c = f[1]; p.board.push(x); } }
  function giveItem(p, x, idx) { const id = p.items[idx]; if (id == null || !equip(p, x, id)) return false; p.items.splice(idx, 1); return true; }
  function openAnvil(p, idx) { const I = ITEM[p.items[idx]]; if (!I || !I.anvil) return false; p.items.splice(idx, 1); p.choices.unshift({ k: "anvil", kind: I.anvil, opts: shuf(I.anvil === "comp" ? COMPK : I.anvil === "art" ? ARTK : FULLK, G.rng).slice(0, I.anvil === "full" ? 4 : 3) }); return true; }
  // carrousel : un Pokémon de plus que de joueurs, chacun tient un objet, le joueur le plus mal en point choisit d'abord
  function mkCar() { const inf = G.info, alive = G.players.filter(p => !p.dead), cs = inf.st <= 2 ? [1, 2, 3] : inf.st === 3 ? [2, 3, 4] : [3, 4, 5], L = shuf(LINES.filter(l => cs.includes(l.c) && G.pool[l.k] > 0), G.rng).slice(0, Math.min(9, alive.length + 1)), key = {}; alive.forEach(p => { key[p.id] = p.hp + G.rng() * .5; });
    return { opts: L.map(l => ({ l: l.k, it: pick(inf.st >= 4 ? FULLK : COMPK, G.rng), by: null })), order: alive.slice().sort((a, b) => key[a.id] - key[b.id]).map(p => p.id), turn: 0, done: !L.length }; }
  function carPick(pid, i) { const C = G.car; if (!C || C.done || C.order[C.turn] !== pid) return false; const o = C.opts[i]; if (!o || o.by != null) return false; const p = G.players.find(q => q.id === pid); o.by = pid; if (G.pool[o.l] > 0) G.pool[o.l]--; if (!addUnit(p, o.l, [o.it])) p.items.push(o.it); C.turn++; if (C.turn >= C.order.length || !C.opts.some(x => x.by == null)) C.done = true; return true; }
  function carBot(pid) { const C = G.car, p = G.players.find(q => q.id === pid), free = C.opts.map((o, i) => [o, i]).filter(([o]) => o.by == null); if (!free.length) { C.done = true; return -1; } const own = free.filter(([o]) => owned(p).some(x => x.l === o.l)), best = (own.length ? own : free).sort((a, b) => LINES[b[0].l].c - LINES[a[0].l].c)[0]; carPick(pid, best[1]); return best[1]; }
  const carTurn = () => G && G.car && !G.car.done ? G.players.find(p => p.id === G.car.order[G.car.turn]) : null;
  function takeBadge(p, id) { if (p.badges.includes(id)) return; p.badges.push(id); if (id === "nugget") p.gold += 12; if (id === "tm") for (let i = 0; i < 2; i++) p.items.push(pick(COMPK, G.rng)); }
  function choose(p, i) {
    const c = p.choices.shift(); if (!c) return; const o = c.opts[Math.max(0, Math.min(c.opts.length - 1, i))];
    if (c.k === "badge") takeBadge(p, o); else if (c.k === "art" || c.k === "anvil") p.items.push(o); else if (c.k === "safari") { if (G.pool[o.l] > 0) G.pool[o.l]--; addUnit(p, o.l, [o.it]) || p.items.push(o.it); }
  }
  function roundStart() {
    G.round++; G.info = roundInfo(G.round); G.phase = "plan"; const inf = G.info;
    if (G.multi) { G.players.forEach(p => { p.shop = []; }); recount(); }
    G.players.forEach(p => {
      if (p.dead) return;
      if (G.round > 0) { p.gold += income(p, G.round); addXp(p, 2 + (p.badges.includes("bell") ? 2 : 0)); owned(p).forEach(x => x.it.forEach(id => { if (id === "egg") addXp(p, 2); if (id === "nugget") p.gold++; })); } else p.gold = 2;
      p.free = p.badges.includes("ball") ? 1 : 0; rollShop(p);
      if (BADGER.includes(G.round)) { const tierOK = Object.keys(BADGE).filter(b => !p.badges.includes(b)); p.choices.push({ k: "badge", opts: shuf(tierOK, G.rng).slice(0, 3) }); }
      if (p.bot) for (let k = p.items.length - 1; k >= 0; k--) if (ITEM[p.items[k]].anvil) { openAnvil(p, k); }
      if (p.bot) { while (p.choices.length) choose(p, Math.floor(G.rng() * 3)); botTurn(p); }
    });
    G.car = inf.safari ? mkCar() : null;
    G.next = []; if (inf.pve == null && inf.boss == null) { const L = shuf(G.players.filter(p => !p.dead), G.rng).map(p => p.id); for (let i = 0; i + 1 < L.length; i += 2) G.next.push([L[i], L[i + 1], 0]); if (L.length % 2) G.next.push([L[L.length - 1], pick(L.slice(0, -1), G.rng), 1]); }
  }
  // ---------- bots ----------
  function arrange(p) {
    const all = owned(p).sort((a, b) => LINES[b.l].c * Math.pow(3, b.rk - 1) * 1.01 - LINES[a.l].c * Math.pow(3, a.rk - 1)), n = cap(p);
    p.board = all.slice(0, n); const rest = all.slice(n); p.bench = Array(9).fill(null); rest.slice(0, 9).forEach((x, i) => { p.bench[i] = x; }); rest.slice(9).forEach(x => { p.gold += sellVal(x); G.pool[x.l] += Math.pow(3, x.rk - 1); p.items.push(...x.it); });
    const fr = p.board.filter(x => !RANGED[LINES[x.l].role]).sort((a, b) => (LINES[a.l].role === "tank" ? 0 : 1) - (LINES[b.l].role === "tank" ? 0 : 1)), bk = p.board.filter(x => !fr.includes(x)), cols = [3, 2, 4, 1, 5, 0, 6];
    fr.forEach((x, i) => { x.r = i < 7 ? 0 : 1; x.c = cols[i % 7]; }); bk.forEach((x, i) => { x.r = i < 7 ? 3 : 2; x.c = cols[i % 7]; });
  }
  function botTurn(p) {
    const d = G.diff, st = G.info.st, want = k => owned(p).some(x => x.l === k), keep = st <= 2 ? 10 : st === 3 ? 20 : 30;
    let guard = 0;
    while (guard++ < 30) {
      let did = false;
      p.shop.forEach((k, i) => { if (k == null) return; const l = LINES[k], T = traitsOf(p.board), syn = MON[l.ids[0]].t.some(t => T[t]) || !!T[l.cl], have = want(k) || (syn && owned(p).length < cap(p) + 2 && p.gold - l.c >= keep * .5), room = owned(p).length < cap(p) + 4; if (p.gold >= l.c && (have || (room && (p.gold - l.c >= keep * (d > 1 ? .5 : 1) || owned(p).length < cap(p))))) { if (buy(p, i)) did = true; } });
      if (p.lvl < 9 && p.gold >= keep + 8 + (d < 1 ? 12 : 0) && (p.lvl < st + 2)) { buyXp(p); did = true; }
      else if (p.gold >= keep + 12 + (d < 1 ? 15 : 0)) { reroll(p); did = true; }
      if (!did) break;
    }
    arrange(p);
    // objets : assemble et équipe ses meilleurs Pokémon
    let g = 0; while (p.items.length && g++ < 20) { const L = p.board.filter(x => x.it.length < 3 || x.it.some(o => ITEM[o].comp)); if (!L.length) break; const id = p.items[0]; if (ITEM[id].use) { const t = p.board.filter(x => x.rk < 3)[0]; if (t) equip(p, t, id); p.items.shift(); continue; } const t = L.find(x => ITEM[id].comp && x.it.some(o => ITEM[o].comp)) || L.find(x => x.it.length < 3); if (!t || !equip(p, t, id)) break; p.items.shift(); }
    p.evos = [];
  }
  // ---------- déroulement d'une manche ----------
  const teamOf = p => mkTeam(p.board.map(x => ({ l: x.l, rk: x.rk, it: x.it.slice(), r: x.r, c: x.c, ref: x })), p.badges, G.info.st);
  function pveTeam(inf) {
    const U = [], put = (id, n, o) => { for (let i = 0; i < n; i++) U.push(Object.assign({ wild: id, r: 0, c: 0 }, o)); };
    if (inf.boss != null) { const B = SET.boss[inf.boss], m = 1 + inf.over * .6; put(B.id, 1, { boss: 1, name: B.name, hp: Math.round(B.hp * m), atk: B.atk * m, rg: B.r, as: .7 }); B.adds.forEach(([id, n]) => put(id, n, { hp: 500 + 250 * inf.st, atk: 40 + 12 * inf.st })); }
    else SET.pve[inf.pve].forEach(([id, n]) => put(id, n, { hp: 260 + 110 * inf.pve, atk: 22 + 9 * inf.pve }));
    const cols = [3, 2, 4, 1, 5, 0, 6]; U.forEach((x, i) => { x.r = x.boss ? 1 : 0; x.c = x.boss ? 3 : cols[(i - (U[0].boss ? 1 : 0) + 1) % 7]; });
    return mkTeam(U, []);
  }
  function prepareFights() {
    const inf = G.info, alive = G.players.filter(p => !p.dead); G.fights = [];
    if (inf.pve != null || inf.boss != null) alive.forEach(p => G.fights.push({ a: p, b: null, A: teamOf(p), B: pveTeam(inf), seed: Math.floor(G.rng() * 1e9) }));
    else { const P_ = id => G.players.find(p => p.id === id); (G.next || []).forEach(([a, b, gh]) => { const pa = P_(a), pb = P_(b); if (!pa || pa.dead || !pb) return; G.fights.push({ a: pa, b: pb, ghost: !!gh || pb.dead, A: teamOf(pa), B: teamOf(pb), seed: Math.floor(G.rng() * 1e9) }); }); }
    if (!G.multi) G.fights.forEach(f => { if (f.b === G.me && !f.ghost) { [f.a, f.b] = [f.b, f.a]; [f.A, f.B] = [f.B, f.A]; } });
    G.phase = "fight"; return G.fights.find(f => f.a === G.me);
  }
  const nextFoe = p => { if (!G || !G.next) return null; for (const [a, b, gh] of G.next) { if (a === p.id) return G.players.find(q => q.id === b); if (b === p.id && !gh) return G.players.find(q => q.id === a); } return null; };
  function loot(p, inf, won) {
    const got = [];
    if (inf.pve != null) { got.push(pick(COMPK, G.rng)); if (inf.pve === 2) got.push(pick(COMPK, G.rng)); p.gold += 1; }
    else if (inf.boss != null) { if (won) { got.push("anvil_art", inf.st >= 4 ? "anvil_full" : "anvil_comp"); p.gold += 3; } else got.push("anvil_comp"); }
    p.items.push(...got); return got;
  }
  function resolveFight(f, S) {
    const inf = G.info, surv = s => S.units.filter(u => u.alive && u.side === s).length, hit = (p, n) => { const d = STDMG[Math.min(inf.st, STDMG.length - 1)] + n; p.hp -= d; p.last = { won: false, dmg: d }; p.streak = p.streak > 0 ? -1 : p.streak - 1; };
    const win = p => { p.last = { won: true }; p.streak = p.streak < 0 ? 1 : p.streak + 1; if (f.b) p.gold += 1; if (p.board.some(x => x.it.includes("coin"))) p.gold += 2; };
    if (S.win === 0) { win(f.a); if (f.b && !f.ghost) hit(f.b, surv(0)); } else if (S.win === 1) { hit(f.a, f.b ? surv(1) : Math.min(3, surv(1))); if (f.b && !f.ghost) win(f.b); } else { hit(f.a, 0); if (f.b && !f.ghost) hit(f.b, 0); }
    if (!f.b) { f.loot = loot(f.a, inf, S.win === 0); f.a.last.loot = f.loot; }
  }
  function roundEnd() {
    const before = G.players.filter(p => !p.dead).length; let out = G.players.filter(p => !p.dead && p.hp <= 0).sort((a, b) => a.hp - b.hp);
    out.forEach((p, i) => { p.dead = true; p.hp = 0; p.place = before - i; owned(p).forEach(x => { G.pool[x.l] += Math.pow(3, x.rk - 1); }); p.board = []; p.bench = Array(9).fill(null); });
    const alive = G.players.filter(p => !p.dead);
    if ((G.multi ? !alive.some(p => !p.bot) : G.me.dead) || alive.length <= 1) { alive.sort((a, b) => b.hp - a.hp).forEach((p, i) => { p.place = i + 1; }); G.phase = "over"; return; }
    G.players.forEach(p => { if (p.bot && !p.dead) while (p.choices.length) choose(p, Math.floor(G.rng() * 3)); });
    roundStart();
  }
  function resolveOthers(mine) { G.fights.forEach(f => { if (f === mine) return; const S = simRun(f.A, f.B, f.seed); f.S = S; resolveFight(f, S); }); }

  W.PokeCore = { FULLK, openAnvil, carPick, carBot, carTurn, CLASSES, CLK, takeItems, craft, fillBoard, nextFoe, SAVEV, ROLE, RANGED, TYPES, TFR, TCOL, effm, EFF, LINES, MON, SET, ITEM, COMPK, ARTK, RECIPE, BADGE, SYN, SYNT, TCNT, formId, monOf, canEvo, statOf, mvDesc, traitsOf, tier, tval, ROWS, COLS, DT, hd, hx, simInit, simRun, step, mkTeam, teamOf, newGame, save, load, setG, strip, recount, applyState, roundInfo, cap, owned, rollShop, merge, buy, sell, sellVal, buyXp, reroll, income, equip, giveItem, choose, prepareFights, resolveFight, resolveOthers, roundEnd, pveTeam, freeCell, XPN, ODDS, get G() { return G; } };
})();
