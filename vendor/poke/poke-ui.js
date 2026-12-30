/* Poké Arena : affichage (plateau animé en canvas, boutique, objets, écrans). Le moteur est dans poke-core.js. */
(function () {
  "use strict";
  const W = window, P = W.PokeCore, { LINES, MON, ITEM, TFR, TCOL, BADGE, SYN, SYNT, ROLE, COMPK, RECIPE } = P;
  const base = (document.currentScript && document.currentScript.src || "").replace(/poke-ui\.js.*$/, "");
  // thème : Pokémon par défaut ; un autre thème fournit son dossier d'images, son titre et ses mots
  const D = W.POKE_DATA, DIR = D.dir || "", TH = D.key || "", TK = TH ? TH + "_" : "", SC = D.sc || 1, TITLE = D.title || "Poké Arena";
  const WORDS = (D.words || []).map(([a, b]) => [new RegExp(a, "g"), b]), capf = t => t.charAt(0).toUpperCase() + t.slice(1);
  const TX = s => { if (!WORDS.length || typeof s !== "string" || !s) return s; for (const [r, b] of WORDS) s = s.replace(r, (m, ...a) => { const off = a[a.length - 2], str = a[a.length - 1], prev = str.slice(0, off).replace(/\s+$/, "").slice(-1); return off === 0 || prev === "" || ".!?".includes(prev) ? capf(b) : b; }); return s; };
  function txNode(n) { const one = c => { if (c.nodeType === 3) { const v = TX(c.nodeValue); if (v !== c.nodeValue) c.nodeValue = v; } else if (c.nodeType === 1 && c.title) { const v = TX(c.title); if (v !== c.title) c.title = v; } }; one(n); if (n.nodeType === 1) { const w = document.createTreeWalker(n, 5); let c; while ((c = w.nextNode())) one(c); } }
  const wrapCtx = g => { if (!WORDS.length || g._tx) return g; g._tx = 1; const f = g.fillText.bind(g), k = g.strokeText.bind(g), m = g.measureText.bind(g); g.fillText = (t, ...a) => f(TX(String(t)), ...a); g.strokeText = (t, ...a) => k(TX(String(t)), ...a); g.measureText = t => m(TX(String(t))); return g; };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
  const $ = s => root.querySelector(s);
  let API = null, root = null, cv = null, cx = null, G = null, raf = 0;
  const NET = { ch: null, code: "", cid: Math.random().toString(36).slice(2, 10), host: false, members: {}, got: {}, tm: 0, on: false, started: false, lockR: -1 };
  const UI = { scout: null, locked: false, flip: false, mySide: 0, deadline: 0, sel: null, selItem: null, drag: null, sim: null, mine: null, speed: 1, fx: [], txt: [], fade: {}, evo: [], L: null, bgc: null, t0: 0, acc: 0, last: 0, hover: null, busy: false, diff: 1 };
  const COSTC = { 1: "#9aa4b5", 2: "#35c46f", 3: "#3b8cf6", 4: "#b65cf2", 5: "#f5b301", 7: "#ff5a5a" }, SHOWN = P.SHOP, lnote = l => LINES[P.pk(l.k)].note || "";

  // ---------- images ----------
  const IMG = {};
  const img = src => { let i = IMG[src]; if (!i) { i = IMG[src] = new Image(); i.onload = () => { i.ok = true; }; i.src = base + DIR + src; } return i; };
  const sprite = id => img("sp/" + id + ".png");
  const itSrc = id => base + DIR + "it/" + (id === "magnet" ? "magnet" : ITEM[id].img) + ".png";
  const portrait = (id, sz) => `<i class="pk-por" style="--p:${MON[id].p};--s:${sz}px"></i>`;
  const chips = ts => ts.map(t => `<b class="pk-ty" style="background:${TCOL[t]}">${TFR[t]}</b>`).join("");
  const roleChip = r => ROLE[r] ? `<b class="pk-role r-${r}" title="${esc(ROLE[r].d)}">${ROLE[r].n}</b>` : "";
  // place conseillée : les rôles à distance derrière, les autres devant
  const isBack = l => !!P.RANGED[l.role];
  const posTag = l => `<span class="pk-posb ${isBack(l) ? "b" : "f"}">${isBack(l) ? "Derrière" : "Devant"}</span>`;
  const posTxt = l => isBack(l) ? "Place : <b>derrière</b>, il attaque à distance." : l.role === "assassin" ? "Place : <b>devant</b>, il bondit sur la ligne arrière adverse au début du combat." : l.role === "tank" ? "Place : <b>devant</b>, en première ligne pour encaisser." : "Place : <b>devant</b>, il se bat au contact.";
  const synChips = l => (l.syn || []).map(k => `<b class="pk-ty pk-sy2" style="background:${TCOL[k]}">${TFR[k]}</b>`).join("");
  const tyMini = ts => ts.map(t => `<b class="pk-tym" style="--c:${TCOL[t]}" title="Type ${TFR[t]} : ne sert qu'aux forces et faiblesses">${TFR[t]}</b>`).join("");
  const clChip = k => k ? `<b class="pk-ty pk-cl" style="background:${TCOL[k]}">${TFR[k]}</b>` : "";
  // ---------- sons (synthétisés, aucun fichier) ----------
  const SF = { ctx: null, vol: 1, last: {} }; try { if (localStorage.getItem("pk_mute") === "1") SF.vol = 0; } catch (_) {}
  function tone(f, d, type, v, f2, at) { try { const c = SF.ctx || (SF.ctx = new (W.AudioContext || W.webkitAudioContext)()); if (c.state === "suspended") c.resume(); const t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((v || .2) * SF.vol * .5, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + .02); } catch (_) {} }
  function noise(d, v, hp) { try { const c = SF.ctx || (SF.ctx = new (W.AudioContext || W.webkitAudioContext)()), n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n); const s2 = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp || 1200; s2.buffer = b; g.gain.value = (v || .15) * SF.vol * .5; s2.connect(f); f.connect(g); g.connect(c.destination); s2.start(); } catch (_) {} }
  function sfx(k) {
    if (SF.vol <= 0) return; const now = Date.now(), gap = { hit: 70, crit: 100, die: 90, cast: 130, heal: 160 }[k] || 0; if (gap && now - (SF.last[k] || 0) < gap) return; SF.last[k] = now;
    if (k === "buy") { tone(880, .09, "triangle", .22); tone(1320, .14, "triangle", .2, 0, .07); }
    else if (k === "sell") { tone(700, .08, "triangle", .2); tone(470, .14, "triangle", .18, 0, .07); }
    else if (k === "roll") { noise(.14, .14, 2600); tone(520, .07, "square", .05, 780); }
    else if (k === "xp") { tone(523, .09, "sine", .2); tone(659, .09, "sine", .2, 0, .08); tone(784, .16, "sine", .2, 0, .16); }
    else if (k === "lvl") [523, 659, 784, 1047].forEach((f, i) => tone(f, .2, "triangle", .2, 0, i * .09));
    else if (k === "star") { [659, 880, 1109, 1319, 1760].forEach((f, i) => tone(f, .22, "triangle", .2, 0, i * .07)); noise(.3, .05, 5000); }
    else if (k === "place") tone(300, .07, "sine", .2, 180);
    else if (k === "err") { tone(180, .12, "square", .1); tone(140, .16, "square", .1, 0, .1); }
    else if (k === "hit") { noise(.05, .1, 900); tone(190, .05, "square", .05, 90); }
    else if (k === "crit") { noise(.09, .16, 700); tone(520, .1, "sawtooth", .08, 130); }
    else if (k === "cast") { tone(420, .22, "sine", .13, 1250); tone(840, .18, "triangle", .06, 1900, .04); }
    else if (k === "die") tone(330, .26, "triangle", .13, 70);
    else if (k === "heal") tone(660, .14, "sine", .09, 990);
    else if (k === "go") { tone(392, .12, "square", .09); tone(523, .12, "square", .09, 0, .12); tone(784, .22, "square", .09, 0, .24); }
    else if (k === "win") [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .24, "triangle", .2, 0, i * .1));
    else if (k === "lose") [392, 330, 262, 196].forEach((f, i) => tone(f, .3, "triangle", .18, 0, i * .14));
  }
  const stars = n => "★".repeat(n);
  const itemImg = (id, cls) => `<img class="pk-ii ${cls || ""}" src="${itSrc(id)}" alt="${esc(ITEM[id].n)}" draggable="false">`;

  // ---------- géométrie ----------
  function layout() {
    const box = cv.parentNode.getBoundingClientRect(), dpr = Math.min(2, W.devicePixelRatio || 1), w = Math.max(200, box.width), h = Math.max(200, box.height);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + "px"; cv.style.height = h + "px";
    const hw = Math.min(w / 7.9, h / 8.15), bw = hw * 7.5, ox = (w - bw) / 2, oy = hw * .85 + Math.max(0, (h - hw * 8.15) / 2);
    UI.L = { w, h, dpr, hw, ox, oy, bw, z: Math.max(1.5, Math.round(hw / 34 * 2) / 2), by: oy + hw * 6.52, bs: bw / 9 };
    UI.bgc = null;
  }
  const hpos = (R, C) => { const L = UI.L; return [L.ox + (C + .5 + .5 * (R & 1)) * L.hw, L.oy + (R * .71 + .5) * L.hw]; };
  const fp = (R, C) => UI.flip ? hpos(7 - R, 6 - C) : hpos(R, C);
  const who = () => (UI.scout != null && G.players.find(p => p.id === UI.scout && !p.dead)) || G.me;
  const bpos = i => { const L = UI.L; return [L.ox + (i + .5) * L.bs, L.by]; };
  function hexPath(c, x, y, s) { c.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (30 + 60 * k), px = x + s * Math.cos(a), py = y + s * Math.sin(a) * .82; k ? c.lineTo(px, py) : c.moveTo(px, py); } c.closePath(); }
  function cellAt(mx, my) {
    const L = UI.L; let best = null, bd = L.hw * .55;
    for (let R = 0; R < 8; R++) for (let C = 0; C < 7; C++) { const [x, y] = hpos(R, C), d = Math.hypot(mx - x, (my - y) / .82); if (d < bd) { bd = d; best = { R, C }; } }
    if (best) return best;
    if (Math.abs(my - L.by) < L.hw * .55) { const i = Math.floor((mx - L.ox) / L.bs); if (i >= 0 && i < 9) return { bench: i }; }
    return null;
  }

  // ---------- décor ----------
  function drawBg() {
    const L = UI.L, c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height; const g = c.getContext("2d"); g.scale(L.dpr, L.dpr);
    const s = L.hw / Math.sqrt(3), top = L.oy - L.hw * .18, bot = L.oy + L.hw * 5.95, x0 = L.ox - L.hw * .2, x1 = L.ox + L.bw + L.hw * .2;
    // terrain
    const gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, "#2f7d4c"); gr.addColorStop(.5, "#3f9a58"); gr.addColorStop(1, "#4fb064");
    g.save(); g.beginPath(); g.roundRect(x0, top, x1 - x0, bot - top, L.hw * .35); g.clip(); g.fillStyle = gr; g.fillRect(x0, top, x1 - x0, bot - top);
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.035)"; g.fillRect(x0 + (x1 - x0) / 12 * i, top, (x1 - x0) / 12, bot - top); }
    g.fillStyle = "rgba(10,30,60,.16)"; g.fillRect(x0, top, x1 - x0, (bot - top) / 2);
    for (let R = 0; R < 8; R++) for (let C = 0; C < 7; C++) { const [x, y] = hpos(R, C); hexPath(g, x, y, s * .96); g.fillStyle = (R + C) % 2 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.05)"; g.fill(); g.strokeStyle = R < 4 ? "rgba(255,255,255,.13)" : "rgba(255,255,255,.2)"; g.lineWidth = 1.2; g.stroke(); }
    // ligne médiane et cercle central, tracés à la craie
    const my = (hpos(3, 0)[1] + hpos(4, 0)[1]) / 2, mx = L.ox + L.bw / 2; g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x0 + 8, my); g.lineTo(x1 - 8, my); g.stroke();
    g.beginPath(); g.ellipse(mx, my, L.hw * .9, L.hw * .9 * .82, 0, 0, 7); g.stroke();
    g.restore(); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 3; g.beginPath(); g.roundRect(x0, top, x1 - x0, bot - top, L.hw * .35); g.stroke();
    // banc
    for (let i = 0; i < 9; i++) { const [x, y] = bpos(i); g.fillStyle = "rgba(255,255,255,.06)"; g.strokeStyle = "rgba(255,255,255,.16)"; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y + L.hw * .12, L.bs * .42, L.bs * .2, 0, 0, 7); g.fill(); g.stroke(); }
    UI.bgc = c;
  }

  // ---------- dessin des Pokémon ----------
  function frameOf(m, o) { const d = m[3], tot = m._tot || (m._tot = d.reduce((a, b) => a + b, 0)); let tk = o.loop != null ? (o.loop * 60) % tot : Math.min(.999, Math.max(0, o.p || 0)) * tot, f = 0; while (f < d.length - 1 && tk >= d[f]) { tk -= d[f]; f++; } return f; }
  // dessine une image d'animation, (x, y) étant le point au sol ; rend false tant que la planche n'est pas chargée
  function blit(g, id, anim, f, dir, x, y, zz) {
    const M = MON[id], im = sprite(id), m = M.a[anim] || M.a.Idle; if (!im.ok) return false; const fw = m[1], fh = m[2];
    if (M.d2) { const row = dir >= 3 && dir <= 5 ? 1 : 0, ax = M.c[0], ay = M.c[1]; zz *= SC;
      if (dir >= 5) { g.save(); g.translate(Math.round(x + ax * zz), Math.round(y - ay * zz)); g.scale(-1, 1); g.drawImage(im, f * fw, m[0] + row * fh, fw, fh, 0, 0, fw * zz, fh * zz); g.restore(); }
      else g.drawImage(im, f * fw, m[0] + row * fh, fw, fh, Math.round(x - ax * zz), Math.round(y - ay * zz), fw * zz, fh * zz); }
    else g.drawImage(im, f * fw, m[0] + dir * fh, fw, fh, Math.round(x - fw * zz / 2), Math.round(y - fh * zz / 2 - 5 * zz), fw * zz, fh * zz);
    return true;
  }
  function drawMon(id, anim, dir, x, y, z, o) {
    o = o || {}; const M = MON[id], a = M.a, m = a[anim] || a.Idle;
    if (o.shadow !== false) { cx.fillStyle = "rgba(0,0,0,.28)"; cx.beginPath(); cx.ellipse(x, y + 2 * z, 9 * z * (o.big || 1), 3.6 * z * (o.big || 1), 0, 0, 7); cx.fill(); }
    const f = frameOf(m, o), zz = z * (o.big || 1); let yy = y - (o.lift || 0);
    if (M.d2 && D.bob && o.loop != null) yy -= (Math.sin(o.loop * (anim === "Walk" ? 10 : 2.6)) * .5 + .5) * (anim === "Walk" ? 1.8 : .9) * zz * SC;
    if (o.alpha != null) cx.globalAlpha = o.alpha;
    if (blit(cx, id, anim, f, dir, x, yy, zz) && o.flash) { cx.globalCompositeOperation = "lighter"; cx.globalAlpha = o.flash * (o.alpha == null ? 1 : o.alpha); blit(cx, id, anim, f, dir, x, yy, zz); cx.globalCompositeOperation = "source-over"; }
    cx.globalAlpha = 1;
  }
  const dirOf = (dx, dy) => (((2 - Math.round(Math.atan2(dy, dx) / (Math.PI / 4))) % 8) + 8) % 8;
  function bar(x, y, w, h, v, col, sh) { cx.fillStyle = "rgba(8,12,20,.8)"; cx.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); cx.fillStyle = col; cx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, v)), h); if (sh > 0) { cx.fillStyle = "rgba(255,255,255,.9)"; cx.fillRect(x - w / 2 + w * Math.max(0, Math.min(1, v)) - w * Math.min(sh, v), y, w * Math.min(sh, v), h); } }
  function label(s, x, y, col, size, bold) { cx.font = `${bold ? 800 : 700} ${size}px system-ui,sans-serif`; cx.textAlign = "center"; cx.lineWidth = Math.max(2.5, size / 4.5); cx.strokeStyle = "rgba(8,12,20,.85)"; cx.strokeText(s, x, y); cx.fillStyle = col; cx.fillText(s, x, y); }
  function starsAt(n, x, y, sz) { label(stars(n), x, y, n >= 3 ? "#ffd84a" : n === 2 ? "#dfe6f2" : "#c58a55", sz, true); }

  function drawPlan(now) {
    const L = UI.L, me = who(), sc = me !== G.me, t = now / 1000, dragX = UI.drag && UI.drag.on ? UI.drag.x : null, list = [];
    // aperçu des adversaires sauvages ou du boss
    if (!sc && G.phase === "plan" && (G.info.pve != null || G.info.boss != null)) { UI.pve = UI.pve && UI.pve.r === G.round ? UI.pve : { r: G.round, T: P.pveTeam(G.info) }; UI.pve.T.units.forEach(x => { const [px, py] = hpos(3 - x.r, 6 - x.c); list.push({ y: py, f: () => { drawMon(x.wild, "Idle", 0, px, py, L.z, { loop: t, big: x.boss ? 1.5 : 1 }); label(x.name || MON[x.wild].n, px, py - L.hw * (x.boss ? .95 : .62), x.boss ? "#ffb4a8" : "#e8eef8", Math.max(10, L.hw * .15), true); } }); }); }
    if (UI.drag && UI.drag.on) { cx.save(); const bk = isBack(LINES[UI.drag.x.l]); for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) { const [x, y] = hpos(4 + r, c), good = bk ? r >= 2 : r <= 1; hexPath(cx, x, y, L.hw / Math.sqrt(3) * .96); cx.fillStyle = good ? (bk ? "rgba(120,190,255,.30)" : "rgba(255,190,90,.30)") : "rgba(255,255,255,.05)"; cx.fill(); } const [lx, ly] = hpos(bk ? 7 : 4, 3); label(bk ? "Derrière : sa place" : "Devant : sa place", lx, ly + (bk ? L.hw * .62 : -L.hw * .5), bk ? "#bfe0ff" : "#ffd9a0", Math.max(11, L.hw * .16), true); const c = cellAt(UI.drag.mx, UI.drag.my); if (c && (c.bench != null || c.R >= 4)) { const [x, y] = c.bench != null ? bpos(c.bench) : hpos(c.R, c.C); cx.strokeStyle = "#fff"; cx.lineWidth = 3; if (c.bench != null) { cx.beginPath(); cx.ellipse(x, y + L.hw * .12, L.bs * .42, L.bs * .2, 0, 0, 7); cx.stroke(); } else { hexPath(cx, x, y, L.hw / Math.sqrt(3) * .96); cx.stroke(); } } cx.restore(); }
    const one = (x, px, py, onBoard) => { if (dragX === x) return; list.push({ y: py, f: () => unitPlan(x, px, py, t, onBoard) }); };
    me.board.forEach(x => { const [px, py] = hpos(4 + x.r, x.c); one(x, px, py, true); });
    me.bench.forEach((x, i) => { if (x) { const [px, py] = bpos(i); one(x, px, py, false); } });
    list.sort((a, b) => a.y - b.y).forEach(o => o.f());
    if (UI.drag && UI.drag.on) unitPlan(UI.drag.x, UI.drag.mx, UI.drag.my + L.hw * .2, t, false, true);
    // effets d'évolution
    UI.evo = UI.evo.filter(e => now - e.t0 < 1100); UI.evo.forEach(e => { const pos = posOfOwned(e.x); if (!pos) return; const p = (now - e.t0) / 1100; cx.save(); cx.globalCompositeOperation = "lighter"; const r = L.hw * (.3 + p * .9); const g = cx.createRadialGradient(pos[0], pos[1] - L.hw * .25, 0, pos[0], pos[1] - L.hw * .25, r); g.addColorStop(0, `rgba(255,255,255,${.9 * (1 - p)})`); g.addColorStop(1, "rgba(120,200,255,0)"); cx.fillStyle = g; cx.beginPath(); cx.arc(pos[0], pos[1] - L.hw * .25, r, 0, 7); cx.fill(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + p * 2, rr = L.hw * (.2 + p * .8); cx.fillStyle = `rgba(255,245,180,${1 - p})`; cx.fillRect(pos[0] + Math.cos(a) * rr - 2, pos[1] - L.hw * .25 + Math.sin(a) * rr * .7 - 2, 4, 4); } cx.restore(); });
  }
  function posOfOwned(x) { const me = G.me; if (me.board.includes(x)) return hpos(4 + x.r, x.c); const i = me.bench.indexOf(x); return i >= 0 ? bpos(i) : null; }
  function unitPlan(x, px, py, t, onBoard, lifted) {
    const L = UI.L, id = P.formId(LINES[x.l], x.rk), ev = UI.evo.find(e => e.x === x), fl = ev ? Math.max(0, 1 - (performance.now() - ev.t0) / 500) : 0;
    if (UI.sel === x) { cx.strokeStyle = "#ffe066"; cx.lineWidth = 2.5; cx.beginPath(); cx.ellipse(px, py + 2 * L.z, 13 * L.z, 5.5 * L.z, 0, 0, 7); cx.stroke(); }
    drawMon(id, lifted ? "Walk" : "Idle", 0, px, py, L.z, { loop: t + (x.l * .37), flash: fl, lift: lifted ? L.hw * .12 : 0 });
    const top = py - L.hw * .6; starsAt(x.rk, px, top, Math.max(10, L.hw * .17)); if (x.champ) label("♛", px, top - L.hw * .17, "#ffd84a", Math.max(12, L.hw * .2), true);
    if (x.it.length) { const s = Math.max(14, L.hw * .22), w = x.it.length * s; x.it.forEach((it, i) => { const im = img("it/" + ITEM[it].img + ".png"); if (im.ok) cx.drawImage(im, px - w / 2 + i * s, py + L.hw * .12, s, s); }); }
  }

  function drawFight(now) {
    const L = UI.L, S = UI.sim, t = S.t, pos = {}, list = [];
    S.units.forEach(u => { const [ax, ay] = fp(u.pR, u.pC), [bx, by] = fp(u.R, u.C), p = u.mvp < 1 ? u.mvp : 1, e = p * p * (3 - 2 * p); pos[u.id] = [ax + (bx - ax) * e, ay + (by - ay) * e, u.jump && p < 1 ? Math.sin(p * Math.PI) * L.hw * .7 : 0]; });
    UI.pos = pos;
    // événements du moteur
    for (const e of S.ev) {
      const q = pos[e.u || e.b || e.a]; if (!q) continue;
      if (e.k === "dmg") { if (e.dot && e.v < 6) continue; UI.txt.push({ x: q[0] + (Math.random() - .5) * L.hw * .4, y: q[1] - L.hw * .55, s: Math.round(e.v) + (e.m > 1 ? " !" : ""), col: e.dot ? "#d6a2ff" : e.crit ? "#ffd84a" : e.m > 1 ? "#ffa25c" : e.m < 1 ? "#aab4c4" : "#fff", sz: (e.crit ? 1.35 : e.dot ? .8 : 1) * Math.max(11, L.hw * .19), t0: t }); if (!e.dot) { UI.hit[e.u] = t; sfx(e.crit ? "crit" : "hit"); } }
      else if (e.k === "heal") { if (e.v >= 12) UI.txt.push({ x: q[0], y: q[1] - L.hw * .7, s: "+" + Math.round(e.v), col: "#7dffa0", sz: Math.max(11, L.hw * .17), t0: t }); }
      else if (e.k === "txt") UI.txt.push({ x: q[0], y: q[1] - L.hw * .8, s: e.s, col: "#cfe4ff", sz: Math.max(11, L.hw * .17), t0: t, slow: 1 });
      else if (e.k === "status") UI.txt.push({ x: q[0], y: q[1] - L.hw * .8, s: ({ dodo: "Endormi", gel: "Gelé", para: "Paralysé", peur: "Apeuré" })[e.s] || "Étourdi", col: "#9fd8ff", sz: Math.max(11, L.hw * .17), t0: t, slow: 1 });
      else if (e.k === "cast") sfx("cast"), UI.txt.push({ x: q[0], y: q[1] - L.hw * .95, s: e.n, col: "#fff", sz: Math.max(12, L.hw * .2), t0: t, slow: 1, tag: TCOL[(S.units.find(u => u.id === e.u) || {}).atype] });
      else if (e.k === "faint") { UI.fade[e.u] = t; sfx("die"); }
      else if (e.k === "proj") UI.fx.push({ k: "proj", a: pos[e.a].slice(), b: e.b, t0: e.t0, t1: e.t1, col: TCOL[e.type] });
      else if (e.k === "fx") UI.fx.push(Object.assign({ t0: t, col: TCOL[e.type] || "#fff", pa: pos[e.a] && pos[e.a].slice(), pb: pos[e.b] && pos[e.b].slice() }, e));
    }
    S.ev.length = 0;
    // effets au sol (sous les Pokémon)
    UI.fx = UI.fx.filter(f => { if (f.k === "proj") return t < f.t1 + .05; const d = f.f === "beam" ? .45 : f.f === "chain" ? .35 : .5; if (t - f.t0 > d) return false; const p = (t - f.t0) / d; if (f.f === "ring") { const c = f.self ? f.pa : f.pb; if (!c) return false; cx.save(); cx.globalAlpha = (1 - p) * .9; cx.strokeStyle = f.col; cx.lineWidth = 5 * (1 - p) + 1.5; cx.beginPath(); cx.ellipse(c[0], c[1], L.hw * f.r * (.25 + .75 * p), L.hw * f.r * (.25 + .75 * p) * .82, 0, 0, 7); cx.stroke(); cx.globalAlpha = (1 - p) * .25; cx.fillStyle = f.col; cx.fill(); cx.restore(); } return true; });
    G.me.bench.forEach((x, i) => { if (x) { const [px, py] = bpos(i); list.push({ y: py + 999, f: () => unitPlan(x, px, py, now / 1000, false) }); } });
    S.units.forEach(u => { const q = pos[u.id], fd = UI.fade[u.id]; if (!u.alive && (fd == null || t - fd > .6)) return; list.push({ y: q[1], f: () => unitFight(u, q, t, now) }); });
    list.sort((a, b) => a.y - b.y).forEach(o => o.f());
    // effets au-dessus
    cx.save(); cx.globalCompositeOperation = "lighter";
    UI.fx.forEach(f => {
      if (f.k === "proj") { if (t < f.t0) return; const b = pos[f.b]; if (!b) return; const p = Math.min(1, (t - f.t0) / Math.max(.01, f.t1 - f.t0)), x = f.a[0] + (b[0] - f.a[0]) * p, y = f.a[1] - L.hw * .3 + (b[1] - f.a[1]) * p - Math.sin(p * Math.PI) * L.hw * .25, g = cx.createRadialGradient(x, y, 0, x, y, L.hw * .2); g.addColorStop(0, "#fff"); g.addColorStop(.35, f.col); g.addColorStop(1, "rgba(0,0,0,0)"); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, L.hw * .2, 0, 7); cx.fill(); return; }
      const p = (t - f.t0) / .5;
      if (f.f === "hit" && f.pb) { const r = L.hw * (.15 + p * .45); cx.globalAlpha = Math.max(0, 1 - p * 1.6); cx.strokeStyle = f.col; cx.lineWidth = 4; for (let i = 0; i < 6; i++) { const a = i * 1.047 + .4; cx.beginPath(); cx.moveTo(f.pb[0] + Math.cos(a) * r * .4, f.pb[1] - L.hw * .3 + Math.sin(a) * r * .4); cx.lineTo(f.pb[0] + Math.cos(a) * r, f.pb[1] - L.hw * .3 + Math.sin(a) * r); cx.stroke(); } }
      else if (f.f === "beam" && f.pa) { const pp = (t - f.t0) / .45, sg = UI.flip ? -1 : 1; cx.globalAlpha = Math.max(0, 1 - pp); const len = L.hw * 7.5, ex = f.pa[0] + sg * f.dx * len, ey = f.pa[1] - L.hw * .3 + sg * f.dy * len * .82; cx.strokeStyle = f.col; cx.lineWidth = L.hw * .34 * (1 - pp * .5); cx.lineCap = "round"; cx.beginPath(); cx.moveTo(f.pa[0], f.pa[1] - L.hw * .3); cx.lineTo(ex, ey); cx.stroke(); cx.strokeStyle = "#fff"; cx.lineWidth = L.hw * .1; cx.stroke(); }
      else if (f.f === "chain" && f.ids) { const pp = (t - f.t0) / .35; cx.globalAlpha = Math.max(0, 1 - pp); cx.strokeStyle = f.col; cx.lineWidth = 3.5; cx.beginPath(); let prev = f.pa; (f.ids || []).forEach(id => { const q = pos[id]; if (!q || !prev) return; const n = 4; cx.moveTo(prev[0], prev[1] - L.hw * .3); for (let i = 1; i <= n; i++) { const jx = i < n ? (Math.random() - .5) * L.hw * .25 : 0; cx.lineTo(prev[0] + (q[0] - prev[0]) * i / n + jx, prev[1] - L.hw * .3 + (q[1] - prev[1]) * i / n + jx); } prev = q; }); cx.stroke(); cx.strokeStyle = "#fff"; cx.lineWidth = 1.2; cx.stroke(); }
      else if (f.f === "heal" && f.pa) { const q = pos[f.a] || f.pa; cx.globalAlpha = Math.max(0, 1 - p); cx.fillStyle = "#7dffa0"; for (let i = 0; i < 6; i++) { const x = q[0] + Math.sin(i * 2.1) * L.hw * .28, y = q[1] - L.hw * (.1 + p * .7) - i * 3; cx.fillRect(x - 1.5, y - 5, 3, 10); cx.fillRect(x - 5, y - 1.5, 10, 3); } }
      else if (f.f === "shield" && f.pa) { const q = pos[f.a] || f.pa; cx.globalAlpha = Math.max(0, .9 - p); cx.strokeStyle = "#bfe3ff"; cx.lineWidth = 3; cx.beginPath(); cx.ellipse(q[0], q[1] - L.hw * .28, L.hw * (.3 + p * .15), L.hw * (.38 + p * .15), 0, 0, 7); cx.stroke(); }
    });
    cx.restore();
    // textes flottants
    UI.txt = UI.txt.filter(o => t - o.t0 < (o.slow ? 1.1 : .75)); UI.txt.forEach(o => { const p = (t - o.t0) / (o.slow ? 1.1 : .75); cx.globalAlpha = p < .7 ? 1 : 1 - (p - .7) / .3; if (o.tag) { cx.font = `800 ${o.sz}px system-ui,sans-serif`; const w = cx.measureText(o.s).width + 14; cx.fillStyle = o.tag; cx.beginPath(); cx.roundRect(o.x - w / 2, o.y - p * L.hw * .25 - o.sz, w, o.sz * 1.45, 6); cx.fill(); } label(o.s, o.x, o.y - p * L.hw * (o.slow ? .25 : .5), o.col, o.sz, true); cx.globalAlpha = 1; });
  }
  function unitFight(u, q, t, now) {
    const L = UI.L, x = q[0], y = q[1], fd = UI.fade[u.id], ranged = u.r > 1, big = u.boss ? 1.5 : 1;
    let anim = "Idle", o = { loop: t + u.id * .31, big, lift: q[2] };
    let dir = u.dir;
    if (u.face) { const [fx, fy] = fp(u.face[0], u.face[1]), [ux, uy] = fp(u.R, u.C); if (fx !== ux || fy !== uy) dir = u.dir = dirOf(fx - ux, fy - uy); }
    if (u.mvp < 1) { anim = "Walk"; const [ax, ay] = fp(u.pR, u.pC), [bx, by] = fp(u.R, u.C); dir = u.dir = dirOf(bx - ax, by - ay); }
    else if (u.act === "atk" || u.act === "cast") { anim = ranged || u.act === "cast" && ranged ? "Shoot" : "Attack"; o = { p: (t - u.actT) / u.actD, big, lift: q[2] }; }
    else if (u.stun > t) { anim = "Hurt"; o = { p: .6, big }; }
    else if (UI.hit[u.id] != null && t - UI.hit[u.id] < .18) { anim = "Hurt"; o = { p: (t - UI.hit[u.id]) / .18, big }; }
    // thèmes aux attaques peu animées : l'attaquant au contact s'élance vers sa cible
    let lx = 0, ly = 0; if (D.lunge && u.alive && u.act === "atk" && !ranged && u.face) { const [fx, fy] = fp(u.face[0], u.face[1]), p = Math.max(0, Math.min(1, (t - u.actT) / u.actD)), k = Math.sin(p * Math.PI) * .3; lx = (fx - x) * k; ly = (fy - y) * k; }
    if (UI.hit[u.id] != null && t - UI.hit[u.id] < .12) o.flash = .7;
    if (!u.alive) { o.alpha = Math.max(0, 1 - (t - fd) / .6); anim = "Hurt"; o.p = .9; o.shadow = false; }
    else if (u.untarg > t) o.alpha = .45;
    if (u.act === "cast" && u.alive) { cx.save(); cx.globalCompositeOperation = "lighter"; const p = Math.min(1, (t - u.actT) / u.actD), g = cx.createRadialGradient(x, y - L.hw * .25, 0, x, y - L.hw * .25, L.hw * .6); g.addColorStop(0, TCOL[u.atype] || "#fff"); g.addColorStop(1, "rgba(0,0,0,0)"); cx.globalAlpha = .75 * (1 - p); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y - L.hw * .25, L.hw * .6, 0, 7); cx.fill(); cx.restore(); }
    if (UI.selU === u.id) { cx.strokeStyle = "#ffe066"; cx.lineWidth = 2.5; cx.beginPath(); cx.ellipse(x, y + 2 * L.z, 13 * L.z * big, 5.5 * L.z * big, 0, 0, 7); cx.stroke(); }
    drawMon(u.mid, anim, dir, x + lx, y + ly, L.z, o);
    if (!u.alive) return;
    const w = L.hw * .62 * (u.boss ? 1.5 : 1), top = y - L.hw * (u.boss ? .98 : .66) - q[2], tot = u.hpm + u.sh;
    bar(x, top, w, Math.max(4, L.hw * .07), u.hp / tot + u.sh / tot, u.side !== UI.mySide ? "#ff6b6b" : "#4ade80", u.sh / tot);
    if (u.mmax) bar(x, top + Math.max(4, L.hw * .07) + 2, w, Math.max(2.5, L.hw * .035), u.mana / u.mmax, "#5bb8ff", 0);
    if (!u.wild) starsAt(u.rk, x - w / 2 - L.hw * .02, top + L.hw * .08, Math.max(9, L.hw * .14)); if (u.champ) label("♛", x, top - 4, "#ffd84a", Math.max(11, L.hw * .18), true);
    let sx = x + w / 2 + 5; if (u.burn > t) { cx.fillStyle = "#ff8a3c"; cx.beginPath(); cx.arc(sx, top + 3, 3.5, 0, 7); cx.fill(); sx += 9; } if (u.psn > t) { cx.fillStyle = "#b46cf0"; cx.beginPath(); cx.arc(sx, top + 3, 3.5, 0, 7); cx.fill(); }
    if (u.stun > t) label(({ dodo: "Zz", gel: "❄", para: "⚡" })[u.stk] || "✶", x, top - 5, "#bfe3ff", Math.max(11, L.hw * .18), true);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame); if (!cv || !UI.L || !G) return;
    const L = UI.L; if (!UI.bgc) drawBg(); for (let el = cv.parentNode; el && el !== document.body; el = el.parentNode) if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0; }
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(UI.bgc, 0, 0); cx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); cx.imageSmoothingEnabled = false;
    const dt = Math.min(.1, (now - (UI.last || now)) / 1000); UI.last = now; const sc = who() !== G.me;
    if (G.multi && G.phase === "plan" && !UI.sim) { const left = Math.max(0, Math.ceil((UI.deadline - Date.now()) / 1000)), el = $("#pk-timer"); if (el && el.textContent !== String(left)) { el.textContent = left; el.classList.toggle("low", left <= 5); } if (left <= 0 && !UI.locked) netReady(); }
    if (G.phase === "post" && UI.postAt) { const left = Math.ceil((UI.postAt - Date.now()) / 1000), go = $("#pk-go"), tx = "Manche suivante (" + Math.max(0, left) + ")"; if (go && go.textContent !== tx) go.textContent = tx; if (left <= 0 && !$(".pk-modal") && !UI.drag && !UI.idrag) nextRound(); }
    if (!sc && !$(".pk-cine")) drawAv(now, dt);
    if (UI.car) return drawCar(now);
    if (UI.sim) {
      const S = UI.sim; if (!S.over) { UI.acc += dt * UI.speed; let n = 0; while (UI.acc >= P.DT && !S.over && n++ < 12) { P.step(S); UI.acc -= P.DT; } if (S.over) { UI.overAt = now; } if (now - (UI.dmgT || 0) > 450) { UI.dmgT = now; drawDmg(); } }
      else if (UI.overAt && now - UI.overAt > 1100) { UI.overAt = 0; if (G.multi) banner("Combat terminé · en attente des autres dresseurs…", "", 6000); else endFight(); }
      if (UI.sim && !sc) drawFight(now); else if (UI.sim) { UI.sim.ev.length = 0; drawPlan(now); }
    } else if (G.phase !== "over" || sc) drawPlan(now);
  }

  // ---------- interface ----------
  function open(api) {
    close(); API = api || {};
    root = document.createElement("div"); root.className = "pk" + (TH ? " pk-th-" + TH : ""); root.style.setProperty("--pk-por", `url("${base}${DIR}${D.porf || "portraits.png"}")`); document.body.appendChild(root); document.body.classList.add("pk-on");
    if (WORDS.length && W.MutationObserver) { UI.mo = new MutationObserver(L => L.forEach(m => { if (m.type === "characterData") txNode(m.target); else m.addedNodes.forEach(txNode); })); UI.mo.observe(root, { childList: true, subtree: true, characterData: true }); }
    W.addEventListener("resize", onResize); W.addEventListener("keydown", onKey); W.addEventListener("pointermove", itMove); W.addEventListener("pointerup", itUp); W.addEventListener("pointercancel", itUp);
    menu();
  }
  function close() { const was = !!root; netLeave(); cancelAnimationFrame(raf); raf = 0; if (UI.ro) { UI.ro.disconnect(); UI.ro = null; } if (UI.mo) { UI.mo.disconnect(); UI.mo = null; } W.removeEventListener("resize", onResize); W.removeEventListener("keydown", onKey); W.removeEventListener("pointermove", itMove); W.removeEventListener("pointerup", itUp); W.removeEventListener("pointercancel", itUp); if (root) root.remove(); root = null; cv = null; G = null; UI.sim = null; document.body.classList.remove("pk-on"); if (was && API && API.onClose) { const f = API.onClose; API.onClose = null; f(); } }
  const onResize = () => { if (cv) layout(); };
  function onKey(e) { if (!root || !G || (G.phase !== "plan" && G.phase !== "post") || UI.locked || !$("#pk-round") || $(".pk-modal") || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === " ") { e.preventDefault(); go(); } else if (k === "d") act(() => P.reroll(G.me)); else if (k === "f") act(() => P.buyXp(G.me)); else if (k === "e" && UI.sel) sellSel(); }
  function menu() {
    cancelAnimationFrame(raf); raf = 0; G = null; UI.sim = null; netLeave(); const sv = peekSave();
    root.innerHTML = `<div class="pk-menu"><button class="pk-b ghost pk-quit" data-a="quit">✕ Quitter</button>
      <div class="pk-logo"><span>${esc((D.logo || ["POKÉ", "ARENA"])[0])}</span><b>${esc((D.logo || ["POKÉ", "ARENA"])[1])}</b></div><p class="pk-sub">Recrute, fais évoluer, combine les synergies. 8 dresseurs, un seul vainqueur.</p>
      <div class="pk-parade">${(D.parade || [6, 9, 3, 25, 658, 149, 448, 150]).filter(id => MON[id]).map((id, i) => `<canvas data-id="${id}" width="96" height="96" style="animation-delay:${i * .12}s"></canvas>`).join("")}</div>
      ${API.sets && API.sets.length > 1 ? `<div class="pk-mrow pk-sets"><span>Set joué</span>${API.sets.map(o => `<button class="pk-b small ${o.k === (TH || "poke") ? "on" : ""}" data-a="set" data-k="${esc(o.k)}">${esc(o.n)}</button>`).join("")}</div>` : ""}
      ${sv ? `<div class="pk-mrow"><button class="pk-b big" data-a="resume">Reprendre la partie <small>étape ${sv.st}-${sv.k} · ♥ ${sv.hp}</small></button></div>` : ""}
      <div class="pk-mrow"><label>Difficulté <select id="pk-diff"><option value="0.5">Facile</option><option value="1" selected>Normale</option><option value="2">Difficile</option></select></label><button class="pk-b ${sv ? "" : "big"}" data-a="play">Nouvelle partie solo</button><button class="pk-b" data-a="multi" ${API.DB ? "" : "disabled"}>Multijoueur</button></div>
      <div class="pk-mrow"><button class="pk-b" data-a="roles">Rôles</button><button class="pk-b" data-a="types">Synergies et types</button><button class="pk-b" data-a="items">Objets</button><button class="pk-b" data-a="dex">Pokémon du set</button><button class="pk-b" data-a="avatar">Ton Pokémon : ${esc(MON[avGet()].n)}${avGet().slice(-1) === "s" ? " chromatique" : ""}</button><button class="pk-b" data-a="hist">Historique</button><button class="pk-b" data-a="credits">Crédits</button></div>
      <p class="pk-note" style="max-width:660px;margin-inline:auto">Bots : en Facile ils jouent simplement et montent de niveau tard, en Normale ils construisent une équipe autour de synergies, en Difficile ils connaissent en plus les forces du set et observent les terrains adverses. Aucun bonus d'or ni de PV pour eux.</p>
      ${P.R3 ? `<p class="pk-note" style="max-width:660px;margin-inline:auto"><b>Règles du set 3</b> : un Pokémon de coût 1 t'est offert au départ. ${P.LOCKED.length} unités sont verrouillées : chacune a une mission, visible avec le bouton 🔓 en partie. Tu choisis 3 améliorations par partie (Argent, Or ou Prisme), avec une relance par choix. La synergie Légendes ne s'active qu'au niveau 9.</p>` : ""}
      <p class="pk-note">${esc(P.SET.name)} · version de test réservée aux admins</p></div>`;
    root.onclick = e => { const a = (e.target.closest("[data-a]") || {}).dataset; if (!a) return; if (a.a === "quit") close(); else if (a.a === "set") { if (a.k !== (TH || "poke") && API.onSet) { const f = API.onSet; API.onClose = null; close(); f(a.k); } } else if (a.a === "play") { if (!sv || confirm(TX("Une partie est en cours. La remplacer par une nouvelle ?"))) start(+$("#pk-diff").value); } else if (a.a === "resume") start(0, true); else if (a.a === "multi") multiMenu(); else if (a.a === "hist") history(); else if (a.a === "avatar") avatarMenu(); else guide(a.a); };
    // petite parade animée
    const cs = [...root.querySelectorAll(".pk-parade canvas")]; const tick = now => { if (!root || !$(".pk-parade")) return; raf = requestAnimationFrame(tick); cs.forEach(c => { const g = c.getContext("2d"), id = c.dataset.id, m = MON[id].a.Walk; g.clearRect(0, 0, 96, 96); g.imageSmoothingEnabled = false; blit(g, id, "Walk", frameOf(m, { loop: now / 1000 }), 0, 48, MON[id].d2 ? 84 : 62, 2); }); }; raf = requestAnimationFrame(tick);
  }
  // ---------- le Pokémon du dresseur : il se promène sur le terrain et ramasse le butin ----------
  const avGet = () => { try { const k = localStorage.getItem("pk_av" + (TH ? "_" + TH : "")); if (k && MON[k]) return k; } catch (_) {} return P.AVK[0]; }, HOME = [-.62, 5.3];
  const avReset = () => { UI.av = { x: HOME[0], y: HOME[1], tx: HOME[0], ty: HOME[1], dir: 0 }; };
  const avPx = (x, y) => [UI.L.ox + x * UI.L.hw, UI.L.oy + y * UI.L.hw];
  function avGo(mx, my) { const L = UI.L, A = UI.av; if (!A || !G.me || G.me.dead) return; A.tx = Math.max(-L.ox / L.hw + .4, Math.min((L.w - L.ox) / L.hw - .4, (mx - L.ox) / L.hw)); A.ty = Math.max(.3, Math.min((L.h - L.oy) / L.hw - .25, (my - L.oy) / L.hw)); }
  function drawAv(now, dt) {
    const L = UI.L, A = UI.av, me = G.me; if (!A || !me || !MON[me.av]) return; const t = now / 1000, O = me.orbs || [];
    O.forEach((o, i) => { if (o.x == null) { o.x = .8 + ((i * 2.37 + G.round * 1.3) % 5.8); o.y = 3.55 + ((i * 1.31 + G.round * .7) % 2); } const [px, py] = avPx(o.x, o.y), b = Math.sin(t * 3 + i) * 3, col = o.g ? "#ffd84a" : ITEM[o.id].anvil ? "#c58bff" : "#7fd1ff", r = L.hw * .3; cx.save(); cx.globalCompositeOperation = "lighter"; const g = cx.createRadialGradient(px, py - 8 + b, 0, px, py - 8 + b, r); g.addColorStop(0, "#fff"); g.addColorStop(.35, col); g.addColorStop(1, "rgba(0,0,0,0)"); cx.fillStyle = g; cx.beginPath(); cx.arc(px, py - 8 + b, r, 0, 7); cx.fill(); cx.restore(); if (o.id) { const im = img("it/" + ITEM[o.id].img + ".png"), s2 = L.hw * .3; if (im.ok) cx.drawImage(im, px - s2 / 2, py - 8 + b - s2 / 2, s2, s2); } else label(o.g + " or", px, py - 3 + b, "#fff", Math.max(10, L.hw * .15), true); });
    const minX = -L.ox / L.hw + .45; if (A.tx < minX) A.tx = minX; if (A.x < minX) A.x = minX;
    const dx = A.tx - A.x, dy = A.ty - A.y, d = Math.hypot(dx, dy); let mv = false; if (d > .03) { mv = true; const k = Math.min(1, 3.6 * dt / d); A.x += dx * k; A.y += dy * k; A.dir = dirOf(dx, dy); }
    for (let i = O.length - 1; i >= 0; i--) if (O[i].x != null && Math.hypot(O[i].x - A.x, O[i].y - A.y) < .5) { const o = P.collect(me, i); sfx("buy"); note(o.id ? ITEM[o.id].n + " ramassé" : "+" + o.g + " or"); drawInv(); drawEco(); if (!G.multi) saveGame(); }
    const [px, py] = avPx(A.x, A.y); drawMon(me.av, mv ? "Walk" : "Idle", mv ? A.dir : 0, px, py, L.z, { loop: t }); label(me.name, px, py + L.hw * .34, "#cfe4ff", Math.max(9, L.hw * .13), true);
    const opp = UI.sim && UI.mine && (UI.flip ? UI.mine.a : UI.mine.b); if (opp && MON[opp.av]) { const [qx, qy] = avPx(8.1, .35); drawMon(opp.av, "Idle", 0, qx, qy, L.z, { loop: t + 1 }); label(opp.name, qx, qy + L.hw * .34, "#ffb4a8", Math.max(9, L.hw * .13), true); }
  }
  function avatarMenu() {
    cancelAnimationFrame(raf); raf = 0; let cur = avGet(), shiny = cur.slice(-1) === "s";
    const render = () => { root.innerHTML = `<div class="pk-guide"><button class="pk-b ghost" data-a="back">‹ Retour</button><h2>Ton Pokémon</h2><p class="pk-note">Il te représente sur le terrain. En partie, clique sur le terrain pour le déplacer : il ramasse le butin laissé par les Pokémon sauvages et les boss.</p><div class="pk-mrow" style="justify-content:flex-start"><button class="pk-b ${shiny ? "" : "sel"}" data-sh="0">Normal</button><button class="pk-b ${shiny ? "sel" : ""}" data-sh="1">Chromatique</button></div><div class="pk-avs">${P.AVK.map(k => { const key = k + (shiny ? "s" : ""); return MON[key] ? `<button class="pk-avb ${key === cur ? "on" : ""}" data-av="${key}"><canvas data-id="${key}" width="96" height="96"></canvas><small>${esc(MON[key].n)}</small></button>` : ""; }).join("")}</div></div>`; };
    root.onclick = e => { const t = e.target; if (t.closest("[data-a=back]")) return menu(); const sh = t.closest("[data-sh]"), av = t.closest("[data-av]"); if (sh) { shiny = sh.dataset.sh === "1"; const k = cur.replace(/s$/, "") + (shiny ? "s" : ""); if (MON[k]) cur = k; } else if (av) cur = av.dataset.av; else return; try { localStorage.setItem("pk_av" + (TH ? "_" + TH : ""), cur); } catch (_) {} sfx("place"); render(); };
    const tick = now => { if (!root || !$(".pk-avs")) return; raf = requestAnimationFrame(tick); root.querySelectorAll(".pk-avs canvas").forEach(c => { const g = c.getContext("2d"), id = c.dataset.id, an = c.parentNode.classList.contains("on") ? "Walk" : "Idle", m = MON[id].a[an]; g.clearRect(0, 0, 96, 96); g.imageSmoothingEnabled = false; blit(g, id, an, frameOf(m, { loop: now / 1000 }), 0, 48, MON[id].d2 ? 84 : 64, 2); }); };
    render(); raf = requestAnimationFrame(tick);
  }
  // ---------- statistiques de la partie en cours ----------
  const newGs = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), st: {}, w: 0, lo: 0, team: [], done: false });
  function tally(S, side, won) { const gs = UI.gs; if (!gs || !S) return; S.units.forEach(u => { if (u.side !== side || u.wild || u.l == null) return; const e = gs.st[u.l] || (gs.st[u.l] = { d: 0, t: 0, h: 0, k: 0, f: 0 }); e.d += u.dealt; e.t += u.taken; e.h += u.healed; e.k += u.kos || 0; e.f++; }); if (won != null) won ? gs.w++ : gs.lo++; }
  const snapTeam = () => { if (UI.gs && G.me.board.length) UI.gs.team = G.me.board.map(x => ({ l: x.l, rk: x.rk, it: x.it.slice() })); };
  function mkSum() {
    const me = G.me, gs = UI.gs, inf = G.info, team = gs.team.map(x => Object.assign({ d: 0, t: 0, h: 0, k: 0, f: 0 }, gs.st[x.l] || {}, x)).sort((a, b) => b.d - a.d), tr = P.traitsOf(gs.team, G.me.badges);
    return { id: gs.id, set: P.SAVEV, at: Date.now(), mode: G.multi ? "multi" : "solo", diff: G.diff, name: me.name, place: me.place || 1, st: inf.st, k: inf.k, rounds: G.round + 1, w: gs.w, lo: gs.lo, team, traits: Object.keys(tr).filter(k => P.tier(k, tr[k]) >= 0).map(k => [k, tr[k]]), badges: me.badges.slice(), rank: G.players.slice().sort((a, b) => a.place - b.place).map(p => ({ n: p.name, p: p.place, me: p === me })) };
  }
  // ---------- historique (sur l'appareil, et sur le compte quand c'est possible) ----------
  const HISTK = () => "pk_hist_v1_" + TK + (API.uid || "x");
  const histLocal = () => { try { return JSON.parse(localStorage.getItem(HISTK()) || "[]"); } catch (_) { return []; } };
  function histAdd(sum) { const L = histLocal().filter(g => g.id !== sum.id); L.unshift(sum); try { localStorage.setItem(HISTK(), JSON.stringify(L.slice(0, 40))); } catch (_) {} if (API.DB && API.uid) { try { API.DB.from("poke_games").insert({ gid: sum.id, mode: sum.mode, place: sum.place, data: sum }).then(() => {}, () => {}); } catch (_) {} } }
  function histAll(cb) { const loc = histLocal().filter(g => g.set === P.SAVEV); cb(loc, false); if (!API.DB || !API.uid) return; try { API.DB.from("poke_games").select("data").order("at", { ascending: false }).limit(80).then(r => { if (!r || r.error || !r.data) return; const by = {}; r.data.forEach(x => { if (x.data && x.data.id) by[x.data.id] = x.data; }); loc.forEach(g => { if (!by[g.id]) by[g.id] = g; }); cb(Object.values(by).filter(g => g.set === P.SAVEV).sort((a, b) => b.at - a.at), true); }, () => {}); } catch (_) {} }
  function history() {
    cancelAnimationFrame(raf); raf = 0;
    const tok = UI.hTok = (UI.hTok || 0) + 1, render = (L, srv) => {
      if (!root || UI.hTok !== tok || $(".pk-cine") || (srv && !$(".pk-hview"))) return; const n = L.length, avg = n ? (L.reduce((a, g) => a + g.place, 0) / n).toFixed(1) : "–", wins = L.filter(g => g.place === 1).length, top4 = L.filter(g => g.place <= 4).length;
      const mon = {}, tr = {}, it = {}; L.forEach(g => { g.team.forEach(x => { const l = LINES[x.l]; if (!l) return; const e = mon[x.l] || (mon[x.l] = { n: 0, pl: 0, d: 0 }); e.n++; e.pl += g.place; e.d += x.f ? x.d / x.f : 0; (x.it || []).forEach(o => { if (ITEM[o]) it[o] = (it[o] || 0) + 1; }); }); (g.traits || []).forEach(([k]) => { if (TFR[k]) tr[k] = (tr[k] || 0) + 1; }); });
      const top = (o, f, m) => Object.keys(o).sort((a, b) => f(o[b]) - f(o[a])).slice(0, m);
      root.innerHTML = `<div class="pk-guide pk-hview"><button class="pk-b ghost" data-a="back">‹ Retour</button><h2>Historique et statistiques</h2>
        <div class="pk-kpis"><div><b>${n}</b><small>parties</small></div><div><b>${avg}</b><small>place moyenne</small></div><div><b>${wins}</b><small>victoires</small></div><div><b>${n ? Math.round(top4 / n * 100) : 0} %</b><small>dans les 4 premiers</small></div></div>
        ${n ? `<h3>Tes Pokémon les plus joués</h3><div class="pk-glist two">${top(mon, e => e.n, 8).map(k => { const l = LINES[k], e = mon[k]; return `<div class="pk-gr">${portrait(l.ids[l.ids.length - 1], 40)}<div><b>${esc(MON[l.ids[l.ids.length - 1]].n)}</b><small>${e.n} partie${e.n > 1 ? "s" : ""} · place moyenne ${(e.pl / e.n).toFixed(1)} · ${Math.round(e.d / e.n)} dégâts par combat</small></div></div>`; }).join("")}</div>
        <h3>Synergies les plus jouées</h3><p>${top(tr, v => v, 8).map(k => `${clChip(k)}<small class="pk-cnt">${tr[k]}</small>`).join(" ") || "–"}</p>
        <h3>Objets les plus portés</h3><p>${top(it, v => v, 8).map(k => `${itemImg(k, "s")} ${esc(ITEM[k].n)} <small class="pk-cnt">${it[k]}</small>`).join(" · ") || "–"}</p>
        <h3>Parties</h3><div class="pk-hist">${L.map((g, i) => `<div class="pk-hrow"><b class="pk-plc p${Math.min(g.place, 5)}">${g.place}ᵉ</b><div class="pk-hinf"><span>${new Date(g.at).toLocaleDateString("fr-BE", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })} · ${g.mode === "multi" ? "multijoueur" : "solo"} · étape ${g.st}-${g.k} · ${g.w} V / ${g.lo} D</span><div class="pk-hteam">${g.team.filter(x => LINES[x.l]).map(x => portrait(P.formId(LINES[x.l], x.rk), 32)).join("")}</div></div><button class="pk-b small" data-cine="${i}">Revoir le résumé</button></div>`).join("")}</div>` : `<p class="pk-note">Aucune partie terminée pour l'instant. Chaque partie finie apparaît ici, avec son résumé animé.</p>`}
        <p class="pk-note">${srv ? "Historique enregistré sur ton compte." : "Historique de cet appareil."}</p></div>`;
      root.onclick = e => { if (e.target.closest("[data-a=back]")) return menu(); const b = e.target.closest("[data-cine]"); if (b) cine(L[+b.dataset.cine], () => history()); };
    };
    histAll(render);
  }
  // ---------- résumé animé de fin de partie ----------
  function awards(team) {
    const base = { tank: "Le rempart", fighter: "Le bagarreur", assassin: "L'ombre", marksman: "Le tireur", caster: "Le stratège", specialist: "L'imprévisible" }, T = team.map(x => base[(LINES[x.l] || {}).role] || ""), used = new Set();
    [["d", "MVP · meilleur attaquant"], ["t", "Bouclier de l'équipe"], ["h", "Soigneur en chef"], ["k", "Roi du K.O."]].forEach(([k, n]) => { let b = -1; team.forEach((x, i) => { if (!used.has(i) && x[k] > 0 && (b < 0 || x[k] > team[b][k])) b = i; }); if (b >= 0) { T[b] = n; used.add(b); } });
    return T;
  }
  function cine(sum, done) {
    cancelAnimationFrame(raf); const old = root.querySelector(".pk-cine"); if (old) old.remove();
    const box = document.createElement("div"); box.className = "pk-cine"; box.innerHTML = `<canvas></canvas><div class="pk-cbar"><span class="pk-cdots"></span><button class="pk-b small" data-c="next">Suivant ›</button><button class="pk-b small ghost" data-c="skip">Passer</button></div><div class="pk-cend" hidden><button class="pk-b" data-c="replay">Revoir l'animation</button><button class="pk-b big" data-c="close">Continuer</button></div>`; root.appendChild(box);
    const c = box.querySelector("canvas"), g = wrapCtx(c.getContext("2d")), dpr = Math.min(2, W.devicePixelRatio || 1), team = sum.team.filter(x => LINES[x.l]).slice(0, 9), TT = awards(team), fmt = v => Math.round(v).toLocaleString("fr-FR");
    const scenes = [{ k: "intro", d: 3 }].concat(team.map((x, i) => ({ k: "mon", d: 4.2 + .5 * Math.min(x.rk, LINES[x.l].ids.length), x, i })).reverse(), [{ k: "end", d: 1e9 }]);
    let si = 0, t0 = performance.now(), Wd = 0, Hd = 0;
    const dots = () => { box.querySelector(".pk-cdots").innerHTML = scenes.map((_, i) => `<i class="${i === si ? "on" : i < si ? "done" : ""}"></i>`).join(""); };
    const go = i => { si = Math.max(0, Math.min(scenes.length - 1, i)); t0 = performance.now(); const end = scenes[si].k === "end"; box.querySelector(".pk-cend").hidden = !end; box.querySelector(".pk-cbar").hidden = end; dots(); sfx(end ? (sum.place <= 4 ? "win" : "lose") : scenes[si].k === "mon" ? "place" : "go"); };
    box.onclick = e => { e.stopPropagation(); const b = e.target.closest("[data-c]"); if (!b) { if (scenes[si].k !== "end") go(si + 1); return; } const k = b.dataset.c; if (k === "next") go(si + 1); else if (k === "skip") go(scenes.length - 1); else if (k === "replay") go(0); else { cancelAnimationFrame(raf); raf = 0; box.remove(); if (done) done(); } };
    const ease = p => 1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 3);
    const chip = (txt, x, y, col, sz) => { g.font = `800 ${sz}px system-ui,sans-serif`; const w = g.measureText(txt).width + sz * 1.1; g.fillStyle = col; g.beginPath(); g.roundRect(x, y - sz * .95, w, sz * 1.5, sz * .75); g.fill(); g.fillStyle = "#fff"; g.textAlign = "left"; g.fillText(txt, x + sz * .55, y + sz * .12); return w + 6; };
    function draw(sc, t, T) {
      const wide = Wd > Hd * 1.15; g.fillStyle = "#0a0f1c"; g.fillRect(0, 0, Wd, Hd);
      if (sc.k === "intro") {
        const gr = g.createRadialGradient(Wd / 2, Hd * .45, 0, Wd / 2, Hd * .45, Math.max(Wd, Hd) * .6); gr.addColorStop(0, sum.place === 1 ? "#6a5200" : sum.place <= 4 ? "#1e3f7a" : "#2a2f42"); gr.addColorStop(1, "#0a0f1c"); g.fillStyle = gr; g.fillRect(0, 0, Wd, Hd);
        if (sum.place <= 4) for (let i = 0; i < 70; i++) { g.fillStyle = ["#ffd84a", "#ff6b6b", "#5bb8ff", "#7dffa0", "#ef70ef"][i % 5]; g.fillRect((i * 97.3 + Math.sin(T + i) * 20) % Wd, ((T * (90 + i % 7 * 22) + i * 53) % (Hd + 40)) - 20, 7, 11); }
        const e = ease(t / .7), big = Math.min(Wd * .16, Hd * .26) * (.6 + .4 * e); g.globalAlpha = e; label(sum.place === 1 ? "Victoire !" : sum.place + "ᵉ place", Wd / 2, Hd * .46, sum.place === 1 ? "#ffd84a" : "#fff", big, true);
        g.globalAlpha = ease((t - .6) / .6); label(`${sum.name} · étape ${sum.st}-${sum.k}`, Wd / 2, Hd * .46 + big * .62, "#c8d4ea", Math.max(15, big * .2), true); label(`${sum.w} victoire${sum.w > 1 ? "s" : ""} · ${sum.lo} défaite${sum.lo > 1 ? "s" : ""}`, Wd / 2, Hd * .46 + big * .95, "#9fb0cc", Math.max(13, big * .16), false); g.globalAlpha = 1; return;
      }
      if (sc.k === "mon") {
        const x = sc.x, l = LINES[x.l], forms = Array.from({ length: x.rk }, (_, r) => P.formId(l, r + 1)).filter((f, i, A) => A.indexOf(f) === i), fin = forms[forms.length - 1], col = TCOL[MON[fin].t[0]], ranged = !!P.RANGED[l.role];
        const px = wide ? Wd * .27 : Wd * .5, py = wide ? Hd * .62 : Hd * .36, z = Math.max(2.5, Math.round(Math.min(Hd / (wide ? 120 : 190), Wd / 220) * 2) / 2);
        let gr = g.createRadialGradient(px, py - 10 * z, 0, px, py - 10 * z, Math.max(Wd, Hd) * .7); gr.addColorStop(0, col); gr.addColorStop(.55, "#141d33"); gr.addColorStop(1, "#0a0f1c"); g.globalAlpha = .85; g.fillStyle = gr; g.fillRect(0, 0, Wd, Hd); g.globalAlpha = 1;
        g.fillStyle = "rgba(255,255,255,.07)"; g.beginPath(); g.ellipse(px, py + 4 * z, 34 * z, 9 * z, 0, 0, 7); g.fill(); g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 2; g.stroke();
        // entrée, évolutions successives, puis attaque
        const tE = .9 + (forms.length - 1) * .6, tA = tE + .3; let fi = 0, flash = 0; for (let j = 1; j < forms.length; j++) { const te = .9 + (j - 1) * .6; if (t >= te + .14) fi = j; if (t >= te && t < te + .45) flash = Math.max(flash, 1 - Math.abs((t - te) / .45 - .3) / .7); }
        const ent = ease(t / .8), ex = -60 * z + (px + 60 * z) * ent, id = forms[fi];
        if (t < .8) drawMon(id, "Walk", 2, ex, py, z, { loop: T * 1.4 });
        else if (t >= tA && t < tA + .7) { drawMon(id, ranged ? "Shoot" : "Attack", 2, px, py, z, { p: (t - tA) / .7 }); const p = (t - tA) / .7; g.save(); g.globalCompositeOperation = "lighter";
          if (l.role === "tank") { g.globalAlpha = 1 - p; g.strokeStyle = "#bfe3ff"; g.lineWidth = 5; g.beginPath(); g.ellipse(px, py - 12 * z, 22 * z * (.7 + p * .5), 26 * z * (.7 + p * .5), 0, 0, 7); g.stroke(); }
          else if (ranged) { const bx = px + 14 * z + p * (wide ? Wd * .2 : Wd * .4), by = py - 12 * z, rg = g.createRadialGradient(bx, by, 0, bx, by, 14 * z); rg.addColorStop(0, "#fff"); rg.addColorStop(.3, col); rg.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha = 1 - p * p; g.fillStyle = rg; g.beginPath(); g.arc(bx, by, 14 * z, 0, 7); g.fill(); g.strokeStyle = col; g.lineWidth = 3 * z; g.lineCap = "round"; g.beginPath(); g.moveTo(px + 14 * z, by); g.lineTo(bx, by); g.stroke(); }
          else { g.globalAlpha = Math.max(0, 1 - p * 1.3); g.strokeStyle = col; g.lineWidth = 2.5 * z; g.lineCap = "round"; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(px + (24 + i * 5) * z, py - 12 * z, (10 + i * 5) * z * (.5 + p), -1 + i * .2, 1 - i * .2); g.stroke(); } }
          g.restore(); }
        else drawMon(id, "Idle", 1, px, py, z, { loop: T, flash: flash * .9 });
        if (flash > 0) { g.save(); g.globalCompositeOperation = "lighter"; const r = 40 * z * (1.2 - flash * .5), rg = g.createRadialGradient(px, py - 12 * z, 0, px, py - 12 * z, r); rg.addColorStop(0, `rgba(255,255,255,${flash})`); rg.addColorStop(1, "rgba(140,210,255,0)"); g.fillStyle = rg; g.beginPath(); g.arc(px, py - 12 * z, r, 0, 7); g.fill(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + T * 2; g.fillStyle = `rgba(255,245,180,${flash})`; g.fillRect(px + Math.cos(a) * r * .9 - 3, py - 12 * z + Math.sin(a) * r * .7 - 3, 6, 6); } g.restore(); }
        // texte
        const tx = wide ? Wd * .5 : Wd * .08, sz = Math.max(13, Math.min(Wd * (wide ? .017 : .04), Hd * .032)); let ty = wide ? Hd * .26 : Hd * .56;
        const A = d => ease((t - d) / .5); g.textAlign = "left";
        g.globalAlpha = A(.3); g.font = `900 ${sz * 2.3}px system-ui,sans-serif`; g.fillStyle = "#fff"; g.fillText(MON[id].n, tx, ty); const nw = g.measureText(MON[id].n).width; g.font = `800 ${sz * 1.4}px system-ui,sans-serif`; g.fillStyle = "#ffd84a"; g.fillText(stars(x.rk), tx + nw + sz * .6, ty);
        ty += sz * 1.9; let cxp = tx; cxp += chip(ROLE[l.role].n, cxp, ty, "#3a4a6b", sz * .8); if (l.cl) cxp += chip(TFR[l.cl], cxp, ty, TCOL[l.cl], sz * .8); (l.syn || []).forEach(tp => { cxp += chip(TFR[tp], cxp, ty, TCOL[tp], sz * .8); });
        ty += sz * 2.2; g.globalAlpha = A(tE); g.font = `800 ${sz * 1.25}px system-ui,sans-serif`; g.fillStyle = "#ffd84a"; g.fillText(TT[sc.i] || "", tx, ty);
        if (forms.length > 1) { ty += sz * 1.5; g.font = `600 ${sz * .9}px system-ui,sans-serif`; g.fillStyle = "#c8d4ea"; g.fillText(forms.map(i => MON[i].n).join("  →  "), tx, ty); }
        ty += sz * .9; [["Dégâts infligés", x.d, "#ff8a5c"], ["Dégâts encaissés", x.t, "#6aa8ff"], ["Soins", x.h, "#6fe08f"], ["K.O.", x.k, "#ffd84a"], ["Combats", x.f, "#c8d4ea"]].forEach(([n, v, c2], i) => { if (!v && i === 2) return; ty += sz * 1.75; const a = A(tE + .2 + i * .15); g.globalAlpha = a; g.font = `600 ${sz}px system-ui,sans-serif`; g.fillStyle = "#9fb0cc"; g.fillText(n, tx, ty); g.font = `900 ${sz * 1.35}px system-ui,sans-serif`; g.fillStyle = c2; g.fillText(fmt(v * a), tx + sz * 10.5, ty); });
        if ((x.it || []).length) { ty += sz * 1.4; g.globalAlpha = A(tE + 1); x.it.forEach((o, i) => { const im = ITEM[o] && img("it/" + ITEM[o].img + ".png"); if (im && im.ok) g.drawImage(im, tx + i * sz * 2.6, ty, sz * 2.2, sz * 2.2); }); }
        g.globalAlpha = 1; return;
      }
      // tableau final : toute l'équipe
      const gr = g.createLinearGradient(0, 0, 0, Hd); gr.addColorStop(0, "#14244a"); gr.addColorStop(.55, "#2f7d4c"); gr.addColorStop(1, "#4fb064"); g.fillStyle = gr; g.fillRect(0, 0, Wd, Hd);
      if (sum.place <= 4) { g.save(); g.globalCompositeOperation = "lighter"; for (let b = 0; b < 4; b++) { const tt = (T * .6 + b * .27) % 1, bx = Wd * (.15 + .23 * b + .04 * Math.sin(b * 7)), by = Hd * (.14 + .1 * (b % 2)), r = Hd * .16 * ease(tt); g.fillStyle = ["#ffd84a", "#ff8a8a", "#8fc7ff", "#9cf07a"][b]; g.globalAlpha = 1 - tt; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; g.fillRect(bx + Math.cos(a) * r - 2, by + Math.sin(a) * r - 2, 4, 4); } } g.restore(); }
      const n = team.length, per = Math.min(n, wide ? 9 : 5), rows = Math.ceil(n / per), z = Math.max(2, Math.round(Math.min(Wd / (per * 48), Hd / (rows * 130)) * 2) / 2);
      label(sum.place === 1 ? "Maître de l'Arène" : sum.place + "ᵉ sur 8", Wd / 2, Hd * .14, sum.place === 1 ? "#ffd84a" : "#fff", Math.min(Wd * .08, Hd * .09), true); label("Équipe finale", Wd / 2, Hd * .14 + Math.min(Wd * .05, Hd * .055), "#c8d4ea", Math.max(13, Math.min(Wd * .028, Hd * .03)), true);
      team.forEach((x, i) => { const r = Math.floor(i / per), cnt = Math.min(per, n - r * per), cxm = Wd / 2 + (i % per - (cnt - 1) / 2) * Math.min(Wd / (per + .5), 46 * z), y = Hd * (rows > 1 ? .42 : .56) + r * 44 * z, id = P.formId(LINES[x.l], x.rk), e = ease((t - i * .12) / .5); if (e <= 0) return; drawMon(id, "Idle", 0, cxm, y + (1 - e) * 40, z, { loop: T + i * .4, alpha: e }); g.globalAlpha = e; starsAt(x.rk, cxm, y - 30 * z, Math.max(10, 5 * z)); label(MON[id].n, cxm, y + 12 * z, "#fff", Math.max(10, 4.2 * z), true); g.globalAlpha = 1; });
    }
    const tick = now => { if (!root || !box.isConnected) return; raf = requestAnimationFrame(tick); const w = box.clientWidth, h = box.clientHeight; if (w !== Wd || h !== Hd) { Wd = w; Hd = h; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } const sc = scenes[si], t = (now - t0) / 1000; if (t > sc.d) return go(si + 1); const save = cx; cx = g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false; try { draw(sc, t, now / 1000); } finally { cx = save; } };
    team.forEach(x => LINES[x.l].ids.forEach(i => sprite(i))); go(0); raf = requestAnimationFrame(tick);
  }
  // ---------- carrousel ----------
  function carBar() {
    const el = $("#pk-carbar"), ls = $("#pk-carlist"), C = UI.car; if (!el) return; if (!C) { el.hidden = true; if (ls) ls.hidden = true; return; } const cur = C.done ? null : C.order[C.turn], mine = cur === G.me.id, nm = id => (G.players.find(p => p.id === id) || {}).name || "?";
    el.hidden = false; el.innerHTML = `<b>Carrousel</b> <span class="${mine ? "me" : ""}">${C.done ? "terminé" : mine ? "à toi de choisir ! <em id=\"pk-cart\"></em>" : "tour de " + esc(nm(cur))}</span><div>${C.order.map((id, i) => `<i class="${i < C.turn ? "done" : i === C.turn && !C.done ? "on" : ""} ${id === G.me.id ? "me" : ""}">${esc(nm(id))}</i>`).join("")}</div>`;
    if (ls) { ls.hidden = false; ls.innerHTML = C.opts.map((o, i) => `<button class="${o.by != null ? "tk" : ""} ${UI.carSel === i ? "sel" : ""}" data-car="${i}" style="--c:${COSTC[LINES[o.l].c]}" ${o.by != null ? "disabled" : ""}>${portrait(LINES[o.l].ids[0], 36)}${itemImg(o.it, "s")}</button>`).join(""); }
  }
  function carStart() { if (!G.car || G.car.done) return false; UI.carSel = null; carStep(); return true; }
  function carStep() {   // partie solo, ou hôte en multijoueur
    const C = UI.car = G.car; if (G.multi && NET.host) send({ t: "car", car: C }); clearTimeout(UI.carTm); carBar(); drawInfo();
    if (C.done) { UI.carTm = setTimeout(() => { UI.car = null; UI.carSel = null; carBar(); if (G.multi) hostRound(); else { evoCheck(); drawAll(); showChoice(); } }, 1200); return; }
    const p = P.carTurn(), human = !p.bot && (!G.multi || p === G.me || !!NET.members[p.cid]), wait = human ? 15000 : 750; UI.carDl = Date.now() + wait;
    UI.carTm = setTimeout(() => { if (p === G.me && UI.carSel != null && C.opts[UI.carSel] && C.opts[UI.carSel].by == null) P.carPick(p.id, UI.carSel); else P.carBot(p.id); if (p !== G.me) sfx("place"); carStep(); }, wait);
  }
  function carChoose(i) { const C = UI.car; if (!C || C.done || C.order[C.turn] !== G.me.id || !C.opts[i] || C.opts[i].by != null) return; sfx("buy"); if (G.multi && !NET.host) { send({ t: "carpick", cid: NET.cid, i }); return; } clearTimeout(UI.carTm); P.carPick(G.me.id, i); UI.carSel = null; carStep(); }
  function drawCar(now) {
    const L = UI.L, C = UI.car, t = now / 1000, n = C.opts.length, mx = L.ox + L.bw / 2, my = L.oy + L.hw * 2.9, rx = L.hw * 2.7, ry = L.hw * 1.8, list = []; UI.carPos = [];
    const myT = !C.done && C.order[C.turn] === G.me.id, dtc = Math.min(.1, (now - (UI.carNow || now)) / 1000); UI.carNow = now; UI.carAng = (UI.carAng || 0) + dtc * (myT ? 0 : .3);
    const left = Math.max(0, Math.ceil((UI.carDl - Date.now()) / 1000)), el = $("#pk-cart"); if (el && el.textContent !== String(left)) el.textContent = left;
    C.opts.forEach((o, i) => { const a = UI.carAng + i / n * 6.283, x = mx + Math.cos(a) * rx, y = my + Math.sin(a) * ry, id = LINES[o.l].ids[0], taken = o.by != null; UI.carPos[i] = taken ? null : [x, y];
      list.push({ y, f: () => { if (UI.carSel === i && !taken) { cx.strokeStyle = "#ffe066"; cx.lineWidth = 3; cx.beginPath(); cx.ellipse(x, y + 2 * L.z, 14 * L.z, 6 * L.z, 0, 0, 7); cx.stroke(); }
        drawMon(id, taken ? "Idle" : "Walk", dirOf(-Math.sin(a) * rx, Math.cos(a) * ry), x, y, L.z, { loop: t + i * .3, alpha: taken ? .25 : 1 });
        if (taken) label("pris par " + ((G.players.find(p => p.id === o.by) || {}).name || "?"), x, y - L.hw * .55, "#9fb0cc", Math.max(10, L.hw * .14), true);
        else { const im = img("it/" + ITEM[o.it].img + ".png"), s2 = Math.max(18, L.hw * .3); if (im.ok) { cx.fillStyle = "rgba(8,12,20,.75)"; cx.beginPath(); cx.arc(x, y - L.hw * .72, s2 * .62, 0, 7); cx.fill(); cx.drawImage(im, x - s2 / 2, y - L.hw * .72 - s2 / 2, s2, s2); } label(MON[id].n, x, y + L.hw * .36, COSTC[LINES[o.l].c], Math.max(10, L.hw * .15), true); } } }); });
    list.sort((a, b) => a.y - b.y).forEach(o => o.f());
  }

  const SAVEK = () => "pk_save_v1_" + TK + (API.uid || "x");
  function saveGame() { if (!G || G.multi || UI.sim || (G.phase !== "plan" && G.phase !== "post")) return; G.gs = UI.gs; try { localStorage.setItem(SAVEK(), P.save()); } catch (_) {} }
  function dropSave() { try { localStorage.removeItem(SAVEK()); } catch (_) {} }
  function peekSave() { try { const o = JSON.parse(localStorage.getItem(SAVEK()) || "null"); if (!o || !o.players || o.v !== P.SAVEV) return null; const i = P.roundInfo(o.round); return { st: i.st, k: i.k, hp: o.players[0].hp }; } catch (_) { return null; } }
  function guide(k) {
    let h = "";
    if (k === "roles") h = `<h2>Rôles</h2><p class="pk-note">Chaque Pokémon a un rôle, repris de TFT. Le rôle fixe son gabarit (PV, défenses, portée) et sa façon de gagner des PP.</p><div class="pk-glist">${Object.keys(ROLE).map(r => `<div class="pk-gt">${roleChip(r)}<div><p>${esc(ROLE[r].d)}</p><small>${SHOWN.filter(l => l.role === r).map(l => MON[l.ids[l.ids.length - 1]].n).join(", ")}</small></div></div>`).join("")}</div>`;
    else if (k === "types") { const row = t => `<div class="pk-gt">${clChip(t)}<div>${SYNT[t].map((n, i) => `<p><b>${n}</b> ${esc(SYN[t][1](SYN[t][0][i], i))}</p>`).join("")}<small>${SHOWN.filter(l => l.cl === t || (l.syn || []).includes(t)).map(l => MON[l.ids[l.ids.length - 1]].n).join(", ") || "s'obtient par une amélioration"}</small></div></div>`, C = P.CH;
      h = `<h2>Synergies</h2><p class="pk-note">Chaque Pokémon différent sur ton terrain compte une fois pour chacune de ses synergies et pour sa classe.</p><div class="pk-glist">${P.LOREK.map(row).join("")}</div><h2>Classes</h2><div class="pk-glist">${P.CLK.map(row).join("")}</div>
      ${P.SET.types ? `<h2>Types de dégâts</h2><p class="pk-note">${esc(P.SET.types.note || "")}</p><div class="pk-mrow" style="justify-content:flex-start">${P.SET.types.atk.map(t => `<b class="pk-ty" style="background:${TCOL[t]}">${TFR[t]}</b>`).join("")}</div>` : `<h2>Table des types</h2><p class="pk-note">Les types ne sont plus des synergies : ils décident seulement des dégâts. Un coup super efficace fait 25 % de dégâts en plus, un coup peu efficace 20 % en moins, un coup sans effet 50 % en moins.</p><div class="pk-glist">${P.TYPES.map(t => { const c = C[t].map(x => x ? x.split(" ").map(o => `<b class="pk-tym" style="--c:${TCOL[o]}">${TFR[o]}</b>`).join("") : "–"); return `<div class="pk-gt"><b class="pk-ty" style="background:${TCOL[t]}">${TFR[t]}</b><div><p>Fort contre ${c[0]}</p><p>Faible contre ${c[1]}</p>${C[t][2] ? `<p>Sans effet sur ${c[2]}</p>` : ""}</div></div>`; }).join("")}</div>`}`; }
    else if (k === "items") { const C = P.COMPK; h = `<h2>Objets</h2><p class="pk-note">Deux composants donnés au même Pokémon fusionnent en un objet. Un Pokémon porte 3 objets au maximum.</p><div class="pk-gi">${C.map(id => `<div class="pk-gic">${itemImg(id)}<b>${esc(ITEM[id].n)}</b><small>${esc(statTxt(ITEM[id]))}</small></div>`).join("")}</div><h3>Recettes</h3><div class="pk-glist two">${Object.values(ITEM).filter(i => i.mk).map(i => `<div class="pk-gr">${itemImg(i.id)}<div><b>${esc(i.n)}</b> <span class="pk-mk">${itemImg(i.mk[0], "s")}+${itemImg(i.mk[1], "s")}</span><small>${esc(statTxt(i))}</small></div></div>`).join("")}</div><h3>Artefacts (récompenses de boss)</h3><div class="pk-glist two">${P.ARTK.map(id => `<div class="pk-gr">${itemImg(id)}<div><b>${esc(ITEM[id].n)}</b><small>${esc(statTxt(ITEM[id]))}</small></div></div>`).join("")}</div>`; }
    else if (k === "dex") h = `<h2>Pokémon du set</h2><p class="pk-note">Trois exemplaires identiques fusionnent : le Pokémon monte d'un rang et évolue s'il le peut. Les dégâts sont donnés pour les rangs 1, 2 et 3.</p>${P.CT.map(c => `<h3 style="color:${COSTC[c]}">Coût ${c}</h3><div class="pk-glist two">${SHOWN.filter(l => l.c === c).map(l => `<div class="pk-gr">${l.ids.map(i => portrait(i, 40)).join("")}<div><b>${l.ids.map(i => esc(MON[i].n)).join(" → ")}</b><br>${posTag(l)}${roleChip(l.role)}${clChip(l.cl)}${synChips(l)}<br>${tyMini(MON[l.ids[l.ids.length - 1]].t)}<small><b>${esc(l.mv[0])}</b> · ${esc(P.mvDesc(l.mv, MON[l.ids[0]].t[0], [1, 2, 3].map(k => P.statOf(l, k).pw)))}${lnote(l) ? `<br><em>${esc(lnote(l))}</em>` : ""}${l.lock ? `<br><em>🔒 À débloquer : ${esc(l.lock.d)}</em>` : ""}</small></div></div>`).join("")}</div>`).join("")}`;
    else if (D.creditsHtml) h = `<h2>Crédits</h2>` + D.creditsHtml.replace("{credits}", (D.credits || []).map(esc).join(", "));
    else h = `<h2>Crédits</h2><p>Sprites et portraits : <b>PMD Sprite Collab</b> (sprites.pmdcollab.org), sous licence CC BY-NC 4.0. Auteurs des planches utilisées : ${(D.credits || []).map(esc).join(", ")}.</p><p>Données et icônes d'objets : <b>PokéAPI</b> (pokeapi.co).</p><p>Pokémon et les noms de Pokémon sont des marques de Nintendo, Creatures Inc. et GAME FREAK inc. Projet de fans privé, non commercial, sans lien avec ces sociétés.</p>`;
    root.innerHTML = `<div class="pk-guide"><button class="pk-b ghost" data-a="back">‹ Retour</button>${h}</div>`;
    root.onclick = e => { if (e.target.closest("[data-a=back]")) menu(); };
  }
  const statTxt = I => { const s = I.st || {}, L = []; if (s.hp) L.push(`+${s.hp} PV`); if (s.atk) L.push(`+${s.atk} % d'attaque`); if (s.ap) L.push(`+${s.ap} % de puissance de capacité`); if (s.as) L.push(`+${s.as} % de vitesse d'attaque`); if (s.def) L.push(`+${s.def} Déf.`); if (s.sdf) L.push(`+${s.sdf} Déf. Spé.`); if (s.mana) L.push(`commence avec ${s.mana} PP`); if (s.crit) L.push(`+${s.crit} % de coups critiques`); if (s.vamp) L.push(`se soigne de ${s.vamp} % des dégâts infligés`); if (s.dodge) L.push(`esquive ${s.dodge} % des attaques de base`); const t = L.join(", ").replace(/\.$/, ""); return (t ? t.charAt(0).toUpperCase() + t.slice(1) + ". " : "") + (I.fx || I.use ? I.tip.charAt(0).toUpperCase() + I.tip.slice(1) + "." : ""); };

  function start(diff, resume) {
    if (resume) { let str = null; try { str = localStorage.getItem(SAVEK()); } catch (_) {} G = str && P.load(str); if (!G) { dropSave(); note("Sauvegarde illisible."); return menu(); } UI.diff = G.diff; }
    else { UI.diff = diff; G = P.newGame({ diff, name: API.name || "Toi", av: avGet() }); }
    UI.gs = (resume && G.gs) || newGs(); enter();
    // reprise : après un combat on revient à la pause d'après-combat ; pendant un combat, il recommence à l'identique
    if (resume && G.phase === "post") { UI.postAt = Date.now() + 7000; drawAll(); return banner("Partie reprise après ton dernier combat.", "evo", 2200); }
    if (resume && G.inFight === G.round) { banner("Partie reprise : le combat interrompu recommence.", "vs", 1600); setTimeout(() => { if (root && G && !G.multi && G.phase === "plan" && G.inFight === G.round && !UI.sim) go(); }, 1100); return; }
    if (!carStart()) showChoice();
  }
  function enter() {
    cancelAnimationFrame(raf); UI.sim = null; UI.mine = null; UI.sel = null; UI.selItem = null; UI.fx = []; UI.txt = []; UI.fade = {}; UI.hit = {}; UI.evo = []; UI.last = 0; avReset(); UI.lastSim = null; UI.dmgFoe = false; UI.scout = null; UI.locked = false; UI.flip = false; UI.mySide = 0; UI.speed = 1;
    root.innerHTML = `<div class="pk-game">
      <div class="pk-top"><button class="pk-b ghost small" data-a="leave">✕</button><div class="pk-round" id="pk-round"></div><div class="pk-dots" id="pk-dots"></div><div class="pk-timer" id="pk-timer" ${G.multi ? "" : "hidden"}></div><span class="pk-sp"></span><div class="pk-hpme" id="pk-hpme"></div><button class="pk-b small" data-a="mute" id="pk-mute" title="Son">${SF.vol ? "🔊" : "🔇"}</button>${P.R3 ? `<button class="pk-b small" data-a="unl" id="pk-unlb">🔓</button>` : ""}${G.multi ? "" : `<button class="pk-b small" data-a="speed" id="pk-speed" title="Vitesse des combats">×1</button>`}<button class="pk-b small pk-plb" data-a="pl" title="Joueurs" aria-label="Joueurs"><span class="pk-plt">Joueurs</span><span class="pk-pli" aria-hidden="true">👥</span></button></div>
      <div class="pk-mid"><aside class="pk-syn" id="pk-syn"></aside><div class="pk-stage"><canvas id="pk-cv"></canvas><div class="pk-scout" id="pk-scout" hidden></div><div class="pk-carbar" id="pk-carbar" hidden></div><div class="pk-carlist" id="pk-carlist" hidden></div><div class="pk-info" id="pk-info" hidden></div><div class="pk-banner" id="pk-banner" hidden></div></div><aside class="pk-pl" id="pk-pl"><div id="pk-pl-list"></div><div class="pk-dmgbox" id="pk-dmg"></div></aside></div>
      <div class="pk-inv" id="pk-inv"></div>
      <div class="pk-bot"><div class="pk-eco" id="pk-eco"></div><div class="pk-shop" id="pk-shop"></div><button class="pk-b go" data-a="go" id="pk-go">Combat !</button></div></div>`;
    cv = $("#pk-cv"); cx = wrapCtx(cv.getContext("2d"));
    root.onclick = onClick; root.onpointerdown = itDown;
    cv.addEventListener("pointerdown", pDown); cv.addEventListener("pointermove", pMove); cv.addEventListener("pointerup", pUp); cv.addEventListener("pointercancel", () => { UI.drag = null; });
    drawAll(); layout(); if (UI.ro) UI.ro.disconnect(); if (W.ResizeObserver) { UI.ro = new ResizeObserver(() => { if (cv) layout(); }); UI.ro.observe(cv.parentNode); }
    raf = requestAnimationFrame(frame);
  }
  const notesHTML = S => S.notes.length ? `<div class="pk-notes">${S.notes.map(n => `<p class="${n.side === UI.mySide ? "me" : "foe"}">${n.side === UI.mySide ? "Ton équipe" : "Adversaire"} · ${esc(n.s)}</p>`).join("")}</div>` : "";
  function drawAll() { if (!root || !G || !$("#pk-round")) return; if (G.phase === "plan" && !UI.sim && !UI.locked && G.me && !G.me.dead && P.ligueCheck(G.me)) { sfx("star"); banner(`${itemImg("champ")} <b>Badge de Champion</b><br><small>Pose-le sur le Pokémon de ton choix : il devient ton Champion.</small>`, "evo", 4200); } unlNews(); drawTop(); drawSyn(); drawPlayers(); drawInv(); drawEco(); drawShop(); drawInfo(); drawScout(); drawDmg(); if (!G.multi && (G.phase === "plan" || G.phase === "post") && !UI.sim) saveGame(); }
  function drawScout() { const el = $("#pk-scout"), p = who(); if (!el) return; if (p === G.me) { el.hidden = true; return; } el.hidden = false; el.innerHTML = `<span>Terrain de <b>${esc(p.name)}</b> · niveau ${p.lvl} · <span class="pk-heart">♥</span> ${Math.max(0, p.hp)}</span><button class="pk-b small" data-a="unscout">Revenir à mon terrain</button>`; }
  const phaseName = () => { const i = G.info; return i.boss != null ? "Boss : " + (P.boss ? MON[P.boss.id].n : "?") : i.pve != null ? "Pokémon sauvages" : "Combat de dresseurs"; };
  function drawTop() {
    const i = G.info, me = G.me, opp = UI.mine && (UI.flip ? UI.mine.a : UI.mine.b);
    $("#pk-round").innerHTML = `<b>${i.st}-${i.k}</b> <span>${UI.sim ? (UI.mine.spect ? esc(UI.mine.a.name) + " contre " + esc(UI.mine.b ? UI.mine.b.name : phaseName()) : opp ? "contre " + esc(opp.name) : phaseName()) : G.phase === "post" ? "Combat terminé · ta boutique reste ouverte quelques secondes" : "Préparation · " + (P.nextFoe(me) ? "prochain adversaire : " + esc(P.nextFoe(me).name) : phaseName())}</span>`;
    $("#pk-dots").innerHTML = Array.from({ length: i.n }, (_, k) => { const inf = P.roundInfo(G.round - (i.k - 1) + k); return `<i class="${k + 1 === i.k ? "on" : k + 1 < i.k ? "done" : ""} ${inf.boss != null ? "boss" : inf.pve != null ? "pve" : ""}" title="${inf.boss != null ? "Boss" : inf.pve != null ? "Pokémon sauvages" : "Combat de dresseurs"}"></i>`; }).join("");
    $("#pk-hpme").innerHTML = `<span class="pk-heart">♥</span> <b>${Math.max(0, me.hp)}</b>`;
    const go = $("#pk-go"), tm = $("#pk-timer"); if (tm) tm.hidden = !(G.multi && G.phase === "plan" && !UI.sim);
    go.disabled = !!UI.sim || UI.locked || (G.phase !== "plan" && G.phase !== "post"); go.textContent = me.dead ? "Éliminé" : G.phase === "post" ? "Manche suivante" : UI.sim ? "Combat en cours" : G.multi ? (UI.locked ? "Prêt ✓" : "Prêt") : "Combat !";
  }
  function drawSyn() {
    const n = P.traitsOf(who().board, who().badges), L = Object.keys(n).sort((a, b) => (P.tier(b, n[b]) - P.tier(a, n[a])) || n[b] - n[a]);
    $("#pk-syn").innerHTML = L.length ? L.map(t => { const lv = P.LVREQ && P.LVREQ[t] && who().lvl < P.LVREQ[t], ti = lv ? -1 : P.tier(t, n[t]), T = SYNT[t]; return `<div class="pk-sy ${ti >= 0 ? "on" : ""}" data-syn="${t}" style="--c:${TCOL[t]}"><b class="pk-syn-n">${n[t]}</b><div><span>${TFR[t]}${lv ? ` <em class="pk-lv">niv. ${P.LVREQ[t]}</em>` : ""}</span><small>${T.map((v, i) => `<i class="${i <= ti ? "ok" : ""}">${v}</i>`).join(" · ")}</small></div></div>`; }).join("") : `<p class="pk-note">${who() === G.me ? "Place des Pokémon sur le terrain : leurs synergies s'additionnent ici." : "Aucun Pokémon sur ce terrain."}</p>`;
  }
  function drawPlayers() {
    const L = G.players.slice().sort((a, b) => (a.dead ? 1 : 0) - (b.dead ? 1 : 0) || b.hp - a.hp || a.place - b.place);
    const nx = G.phase === "plan" && !UI.sim ? P.nextFoe(G.me) : null; $("#pk-pl-list").innerHTML = L.map(p => { const best = p.board.slice().sort((a, b) => LINES[b.l].c * b.rk - LINES[a.l].c * a.rk)[0], rd = G.multi && !p.bot && !p.dead && G.phase === "plan" && (NET.host ? NET.got[p.cid] : p === G.me && UI.locked); return `<button class="pk-p ${p === G.me ? "me" : ""} ${p.dead ? "dead" : ""} ${who() === p && p !== G.me ? "sc" : ""} ${p === nx ? "nx" : ""}" data-scout="${p.id}" title="Voir le terrain de ${esc(p.name)}">${best ? portrait(P.formId(LINES[best.l], best.rk), 28) : `<i class="pk-por none" style="--s:28px"></i>`}<div><span>${esc(p.name)}${G.multi && !p.bot ? ` <em class="h">joueur</em>` : ""}${rd ? ` <em class="w">prêt</em>` : ""}${p === nx ? ` <em class="n">prochain adversaire</em>` : ""}${p.streak >= 2 ? ` <em class="w">▲${p.streak}</em>` : p.streak <= -2 ? ` <em class="l">▼${-p.streak}</em>` : ""}</span><div class="pk-phb"><i style="width:${Math.max(0, p.hp)}%"></i></div></div><b>${p.dead ? p.place + "ᵉ" : Math.max(0, p.hp)}</b></button>`; }).join("") + `<p class="pk-note">Clique sur un dresseur pour voir son terrain.</p>`;
  }
  const itList = L => L.length ? `<div class="pk-itl">${L.map(o => `<div>${itemImg(o)}<p><b>${esc(ITEM[o].n)}</b><br>${esc(statTxt(ITEM[o]))}</p></div>`).join("")}</div>` : "";
  function drawInv() {
    const p = G.me, sel = UI.selItem;
    $("#pk-inv").innerHTML = `<span class="pk-inv-l">Objets</span><button class="pk-it tool ${sel === "magnet" ? "sel" : ""}" data-item="magnet" title="Aimant : récupère les objets d'un Pokémon"><img class="pk-ii" src="${base}${DIR}it/magnet.png" alt="Aimant" draggable="false"></button>` + (p.items.length ? p.items.map((id, i) => `<button class="pk-it ${sel === i ? "sel" : ""} ${ITEM[id].art ? "art" : ITEM[id].comp ? "comp" : ""}" data-item="${i}" title="${esc(ITEM[id].n)}">${itemImg(id)}</button>`).join("") + (p.items.filter(id => ITEM[id].comp).length >= 2 ? `<small>Glisse un composant sur un autre pour les fusionner.</small>` : "") : `<small>Les Pokémon sauvages et les boss donnent des objets. Glisse-les sur tes Pokémon.</small>`) + `<button class="pk-b small pk-gbtn" data-a="iguide">Recettes</button>` + (sel != null && (sel === "magnet" || p.items[sel]) ? itemTip(sel) : "");
  }
  function itemTip(key) {
    if (key === "magnet") return `<div class="pk-itip"><b>Aimant</b> <em>outil</em><p>Réutilisable à volonté. Glisse-le sur un de tes Pokémon, ou clique l'Aimant puis le Pokémon, pour récupérer tous ses objets.</p><small>Un objet déjà fusionné reste fusionné. Vendre un Pokémon rend aussi ses objets.</small></div>`;
    const id = G.me.items[key], I = ITEM[id]; if (!I) return "";
    return `<div class="pk-itip ${I.comp ? "wide" : ""}"><b>${esc(I.n)}</b>${I.art ? ` <em>artefact</em>` : I.comp ? ` <em>composant</em>` : ` <em>objet complet</em>`}<p>${esc(statTxt(I))}</p>${I.comp ? `<div class="pk-recl">${COMPK.map(o => { const r = ITEM[RECIPE[[id, o].sort().join("+")]]; return `<div>${itemImg(o, "s")}<i>+ ${esc(ITEM[o].n)}</i>${itemImg(r.id)}<p><b>${esc(r.n)}</b><br>${esc(statTxt(r))}</p></div>`; }).join("")}</div>` : I.mk ? `<p class="pk-mkl">Recette : ${itemImg(I.mk[0], "s")} ${esc(ITEM[I.mk[0]].n)} + ${itemImg(I.mk[1], "s")} ${esc(ITEM[I.mk[1]].n)}</p>` : ""}<small>${I.use === "champ" ? "Glisse-le sur le Pokémon qui deviendra ton Champion. Le badge te revient si tu vends ce Pokémon." : I.use ? "Glisse-le sur le Pokémon à faire monter d'un rang." : "Glisse-le sur un de tes Pokémon" + (I.comp ? ", ou sur un autre composant pour les fusionner tout de suite." : ".")}</small></div>`;
  }
  // tableau des recettes, consultable en pleine partie
  function itemGuide() {
    const cell = (a, b) => { const r = ITEM[RECIPE[[a, b].sort().join("+")]]; return `<button class="pk-gcell" data-gi="${r.id}" title="${esc(r.n)}">${itemImg(r.id)}</button>`; }, have = new Set(G ? G.me.items : []);
    const m = document.createElement("div"); m.className = "pk-modal pk-pop"; m.innerHTML = `<div class="pk-mbox wide"><h2>Recettes des objets</h2><p>Croise deux composants pour voir l'objet obtenu. Clique sur une case pour lire son effet.</p>
      <div class="pk-gtab"><i></i>${COMPK.map(c => `<span class="${have.has(c) ? "have" : ""}">${itemImg(c)}<small>${esc(ITEM[c].n)}</small></span>`).join("")}${COMPK.map(a => `<span class="${have.has(a) ? "have" : ""}">${itemImg(a)}<small>${esc(ITEM[a].n)}</small></span>` + COMPK.map(b => cell(a, b)).join("")).join("")}</div>
      <div class="pk-gdet" id="pk-gdet"><small>Les composants que tu possèdes sont entourés.</small></div>
      <h3>Composants</h3><div class="pk-itl two">${COMPK.map(c => `<div>${itemImg(c)}<p><b>${esc(ITEM[c].n)}</b><br>${esc(statTxt(ITEM[c]))}</p></div>`).join("")}</div>
      <h3>Artefacts (butin des boss)</h3><div class="pk-itl two">${P.ARTK.map(c => `<div>${itemImg(c)}<p><b>${esc(ITEM[c].n)}</b><br>${esc(statTxt(ITEM[c]))}</p></div>`).join("")}</div>
      <div class="pk-mrow"><button class="pk-b" data-x>Fermer</button></div></div>`; root.appendChild(m);
  }
  function traitPop(k) {
    const p = who(), n = P.traitsOf(p.board, p.badges)[k] || 0, ti = P.tier(k, n), T = SYNT[k], isC = !!P.CLASSES[k], onb = new Set(p.board.map(x => P.pk(x.l))), own = new Set(P.owned(p).map(x => P.pk(x.l)));
    const L = SHOWN.filter(l => l.cl === k || (l.syn || []).includes(k)).sort((a, b) => a.c - b.c);
    const m = document.createElement("div"); m.className = "pk-modal pk-pop"; m.innerHTML = `<div class="pk-mbox"><h2><b class="pk-ty ${isC ? "pk-cl" : ""}" style="background:${TCOL[k]};font-size:15px;padding:3px 12px">${TFR[k]}</b> <small>${isC ? "classe" : "synergie"} · ${n} sur le terrain</small></h2>
      <div class="pk-tiers">${T.map((v, i) => `<p class="${i === ti ? "on" : ""}"><b>${v}</b> ${esc(SYN[k][1](SYN[k][0][i], i))}</p>`).join("")}</div>
      ${k === "mystere" ? `<p class="pk-note">${P.MYS.map((e, i) => `<b>${e[0]}</b> : ${esc(e[1](e[2][Math.max(0, ti)]))}`).join(" · ")}</p>` : k === "alphabet" ? `<p class="pk-note">${P.LET.map((e, i) => `<b>${"ABCDEFGH"[i]}</b> ${esc(e)}`).join(" · ")}</p>` : ""}
      <div class="pk-mem2">${L.map(l => `<div class="${onb.has(l.k) ? "on" : own.has(l.k) ? "own" : ""}" style="--c:${COSTC[l.c]}">${portrait(l.ids[0], 40)}<small>${esc(MON[l.ids[0]].n)}</small></div>`).join("") || `<p class="pk-note">Cette synergie s'obtient par une amélioration.</p>`}</div>
      <p class="pk-note">Entouré de blanc : sur ton terrain. En pointillés : sur ton banc. La couleur du cadre indique le coût.</p><div class="pk-mrow"><button class="pk-b" data-x>Fermer</button></div></div>`; root.appendChild(m);
  }
  // compteur de dégâts du dernier combat
  function drawDmg() {
    const box = root && $("#pk-dmg"); if (!box) return; const S = UI.sim || UI.lastSim; if (!S) { box.innerHTML = ""; return; }
    const tab = UI.dmgTab || "dealt", side = (UI.sim ? UI.mySide : UI.lastSide) ^ (UI.dmgFoe ? 1 : 0), L = S.units.filter(u => u.side === side).sort((a, b) => b[tab] - a[tab]), mx = Math.max(1, ...L.map(u => u[tab])), tot = L.reduce((a, u) => a + u[tab], 0);
    box.innerHTML = `<div class="pk-dtabs">${[["dealt", "Dégâts"], ["taken", "Encaissés"], ["healed", "Soins"]].map(([k, n]) => `<button class="${tab === k ? "on" : ""}" data-dtab="${k}">${n}</button>`).join("")}<button class="${UI.dmgFoe ? "on" : ""}" data-dtab="foe" title="Voir l'équipe adverse">Adv.</button></div><div class="pk-dtot">${UI.sim ? "Combat en cours" : "Dernier combat"} · <b>${Math.round(tot)}</b></div>` + L.map(u => `<div class="pk-dr ${u.alive ? "" : "ko"}">${portrait(u.mid, 24)}<div><span>${esc(u.name)}${u.wild ? "" : ` <small>${stars(u.rk)}</small>`}</span><em class="${tab}"><u style="width:${u[tab] / mx * 100}%"></u></em></div><b>${Math.round(u[tab])}</b></div>`).join("");
  }
  // ---------- objets : glisser-déposer depuis la réserve ----------
  function useItem(key, x) {
    const me = G.me;
    if (key === "magnet") { const n = x.it.length, ok = act(() => P.takeItems(me, x)); if (ok) { sfx("sell"); note(n > 1 ? n + " objets récupérés." : "Objet récupéré."); } else { sfx("err"); note("Ce Pokémon ne porte aucun objet."); } }
    else { const idx = +key, id = me.items[idx], had = x.it.slice(), rk0 = x.rk, ok = id && act(() => P.giveItem(me, x, idx)); if (!ok) { sfx("err"); if (id) note(ITEM[id].use === "champ" ? "Ce Pokémon est déjà ton Champion." : ITEM[id].use ? "Ce Pokémon est déjà au rang maximum." : "Ce Pokémon porte déjà 3 objets."); } else { const made = x.it.find(o => !had.includes(o) && o !== id); if (made) { sfx("star"); banner(`${itemImg(made)} <b>${esc(ITEM[made].n)}</b><br><small>${esc(statTxt(ITEM[made]))}</small>`, "evo", 3200); } else if (x.rk === rk0) sfx("place"); } }
    UI.selItem = null; drawInv(); drawInfo();
  }
  function itDown(e) { const b = e.target.closest && e.target.closest(".pk-it"); if (!b || !G || UI.locked || UI.sim || (G.phase !== "plan" && G.phase !== "post") || who() !== G.me || $(".pk-modal")) return; UI.idrag = { key: b.dataset.item, sx: e.clientX, sy: e.clientY, on: false, el: null }; }
  function hintAt(e, h) { let el = $(".pk-hint"); if (!h) { if (el) el.remove(); return; } if (!el) { el = document.createElement("div"); el.className = "pk-hint"; root.appendChild(el); } el.innerHTML = h; el.style.left = Math.min(W.innerWidth - 250, Math.max(6, e.clientX + 14)) + "px"; el.style.top = Math.max(6, e.clientY - 70) + "px"; }
  function itMove(e) {
    const d = UI.idrag; if (!d || !root || !G) return;
    if (!d.on) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 7) return; d.on = true; d.el = document.createElement("img"); d.el.className = "pk-ghost"; d.el.src = itSrc(d.key === "magnet" ? "magnet" : G.me.items[+d.key]); root.appendChild(d.el); if (UI.selItem != null) { UI.selItem = null; drawInv(); } }
    d.el.style.left = e.clientX + "px"; d.el.style.top = e.clientY + "px";
    const r = cv.getBoundingClientRect(), x = unitAtCell(cellAt(e.clientX - r.left, e.clientY - r.top)), id = d.key === "magnet" ? null : G.me.items[+d.key], I = id && ITEM[id]; UI.ihover = x || null;
    const el = document.elementFromPoint(e.clientX, e.clientY), ob = el && el.closest && el.closest(".pk-it"), oid = ob && ob.dataset.item !== "magnet" && ob.dataset.item !== d.key ? G.me.items[+ob.dataset.item] : null;
    let h = "";
    if (x) { const c = I && I.comp && x.it.find(o => ITEM[o].comp); if (d.key === "magnet") h = x.it.length ? `Récupérer ${x.it.length > 1 ? "ses " + x.it.length + " objets" : "son objet"}` : "Ce Pokémon ne porte rien"; else if (I.use === "champ") h = x.champ ? "Déjà Champion" : `<b>${esc(MON[P.formId(LINES[x.l], x.rk)].n)}</b> devient ton Champion`; else if (I.use) h = x.rk >= P.maxRk(LINES[x.l]) ? "Déjà au rang maximum" : `<b>${esc(MON[P.formId(LINES[x.l], x.rk)].n)}</b> monte au rang ${x.rk + 1}`; else if (c) { const r2 = ITEM[RECIPE[[c, id].sort().join("+")]]; h = `Fusion avec ${esc(ITEM[c].n)} :<br><b>${esc(r2.n)}</b><br>${esc(statTxt(r2))}`; } else h = x.it.length >= 3 ? "Ce Pokémon porte déjà 3 objets" : `<b>${esc(I.n)}</b><br>${esc(statTxt(I))}`; }
    else if (oid && I && I.comp && ITEM[oid].comp) { const r2 = ITEM[RECIPE[[oid, id].sort().join("+")]]; h = `Fusionner :<br><b>${esc(r2.n)}</b><br>${esc(statTxt(r2))}`; }
    hintAt(e, h);
  }
  function itUp(e) {
    const d = UI.idrag; UI.idrag = null; UI.ihover = null; if (!d || !root) return; hintAt(e, ""); if (d.el) d.el.remove(); if (!d.on || !G) return;
    const el = document.elementFromPoint(e.clientX, e.clientY), ob = el && el.closest && el.closest(".pk-it");
    if (ob) { if (d.key !== "magnet" && ob.dataset.item !== "magnet" && ob.dataset.item !== d.key) { const f = act(() => P.craft(G.me, +d.key, +ob.dataset.item)); if (f) { sfx("star"); UI.selItem = G.me.items.indexOf(f); drawInv(); } } UI.skipClick = Date.now(); return; }
    const r = cv.getBoundingClientRect(), x = unitAtCell(cellAt(e.clientX - r.left, e.clientY - r.top)); if (x) useItem(d.key, x);
  }
  function drawEco() {
    const p = G.me, need = P.XPN[p.lvl - 1], inc = P.income(p, G.round + 1);
    $("#pk-eco").innerHTML = `<div class="pk-gold" title="Revenu de la prochaine manche : ${inc} or"><i class="pk-coin"></i><b>${p.gold}</b><small>+${inc}</small></div><div class="pk-lvl"><span>Niveau <b>${p.lvl}</b> · ${p.board.length}/${P.cap(p)} sur le terrain</span><div class="pk-xpb"><i style="width:${p.lvl >= 9 ? 100 : p.xp / need * 100}%"></i></div><small>${p.lvl >= 9 ? "niveau max" : p.xp + " / " + need + " exp."}</small></div><button class="pk-b small" data-a="xp" ${p.gold < 4 || p.lvl >= 9 || UI.sim ? "disabled" : ""}>Exp. <i class="pk-coin"></i>4</button><span class="pk-rr"><button class="pk-b small" data-a="roll" ${(p.gold < 2 && !p.free) || UI.sim ? "disabled" : ""}>Relancer <i class="pk-coin"></i>${p.free ? 0 : 2}</button><button class="pk-b small ${p.lock ? "lk" : ""}" data-a="lock" title="${p.lock ? "Boutique verrouillée : elle ne changera pas à la prochaine manche" : "Verrouiller la boutique pour la garder à la prochaine manche"}">${p.lock ? "🔒" : "🔓"}</button></span>`;
  }
  function drawShop() {
    const p = G.me, own = P.owned(p);
    $("#pk-shop").innerHTML = p.shop.map((k, i) => { if (k == null) return `<div class="pk-card empty"></div>`; const l = LINES[k], id = l.ids[0], n = own.filter(x => P.pk(x.l) === k).reduce((s, x) => s + Math.pow(3, x.rk - 1), 0), dis = p.gold < l.c || UI.sim; return `<button class="pk-card c${l.c} ${dis ? "dis" : ""} ${n % 3 === 2 ? "trio" : n ? "have" : ""}" data-buy="${i}" style="--c:${COSTC[l.c]}">${portrait(id, 56)}${posTag(l)}<span class="pk-cn">${esc(MON[id].n)}</span><span class="pk-ct">${synChips(l)}${clChip(l.cl)}</span><span class="pk-cc"><i class="pk-coin"></i>${l.c}</span>${n ? `<span class="pk-own">${"●".repeat(n % 3 || 3)}${"○".repeat(3 - (n % 3 || 3))}</span>` : ""}</button>`; }).join("");
  }
  function drawInfo() {
    const box = $("#pk-info"); let h = "";
    if (UI.car && UI.carSel != null && UI.car.opts[UI.carSel]) { const o = UI.car.opts[UI.carSel], l = LINES[o.l], id = l.ids[0], s2 = P.statOf(l, 1), mine = !UI.car.done && UI.car.order[UI.car.turn] === G.me.id; h = `<div class="pk-ih">${portrait(id, 48)}<div><b>${esc(MON[id].n)}</b> <span class="pk-cc"><i class="pk-coin"></i>${l.c}</span><div>${roleChip(l.role)}${clChip(l.cl)}${synChips(l)}<br>${tyMini(MON[id].t)}</div></div></div><p class="pk-mv"><b>${esc(l.mv[0])}</b><br>${esc(P.mvDesc(l.mv, MON[id].t[0], s2.pw))}</p><p class="pk-pos ${isBack(l) ? "b" : "f"}">${posTxt(l)}</p><p class="pk-note">${l.ids.length > 1 ? "Évolue jusqu'à " + esc(MON[l.ids[l.ids.length - 1]].n) + "." : "N'évolue pas."} Tu possèdes ${P.owned(G.me).filter(x => x.l === o.l).reduce((a, x) => a + Math.pow(3, x.rk - 1), 0)} exemplaire(s).</p>${itList([o.it])}${o.by == null ? `<button class="pk-b big" data-a="carpick" ${mine ? "" : "disabled"}>${mine ? "Prendre " + esc(MON[id].n) : "Attends ton tour"}</button>` : ""}`; }
    else if (UI.sim && UI.selU && who() === G.me) { const u = UI.sim.units.find(q => q.id === UI.selU); if (u) h = `<div class="pk-ih">${portrait(u.mid, 48)}<div><b>${esc(u.name)}</b> <span class="pk-st">${u.wild ? "" : stars(u.rk)}</span><div>${u.wild ? "" : roleChip(u.role) + clChip(u.cl) + synChips(u)}${u.champ ? `<b class="pk-ty" style="background:#c9a227">♛ Champion</b>` : ""}<br>${tyMini(u.types)}</div></div><button class="pk-b ghost small" data-a="info-x">✕</button></div><p class="pk-stats">PV <b>${Math.max(0, Math.round(u.hp))}/${u.hpm}</b> · Att. <b>${Math.round(u.atk)}</b> · Déf. <b>${Math.round(u.def)}</b> · Déf. Spé. <b>${Math.round(u.sdf)}</b> · Vit. <b>${u.as.toFixed(2)}</b> · Portée <b>${u.r}</b></p>${u.mv ? `<p class="pk-mv"><b>${esc(u.mv[0])}</b> <em>${u.mmax} PP</em><br>${esc(P.mvDesc(u.mv, u.atype, u.pw * u.ap))}</p>` : ""}${itList(u.it)}<p class="pk-dmg">Dégâts infligés <b>${Math.round(u.dealt)}</b> · subis <b>${Math.round(u.taken)}</b>${u.healed ? ` · soins <b>${Math.round(u.healed)}</b>` : ""}</p>`; }
    else if ((!UI.sim || who() !== G.me) && UI.sel && P.owned(who()).includes(UI.sel)) { const x = UI.sel, l = LINES[x.l], id = P.formId(l, x.rk), s = P.statOf(l, x.rk), nx = P.canEvo(x) ? MON[P.formId(l, x.rk + 1)].n : null; h = `<div class="pk-ih">${portrait(id, 48)}<div><b>${esc(MON[id].n)}</b> <span class="pk-st">${stars(x.rk)}</span><div>${roleChip(l.role)}${clChip(l.cl)}${synChips(l)}${x.champ ? `<b class="pk-ty" style="background:#c9a227">♛ Champion</b>` : ""}<br>${tyMini(MON[id].t)}</div></div><button class="pk-b ghost small" data-a="info-x">✕</button></div><p class="pk-stats">PV <b>${s.hpm}</b> · Att. <b>${Math.round(s.atk)}</b> (${s.phys ? "physique" : "spéciale"}) · Déf. <b>${s.def}</b> · Déf. Spé. <b>${s.sdf}</b> · Vit. <b>${s.as.toFixed(2)}</b> · Portée <b>${s.r}</b></p><p class="pk-mv"><b>${esc(l.mv[0])}</b> <em>${s.mmax} PP</em><br>${esc(P.mvDesc(l.mv, MON[id].t[0], s.pw))}</p><p class="pk-pos ${isBack(l) ? "b" : "f"}">${posTxt(l)}</p><p class="pk-note">${esc(ROLE[l.role].n)} : ${esc(ROLE[l.role].d)}</p>${itList(x.it)}<p class="pk-note">${x.rk >= P.maxRk(l) ? "Rang maximum." : lnote(l) ? esc(lnote(l)) : nx ? `3 exemplaires : évolue en <b>${esc(nx)}</b>.` : "3 exemplaires : monte d'un rang (pas d'évolution)."}</p>${who() === G.me && !UI.locked && x.it.length ? `<button class="pk-b small" data-a="unequip">Retirer ses objets</button> ` : ""}${who() === G.me && !UI.locked ? `<button class="pk-b small sell" data-a="sell">Vendre <i class="pk-coin"></i>${P.sellVal(x)}</button>` : ""}`; }
    box.hidden = !h; box.innerHTML = h;
  }
  const note = s => { s = TX(s); if (API.toast) API.toast(s); else { const b = $("#pk-banner"); if (!b) return; b.innerHTML = `<span>${esc(s)}</span>`; b.hidden = false; b.className = "pk-banner note"; clearTimeout(note.t); note.t = setTimeout(() => { b.hidden = true; }, 1800); } };
  function evoCheck() { const p = G.me; if ((p.evos || []).length) sfx("star"); (p.evos || []).forEach(e => { UI.evo.push({ x: e.x, t0: performance.now() }); if (e.from !== e.to) banner(`${MON[e.from].n} évolue en <b>${MON[e.to].n}</b> !`, "evo"); else banner(`${MON[e.to].n} passe au rang ${e.x.rk} !`, "evo"); }); p.evos = []; }
  function banner(h, cls, ms) { const b = $("#pk-banner"); if (!b) return; b.innerHTML = `<span>${h}</span>`; b.className = "pk-banner " + (cls || ""); b.hidden = false; clearTimeout(banner.t); banner.t = setTimeout(() => { if (b) b.hidden = true; }, ms || 1900); }
  function act(fn) { if (!G || (G.phase !== "plan" && G.phase !== "post") || UI.sim || UI.locked || who() !== G.me) return; const r = fn(); evoCheck(); drawAll(); return r; }
  function sellSel() { const x = UI.sel; if (!x) return; act(() => P.sell(G.me, x)); sfx("sell"); UI.sel = null; drawInfo(); }
  function onClick(e) {
    const t = e.target, a = (t.closest("[data-a]") || {}).dataset;
    if (t.closest("[data-pick]")) return pickChoice(+t.closest("[data-pick]").dataset.pick);
    const pop = t.closest(".pk-pop"); if (pop) { const gi = t.closest("[data-gi]"); if (gi) { const I = ITEM[gi.dataset.gi]; pop.querySelectorAll(".pk-gcell.on").forEach(c => c.classList.remove("on")); gi.classList.add("on"); pop.querySelector("#pk-gdet").innerHTML = `${itemImg(I.id, "big")}<div><b>${esc(I.n)}</b><p>${esc(statTxt(I))}</p><small>${itemImg(I.mk[0], "s")} ${esc(ITEM[I.mk[0]].n)} + ${itemImg(I.mk[1], "s")} ${esc(ITEM[I.mk[1]].n)}</small></div>`; } else if (t === pop || t.closest("[data-x]")) pop.remove(); return; }
    const cb = t.closest("[data-car]"); if (cb) { UI.carSel = +cb.dataset.car; drawInfo(); carBar(); return; }
    const dt = t.closest("[data-dtab]"); if (dt) { if (dt.dataset.dtab === "foe") UI.dmgFoe = !UI.dmgFoe; else UI.dmgTab = dt.dataset.dtab; return drawDmg(); }
    if (a) { if (a.a === "unl") return showUnl(); if (a.a === "rrch") { if (P.rerollChoice(G.me)) { sfx("buy"); showChoice(); } return; } if (a.a === "leave") { if (G.phase === "over" || confirm(G.multi ? "Quitter la partie multijoueur ?" : "Quitter ? La partie est sauvegardée, tu pourras la reprendre.")) { if (G.multi) netForget(); menu(); } } else if (a.a === "unscout") { UI.scout = null; UI.sel = null; drawAll(); } else if (a.a === "pl") $(".pk-game").classList.toggle("pl-open"); else if (a.a === "go") go(); else if (a.a === "xp") { const l0 = G.me.lvl; if (act(() => P.buyXp(G.me))) sfx(G.me.lvl > l0 ? "lvl" : "xp"); } else if (a.a === "roll") { if (act(() => P.reroll(G.me))) sfx("roll"); } else if (a.a === "sell") sellSel(); else if (a.a === "lock") { if (G.me && !G.me.dead) { G.me.lock = !G.me.lock; sfx("place"); drawEco(); note(G.me.lock ? "Boutique verrouillée : tu la retrouveras à la prochaine manche." : "Boutique déverrouillée."); if (!G.multi) saveGame(); } } else if (a.a === "carpick") { if (UI.carSel != null) carChoose(UI.carSel); } else if (a.a === "cine") { const m = $(".pk-modal"); if (m) m.remove(); cine(UI.lastSum, () => endModal()); } else if (a.a === "unequip") { if (UI.sel) useItem("magnet", UI.sel); } else if (a.a === "iguide") itemGuide(); else if (a.a === "mute") { SF.vol = SF.vol ? 0 : 1; try { localStorage.setItem("pk_mute", SF.vol ? "0" : "1"); } catch (_) {} $("#pk-mute").textContent = SF.vol ? "🔊" : "🔇"; sfx("place"); } else if (a.a === "info-x") { UI.sel = null; UI.selU = null; drawInfo(); } else if (a.a === "speed") { UI.speed = UI.speed === 1 ? 2 : UI.speed === 2 ? 4 : 1; $("#pk-speed").textContent = "×" + UI.speed; } else if (a.a === "again") start(UI.diff); else if (a.a === "menu") menu(); return; }
    const scp = t.closest("[data-scout]"); if (scp) { const p = G.players.find(q => q.id === +scp.dataset.scout); UI.scout = !p || p === G.me || p.dead || UI.scout === p.id ? null : p.id; UI.sel = null; UI.selU = null; UI.selItem = null; $(".pk-game").classList.remove("pl-open"); drawAll(); return; }
    const b = t.closest("[data-buy]"); if (b) { if (UI.locked || who() !== G.me) return; const ok = act(() => P.buy(G.me, +b.dataset.buy)); if (ok) sfx("buy"); if (ok === false) sfx("err"), note(G.me.gold < LINES[G.me.shop[+b.dataset.buy]].c ? "Pas assez d'or." : "Banc et terrain pleins."); return; }
    const it = t.closest("[data-item]"); if (it) { if (UI.locked || Date.now() - (UI.skipClick || 0) < 300) return; const i = it.dataset.item === "magnet" ? "magnet" : +it.dataset.item; if (i !== "magnet" && ITEM[G.me.items[i]] && ITEM[G.me.items[i]].anvil) { if (G.phase === "plan" && !UI.sim && act(() => P.openAnvil(G.me, i))) { sfx("star"); UI.selItem = null; drawInv(); showChoice(); } return; } UI.selItem = UI.selItem === i ? null : i; drawInv(); return; }
    const sy = t.closest("[data-syn]"); if (sy) traitPop(sy.dataset.syn);
  }
  // ---------- souris et tactile sur le plateau ----------
  const ptr = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function unitAtCell(c, p) { p = p || G.me; if (!c) return null; if (c.bench != null) return p.bench[c.bench]; if (c.R >= 4) return p.board.find(x => x.r === c.R - 4 && x.c === c.C) || null; return null; }
  function pDown(e) {
    const [mx, my] = ptr(e);
    if (UI.car) { let b = null, bd = UI.L.hw * .7; (UI.carPos || []).forEach((q, i) => { if (!q) return; const d = Math.hypot(mx - q[0], my - (q[1] - UI.L.hw * .25)); if (d < bd) { bd = d; b = i; } }); UI.carSel = b; drawInfo(); carBar(); return; }
    if (who() !== G.me || (UI.locked && !UI.sim)) { const x = unitAtCell(cellAt(mx, my), who()); UI.sel = x && UI.sel !== x ? x : null; drawInfo(); if (!x && who() === G.me) avGo(mx, my); return; }
    if (UI.sim) { let best = null, bd = UI.L.hw * .6; UI.sim.units.forEach(u => { const q = UI.pos && UI.pos[u.id]; if (!q || !u.alive) return; const d = Math.hypot(mx - q[0], my - (q[1] - UI.L.hw * .25)); if (d < bd) { bd = d; best = u; } }); UI.selU = best ? best.id : null; drawInfo(); if (!best) avGo(mx, my); return; }
    if (G.phase !== "plan" && G.phase !== "post") return; const c = cellAt(mx, my), x = unitAtCell(c);
    if (UI.selItem != null && x) return useItem(UI.selItem, x);
    if (x) { UI.drag = { x, sx: mx, sy: my, mx, my, on: false, from: c }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} } else { UI.sel = null; drawInfo(); avGo(mx, my); }
  }
  function pMove(e) { const d = UI.drag; if (!d) return; const [mx, my] = ptr(e); d.mx = mx; d.my = my; if (!d.on && Math.hypot(mx - d.sx, my - d.sy) > 7) d.on = true; }
  function pUp(e) {
    const d = UI.drag; UI.drag = null; if (!d) return; const me = G.me, x = d.x;
    if (!d.on) { UI.sel = UI.sel === x ? null : x; drawInfo(); return; }
    const [mx, my] = ptr(e), el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el.closest(".pk-bot")) { UI.sel = x; return sellSel(); }
    const c = cellAt(mx, my); if (!c || (c.bench == null && c.R < 4)) return;
    const y = unitAtCell(c), fromBoard = me.board.includes(x); if (y === x) return;
    act(() => {
      if (c.bench != null) { if (fromBoard) { me.board.splice(me.board.indexOf(x), 1); if (y) { y.r = x.r; y.c = x.c; me.board.push(y); } me.bench[c.bench] = x; } else { const i = me.bench.indexOf(x); me.bench[i] = y || null; me.bench[c.bench] = x; } }
      else { const r = c.R - 4, cc = c.C; if (fromBoard) { if (y) { y.r = x.r; y.c = x.c; } x.r = r; x.c = cc; } else { if (!y && me.board.length >= P.cap(me)) return note(`Terrain plein : ${P.cap(me)} Pokémon au niveau ${me.lvl}.`); const i = me.bench.indexOf(x); if (y) { me.board.splice(me.board.indexOf(y), 1); me.bench[i] = y; } else me.bench[i] = null; x.r = r; x.c = cc; me.board.push(x); } }
    }); sfx("place");
  }
  // ---------- choix (badges, artefacts, safari) ----------
  function showChoice() {
    const old = $(".pk-modal"); if (old) old.remove(); const c = G && G.me.choices[0]; if (!c || UI.sim) return;
    const T = c.k === "anvil" ? [{ comp: "Enclume de composants", full: "Enclume d'objets", art: "Enclume d'artefacts" }[c.kind], "Choisis ce que tu forges."] : { badge: c.tier ? [`Amélioration <span class="pk-tier t${c.tier}">${TIERN[c.tier]}</span>`, "Son effet dure toute la partie. Tu en choisis 3 par partie."] : ["Choisis un badge", "Son effet dure toute la partie."], art: ["Butin du boss", "Choisis un artefact."], safari: ["Parc Safari", "Un Pokémon t'est offert, avec l'objet qu'il tient."] }[c.k];
    const card = (o, i) => c.k === "anvil" ? `<button class="pk-ch" data-pick="${i}">${itemImg(o, "big")}<b>${esc(ITEM[o].n)}</b><small>${esc(statTxt(ITEM[o]))}</small></button>` : c.k === "badge" ? `<button class="pk-ch${c.tier ? " pk-aug t" + c.tier : ""}" data-pick="${i}"><img class="pk-ii big" src="${base}${DIR}it/${BADGE[o][1]}.png" alt=""><b>${esc(BADGE[o][0])}</b><small>${esc(BADGE[o][2])}</small></button>` : c.k === "art" ? `<button class="pk-ch" data-pick="${i}">${itemImg(o, "big")}<b>${esc(ITEM[o].n)}</b><small>${esc(statTxt(ITEM[o]))}</small></button>` : `<button class="pk-ch" data-pick="${i}" style="--c:${COSTC[LINES[o.l].c]}">${portrait(LINES[o.l].ids[0], 64)}<b>${esc(MON[LINES[o.l].ids[0]].n)}</b><span>${synChips(LINES[o.l])}${clChip(LINES[o.l].cl)}</span><small>tient ${itemImg(o.it, "s")} ${esc(ITEM[o.it].n)}</small></button>`;
    const m = document.createElement("div"); m.className = "pk-modal"; m.innerHTML = `<div class="pk-mbox"><h2>${T[0]}</h2><p>${T[1]}</p><div class="pk-chs">${c.opts.map(card).join("")}</div>${c.k === "badge" && c.rr ? `<button class="pk-b small pk-rrch" data-a="rrch">🎲 Voir 3 autres choix (${c.rr} relance)</button>` : ""}</div>`; root.appendChild(m);
  }
  // set 3 : unités à débloquer
  const TIERN = { 1: "Argent", 2: "Or", 3: "Prisme" };
  function unlNews() { if (!P.R3 || !G || !G.me || G.me.dead) return; if (G.me.gift != null && G.round === 0) { const l = LINES[G.me.gift]; G.me.gift = null; banner(`${portrait(l.ids[0], 40)} <b>${esc(MON[l.ids[0]].n)}</b> t'est offert pour commencer<br><small>Il t'attend sur ton banc.</small>`, "evo", 3800); return; } const s = P.s3s(G.me); if (!s.nu.length) return; const L = s.nu.splice(0), l = LINES[L[0]]; sfx("star"); banner(`${portrait(l.ids[l.ids.length - 1], 40)} <b>Débloqué : ${esc(MON[l.ids[l.ids.length - 1]].n)}</b>${L.length > 1 ? ` et ${L.length - 1} autre${L.length > 2 ? "s" : ""}` : ""}<br><small>Il peut maintenant apparaître dans ta boutique.</small>`, "evo", 3600); }
  function showUnl() {
    const old = $(".pk-unl"); if (old) { old.remove(); return; } const me = G.me, L = P.LOCKED.slice().sort((a, b) => (P.isUnl(me, a.k) ? 1 : 0) - (P.isUnl(me, b.k) ? 1 : 0) || a.c - b.c), done = L.filter(l => P.isUnl(me, l.k)).length;
    const row = l => { const id = l.ids[l.ids.length - 1], u = P.isUnl(me, l.k), [a, b] = P.ulProg(me, l); return `<div class="pk-ul ${u ? "ok" : ""}" style="--c:${COSTC[l.c]}">${portrait(id, 44)}<div class="pk-ul-t"><b>${esc(MON[id].n)} <i class="pk-cost">${l.c}</i></b><span>${synChips(l)}${clChip(l.cl)}</span><small>${u ? "✓ Débloqué" : esc(l.lock.d)}</small></div>${u ? "" : `<div class="pk-ul-p"><i style="width:${Math.round(Math.min(1, a / b) * 100)}%"></i><em>${Math.min(a, b)} / ${b}</em></div>`}</div>`; };
    const m = document.createElement("div"); m.className = "pk-modal pk-unl"; m.innerHTML = `<div class="pk-mbox wide"><h2>🔓 Unités à débloquer <small>${done} / ${L.length}</small></h2><p>Ces Pokémon n'apparaissent dans ta boutique qu'une fois leur mission accomplie. Chaque joueur débloque les siens.</p><div class="pk-uls">${L.map(row).join("")}</div><button class="pk-b" data-a="unl">Fermer</button></div>`; root.appendChild(m);
  }
  function pickChoice(i) { P.choose(G.me, i); evoCheck(); drawAll(); showChoice(); }
  // ---------- combat ----------
  function go() {
    if (G && G.phase === "post" && !G.multi) return nextRound();
    if (!G || G.phase !== "plan" || UI.sim) return;
    if (G.multi) return netReady();
    if ($(".pk-modal")) return;
    if (UI.car) return; P.fillBoard(G.me); G.inFight = G.round; saveGame(); snapTeam(); sfx("go"); UI.sel = null; UI.selItem = null; UI.drag = null; UI.scout = null; const mine = P.prepareFights(); P.resolveOthers(mine);
    UI.mine = mine; UI.flip = false; UI.mySide = 0; UI.fx = []; UI.txt = []; UI.fade = {}; UI.hit = {}; UI.selU = null; UI.acc = 0; UI.overAt = 0; UI.sim = P.simInit(mine.A, mine.B, mine.seed, true); drawAll();
    banner((mine.b ? `Combat contre <b>${esc(mine.b.name)}</b>` : `<b>${esc(phaseName())}</b>`) + notesHTML(UI.sim), "vs", UI.sim.notes.length ? 3000 : 1300);
  }
  function endFight() {
    const S = UI.sim, f = UI.mine, me = G.me; G.inFight = null; P.resolveFight(f, S); tally(S, 0, S.win === 0); UI.lastSim = S; UI.lastSide = UI.mySide; UI.sim = null; UI.mine = null; UI.selU = null;
    if (me.hp <= 0 || G.players.filter(p => !p.dead && p.hp > 0).length <= 1) { G.phase = "post"; return nextRound(); }
    G.phase = "post"; UI.postAt = Date.now() + 7000; resBanner(me); drawAll();
  }
  function nextRound() {
    if (!G || G.phase !== "post") return; UI.postAt = 0; P.roundEnd(); if (G.phase === "over") return over();
    evoCheck(); drawAll(); if (!carStart()) showChoice();
  }
  function over() {
    if (!G.multi) dropSave(); else netForget(); UI.sim = null; UI.car = null; UI.locked = true; drawAll(); carBar();
    if (UI.gs && !UI.gs.done) { UI.gs.done = true; UI.lastSum = mkSum(); histAdd(UI.lastSum); return cine(UI.lastSum, () => endModal()); }
    endModal();
  }
  function endModal() {
    const me = G.me, pl = me.place || 1, L = G.players.slice().sort((a, b) => a.place - b.place); if (!raf) raf = requestAnimationFrame(frame);
    const m = document.createElement("div"); m.className = "pk-modal"; m.innerHTML = `<div class="pk-mbox"><h2>${pl === 1 ? "Victoire ! Tu es le Maître de l'Arène" : `Tu termines ${pl}ᵉ sur 8`}</h2><p>Partie terminée à l'étape ${G.info.st}-${G.info.k}.</p><div class="pk-rank">${L.map(p => `<div class="${p === me ? "me" : ""}"><b>${p.place}</b> ${esc(p.name)}</div>`).join("")}</div><div class="pk-mrow">${UI.lastSum ? `<button class="pk-b" data-a="cine">Revoir le résumé</button>` : ""}${G.multi ? "" : `<button class="pk-b big" data-a="again">Rejouer</button>`}<button class="pk-b ${G.multi ? "big" : ""}" data-a="menu">Menu</button></div></div>`; root.appendChild(m);
  }
  const resBanner = (me, ms) => { const l = me.last; if (!l) return; sfx(l.won ? "win" : "lose"); const lt = l.loot && l.loot.length ? `<div class="pk-loot">${l.loot.map(id => itemImg(id)).join("")}<br><small>Clique sur le terrain : ton Pokémon va le ramasser.</small></div>` : ""; banner(`${l.won ? "<b class='w'>Victoire !</b>" : `<b class='l'>Défaite</b> · −${l.dmg} PV`}${lt}`, l.won ? "win" : "lose", ms || 2200); };

  // ---------- multijoueur : l'hôte fait tourner la partie, les autres reçoivent l'état à chaque manche ----------
  const send = o => { if (NET.ch) NET.ch.send({ type: "broadcast", event: "m", payload: o }); };
  const NETK = () => "pk_net_" + TK + (API.uid || "x");
  const netMemo = () => { try { const o = JSON.parse(localStorage.getItem(NETK()) || "null"); return o && o.code && Date.now() - o.at < 3 * 3600e3 ? o : null; } catch (_) { return null; } };
  const netRemember = () => { if (NET.host || !NET.code) return; try { localStorage.setItem(NETK(), JSON.stringify({ code: NET.code, cid: NET.cid, at: Date.now() })); } catch (_) {} };
  const netForget = () => { NET.back = false; try { localStorage.removeItem(NETK()); } catch (_) {} };
  function netLeave() { clearTimeout(NET.tm); if (NET.ch && API && API.DB) { try { NET.ch.untrack(); API.DB.removeChannel(NET.ch); } catch (_) {} } NET.ch = null; NET.on = false; NET.started = false; NET.host = false; NET.members = {}; NET.got = {}; }
  function multiMenu() {
    cancelAnimationFrame(raf); raf = 0; const mem = netMemo();
    root.innerHTML = `<div class="pk-menu"><button class="pk-b ghost pk-quit" data-a="back">‹ Retour</button><h2>Multijoueur</h2>${mem ? `<div class="pk-mrow"><button class="pk-b big" data-a="net-back">Revenir dans la partie ${esc(mem.code)}</button></div><p class="pk-note">Tu avais quitté cette partie : un bot tient ta place en attendant.</p>` : ""}<p class="pk-sub">Jusqu'à 8 joueurs. Les places libres sont prises par des bots.</p>
      <div class="pk-mrow"><button class="pk-b big" data-a="net-create">Créer un salon</button></div>
      <div class="pk-mrow"><input id="pk-code" maxlength="4" placeholder="CODE" autocomplete="off" spellcheck="false"><button class="pk-b" data-a="net-join">Rejoindre</button></div></div>`;
    root.onclick = e => { const a = (e.target.closest("[data-a]") || {}).dataset; if (!a) return; if (a.a === "back") menu(); else if (a.a === "net-back" && mem) { NET.cid = mem.cid; NET.back = true; netJoin(mem.code, false); } else if (a.a === "net-create") { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ"; netJoin(Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(""), true); } else if (a.a === "net-join") { const c = $("#pk-code").value.trim().toUpperCase(); if (c.length === 4) netJoin(c, false); else note("Le code fait 4 lettres."); } };
  }
  function netJoin(code, host) {
    netLeave(); NET.code = code; NET.host = host; NET.on = true; NET.t0 = Date.now(); NET.at = Date.now();
    const ch = NET.ch = API.DB.channel("poke-" + TK + code, { config: { broadcast: { self: false }, presence: { key: NET.cid } } });
    ch.on("presence", { event: "sync" }, () => { const st = ch.presenceState(); NET.members = {}; Object.keys(st).forEach(k => { NET.members[k] = st[k][0]; }); netSync(); });
    ch.on("broadcast", { event: "m" }, e => { try { onMsg(e.payload); } catch (err) { console.error(err); } });
    ch.subscribe(s => { if (s === "SUBSCRIBED") ch.track({ name: API.name || "Joueur", host, started: false, at: NET.at, av: avGet() }); else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") note("Connexion au salon impossible."); });
    lobby(); setTimeout(() => { if (root && $(".pk-lobby")) lobby(); }, 4000);
  }
  const memList = () => Object.keys(NET.members).sort((a, b) => (NET.members[b].host ? 1 : 0) - (NET.members[a].host ? 1 : 0) || NET.members[a].at - NET.members[b].at);
  function lobby() {
    cancelAnimationFrame(raf); raf = 0; const M = memList(), hostId = M.find(k => NET.members[k].host), late = Date.now() - NET.t0 > 3500;
    root.innerHTML = `<div class="pk-menu pk-lobby"><button class="pk-b ghost pk-quit" data-a="back">‹ Quitter le salon</button><h2>Salon multijoueur</h2><p class="pk-sub">Code du salon</p><div class="pk-code">${esc(NET.code)}</div>
      <div class="pk-mem">${M.map(k => `<div class="${k === NET.cid ? "me" : ""}">${esc(NET.members[k].name)}${NET.members[k].host ? " <em>hôte</em>" : ""}</div>`).join("") || `<p class="pk-note">Connexion…</p>`}</div>
      ${NET.host ? `<p class="pk-note">Donne ce code aux autres joueurs, puis lance la partie quand tout le monde est là.</p><div class="pk-mrow"><label>Bots <select id="pk-diff"><option value="0.5" ${UI.diff === .5 ? "selected" : ""}>Faciles</option><option value="1" ${UI.diff === 1 ? "selected" : ""}>Normaux</option><option value="2" ${UI.diff === 2 ? "selected" : ""}>Difficiles</option></select></label><button class="pk-b big" data-a="net-start" ${M.length ? "" : "disabled"}>Lancer la partie (${Math.min(8, M.length)} joueur${M.length > 1 ? "s" : ""})</button></div>` : hostId ? `<p class="pk-note">${NET.members[hostId].started ? (NET.back ? "Reconnexion : tu reprends ta place dans un instant, au plus tard à la prochaine manche." : "Cette partie a déjà commencé.") : "En attente du lancement par l'hôte…"}</p>` : `<p class="pk-note">${late ? "Aucun salon ouvert avec ce code." : "Recherche du salon…"}</p>`}</div>`;
    root.onclick = e => { const a = (e.target.closest("[data-a]") || {}).dataset; if (!a) return; if (a.a === "back") { netLeave(); NET.back = false; multiMenu(); } else if (a.a === "net-start") hostStart(); };
    const d = $("#pk-diff"); if (d) d.onchange = () => { UI.diff = +d.value; };
  }
  function netSync() {
    if (!root || !NET.on) return;
    if ($(".pk-lobby")) return lobby();
    if (!G || !G.multi || G.phase === "over") return;
    if (NET.host) { let ch = false; G.players.forEach(p => { if (!p.bot && p.cid && p.cid !== NET.cid && !NET.members[p.cid]) { p.bot = true; p.left = true; ch = true; if (!p.dead) note(`${p.name} a quitté la partie : un bot prend sa place.`); } });
      G.players.forEach(p => { if (p.left && p.cid && NET.members[p.cid]) { p.left = false; p.bot = false; ch = true; note(`${p.name} est de retour.`); if (G.phase === "plan" && !(G.car && !G.car.done)) send({ t: "round", to: p.cid, g: JSON.parse(P.save()), plan: Math.max(8, Math.round(((NET.planEnd || 0) - Date.now()) / 1000)) }); } }); if (ch) { drawPlayers(); if (G.phase === "plan") hostCheck(); } }
    else if (NET.seenHost && !memList().some(k => NET.members[k].host)) { note("L'hôte a quitté la partie."); netForget(); menu(); }
    if (memList().some(k => NET.members[k].host)) NET.seenHost = true;
  }
  function hostStart() {
    const M = memList().slice(0, 8); if (!M.includes(NET.cid)) return note("Connexion en cours, réessaie dans un instant.");
    NET.started = true; NET.seenHost = true; NET.ch.track({ name: API.name || "Joueur", host: true, started: true, at: NET.at, av: avGet() });
    G = P.newGame({ diff: UI.diff || 1, humans: M.map(k => ({ cid: k, name: NET.members[k].name, av: NET.members[k].av })), me: NET.cid }); UI.gs = newGs(); enter(); hostRound();
  }
  function hostRound() {
    if (G.car && !G.car.done) return carStep();
    const plan = G.info.st === 1 ? 30 : 40; NET.got = {}; NET.lockR = -1; NET.planEnd = Date.now() + plan * 1000;
    const msg = { t: "round", g: JSON.parse(P.save()), plan }; send(msg); clientRound(msg, true);
    clearTimeout(NET.tm); NET.tm = setTimeout(hostLock, plan * 1000 + 3000);
  }
  function hostCheck() { if (!NET.host || !G || G.phase !== "plan") return; const need = G.players.filter(p => !p.bot && !p.dead && p.cid && (p.cid === NET.cid || NET.members[p.cid])); if (need.every(p => NET.got[p.cid])) hostLock(); else drawPlayers(); }
  function hostLock() {
    if (!NET.host || !G || NET.lockR === G.round || G.phase !== "plan") return; NET.lockR = G.round; clearTimeout(NET.tm);
    G.players.forEach(p => { if (!p.bot && !p.dead) while (p.choices.length) P.choose(p, 0); });
    P.prepareFights(); G.fights.forEach(f => { f.S = P.simRun(f.A, f.B, f.seed); });
    const hf = G.fights.filter(f => !f.a.bot || (f.b && !f.b.bot && !f.ghost)), dur = Math.min(46, Math.max(3, ...hf.map(f => f.S.t)));
    const spec = T => ({ badges: T.badges, st: T.st, units: T.units.map(u => u.wild ? u : { l: u.l, rk: u.rk, it: u.it, r: u.r, c: u.c, champ: !!u.champ }) });
    const msg = { t: "fight", r: G.round, dur, players: G.players.map(P.strip), fights: G.fights.map(f => ({ a: f.a.id, b: f.b ? f.b.id : null, ghost: !!f.ghost, A: spec(f.A), B: spec(f.B), seed: f.seed })) };
    send(msg); clientFight(msg, true); NET.tm = setTimeout(hostResolve, dur * 1000 + 3500);
  }
  function hostResolve() {
    if (!NET.host || !G || G.phase !== "fight") return; G.fights.forEach(f => P.resolveFight(f, f.S)); P.roundEnd();
    if (UI.sim && UI.mine && !UI.mine.spect) tally(UI.sim, UI.mySide, G.me.last ? !!G.me.last.won : null);
    if (G.phase === "over") { send({ t: "over", g: JSON.parse(P.save()) }); over(); } else hostRound();
  }
  function onMsg(m) {
    if (!m || !NET.on) return;
    if (NET.host) { if (m.t === "carpick" && G && G.car && !G.car.done) { const p = P.carTurn(); if (p && p.cid === m.cid && G.car.opts[m.i] && G.car.opts[m.i].by == null) { clearTimeout(UI.carTm); P.carPick(p.id, m.i); carStep(); } return; }
      if (m.t === "state" && G && G.phase === "plan" && m.r === G.round) { const p = G.players.find(q => q.cid === m.cid); if (p && !p.dead && !p.bot) { P.applyState(p, m.p); NET.got[m.cid] = 1; hostCheck(); } } return; }
    if (m.t === "round") { if (m.to && m.to !== NET.cid) return; if (m.g.players.some(p => p.cid === NET.cid)) clientRound(m, false); }
    else if (m.t === "car") { if (!G || !G.multi) return; const turn0 = UI.car ? UI.car.turn : -1; UI.car = m.car; if (m.car.turn !== turn0) { UI.carDl = Date.now() + 15000; if (turn0 >= 0) sfx("place"); } if (UI.carSel != null && m.car.opts[UI.carSel] && m.car.opts[UI.carSel].by != null) UI.carSel = null; carBar(); drawInfo(); }
    else if (m.t === "fight") { if (G && G.multi && m.r === G.round) clientFight(m, false); }
    else if (m.t === "over") { if (!G || !G.multi) return; if (UI.sim && UI.mine && !UI.mine.spect) { const l = (m.g.players.find(p => p.cid === NET.cid) || {}).last; tally(UI.sim, UI.mySide, l ? !!l.won : null); } G = P.setG(m.g, NET.cid); G.phase = "over"; over(); }
  }
  function clientRound(msg, isHost) {
    if (!isHost) { const first = !G || !G.multi || !$("#pk-round"); if (UI.sim && UI.mine && !UI.mine.spect && msg.g.players.some(p => p.cid === NET.cid)) { const l = (msg.g.players.find(p => p.cid === NET.cid) || {}).last; tally(UI.sim, UI.mySide, l ? !!l.won : null); } G = P.setG(msg.g, NET.cid); G.phase = "plan"; NET.seenHost = true; NET.back = false; netRemember(); if (first) { UI.gs = newGs(); enter(); } }
    UI.car = null; UI.carSel = null; carBar();
    const old = $(".pk-modal"); if (old) old.remove();
    if (UI.sim) { UI.lastSim = UI.sim; UI.lastSide = UI.mySide; } UI.sim = null; UI.mine = null; UI.sel = null; UI.selU = null; UI.selItem = null; UI.drag = null; UI.flip = false; UI.mySide = 0; UI.deadline = Date.now() + msg.plan * 1000; const me = G.me; UI.locked = !!me.dead;
    if (UI.scout != null && !G.players.some(p => p.id === UI.scout && !p.dead)) UI.scout = null;
    if (me.dead) banner(`Tu es éliminé (${me.place}ᵉ). Clique sur un dresseur pour regarder son terrain.`, "lose", 4000); else if (G.round > 0) resBanner(me);
    evoCheck(); drawAll(); showChoice();
  }
  function netReady() {
    if (!G || !G.multi || UI.locked || G.phase !== "plan" || UI.sim) return; const me = G.me; if (me.dead) return;
    while (me.choices.length) P.choose(me, 0); const m = $(".pk-modal"); if (m) m.remove(); evoCheck(); P.fillBoard(me);
    UI.locked = true; UI.drag = null; UI.selItem = null;
    if (NET.host) { NET.got[NET.cid] = 1; drawAll(); hostCheck(); } else { send({ t: "state", cid: NET.cid, r: G.round, p: P.strip(me) }); drawAll(); }
  }
  function clientFight(msg, isHost) {
    const me = G.me; if (!isHost) { msg.players.forEach(np => { const i = G.players.findIndex(p => p.id === np.id); if (i >= 0 && G.players[i] !== me) G.players[i] = np; }); G.phase = "fight"; }
    snapTeam(); const m = $(".pk-modal"); if (m) m.remove(); const pl = id => G.players.find(p => p.id === id), hum = id => id != null && !pl(id).bot;
    const f = msg.fights.find(q => q.a === me.id || (q.b === me.id && !q.ghost)) || msg.fights.find(q => hum(q.a) || (hum(q.b) && !q.ghost)) || msg.fights[0]; if (!f) return;
    UI.locked = true; UI.drag = null; UI.sel = null; UI.selItem = null; UI.flip = f.b === me.id && !f.ghost; UI.mySide = UI.flip ? 1 : 0;
    UI.mine = { a: pl(f.a), b: f.b != null ? pl(f.b) : null, net: true, spect: f.a !== me.id && !UI.flip };
    UI.fx = []; UI.txt = []; UI.fade = {}; UI.hit = {}; UI.selU = null; UI.acc = 0; UI.overAt = 0; UI.speed = 1;
    UI.sim = P.simInit(P.mkTeam(f.A.units, f.A.badges, f.A.st), P.mkTeam(f.B.units, f.B.badges, f.B.st), f.seed, true); UI.sim.units.forEach(u => { u.dir = u.side === UI.mySide ? 4 : 0; });
    drawAll(); const opp = UI.flip ? UI.mine.a : UI.mine.b; banner((UI.mine.spect ? `Tu regardes <b>${esc(UI.mine.a.name)}</b>` : opp ? `Combat contre <b>${esc(opp.name)}</b>` : `<b>${esc(phaseName())}</b>`) + notesHTML(UI.sim), "vs", UI.sim.notes.length ? 3000 : 1300);
  }
  W.PokeArena = { open, close, _t: { cine, history, carChoose, get G() { return G; }, UI, NET, go, start, P, netJoin, hostStart, netReady } };
})();
