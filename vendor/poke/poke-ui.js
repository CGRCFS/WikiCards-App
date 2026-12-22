/* Poké Arena : affichage (plateau animé en canvas, boutique, objets, écrans). Le moteur est dans poke-core.js. */
(function () {
  "use strict";
  const W = window, P = W.PokeCore, { LINES, MON, ITEM, TFR, TCOL, BADGE, SYN, SYNT, ROLE, COMPK, RECIPE } = P;
  const base = (document.currentScript && document.currentScript.src || "").replace(/poke-ui\.js.*$/, "");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
  const $ = s => root.querySelector(s);
  let API = null, root = null, cv = null, cx = null, G = null, raf = 0;
  const NET = { ch: null, code: "", cid: Math.random().toString(36).slice(2, 10), host: false, members: {}, got: {}, tm: 0, on: false, started: false, lockR: -1 };
  const UI = { scout: null, locked: false, flip: false, mySide: 0, deadline: 0, sel: null, selItem: null, drag: null, sim: null, mine: null, speed: 1, fx: [], txt: [], fade: {}, evo: [], L: null, bgc: null, t0: 0, acc: 0, last: 0, hover: null, busy: false, diff: 1 };
  const COSTC = ["#9aa4b5", "#35c46f", "#3b8cf6", "#b65cf2", "#f5b301"];

  // ---------- images ----------
  const IMG = {};
  const img = src => { let i = IMG[src]; if (!i) { i = IMG[src] = new Image(); i.onload = () => { i.ok = true; }; i.src = base + src; } return i; };
  const sprite = id => img("sp/" + id + ".png");
  const itSrc = id => base + "it/" + (id === "magnet" ? "magnet" : ITEM[id].img) + ".png";
  const portrait = (id, sz) => `<i class="pk-por" style="--p:${MON[id].p};--s:${sz}px"></i>`;
  const chips = ts => ts.map(t => `<b class="pk-ty" style="background:${TCOL[t]}">${TFR[t]}</b>`).join("");
  const roleChip = r => ROLE[r] ? `<b class="pk-role r-${r}" title="${esc(ROLE[r].d)}">${ROLE[r].n}</b>` : "";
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
    const hw = Math.min(w / 7.9, h / 7.45), bw = hw * 7.5, ox = (w - bw) / 2, oy = Math.max(6, (h - hw * 7.25) / 2);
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
  function drawMon(id, anim, dir, x, y, z, o) {
    o = o || {}; const im = sprite(id), a = MON[id].a, m = a[anim] || a.Idle;
    if (o.shadow !== false) { cx.fillStyle = "rgba(0,0,0,.28)"; cx.beginPath(); cx.ellipse(x, y + 2 * z, 9 * z * (o.big || 1), 3.6 * z * (o.big || 1), 0, 0, 7); cx.fill(); }
    if (!im.ok) return;
    const fw = m[1], fh = m[2], f = frameOf(m, o), zz = z * (o.big || 1), dx = Math.round(x - fw * zz / 2), dy = Math.round(y - fh * zz / 2 - 5 * zz - (o.lift || 0));
    if (o.alpha != null) cx.globalAlpha = o.alpha;
    cx.drawImage(im, f * fw, m[0] + dir * fh, fw, fh, dx, dy, fw * zz, fh * zz);
    if (o.flash) { cx.globalCompositeOperation = "lighter"; cx.globalAlpha = o.flash * (o.alpha == null ? 1 : o.alpha); cx.drawImage(im, f * fw, m[0] + dir * fh, fw, fh, dx, dy, fw * zz, fh * zz); cx.globalCompositeOperation = "source-over"; }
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
    if (UI.drag && UI.drag.on) { cx.save(); for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) { const [x, y] = hpos(4 + r, c); hexPath(cx, x, y, L.hw / Math.sqrt(3) * .96); cx.fillStyle = "rgba(255,255,255,.1)"; cx.fill(); } const c = cellAt(UI.drag.mx, UI.drag.my); if (c && (c.bench != null || c.R >= 4)) { const [x, y] = c.bench != null ? bpos(c.bench) : hpos(c.R, c.C); cx.strokeStyle = "#fff"; cx.lineWidth = 3; if (c.bench != null) { cx.beginPath(); cx.ellipse(x, y + L.hw * .12, L.bs * .42, L.bs * .2, 0, 0, 7); cx.stroke(); } else { hexPath(cx, x, y, L.hw / Math.sqrt(3) * .96); cx.stroke(); } } cx.restore(); }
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
    const top = py - L.hw * .6; starsAt(x.rk, px, top, Math.max(10, L.hw * .17));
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
    if (UI.hit[u.id] != null && t - UI.hit[u.id] < .12) o.flash = .7;
    if (!u.alive) { o.alpha = Math.max(0, 1 - (t - fd) / .6); anim = "Hurt"; o.p = .9; o.shadow = false; }
    else if (u.untarg > t) o.alpha = .45;
    if (u.act === "cast" && u.alive) { cx.save(); cx.globalCompositeOperation = "lighter"; const p = Math.min(1, (t - u.actT) / u.actD), g = cx.createRadialGradient(x, y - L.hw * .25, 0, x, y - L.hw * .25, L.hw * .6); g.addColorStop(0, TCOL[u.atype] || "#fff"); g.addColorStop(1, "rgba(0,0,0,0)"); cx.globalAlpha = .75 * (1 - p); cx.fillStyle = g; cx.beginPath(); cx.arc(x, y - L.hw * .25, L.hw * .6, 0, 7); cx.fill(); cx.restore(); }
    if (UI.selU === u.id) { cx.strokeStyle = "#ffe066"; cx.lineWidth = 2.5; cx.beginPath(); cx.ellipse(x, y + 2 * L.z, 13 * L.z * big, 5.5 * L.z * big, 0, 0, 7); cx.stroke(); }
    drawMon(u.mid, anim, dir, x, y, L.z, o);
    if (!u.alive) return;
    const w = L.hw * .62 * (u.boss ? 1.5 : 1), top = y - L.hw * (u.boss ? .98 : .66) - q[2], tot = u.hpm + u.sh;
    bar(x, top, w, Math.max(4, L.hw * .07), u.hp / tot + u.sh / tot, u.side !== UI.mySide ? "#ff6b6b" : "#4ade80", u.sh / tot);
    if (u.mmax) bar(x, top + Math.max(4, L.hw * .07) + 2, w, Math.max(2.5, L.hw * .035), u.mana / u.mmax, "#5bb8ff", 0);
    if (!u.wild) starsAt(u.rk, x - w / 2 - L.hw * .02, top + L.hw * .08, Math.max(9, L.hw * .14));
    let sx = x + w / 2 + 5; if (u.burn > t) { cx.fillStyle = "#ff8a3c"; cx.beginPath(); cx.arc(sx, top + 3, 3.5, 0, 7); cx.fill(); sx += 9; } if (u.psn > t) { cx.fillStyle = "#b46cf0"; cx.beginPath(); cx.arc(sx, top + 3, 3.5, 0, 7); cx.fill(); }
    if (u.stun > t) label(({ dodo: "Zz", gel: "❄", para: "⚡" })[u.stk] || "✶", x, top - 5, "#bfe3ff", Math.max(11, L.hw * .18), true);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame); if (!cv || !UI.L || !G) return;
    const L = UI.L; if (!UI.bgc) drawBg();
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(UI.bgc, 0, 0); cx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); cx.imageSmoothingEnabled = false;
    const dt = Math.min(.1, (now - (UI.last || now)) / 1000); UI.last = now; const sc = who() !== G.me;
    if (G.multi && G.phase === "plan" && !UI.sim) { const left = Math.max(0, Math.ceil((UI.deadline - Date.now()) / 1000)), el = $("#pk-timer"); if (el && el.textContent !== String(left)) { el.textContent = left; el.classList.toggle("low", left <= 5); } if (left <= 0 && !UI.locked) netReady(); }
    if (UI.sim) {
      const S = UI.sim; if (!S.over) { UI.acc += dt * UI.speed; let n = 0; while (UI.acc >= P.DT && !S.over && n++ < 12) { P.step(S); UI.acc -= P.DT; } if (S.over) { UI.overAt = now; } if (now - (UI.dmgT || 0) > 450) { UI.dmgT = now; drawDmg(); } }
      else if (UI.overAt && now - UI.overAt > 1100) { UI.overAt = 0; if (G.multi) banner("Combat terminé · en attente des autres dresseurs…", "", 6000); else endFight(); }
      if (UI.sim && !sc) drawFight(now); else if (UI.sim) { UI.sim.ev.length = 0; drawPlan(now); }
    } else if (G.phase !== "over" || sc) drawPlan(now);
  }

  // ---------- interface ----------
  function open(api) {
    API = api || {}; close();
    root = document.createElement("div"); root.className = "pk"; document.body.appendChild(root); document.body.classList.add("pk-on");
    W.addEventListener("resize", onResize); W.addEventListener("keydown", onKey); W.addEventListener("pointermove", itMove); W.addEventListener("pointerup", itUp); W.addEventListener("pointercancel", itUp);
    menu();
  }
  function close() { netLeave(); cancelAnimationFrame(raf); raf = 0; if (UI.ro) { UI.ro.disconnect(); UI.ro = null; } W.removeEventListener("resize", onResize); W.removeEventListener("keydown", onKey); W.removeEventListener("pointermove", itMove); W.removeEventListener("pointerup", itUp); W.removeEventListener("pointercancel", itUp); if (root) root.remove(); root = null; cv = null; G = null; UI.sim = null; document.body.classList.remove("pk-on"); }
  const onResize = () => { if (cv) layout(); };
  function onKey(e) { if (!root || !G || G.phase !== "plan" || UI.locked || !$("#pk-round") || $(".pk-modal") || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase(); if (k === " ") { e.preventDefault(); go(); } else if (k === "d") act(() => P.reroll(G.me)); else if (k === "f") act(() => P.buyXp(G.me)); else if (k === "e" && UI.sel) sellSel(); }
  function menu() {
    cancelAnimationFrame(raf); raf = 0; G = null; UI.sim = null; netLeave(); const sv = peekSave();
    root.innerHTML = `<div class="pk-menu"><button class="pk-b ghost pk-quit" data-a="quit">✕ Quitter</button>
      <div class="pk-logo"><span>POKÉ</span><b>ARENA</b></div><p class="pk-sub">Recrute, fais évoluer, combine les types. 8 dresseurs, un seul vainqueur.</p>
      <div class="pk-parade">${[6, 9, 3, 26, 94, 149, 448, 282].map((id, i) => `<canvas data-id="${id}" width="96" height="96" style="animation-delay:${i * .12}s"></canvas>`).join("")}</div>
      ${sv ? `<div class="pk-mrow"><button class="pk-b big" data-a="resume">Reprendre la partie <small>étape ${sv.st}-${sv.k} · ♥ ${sv.hp}</small></button></div>` : ""}
      <div class="pk-mrow"><label>Difficulté <select id="pk-diff"><option value="0.5">Facile</option><option value="1" selected>Normale</option><option value="2">Difficile</option></select></label><button class="pk-b ${sv ? "" : "big"}" data-a="play">Nouvelle partie solo</button><button class="pk-b" data-a="multi" ${API.DB ? "" : "disabled"}>Multijoueur</button></div>
      <div class="pk-mrow"><button class="pk-b" data-a="roles">Rôles</button><button class="pk-b" data-a="types">Classes et types</button><button class="pk-b" data-a="items">Objets</button><button class="pk-b" data-a="dex">Pokémon du set</button><button class="pk-b" data-a="credits">Crédits</button></div>
      <p class="pk-note">${esc(P.SET.name)} · version de test réservée aux admins</p></div>`;
    root.onclick = e => { const a = (e.target.closest("[data-a]") || {}).dataset; if (!a) return; if (a.a === "quit") close(); else if (a.a === "play") { if (!sv || confirm("Une partie est en cours. La remplacer par une nouvelle ?")) start(+$("#pk-diff").value); } else if (a.a === "resume") start(0, true); else if (a.a === "multi") multiMenu(); else guide(a.a); };
    // petite parade animée
    const cs = [...root.querySelectorAll(".pk-parade canvas")]; const tick = now => { if (!root || !$(".pk-parade")) return; raf = requestAnimationFrame(tick); cs.forEach(c => { const g = c.getContext("2d"), id = c.dataset.id, im = sprite(id), m = MON[id].a.Walk; g.clearRect(0, 0, 96, 96); if (!im.ok) return; g.imageSmoothingEnabled = false; const f = frameOf(m, { loop: now / 1000 }); g.drawImage(im, f * m[1], m[0], m[1], m[2], 48 - m[1], 52 - m[2], m[1] * 2, m[2] * 2); }); }; raf = requestAnimationFrame(tick);
  }
  // ---------- sauvegarde (partie solo, sur cet appareil) ----------
  const SAVEK = () => "pk_save_v1_" + (API.uid || "x");
  function saveGame() { if (!G || G.multi || G.phase !== "plan") return; try { localStorage.setItem(SAVEK(), P.save()); } catch (_) {} }
  function dropSave() { try { localStorage.removeItem(SAVEK()); } catch (_) {} }
  function peekSave() { try { const o = JSON.parse(localStorage.getItem(SAVEK()) || "null"); if (!o || !o.players || o.v !== ("1:" + P.SET.name + ":" + LINES.length)) return null; const i = P.roundInfo(o.round); return { st: i.st, k: i.k, hp: o.players[0].hp }; } catch (_) { return null; } }
  function guide(k) {
    let h = "";
    if (k === "roles") h = `<h2>Rôles</h2><p class="pk-note">Chaque Pokémon a un rôle, repris de TFT. Le rôle fixe son gabarit (PV, défenses, portée) et sa façon de gagner des PP.</p><div class="pk-glist">${Object.keys(ROLE).map(r => `<div class="pk-gt">${roleChip(r)}<div><p>${esc(ROLE[r].d)}</p><small>${LINES.filter(l => l.role === r).map(l => MON[l.ids[l.ids.length - 1]].n).join(", ")}</small></div></div>`).join("")}</div>`;
    else if (k === "types") h = `<h2>Classes</h2><p class="pk-note">Chaque Pokémon a une classe en plus de ses types. Les classes comptent comme les types : une seule fois par Pokémon différent sur le terrain.</p><div class="pk-glist">${P.CLK.map(t => `<div class="pk-gt">${clChip(t)}<div>${SYNT[t].map((n, i) => `<p><b>${n}</b> ${esc(SYN[t][1](SYN[t][0][SYNT[t].length < 3 && i === SYNT[t].length - 1 ? 2 : i]))}</p>`).join("")}<small>${LINES.filter(l => l.cl === t).map(l => MON[l.ids[l.ids.length - 1]].n).join(", ")}</small></div></div>`).join("")}</div><h2>Types</h2><p class="pk-note">Chaque Pokémon différent sur le terrain compte pour ses types. Un coup super efficace fait 25 % de dégâts en plus, un coup peu efficace 20 % en moins.</p><div class="pk-glist">${P.TYPES.map(t => `<div class="pk-gt"><b class="pk-ty" style="background:${TCOL[t]}">${TFR[t]}</b><div>${SYNT[t].map((n, i) => `<p><b>${n}</b> ${esc(SYN[t][1](SYN[t][0][SYNT[t].length < 3 && i === SYNT[t].length - 1 ? 2 : i]))}</p>`).join("")}<small>${LINES.filter(l => l.ids.some(i => MON[i].t.includes(t))).map(l => MON[l.ids[l.ids.length - 1]].n).join(", ")}</small></div></div>`).join("")}</div>`;
    else if (k === "items") { const C = P.COMPK; h = `<h2>Objets</h2><p class="pk-note">Deux composants donnés au même Pokémon fusionnent en un objet. Un Pokémon porte 3 objets au maximum.</p><div class="pk-gi">${C.map(id => `<div class="pk-gic">${itemImg(id)}<b>${esc(ITEM[id].n)}</b><small>${esc(statTxt(ITEM[id]))}</small></div>`).join("")}</div><h3>Recettes</h3><div class="pk-glist two">${Object.values(ITEM).filter(i => i.mk).map(i => `<div class="pk-gr">${itemImg(i.id)}<div><b>${esc(i.n)}</b> <span class="pk-mk">${itemImg(i.mk[0], "s")}+${itemImg(i.mk[1], "s")}</span><small>${esc(statTxt(i))}</small></div></div>`).join("")}</div><h3>Artefacts (récompenses de boss)</h3><div class="pk-glist two">${P.ARTK.map(id => `<div class="pk-gr">${itemImg(id)}<div><b>${esc(ITEM[id].n)}</b><small>${esc(statTxt(ITEM[id]))}</small></div></div>`).join("")}</div>`; }
    else if (k === "dex") h = `<h2>Pokémon du set</h2><p class="pk-note">Trois exemplaires identiques fusionnent : le Pokémon monte d'un rang et évolue s'il le peut.</p>${[1, 2, 3, 4, 5].map(c => `<h3 style="color:${COSTC[c - 1]}">Coût ${c}</h3><div class="pk-glist two">${LINES.filter(l => l.c === c).map(l => `<div class="pk-gr">${l.ids.map(i => portrait(i, 40)).join("")}<div><b>${l.ids.map(i => esc(MON[i].n)).join(" → ")}</b><br>${roleChip(l.role)}${clChip(l.cl)}${chips(MON[l.ids[l.ids.length - 1]].t)}<small><b>${esc(l.mv[0])}</b> · ${esc(P.mvDesc(l.mv, MON[l.ids[0]].t[0], [1, 2, 3].map(k => P.statOf(l, k).pw)))}</small></div></div>`).join("")}</div>`).join("")}`;
    else h = `<h2>Crédits</h2><p>Sprites et portraits : <b>PMD Sprite Collab</b> (sprites.pmdcollab.org), sous licence CC BY-NC 4.0. Auteurs des planches utilisées : ${P.SET && W.POKE_DATA.credits.map(esc).join(", ")}.</p><p>Données et icônes d'objets : <b>PokéAPI</b> (pokeapi.co).</p><p>Pokémon et les noms de Pokémon sont des marques de Nintendo, Creatures Inc. et GAME FREAK inc. Projet de fans privé, non commercial, sans lien avec ces sociétés.</p>`;
    root.innerHTML = `<div class="pk-guide"><button class="pk-b ghost" data-a="back">‹ Retour</button>${h}</div>`;
    root.onclick = e => { if (e.target.closest("[data-a=back]")) menu(); };
  }
  const statTxt = I => { const s = I.st || {}, L = []; if (s.hp) L.push(`+${s.hp} PV`); if (s.atk) L.push(`+${s.atk} % d'attaque`); if (s.ap) L.push(`+${s.ap} % de puissance de capacité`); if (s.as) L.push(`+${s.as} % de vitesse d'attaque`); if (s.def) L.push(`+${s.def} Déf.`); if (s.sdf) L.push(`+${s.sdf} Déf. Spé.`); if (s.mana) L.push(`commence avec ${s.mana} PP`); if (s.crit) L.push(`+${s.crit} % de coups critiques`); if (s.vamp) L.push(`se soigne de ${s.vamp} % des dégâts infligés`); if (s.dodge) L.push(`esquive ${s.dodge} % des attaques de base`); const t = L.join(", ").replace(/\.$/, ""); return (t ? t.charAt(0).toUpperCase() + t.slice(1) + ". " : "") + (I.fx || I.use ? I.tip.charAt(0).toUpperCase() + I.tip.slice(1) + "." : ""); };

  function start(diff, resume) {
    if (resume) { let str = null; try { str = localStorage.getItem(SAVEK()); } catch (_) {} G = str && P.load(str); if (!G) { dropSave(); note("Sauvegarde illisible."); return menu(); } UI.diff = G.diff; }
    else { UI.diff = diff; G = P.newGame({ diff, name: API.name || "Toi" }); }
    enter(); showChoice();
  }
  function enter() {
    cancelAnimationFrame(raf); UI.sim = null; UI.mine = null; UI.sel = null; UI.selItem = null; UI.fx = []; UI.txt = []; UI.fade = {}; UI.hit = {}; UI.evo = []; UI.last = 0; UI.lastSim = null; UI.dmgFoe = false; UI.scout = null; UI.locked = false; UI.flip = false; UI.mySide = 0; UI.speed = 1;
    root.innerHTML = `<div class="pk-game">
      <div class="pk-top"><button class="pk-b ghost small" data-a="leave">✕</button><div class="pk-round" id="pk-round"></div><div class="pk-dots" id="pk-dots"></div><div class="pk-timer" id="pk-timer" ${G.multi ? "" : "hidden"}></div><span class="pk-sp"></span><div class="pk-hpme" id="pk-hpme"></div><button class="pk-b small" data-a="mute" id="pk-mute" title="Son">${SF.vol ? "🔊" : "🔇"}</button><button class="pk-b small pk-plb" data-a="pl">Joueurs</button>${G.multi ? "" : `<button class="pk-b small" data-a="speed" id="pk-speed">×1</button>`}</div>
      <div class="pk-mid"><aside class="pk-syn" id="pk-syn"></aside><div class="pk-stage"><canvas id="pk-cv"></canvas><div class="pk-scout" id="pk-scout" hidden></div><div class="pk-info" id="pk-info" hidden></div><div class="pk-banner" id="pk-banner" hidden></div></div><aside class="pk-pl" id="pk-pl"><div id="pk-pl-list"></div><div class="pk-dmgbox" id="pk-dmg"></div></aside></div>
      <div class="pk-inv" id="pk-inv"></div>
      <div class="pk-bot"><div class="pk-eco" id="pk-eco"></div><div class="pk-shop" id="pk-shop"></div><button class="pk-b go" data-a="go" id="pk-go">Combat !</button></div></div>`;
    cv = $("#pk-cv"); cx = cv.getContext("2d");
    root.onclick = onClick; root.onpointerdown = itDown;
    cv.addEventListener("pointerdown", pDown); cv.addEventListener("pointermove", pMove); cv.addEventListener("pointerup", pUp); cv.addEventListener("pointercancel", () => { UI.drag = null; });
    drawAll(); layout(); if (UI.ro) UI.ro.disconnect(); if (W.ResizeObserver) { UI.ro = new ResizeObserver(() => { if (cv) layout(); }); UI.ro.observe(cv.parentNode); }
    raf = requestAnimationFrame(frame);
  }
  function drawAll() { if (!root || !G || !$("#pk-round")) return; drawTop(); drawSyn(); drawPlayers(); drawInv(); drawEco(); drawShop(); drawInfo(); drawScout(); drawDmg(); if (!G.multi && G.phase === "plan" && !UI.sim) saveGame(); }
  function drawScout() { const el = $("#pk-scout"), p = who(); if (!el) return; if (p === G.me) { el.hidden = true; return; } el.hidden = false; el.innerHTML = `<span>Terrain de <b>${esc(p.name)}</b> · niveau ${p.lvl} · <span class="pk-heart">♥</span> ${Math.max(0, p.hp)}</span><button class="pk-b small" data-a="unscout">Revenir à mon terrain</button>`; }
  const phaseName = () => { const i = G.info; return i.boss != null ? "Boss : " + P.SET.boss[i.boss].name : i.pve != null ? "Pokémon sauvages" : "Combat de dresseurs"; };
  function drawTop() {
    const i = G.info, me = G.me, opp = UI.mine && (UI.flip ? UI.mine.a : UI.mine.b);
    $("#pk-round").innerHTML = `<b>${i.st}-${i.k}</b> <span>${UI.sim ? (UI.mine.spect ? esc(UI.mine.a.name) + " contre " + esc(UI.mine.b ? UI.mine.b.name : phaseName()) : opp ? "contre " + esc(opp.name) : phaseName()) : "Préparation · " + (P.nextFoe(me) ? "prochain adversaire : " + esc(P.nextFoe(me).name) : phaseName())}</span>`;
    $("#pk-dots").innerHTML = Array.from({ length: i.n }, (_, k) => { const inf = P.roundInfo(G.round - (i.k - 1) + k); return `<i class="${k + 1 === i.k ? "on" : k + 1 < i.k ? "done" : ""} ${inf.boss != null ? "boss" : inf.pve != null ? "pve" : ""}" title="${inf.boss != null ? "Boss" : inf.pve != null ? "Pokémon sauvages" : "Combat de dresseurs"}"></i>`; }).join("");
    $("#pk-hpme").innerHTML = `<span class="pk-heart">♥</span> <b>${Math.max(0, me.hp)}</b>`;
    const go = $("#pk-go"), tm = $("#pk-timer"); if (tm) tm.hidden = !(G.multi && G.phase === "plan" && !UI.sim);
    go.disabled = !!UI.sim || UI.locked || G.phase !== "plan"; go.textContent = me.dead ? "Éliminé" : UI.sim ? "Combat en cours" : G.multi ? (UI.locked ? "Prêt ✓" : "Prêt") : "Combat !";
  }
  function drawSyn() {
    const n = P.traitsOf(who().board), L = Object.keys(n).sort((a, b) => (P.tier(b, n[b]) - P.tier(a, n[a])) || n[b] - n[a]);
    $("#pk-syn").innerHTML = L.length ? L.map(t => { const ti = P.tier(t, n[t]), T = SYNT[t]; return `<div class="pk-sy ${ti >= 0 ? "on" : ""}" data-syn="${t}" style="--c:${TCOL[t]}"><b class="pk-syn-n">${n[t]}</b><div><span>${TFR[t]}</span><small>${T.map((v, i) => `<i class="${i <= ti ? "ok" : ""}">${v}</i>`).join(" · ")}</small></div></div>`; }).join("") : `<p class="pk-note">${who() === G.me ? "Place des Pokémon sur le terrain : leurs types s'additionnent ici." : "Aucun Pokémon sur ce terrain."}</p>`;
  }
  function drawPlayers() {
    const L = G.players.slice().sort((a, b) => (a.dead ? 1 : 0) - (b.dead ? 1 : 0) || b.hp - a.hp || a.place - b.place);
    const nx = G.phase === "plan" && !UI.sim ? P.nextFoe(G.me) : null; $("#pk-pl-list").innerHTML = L.map(p => { const best = p.board.slice().sort((a, b) => LINES[b.l].c * b.rk - LINES[a.l].c * a.rk)[0], rd = G.multi && !p.bot && !p.dead && G.phase === "plan" && (NET.host ? NET.got[p.cid] : p === G.me && UI.locked); return `<button class="pk-p ${p === G.me ? "me" : ""} ${p.dead ? "dead" : ""} ${who() === p && p !== G.me ? "sc" : ""} ${p === nx ? "nx" : ""}" data-scout="${p.id}" title="Voir le terrain de ${esc(p.name)}">${best ? portrait(P.formId(LINES[best.l], best.rk), 28) : `<i class="pk-por none" style="--s:28px"></i>`}<div><span>${esc(p.name)}${G.multi && !p.bot ? ` <em class="h">joueur</em>` : ""}${rd ? ` <em class="w">prêt</em>` : ""}${p === nx ? ` <em class="n">prochain adversaire</em>` : ""}${p.streak >= 2 ? ` <em class="w">▲${p.streak}</em>` : p.streak <= -2 ? ` <em class="l">▼${-p.streak}</em>` : ""}</span><div class="pk-phb"><i style="width:${Math.max(0, p.hp)}%"></i></div></div><b>${p.dead ? p.place + "ᵉ" : Math.max(0, p.hp)}</b></button>`; }).join("") + `<p class="pk-note">Clique sur un dresseur pour voir son terrain.</p>`;
  }
  const itList = L => L.length ? `<div class="pk-itl">${L.map(o => `<div>${itemImg(o)}<p><b>${esc(ITEM[o].n)}</b><br>${esc(statTxt(ITEM[o]))}</p></div>`).join("")}</div>` : "";
  function drawInv() {
    const p = G.me, sel = UI.selItem;
    $("#pk-inv").innerHTML = `<span class="pk-inv-l">Objets</span><button class="pk-it tool ${sel === "magnet" ? "sel" : ""}" data-item="magnet" title="Aimant : récupère les objets d'un Pokémon"><img class="pk-ii" src="${base}it/magnet.png" alt="Aimant" draggable="false"></button>` + (p.items.length ? p.items.map((id, i) => `<button class="pk-it ${sel === i ? "sel" : ""} ${ITEM[id].art ? "art" : ITEM[id].comp ? "comp" : ""}" data-item="${i}" title="${esc(ITEM[id].n)}">${itemImg(id)}</button>`).join("") + (p.items.filter(id => ITEM[id].comp).length >= 2 ? `<small>Glisse un composant sur un autre pour les fusionner.</small>` : "") : `<small>Les Pokémon sauvages et les boss donnent des objets. Glisse-les sur tes Pokémon.</small>`) + `<button class="pk-b small pk-gbtn" data-a="iguide">Recettes</button>` + (sel != null && (sel === "magnet" || p.items[sel]) ? itemTip(sel) : "");
  }
  function itemTip(key) {
    if (key === "magnet") return `<div class="pk-itip"><b>Aimant</b> <em>outil</em><p>Réutilisable à volonté. Glisse-le sur un de tes Pokémon, ou clique l'Aimant puis le Pokémon, pour récupérer tous ses objets.</p><small>Un objet déjà fusionné reste fusionné. Vendre un Pokémon rend aussi ses objets.</small></div>`;
    const id = G.me.items[key], I = ITEM[id]; if (!I) return "";
    return `<div class="pk-itip ${I.comp ? "wide" : ""}"><b>${esc(I.n)}</b>${I.art ? ` <em>artefact</em>` : I.comp ? ` <em>composant</em>` : ` <em>objet complet</em>`}<p>${esc(statTxt(I))}</p>${I.comp ? `<div class="pk-recl">${COMPK.map(o => { const r = ITEM[RECIPE[[id, o].sort().join("+")]]; return `<div>${itemImg(o, "s")}<i>+ ${esc(ITEM[o].n)}</i>${itemImg(r.id)}<p><b>${esc(r.n)}</b><br>${esc(statTxt(r))}</p></div>`; }).join("")}</div>` : I.mk ? `<p class="pk-mkl">Recette : ${itemImg(I.mk[0], "s")} ${esc(ITEM[I.mk[0]].n)} + ${itemImg(I.mk[1], "s")} ${esc(ITEM[I.mk[1]].n)}</p>` : ""}<small>${I.use ? "Glisse-le sur le Pokémon à faire monter d'un rang." : "Glisse-le sur un de tes Pokémon" + (I.comp ? ", ou sur un autre composant pour les fusionner tout de suite." : ".")}</small></div>`;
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
    const p = who(), n = P.traitsOf(p.board)[k] || 0, ti = P.tier(k, n), T = SYNT[k], isC = !!P.CLASSES[k], onb = new Set(p.board.map(x => x.l)), own = new Set(P.owned(p).map(x => x.l));
    const L = LINES.filter(l => isC ? l.cl === k : l.ids.some(i => MON[i].t.includes(k))).sort((a, b) => a.c - b.c);
    const m = document.createElement("div"); m.className = "pk-modal pk-pop"; m.innerHTML = `<div class="pk-mbox"><h2><b class="pk-ty ${isC ? "pk-cl" : ""}" style="background:${TCOL[k]};font-size:15px;padding:3px 12px">${TFR[k]}</b> <small>${isC ? "classe" : "type"} · ${n} sur le terrain</small></h2>
      <div class="pk-tiers">${T.map((v, i) => `<p class="${i === ti ? "on" : ""}"><b>${v}</b> ${esc(SYN[k][1](SYN[k][0][T.length < 3 && i === T.length - 1 ? 2 : i]))}</p>`).join("")}</div>
      <div class="pk-mem2">${L.map(l => { const fin = l.ids[l.ids.length - 1], late = !isC && !MON[l.ids[0]].t.includes(k); return `<div class="${onb.has(l.k) ? "on" : own.has(l.k) ? "own" : ""}" style="--c:${COSTC[l.c - 1]}">${portrait(late ? l.ids.find(i => MON[i].t.includes(k)) : l.ids[0], 40)}<small>${esc(MON[late ? l.ids.find(i => MON[i].t.includes(k)) : l.ids[0]].n)}${late ? " <em>après évolution</em>" : ""}</small></div>`; }).join("")}</div>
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
    else { const idx = +key, id = me.items[idx], had = x.it.slice(), rk0 = x.rk, ok = id && act(() => P.giveItem(me, x, idx)); if (!ok) { sfx("err"); if (id) note(ITEM[id].use ? "Ce Pokémon est déjà au rang maximum." : "Ce Pokémon porte déjà 3 objets."); } else { const made = x.it.find(o => !had.includes(o) && o !== id); if (made) { sfx("star"); banner(`${itemImg(made)} <b>${esc(ITEM[made].n)}</b><br><small>${esc(statTxt(ITEM[made]))}</small>`, "evo", 3200); } else if (x.rk === rk0) sfx("place"); } }
    UI.selItem = null; drawInv(); drawInfo();
  }
  function itDown(e) { const b = e.target.closest && e.target.closest(".pk-it"); if (!b || !G || UI.locked || UI.sim || G.phase !== "plan" || who() !== G.me || $(".pk-modal")) return; UI.idrag = { key: b.dataset.item, sx: e.clientX, sy: e.clientY, on: false, el: null }; }
  function hintAt(e, h) { let el = $(".pk-hint"); if (!h) { if (el) el.remove(); return; } if (!el) { el = document.createElement("div"); el.className = "pk-hint"; root.appendChild(el); } el.innerHTML = h; el.style.left = Math.min(W.innerWidth - 250, Math.max(6, e.clientX + 14)) + "px"; el.style.top = Math.max(6, e.clientY - 70) + "px"; }
  function itMove(e) {
    const d = UI.idrag; if (!d || !root || !G) return;
    if (!d.on) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 7) return; d.on = true; d.el = document.createElement("img"); d.el.className = "pk-ghost"; d.el.src = itSrc(d.key === "magnet" ? "magnet" : G.me.items[+d.key]); root.appendChild(d.el); if (UI.selItem != null) { UI.selItem = null; drawInv(); } }
    d.el.style.left = e.clientX + "px"; d.el.style.top = e.clientY + "px";
    const r = cv.getBoundingClientRect(), x = unitAtCell(cellAt(e.clientX - r.left, e.clientY - r.top)), id = d.key === "magnet" ? null : G.me.items[+d.key], I = id && ITEM[id]; UI.ihover = x || null;
    const el = document.elementFromPoint(e.clientX, e.clientY), ob = el && el.closest && el.closest(".pk-it"), oid = ob && ob.dataset.item !== "magnet" && ob.dataset.item !== d.key ? G.me.items[+ob.dataset.item] : null;
    let h = "";
    if (x) { const c = I && I.comp && x.it.find(o => ITEM[o].comp); if (d.key === "magnet") h = x.it.length ? `Récupérer ${x.it.length > 1 ? "ses " + x.it.length + " objets" : "son objet"}` : "Ce Pokémon ne porte rien"; else if (I.use) h = x.rk >= 3 ? "Déjà au rang maximum" : `<b>${esc(MON[P.formId(LINES[x.l], x.rk)].n)}</b> monte au rang ${x.rk + 1}`; else if (c) { const r2 = ITEM[RECIPE[[c, id].sort().join("+")]]; h = `Fusion avec ${esc(ITEM[c].n)} :<br><b>${esc(r2.n)}</b><br>${esc(statTxt(r2))}`; } else h = x.it.length >= 3 ? "Ce Pokémon porte déjà 3 objets" : `<b>${esc(I.n)}</b><br>${esc(statTxt(I))}`; }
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
    $("#pk-eco").innerHTML = `<div class="pk-gold" title="Revenu de la prochaine manche : ${inc} or"><i class="pk-coin"></i><b>${p.gold}</b><small>+${inc}</small></div><div class="pk-lvl"><span>Niveau <b>${p.lvl}</b> · ${p.board.length}/${P.cap(p)} sur le terrain</span><div class="pk-xpb"><i style="width:${p.lvl >= 9 ? 100 : p.xp / need * 100}%"></i></div><small>${p.lvl >= 9 ? "niveau max" : p.xp + " / " + need + " exp."}</small></div><button class="pk-b small" data-a="xp" ${p.gold < 4 || p.lvl >= 9 || UI.sim ? "disabled" : ""}>Exp. <i class="pk-coin"></i>4</button><button class="pk-b small" data-a="roll" ${(p.gold < 2 && !p.free) || UI.sim ? "disabled" : ""}>Relancer <i class="pk-coin"></i>${p.free ? 0 : 2}</button>`;
  }
  function drawShop() {
    const p = G.me, own = P.owned(p);
    $("#pk-shop").innerHTML = p.shop.map((k, i) => { if (k == null) return `<div class="pk-card empty"></div>`; const l = LINES[k], id = l.ids[0], n = own.filter(x => x.l === k).reduce((s, x) => s + Math.pow(3, x.rk - 1), 0), dis = p.gold < l.c || UI.sim; return `<button class="pk-card c${l.c} ${dis ? "dis" : ""} ${n % 3 === 2 ? "trio" : n ? "have" : ""}" data-buy="${i}" style="--c:${COSTC[l.c - 1]}">${portrait(id, 56)}<span class="pk-cn">${esc(MON[id].n)}</span><span class="pk-ct">${clChip(l.cl)}${chips(MON[id].t)}</span><span class="pk-cc"><i class="pk-coin"></i>${l.c}</span>${n ? `<span class="pk-own">${"●".repeat(n % 3 || 3)}${"○".repeat(3 - (n % 3 || 3))}</span>` : ""}</button>`; }).join("");
  }
  function drawInfo() {
    const box = $("#pk-info"); let h = "";
    if (UI.sim && UI.selU && who() === G.me) { const u = UI.sim.units.find(q => q.id === UI.selU); if (u) h = `<div class="pk-ih">${portrait(u.mid, 48)}<div><b>${esc(u.name)}</b> <span class="pk-st">${u.wild ? "" : stars(u.rk)}</span><div>${u.wild ? "" : roleChip(u.role) + clChip(u.cl)}${chips(u.types)}</div></div><button class="pk-b ghost small" data-a="info-x">✕</button></div><p class="pk-stats">PV <b>${Math.max(0, Math.round(u.hp))}/${u.hpm}</b> · Att. <b>${Math.round(u.atk)}</b> · Déf. <b>${Math.round(u.def)}</b> · Déf. Spé. <b>${Math.round(u.sdf)}</b> · Vit. <b>${u.as.toFixed(2)}</b> · Portée <b>${u.r}</b></p>${u.mv ? `<p class="pk-mv"><b>${esc(u.mv[0])}</b> <em>${u.mmax} PP</em><br>${esc(P.mvDesc(u.mv, u.atype, u.pw * u.ap))}</p>` : ""}${itList(u.it)}<p class="pk-dmg">Dégâts infligés <b>${Math.round(u.dealt)}</b> · subis <b>${Math.round(u.taken)}</b>${u.healed ? ` · soins <b>${Math.round(u.healed)}</b>` : ""}</p>`; }
    else if ((!UI.sim || who() !== G.me) && UI.sel && P.owned(who()).includes(UI.sel)) { const x = UI.sel, l = LINES[x.l], id = P.formId(l, x.rk), s = P.statOf(l, x.rk), nx = P.canEvo(x) ? MON[l.ids[x.rk]].n : null; h = `<div class="pk-ih">${portrait(id, 48)}<div><b>${esc(MON[id].n)}</b> <span class="pk-st">${stars(x.rk)}</span><div>${roleChip(l.role)}${clChip(l.cl)}${chips(MON[id].t)}</div></div><button class="pk-b ghost small" data-a="info-x">✕</button></div><p class="pk-stats">PV <b>${s.hpm}</b> · Att. <b>${Math.round(s.atk)}</b> (${s.phys ? "physique" : "spéciale"}) · Déf. <b>${s.def}</b> · Déf. Spé. <b>${s.sdf}</b> · Vit. <b>${s.as.toFixed(2)}</b> · Portée <b>${s.r}</b></p><p class="pk-mv"><b>${esc(l.mv[0])}</b> <em>${s.mmax} PP</em><br>${esc(P.mvDesc(l.mv, MON[id].t[0], s.pw))}</p><p class="pk-note">${esc(ROLE[l.role].n)} : ${esc(ROLE[l.role].d)}</p>${itList(x.it)}<p class="pk-note">${x.rk >= 3 ? "Rang maximum." : nx ? `3 exemplaires : évolue en <b>${esc(nx)}</b>.` : "3 exemplaires : monte d'un rang (pas d'évolution)."}</p>${who() === G.me && !UI.locked && x.it.length ? `<button class="pk-b small" data-a="unequip">Retirer ses objets</button> ` : ""}${who() === G.me && !UI.locked ? `<button class="pk-b small sell" data-a="sell">Vendre <i class="pk-coin"></i>${P.sellVal(x)}</button>` : ""}`; }
    box.hidden = !h; box.innerHTML = h;
  }
  const note = s => { if (API.toast) API.toast(s); else { const b = $("#pk-banner"); if (!b) return; b.innerHTML = `<span>${esc(s)}</span>`; b.hidden = false; b.className = "pk-banner note"; clearTimeout(note.t); note.t = setTimeout(() => { b.hidden = true; }, 1800); } };
  function evoCheck() { const p = G.me; if ((p.evos || []).length) sfx("star"); (p.evos || []).forEach(e => { UI.evo.push({ x: e.x, t0: performance.now() }); if (e.from !== e.to) banner(`${MON[e.from].n} évolue en <b>${MON[e.to].n}</b> !`, "evo"); else banner(`${MON[e.to].n} passe au rang ${e.x.rk} !`, "evo"); }); p.evos = []; }
  function banner(h, cls, ms) { const b = $("#pk-banner"); if (!b) return; b.innerHTML = `<span>${h}</span>`; b.className = "pk-banner " + (cls || ""); b.hidden = false; clearTimeout(banner.t); banner.t = setTimeout(() => { if (b) b.hidden = true; }, ms || 1900); }
  function act(fn) { if (!G || G.phase !== "plan" || UI.sim || UI.locked || who() !== G.me) return; const r = fn(); evoCheck(); drawAll(); return r; }
  function sellSel() { const x = UI.sel; if (!x) return; act(() => P.sell(G.me, x)); sfx("sell"); UI.sel = null; drawInfo(); }
  function onClick(e) {
    const t = e.target, a = (t.closest("[data-a]") || {}).dataset;
    if (t.closest("[data-pick]")) return pickChoice(+t.closest("[data-pick]").dataset.pick);
    const pop = t.closest(".pk-pop"); if (pop) { const gi = t.closest("[data-gi]"); if (gi) { const I = ITEM[gi.dataset.gi]; pop.querySelectorAll(".pk-gcell.on").forEach(c => c.classList.remove("on")); gi.classList.add("on"); pop.querySelector("#pk-gdet").innerHTML = `${itemImg(I.id, "big")}<div><b>${esc(I.n)}</b><p>${esc(statTxt(I))}</p><small>${itemImg(I.mk[0], "s")} ${esc(ITEM[I.mk[0]].n)} + ${itemImg(I.mk[1], "s")} ${esc(ITEM[I.mk[1]].n)}</small></div>`; } else if (t === pop || t.closest("[data-x]")) pop.remove(); return; }
    const dt = t.closest("[data-dtab]"); if (dt) { if (dt.dataset.dtab === "foe") UI.dmgFoe = !UI.dmgFoe; else UI.dmgTab = dt.dataset.dtab; return drawDmg(); }
    if (a) { if (a.a === "leave") { if (G.phase === "over" || confirm(G.multi ? "Quitter la partie multijoueur ?" : "Quitter ? La partie est sauvegardée, tu pourras la reprendre.")) menu(); } else if (a.a === "unscout") { UI.scout = null; UI.sel = null; drawAll(); } else if (a.a === "pl") $(".pk-game").classList.toggle("pl-open"); else if (a.a === "go") go(); else if (a.a === "xp") { const l0 = G.me.lvl; if (act(() => P.buyXp(G.me))) sfx(G.me.lvl > l0 ? "lvl" : "xp"); } else if (a.a === "roll") { if (act(() => P.reroll(G.me))) sfx("roll"); } else if (a.a === "sell") sellSel(); else if (a.a === "unequip") { if (UI.sel) useItem("magnet", UI.sel); } else if (a.a === "iguide") itemGuide(); else if (a.a === "mute") { SF.vol = SF.vol ? 0 : 1; try { localStorage.setItem("pk_mute", SF.vol ? "0" : "1"); } catch (_) {} $("#pk-mute").textContent = SF.vol ? "🔊" : "🔇"; sfx("place"); } else if (a.a === "info-x") { UI.sel = null; UI.selU = null; drawInfo(); } else if (a.a === "speed") { UI.speed = UI.speed === 1 ? 2 : UI.speed === 2 ? 4 : 1; $("#pk-speed").textContent = "×" + UI.speed; } else if (a.a === "again") start(UI.diff); else if (a.a === "menu") menu(); return; }
    const scp = t.closest("[data-scout]"); if (scp) { const p = G.players.find(q => q.id === +scp.dataset.scout); UI.scout = !p || p === G.me || p.dead || UI.scout === p.id ? null : p.id; UI.sel = null; UI.selU = null; UI.selItem = null; $(".pk-game").classList.remove("pl-open"); drawAll(); return; }
    const b = t.closest("[data-buy]"); if (b) { if (UI.locked || who() !== G.me) return; const ok = act(() => P.buy(G.me, +b.dataset.buy)); if (ok) sfx("buy"); if (ok === false) sfx("err"), note(G.me.gold < LINES[G.me.shop[+b.dataset.buy]].c ? "Pas assez d'or." : "Banc et terrain pleins."); return; }
    const it = t.closest("[data-item]"); if (it) { if (UI.locked || Date.now() - (UI.skipClick || 0) < 300) return; const i = it.dataset.item === "magnet" ? "magnet" : +it.dataset.item; UI.selItem = UI.selItem === i ? null : i; drawInv(); return; }
    const sy = t.closest("[data-syn]"); if (sy) traitPop(sy.dataset.syn);
  }
  // ---------- souris et tactile sur le plateau ----------
  const ptr = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function unitAtCell(c, p) { p = p || G.me; if (!c) return null; if (c.bench != null) return p.bench[c.bench]; if (c.R >= 4) return p.board.find(x => x.r === c.R - 4 && x.c === c.C) || null; return null; }
  function pDown(e) {
    const [mx, my] = ptr(e);
    if (who() !== G.me || (UI.locked && !UI.sim)) { const x = unitAtCell(cellAt(mx, my), who()); UI.sel = x && UI.sel !== x ? x : null; drawInfo(); return; }
    if (UI.sim) { let best = null, bd = UI.L.hw * .6; UI.sim.units.forEach(u => { const q = UI.pos && UI.pos[u.id]; if (!q || !u.alive) return; const d = Math.hypot(mx - q[0], my - (q[1] - UI.L.hw * .25)); if (d < bd) { bd = d; best = u; } }); UI.selU = best ? best.id : null; drawInfo(); return; }
    if (G.phase !== "plan") return; const c = cellAt(mx, my), x = unitAtCell(c);
    if (UI.selItem != null && x) return useItem(UI.selItem, x);
    if (x) { UI.drag = { x, sx: mx, sy: my, mx, my, on: false, from: c }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} } else { UI.sel = null; drawInfo(); }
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
    const T = { badge: ["Choisis un badge", "Son effet dure toute la partie."], art: ["Butin du boss", "Choisis un artefact."], safari: ["Parc Safari", "Un Pokémon t'est offert, avec l'objet qu'il tient."] }[c.k];
    const card = (o, i) => c.k === "badge" ? `<button class="pk-ch" data-pick="${i}"><img class="pk-ii big" src="${base}it/${BADGE[o][1]}.png" alt=""><b>${esc(BADGE[o][0])}</b><small>${esc(BADGE[o][2])}</small></button>` : c.k === "art" ? `<button class="pk-ch" data-pick="${i}">${itemImg(o, "big")}<b>${esc(ITEM[o].n)}</b><small>${esc(statTxt(ITEM[o]))}</small></button>` : `<button class="pk-ch" data-pick="${i}" style="--c:${COSTC[LINES[o.l].c - 1]}">${portrait(LINES[o.l].ids[0], 64)}<b>${esc(MON[LINES[o.l].ids[0]].n)}</b><span>${clChip(LINES[o.l].cl)}${chips(MON[LINES[o.l].ids[0]].t)}</span><small>tient ${itemImg(o.it, "s")} ${esc(ITEM[o.it].n)}</small></button>`;
    const m = document.createElement("div"); m.className = "pk-modal"; m.innerHTML = `<div class="pk-mbox"><h2>${T[0]}</h2><p>${T[1]}</p><div class="pk-chs">${c.opts.map(card).join("")}</div></div>`; root.appendChild(m);
  }
  function pickChoice(i) { P.choose(G.me, i); evoCheck(); drawAll(); showChoice(); }
  // ---------- combat ----------
  function go() {
    if (!G || G.phase !== "plan" || UI.sim) return;
    if (G.multi) return netReady();
    if ($(".pk-modal")) return;
    if (!G.me.board.length && P.owned(G.me).length) return note("Place au moins un Pokémon sur le terrain.");
    P.fillBoard(G.me); sfx("go"); UI.sel = null; UI.selItem = null; UI.drag = null; UI.scout = null; const mine = P.prepareFights(); P.resolveOthers(mine);
    UI.mine = mine; UI.flip = false; UI.mySide = 0; UI.fx = []; UI.txt = []; UI.fade = {}; UI.hit = {}; UI.selU = null; UI.acc = 0; UI.overAt = 0; UI.sim = P.simInit(mine.A, mine.B, mine.seed, true); drawAll();
    banner(mine.b ? `Combat contre <b>${esc(mine.b.name)}</b>` : `<b>${esc(phaseName())}</b>`, "vs", 1500);
  }
  function endFight() {
    const S = UI.sim, f = UI.mine, me = G.me; P.resolveFight(f, S); UI.lastSim = S; UI.lastSide = UI.mySide; UI.sim = null; UI.mine = null; UI.selU = null;
    P.roundEnd();
    if (G.phase === "over") return over();
    resBanner(me);
    evoCheck(); drawAll(); showChoice();
  }
  function over() {
    const me = G.me, pl = me.place || 1, L = G.players.slice().sort((a, b) => a.place - b.place); if (!G.multi) dropSave();
    UI.sim = null; UI.locked = true; drawAll(); const m = document.createElement("div"); m.className = "pk-modal"; m.innerHTML = `<div class="pk-mbox"><h2>${pl === 1 ? "Victoire ! Tu es le Maître de l'Arène" : `Tu termines ${pl}ᵉ sur 8`}</h2><p>Partie terminée à l'étape ${G.info.st}-${G.info.k}.</p><div class="pk-rank">${L.map(p => `<div class="${p === me ? "me" : ""}"><b>${p.place}</b> ${esc(p.name)}</div>`).join("")}</div><div class="pk-mrow">${G.multi ? "" : `<button class="pk-b big" data-a="again">Rejouer</button>`}<button class="pk-b ${G.multi ? "big" : ""}" data-a="menu">Menu</button></div></div>`; root.appendChild(m);
  }
  const resBanner = (me, ms) => { const l = me.last; if (!l) return; sfx(l.won ? "win" : "lose"); const lt = l.loot && l.loot.length ? `<div class="pk-loot">${l.loot.map(id => itemImg(id)).join("")}</div>` : ""; banner(`${l.won ? "<b class='w'>Victoire !</b>" : `<b class='l'>Défaite</b> · −${l.dmg} PV`}${lt}`, l.won ? "win" : "lose", ms || 2200); };

  // ---------- multijoueur : l'hôte fait tourner la partie, les autres reçoivent l'état à chaque manche ----------
  const send = o => { if (NET.ch) NET.ch.send({ type: "broadcast", event: "m", payload: o }); };
  function netLeave() { clearTimeout(NET.tm); if (NET.ch && API && API.DB) { try { NET.ch.untrack(); API.DB.removeChannel(NET.ch); } catch (_) {} } NET.ch = null; NET.on = false; NET.started = false; NET.host = false; NET.members = {}; NET.got = {}; }
  function multiMenu() {
    cancelAnimationFrame(raf); raf = 0;
    root.innerHTML = `<div class="pk-menu"><button class="pk-b ghost pk-quit" data-a="back">‹ Retour</button><h2>Multijoueur</h2><p class="pk-sub">Jusqu'à 8 joueurs. Les places libres sont prises par des bots.</p>
      <div class="pk-mrow"><button class="pk-b big" data-a="net-create">Créer un salon</button></div>
      <div class="pk-mrow"><input id="pk-code" maxlength="4" placeholder="CODE" autocomplete="off" spellcheck="false"><button class="pk-b" data-a="net-join">Rejoindre</button></div></div>`;
    root.onclick = e => { const a = (e.target.closest("[data-a]") || {}).dataset; if (!a) return; if (a.a === "back") menu(); else if (a.a === "net-create") { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ"; netJoin(Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(""), true); } else if (a.a === "net-join") { const c = $("#pk-code").value.trim().toUpperCase(); if (c.length === 4) netJoin(c, false); else note("Le code fait 4 lettres."); } };
  }
  function netJoin(code, host) {
    netLeave(); NET.code = code; NET.host = host; NET.on = true; NET.t0 = Date.now(); NET.at = Date.now();
    const ch = NET.ch = API.DB.channel("poke-" + code, { config: { broadcast: { self: false }, presence: { key: NET.cid } } });
    ch.on("presence", { event: "sync" }, () => { const st = ch.presenceState(); NET.members = {}; Object.keys(st).forEach(k => { NET.members[k] = st[k][0]; }); netSync(); });
    ch.on("broadcast", { event: "m" }, e => { try { onMsg(e.payload); } catch (err) { console.error(err); } });
    ch.subscribe(s => { if (s === "SUBSCRIBED") ch.track({ name: API.name || "Joueur", host, started: false, at: NET.at }); else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") note("Connexion au salon impossible."); });
    lobby(); setTimeout(() => { if (root && $(".pk-lobby")) lobby(); }, 4000);
  }
  const memList = () => Object.keys(NET.members).sort((a, b) => (NET.members[b].host ? 1 : 0) - (NET.members[a].host ? 1 : 0) || NET.members[a].at - NET.members[b].at);
  function lobby() {
    cancelAnimationFrame(raf); raf = 0; const M = memList(), hostId = M.find(k => NET.members[k].host), late = Date.now() - NET.t0 > 3500;
    root.innerHTML = `<div class="pk-menu pk-lobby"><button class="pk-b ghost pk-quit" data-a="back">‹ Quitter le salon</button><h2>Salon multijoueur</h2><p class="pk-sub">Code du salon</p><div class="pk-code">${esc(NET.code)}</div>
      <div class="pk-mem">${M.map(k => `<div class="${k === NET.cid ? "me" : ""}">${esc(NET.members[k].name)}${NET.members[k].host ? " <em>hôte</em>" : ""}</div>`).join("") || `<p class="pk-note">Connexion…</p>`}</div>
      ${NET.host ? `<p class="pk-note">Donne ce code aux autres joueurs, puis lance la partie quand tout le monde est là.</p><div class="pk-mrow"><label>Bots <select id="pk-diff"><option value="0.5" ${UI.diff === .5 ? "selected" : ""}>Faciles</option><option value="1" ${UI.diff === 1 ? "selected" : ""}>Normaux</option><option value="2" ${UI.diff === 2 ? "selected" : ""}>Difficiles</option></select></label><button class="pk-b big" data-a="net-start" ${M.length ? "" : "disabled"}>Lancer la partie (${Math.min(8, M.length)} joueur${M.length > 1 ? "s" : ""})</button></div>` : hostId ? `<p class="pk-note">${NET.members[hostId].started ? "Cette partie a déjà commencé." : "En attente du lancement par l'hôte…"}</p>` : `<p class="pk-note">${late ? "Aucun salon ouvert avec ce code." : "Recherche du salon…"}</p>`}</div>`;
    root.onclick = e => { const a = (e.target.closest("[data-a]") || {}).dataset; if (!a) return; if (a.a === "back") { netLeave(); multiMenu(); } else if (a.a === "net-start") hostStart(); };
    const d = $("#pk-diff"); if (d) d.onchange = () => { UI.diff = +d.value; };
  }
  function netSync() {
    if (!root || !NET.on) return;
    if ($(".pk-lobby")) return lobby();
    if (!G || !G.multi || G.phase === "over") return;
    if (NET.host) { let ch = false; G.players.forEach(p => { if (!p.bot && p.cid && p.cid !== NET.cid && !NET.members[p.cid]) { p.bot = true; ch = true; if (!p.dead) note(`${p.name} a quitté la partie : un bot prend sa place.`); } }); if (ch) { drawPlayers(); if (G.phase === "plan") hostCheck(); } }
    else if (NET.seenHost && !memList().some(k => NET.members[k].host)) { note("L'hôte a quitté la partie."); menu(); }
    if (memList().some(k => NET.members[k].host)) NET.seenHost = true;
  }
  function hostStart() {
    const M = memList().slice(0, 8); if (!M.includes(NET.cid)) return note("Connexion en cours, réessaie dans un instant.");
    NET.started = true; NET.seenHost = true; NET.ch.track({ name: API.name || "Joueur", host: true, started: true, at: NET.at });
    G = P.newGame({ diff: UI.diff || 1, humans: M.map(k => ({ cid: k, name: NET.members[k].name })), me: NET.cid }); enter(); hostRound();
  }
  function hostRound() {
    const plan = G.info.st === 1 ? 30 : 40; NET.got = {}; NET.lockR = -1;
    const msg = { t: "round", g: JSON.parse(P.save()), plan }; send(msg); clientRound(msg, true);
    clearTimeout(NET.tm); NET.tm = setTimeout(hostLock, plan * 1000 + 3000);
  }
  function hostCheck() { if (!NET.host || !G || G.phase !== "plan") return; const need = G.players.filter(p => !p.bot && !p.dead && p.cid && (p.cid === NET.cid || NET.members[p.cid])); if (need.every(p => NET.got[p.cid])) hostLock(); else drawPlayers(); }
  function hostLock() {
    if (!NET.host || !G || NET.lockR === G.round || G.phase !== "plan") return; NET.lockR = G.round; clearTimeout(NET.tm);
    G.players.forEach(p => { if (!p.bot && !p.dead) while (p.choices.length) P.choose(p, 0); });
    P.prepareFights(); G.fights.forEach(f => { f.S = P.simRun(f.A, f.B, f.seed); });
    const hf = G.fights.filter(f => !f.a.bot || (f.b && !f.b.bot && !f.ghost)), dur = Math.min(46, Math.max(3, ...hf.map(f => f.S.t)));
    const spec = T => ({ badges: T.badges, st: T.st, units: T.units.map(u => u.wild ? u : { l: u.l, rk: u.rk, it: u.it, r: u.r, c: u.c }) });
    const msg = { t: "fight", r: G.round, dur, players: G.players.map(P.strip), fights: G.fights.map(f => ({ a: f.a.id, b: f.b ? f.b.id : null, ghost: !!f.ghost, A: spec(f.A), B: spec(f.B), seed: f.seed })) };
    send(msg); clientFight(msg, true); NET.tm = setTimeout(hostResolve, dur * 1000 + 3500);
  }
  function hostResolve() {
    if (!NET.host || !G || G.phase !== "fight") return; G.fights.forEach(f => P.resolveFight(f, f.S)); P.roundEnd();
    if (G.phase === "over") { send({ t: "over", g: JSON.parse(P.save()) }); over(); } else hostRound();
  }
  function onMsg(m) {
    if (!m || !NET.on) return;
    if (NET.host) { if (m.t === "state" && G && G.phase === "plan" && m.r === G.round) { const p = G.players.find(q => q.cid === m.cid); if (p && !p.dead && !p.bot) { P.applyState(p, m.p); NET.got[m.cid] = 1; hostCheck(); } } return; }
    if (m.t === "round") { if (m.g.players.some(p => p.cid === NET.cid)) clientRound(m, false); }
    else if (m.t === "fight") { if (G && G.multi && m.r === G.round) clientFight(m, false); }
    else if (m.t === "over") { if (!G || !G.multi) return; G = P.setG(m.g, NET.cid); G.phase = "over"; over(); }
  }
  function clientRound(msg, isHost) {
    if (!isHost) { G = P.setG(msg.g, NET.cid); G.phase = "plan"; if (!$("#pk-round")) enter(); }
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
    const m = $(".pk-modal"); if (m) m.remove(); const pl = id => G.players.find(p => p.id === id), hum = id => id != null && !pl(id).bot;
    const f = msg.fights.find(q => q.a === me.id || (q.b === me.id && !q.ghost)) || msg.fights.find(q => hum(q.a) || (hum(q.b) && !q.ghost)) || msg.fights[0]; if (!f) return;
    UI.locked = true; UI.drag = null; UI.sel = null; UI.selItem = null; UI.flip = f.b === me.id && !f.ghost; UI.mySide = UI.flip ? 1 : 0;
    UI.mine = { a: pl(f.a), b: f.b != null ? pl(f.b) : null, net: true, spect: f.a !== me.id && !UI.flip };
    UI.fx = []; UI.txt = []; UI.fade = {}; UI.hit = {}; UI.selU = null; UI.acc = 0; UI.overAt = 0; UI.speed = 1;
    UI.sim = P.simInit(P.mkTeam(f.A.units, f.A.badges, f.A.st), P.mkTeam(f.B.units, f.B.badges, f.B.st), f.seed, true); UI.sim.units.forEach(u => { u.dir = u.side === UI.mySide ? 4 : 0; });
    drawAll(); const opp = UI.flip ? UI.mine.a : UI.mine.b; banner(UI.mine.spect ? `Tu regardes <b>${esc(UI.mine.a.name)}</b>` : opp ? `Combat contre <b>${esc(opp.name)}</b>` : `<b>${esc(phaseName())}</b>`, "vs", 1500);
  }
  W.PokeArena = { open, close, _t: { get G() { return G; }, UI, NET, go, start, P, netJoin, hostStart, netReady } };
})();
