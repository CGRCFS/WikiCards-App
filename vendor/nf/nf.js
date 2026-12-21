/* Never Forget TCG : mode à part dans Wiki Cards (admin seulement tant que Cyril ne l'ouvre pas). */
(function () {
  "use strict";
  const W = window;
  const RN = { commune: "Commune", rare: "Rare", epique: "Épique", legendaire: "Légendaire", secrete: "Secrète", ultra_secrete: "Ultra Secrète" };
  const RO = ["commune", "rare", "epique", "legendaire", "secrete", "ultra_secrete"];
  const RC = { commune: "#b2b2bc", rare: "#5ca0ee", epique: "#b668f4", legendaire: "#e8c060", secrete: "#ececff", ultra_secrete: "#78ece2" };
  const VAL = { commune: 1, rare: 3, epique: 8, legendaire: 25, secrete: 80 };
  const SER = { 1: { nom: "Série I" }, 2: { nom: "Série II", theme: "halloween" } };
  const PK = { classique: ["Classique", "gratuit", 0], prestige: ["Prestige", "80 éclats", 80], completion: ["Complétion", "40 éclats", 40], legendaire: ["Légendaire", "gratuit", 0] };
  const LUEUR = { rare: "holo", epique: "#b668f4", legendaire: "#f0c45c", secrete: "#eb2834", commune: "#ffffff55" };
  const CHEAT = "alyssa";
  let API = null, DB = null, root = null, S = { serie: "1", st: null, view: "menu" }, keyBuf = [], typed = "";
  const $ = s => root.querySelector(s), esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const sfx = n => { try { API.SFX && API.SFX.play(n); } catch (_) {} };
  const rpc = async (f, a) => { const { data, error } = await DB.rpc(f, a || {}); if (error) { API.toast(API.cleanErr ? API.cleanErr(error) : error.message); throw error; } return data; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const theme = () => (SER[S.serie] || {}).theme || "";
  const roman = s => (SER[s] || {}).nom || "Série " + s;

  /* ---------- ouverture / fermeture ---------- */
  async function open(api) {
    API = api; DB = api.DB; if (root) close();
    root = document.createElement("div"); root.className = "nf"; document.body.appendChild(root); document.documentElement.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    await loadState(); menu();
  }
  function close() { if (!root) return; stopFx(); root.remove(); root = null; document.documentElement.style.overflow = ""; document.removeEventListener("keydown", onKey); }
  async function loadState() { S.st = await rpc("nf_state", { p_serie: S.serie }); S.flags = S.st.flags || {}; }
  const own = r => (S.st.rar[r] || { own: 0 }).own, tot = r => (S.st.rar[r] || { tot: 0 }).tot;

  /* ---------- clavier : Konami, code des mini-jeux, raccourcis ---------- */
  const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  function onKey(e) {
    if (!root) return;
    if (S.game) { if (e.key.length === 1) { typed = (typed + e.key.toLowerCase()).slice(-12); if (CHEAT && typed.endsWith(CHEAT)) { typed = ""; S.game.win(); } } S.game.key && S.game.key(e); return; }
    if (S.view === "menu") {
      keyBuf = keyBuf.concat(e.key.length === 1 ? e.key.toLowerCase() : e.key).slice(-10);
      if (KONAMI.every((k, i) => keyBuf[i] === k)) { keyBuf = []; return konami(); }
      if (e.key === " ") { e.preventDefault(); return openPack("classique"); }
      if (e.key === "p" || e.key === "P") return openPack("prestige");
      if (e.key === "k" || e.key === "K") return S.st.legend ? null : openPack("completion");
      if (e.key === "l" || e.key === "L") return S.st.legend ? openPack("legendaire") : null;
      if (e.key === "ArrowRight" || e.key === "Tab") { e.preventDefault(); return switchSerie(1); }
      if (e.key === "ArrowLeft") return switchSerie(-1);
      if (e.key === "Escape") return close();
    } else if (S.view === "book") { if (e.key === "ArrowRight") return turn(1); if (e.key === "ArrowLeft") return turn(-1); if (e.key === "Escape") return S.zoomEl ? unzoom() : menu(); }
    else if (S.view === "open" && S.openKey) S.openKey(e);
  }

  /* ---------- écran principal ---------- */
  function stopFx() { (S.fx || []).forEach(f => { clearInterval(f); clearTimeout(f); cancelAnimationFrame(f); }); S.fx = []; }
  async function switchSerie(d) { const L = (S.st.series || ["1"]).slice().sort(); const i = (L.indexOf(S.serie) + d + L.length) % L.length; S.serie = L[i]; await loadState(); menu(); }
  function menu() {
    stopFx(); S.view = "menu"; S.game = null; const st = S.st, leg = st.legend;
    const pk = k => { const [n, p, price] = PK[k]; const dis = price > st.eclats; return `<button class="nf-pack nf-p-${k} ${dis ? "dis" : ""}" data-pack="${k}" ${dis ? `title="Il faut ${price} éclats"` : ""}><span class="nf-pk"><i>NEVER FORGET</i><b>${n}</b><small>${roman(S.serie)}</small></span><em>${p}</em></button>`; };
    const pct = RO.slice(0, 4).reduce((a, r) => a + own(r), 0), all = RO.slice(0, 4).reduce((a, r) => a + tot(r), 0);
    root.className = "nf " + (theme() ? "nf-" + theme() : "");
    root.innerHTML = `<div class="nf-bg"></div>${theme() === "halloween" ? `<button class="nf-moon" aria-label="Lune"></button><div class="nf-web"></div><div class="nf-fauna" id="nf-fauna"></div>` : ""}
      <div class="nf-top"><button class="nf-x" data-act="quit">✕</button><span class="nf-ecl">✦ <b>${st.eclats}</b> éclats</span></div>
      <h1 class="nf-title">NEVER FORGET TCG</h1>
      <div class="nf-serie"><button data-ser="-1">‹</button><span>${roman(S.serie)}</span><button data-ser="1">›</button></div>
      <p class="nf-prog">${pct} / ${all} cartes${st.opened ? ` · ${st.opened} paquets ouverts` : ""}</p>
      <div class="nf-packs">${pk("classique")}${pk("prestige")}${leg ? pk("legendaire") : pk("completion")}</div>
      <div class="nf-row"><button class="nf-b" data-act="book">📖 Collection</button><button class="nf-b" data-act="favs">★ Favoris</button></div>
      <p class="nf-keys">Espace : paquet classique · P : Prestige · ${leg ? "L : Légendaire" : "K : Complétion"} · ← → : série</p>
      <button class="nf-bug" data-act="bug" title="Aide">?</button>`;
    root.onclick = async e => {
      const t = e.target;
      if (t.closest("[data-pack]")) { const b = t.closest("[data-pack]"); if (b.classList.contains("dis")) return API.toast(`Il faut ${PK[b.dataset.pack][2]} éclats : recycle tes doubles dans la Collection.`); return openPack(b.dataset.pack); }
      if (t.closest("[data-ser]")) return switchSerie(+t.closest("[data-ser]").dataset.ser);
      const a = t.closest("[data-act]"); if (a) { const k = a.dataset.act; if (k === "quit") return close(); if (k === "book") return book(S.serie); if (k === "favs") return book("favs"); if (k === "bug") return bugMenu(); }
      if (t.closest(".nf-moon")) return moonClick(t.closest(".nf-moon"));
      if (t.closest(".nf-crit")) return critter(t.closest(".nf-crit"));
    };
    if (theme() === "halloween") fauna();
  }

  /* ---------- ouverture d'un paquet ---------- */
  async function openPack(kind) {
    if (S.busy) return; S.busy = true; let r;
    try { r = await rpc("nf_open", { p_serie: S.serie, p_kind: kind }); } catch (_) { S.busy = false; return; }
    S.busy = false; stopFx(); S.view = "open"; S.st.eclats = r.eclats; sfx("open");
    r.cards.sort((a, b) => RO.indexOf(a.rar) - RO.indexOf(b.rar) || a.num - b.num);   // de la plus commune à la plus rare : la meilleure à la fin
    const glow = LUEUR[r.best] || "#ffffff55", [n] = PK[kind];
    root.innerHTML = `<div class="nf-bg"></div><div class="nf-open"><div class="nf-tear ${glow === "holo" ? "holo" : ""}" style="--g:${glow === "holo" ? "#9fd8ff" : glow}"><div class="nf-pack big nf-p-${kind}"><span class="nf-pk"><i>NEVER FORGET</i><b>${n}</b><small>${roman(S.serie)}</small></span><div class="nf-cut"></div></div></div><p class="nf-hint">Touche le paquet pour le déchirer</p></div>`;
    const tear = $(".nf-tear"); let step = 0;
    S.openKey = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); tearIt(); } if (e.key === "Escape") { done = true; recap(r); } };
    let done = false;
    const tearIt = async () => { if (step) return; step = 1; sfx("click"); tear.classList.add("torn"); await wait(900); reveal(r, 0); };
    tear.onclick = tearIt;
  }
  async function reveal(r, i) {
    if (!root || S.view !== "open") return;
    const L = r.cards; if (i >= L.length) return recap(r);
    const c = L[i], fast = c.rar !== "secrete" && own(c.rar) >= tot(c.rar) && tot(c.rar) > 0;
    root.querySelector(".nf-open").innerHTML = `<div class="nf-rev r-${c.rar} ${fast ? "fast" : ""}"><div class="nf-rays"></div><div class="nf-flip"><div class="nf-face back"></div><div class="nf-face front"><img src="${esc(c.img)}" alt="${esc(c.nom)}"></div></div><div class="nf-lbl"><b style="color:${RC[c.rar]}">${RN[c.rar]}</b><span>${esc(c.nom)}</span>${c.new ? `<em>NOUVELLE</em>` : ""}</div><p class="nf-hint">${i + 1} / ${L.length} · touche pour continuer</p></div>`;
    const el = root.querySelector(".nf-rev"), d = fast ? 250 : { commune: 450, rare: 650, epique: 1300, legendaire: 2100, secrete: 3200 }[c.rar] || 500;
    sfx(c.rar === "secrete" || c.rar === "legendaire" ? "legendary" : c.rar === "epique" ? "epic" : "click");
    if (c.rar === "secrete") await wait(700); else await wait(60); el.classList.add("go"); await wait(d); el.classList.add("shown");
    let next = false; const nx = () => { if (next) return; next = true; reveal(r, i + 1); };
    el.onclick = nx; S.openKey = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); nx(); } if (e.key === "Escape") { next = true; recap(r); } };
  }
  async function recap(r) {
    S.view = "open"; await loadState();
    root.querySelector(".nf-open").innerHTML = `<div class="nf-recap"><div class="nf-five">${r.cards.map(c => `<div class="nf-mini r-${c.rar}"><img src="${esc(c.img)}" alt="">${c.new ? "<em>NEW</em>" : ""}</div>`).join("")}</div>
      <div class="nf-row"><button class="nf-b" data-again="classique">Encore un paquet</button>${S.st.legend ? `<button class="nf-b gold" data-again="legendaire">Paquet Légendaire</button>` : ""}<button class="nf-b" data-act="back">Menu</button></div>${r.legend && !S.wasLeg ? `<p class="nf-unlock">✨ Paquet Légendaire débloqué !</p>` : ""}</div>`;
    S.wasLeg = r.legend;
    root.onclick = e => { const a = e.target.closest("[data-again]"); if (a) return openPack(a.dataset.again); if (e.target.closest("[data-act=back]")) return menu(); const m = e.target.closest(".nf-mini"); if (m) zoomImg(m.querySelector("img").src); };
    S.openKey = e => { if (e.key === " ") { e.preventDefault(); openPack("classique"); } if (e.key === "Escape") menu(); if ((e.key === "l" || e.key === "L") && S.st.legend) openPack("legendaire"); };
  }
  function zoomImg(src) { const z = document.createElement("div"); z.className = "nf-zoom"; z.innerHTML = `<img src="${esc(src)}" alt="">`; root.appendChild(z); z.onclick = () => z.remove(); }

  /* ---------- collection (livret) ---------- */
  async function book(which, page) {
    stopFx(); S.view = "book"; S.bookOf = which; S.page = page || 0; S.zoomEl = null;
    let cards, title;
    if (which === "favs") { cards = await rpc("nf_favs"); title = "★ Favoris"; }
    else { if (which !== S.serie) { S.serie = which; await loadState(); } cards = await rpc("nf_catalog", { p_serie: which }); title = roman(which); }
    S.cards = cards;
    // emplacements : toutes les cartes non secrètes (manquantes en silhouette), puis les secrètes obtenues
    S.slots = which === "favs" ? cards : cards;
    const series = (S.st.series || ["1"]).slice().sort();
    root.className = "nf " + (which !== "favs" && theme() ? "nf-" + theme() : "");
    root.innerHTML = `<div class="nf-bg"></div><div class="nf-top"><button class="nf-x" data-act="back">‹ Menu</button><span class="nf-ecl">✦ <b>${S.st.eclats}</b> éclats</span></div>
      <div class="nf-tabs">${series.map(s => `<button class="${which === s ? "on" : ""}" data-tab="${s}">${roman(s)}</button>`).join("")}<button class="${which === "favs" ? "on" : ""}" data-tab="favs">★ Favoris</button></div>
      <div class="nf-book"><button class="nf-turn" data-turn="-1">‹</button><div class="nf-pages" id="nf-pages"></div><button class="nf-turn" data-turn="1">›</button></div>
      <div class="nf-bfoot">${which === "favs" ? `<span class="nf-hint">Fais glisser une carte pour changer sa place.</span>` : `<span class="nf-stat">${RO.filter(r => tot(r) && (r !== "secrete" && r !== "ultra_secrete" || own(r))).map(r => `<i style="color:${RC[r]}">${RN[r]} ${own(r)}/${r === "secrete" || r === "ultra_secrete" ? "?" : tot(r)}</i>`).join(" · ")}</span>
        <button class="nf-b small" data-act="reset">réinitialiser cette série</button><button class="nf-b small gold" data-act="recycle">♻ Recycler les doubles${S.st.dups ? ` (+${S.st.dups} ✦)` : ""}</button>`}</div>`;
    drawPages();
    root.onclick = async e => { const t = e.target;
      const tab = t.closest("[data-tab]"); if (tab) return book(tab.dataset.tab);
      const tr = t.closest("[data-turn]"); if (tr) return turn(+tr.dataset.turn);
      const a = t.closest("[data-act]"); if (a) { const k = a.dataset.act; if (k === "back") return menu(); if (k === "recycle") return recycle(); if (k === "reset") return resetSerie(); if (k === "fav") return toggleFav(); if (k === "unzoom") return unzoom(); }
      const sl = t.closest(".nf-slot.has"); if (sl && !S.dragged) return zoom(+sl.dataset.i);
      if (t.closest(".nf-bigcard")) return flipVincent();
    };
    root.onwheel = e => { if (S.zoomEl) return; turn(e.deltaY > 0 ? 1 : -1); };
  }
  const PER = () => innerWidth < 700 ? 4 : 9;
  function drawPages() {
    const per = PER(), n = Math.max(1, Math.ceil(S.slots.length / per)); S.page = Math.max(0, Math.min(n - 1, S.page));
    const L = S.slots.slice(S.page * per, S.page * per + per);
    $("#nf-pages").innerHTML = `<div class="nf-page g${per}">${L.map((c, k) => { const i = S.page * per + k; return c.n > 0 || S.bookOf === "favs" ? `<div class="nf-slot has r-${c.rar}" data-i="${i}" ${S.bookOf === "favs" ? 'draggable="true"' : ""}><img loading="lazy" src="${esc(c.img)}" alt="${esc(c.nom)}">${c.n > 1 ? `<b class="nf-cnt">×${c.n}</b>` : ""}${c.fav ? `<i class="nf-star">★</i>` : ""}</div>` : `<div class="nf-slot miss"><span>N° ${String(c.num).padStart(3, "0")}</span><small>${RN[c.rar]}</small></div>`; }).join("")}</div><p class="nf-pnum">${S.page + 1} / ${n}</p>`;
    if (S.bookOf === "favs") favDrag();
  }
  function turn(d) { const per = PER(), n = Math.ceil(S.slots.length / per); const p = S.page + d; if (p < 0 || p >= n) return; S.page = p; sfx("click"); const pg = $("#nf-pages"); pg.classList.remove("tl", "tr"); void pg.offsetWidth; pg.classList.add(d > 0 ? "tr" : "tl"); drawPages(); }
  function zoom(i) {
    const c = S.slots[i]; S.zoomI = i; const vincent = /vincent/i.test(c.nom) && S.bookOf !== "favs" && c.n > 0;
    const z = document.createElement("div"); z.className = "nf-zoom card"; z.innerHTML = `<div class="nf-bigcard ${vincent ? "vin" : ""}"><div class="nf-face front"><img src="${esc(c.img)}" alt=""></div>${vincent ? `<div class="nf-face back rig" id="nf-rig"></div>` : ""}</div>
      <div class="nf-zinfo"><b style="color:${RC[c.rar]}">${RN[c.rar]}</b> · ${esc(c.nom)} · N° ${String(c.num).padStart(3, "0")}${c.n > 1 ? ` · ×${c.n}` : ""}<div class="nf-row"><button class="nf-b small" data-act="fav">${c.fav ? "Retirer des favoris" : "Ajouter aux favoris"}</button><button class="nf-b small" data-act="unzoom">Fermer</button></div></div>`;
    root.appendChild(z); S.zoomEl = z; z.addEventListener("click", e => { if (e.target === z) unzoom(); }); if (vincent && S.flags.rigobert) vincentBack();
  }
  function unzoom() { if (S.zoomEl) S.zoomEl.remove(); S.zoomEl = null; }
  async function toggleFav() { const c = S.slots[S.zoomI]; await rpc("nf_fav", { p_card: c.id, p_on: !c.fav }); API.toast(c.fav ? "Retirée des favoris" : "Ajoutée aux favoris ★"); c.fav = c.fav ? null : 1; unzoom(); if (S.bookOf === "favs") return book("favs", S.page); drawPages(); }
  async function recycle() {
    if (!S.st.dups) return API.toast("Aucun double à recycler dans cette série.");
    if (!confirm(`Garder un exemplaire de chaque carte et transformer les autres en ${S.st.dups} éclats ?`)) return;
    const r = await rpc("nf_recycle", { p_serie: S.serie }); API.toast(`+${r.gained} éclats ✦`); sfx("buy"); await loadState(); book(S.serie, S.page);
  }
  async function resetSerie() { if (!confirm(`Effacer toute la ${roman(S.serie)} (cartes, éclats, compteurs) ? Les autres séries ne bougent pas.`)) return; await rpc("nf_reset", { p_serie: S.serie }); await loadState(); book(S.serie); }
  function favDrag() {
    let from = null;
    root.querySelectorAll(".nf-slot[draggable]").forEach(el => {
      el.ondragstart = () => { from = +el.dataset.i; S.dragged = true; el.classList.add("drag"); };
      el.ondragend = () => { el.classList.remove("drag"); setTimeout(() => S.dragged = false, 50); };
      el.ondragover = e => e.preventDefault();
      el.ondrop = async e => { e.preventDefault(); const to = +el.dataset.i; if (from == null || from === to) return; const x = S.slots.splice(from, 1)[0]; S.slots.splice(to, 0, x); drawPages(); await rpc("nf_fav_order", { p_ids: S.slots.map(c => c.id) }); };
    });
    const pg = $("#nf-pages"); pg.ondragover = e => { e.preventDefault(); const r = pg.getBoundingClientRect(); if (e.clientX > r.right - 40 && !S.tt) { S.tt = setTimeout(() => { S.tt = 0; turn(1); }, 600); } else if (e.clientX < r.left + 40 && !S.tt) { S.tt = setTimeout(() => { S.tt = 0; turn(-1); }, 600); } };
  }

  /* ---------- Ultra Secrètes ---------- */
  async function grant(key, title) {
    let c; try { c = await rpc("nf_ultra", { p_key: key }); } catch (_) { return; }
    S.game = null; stopFx(); S.view = "ultra";
    root.innerHTML = `<div class="nf-bg"></div><div class="nf-open"><div class="nf-rev r-ultra_secrete ultra go"><div class="nf-rays"></div><div class="nf-flip"><div class="nf-face back"></div><div class="nf-face front"><img src="${esc(c.img)}" alt=""></div></div><div class="nf-lbl"><b style="color:${RC.ultra_secrete}">Ultra Secrète</b><span>${esc(c.nom)}</span>${c.new ? "<em>NOUVELLE</em>" : `<em class="old">déjà obtenue</em>`}</div><p class="nf-hint">${esc(title || "")} · touche pour revenir</p></div></div>`;
    sfx("legendary"); await wait(2600); const el = root.querySelector(".nf-rev"); if (el) { el.classList.add("shown"); el.onclick = async () => { await loadState(); menu(); }; }
  }
  // MissingNo. : « Signaler un bug »
  function bugMenu() {
    const done = S.flags.missingno;
    const m = document.createElement("div"); m.className = "nf-dlg"; m.innerHTML = `<div><b>Aide</b><p>Never Forget TCG ${roman(S.serie)}</p><button class="nf-b small" data-k="bug">Signaler un bug</button><button class="nf-b small" data-k="x">Fermer</button></div>`;
    root.appendChild(m); m.onclick = async e => { const k = e.target.dataset.k; if (k === "x" || e.target === m) return m.remove(); if (k !== "bug") return; m.remove();
      if (done) return API.toast("Merci pour ton signalement ! 🐞"); glitch(); };
  }
  async function glitch() {
    S.view = "ultra"; stopFx(); root.classList.add("nf-glitch"); sfx("open");
    await wait(2200); root.classList.remove("nf-glitch");
    root.innerHTML = `<div class="nf-bg"></div><div class="nf-open"><button class="nf-pack big glitchy"><span class="nf-pk"><i>N3V3R F0RG3T</i><b>̷̧Ḿ̷I̸S̵S̷I̶N̴G̸</b><small>??????</small></span></button><p class="nf-hint">… ?</p></div>`;
    root.onclick = async e => { if (!e.target.closest(".glitchy")) return; root.onclick = null; await rpc("nf_flag", { p_key: "missingno", p_val: true }); S.flags.missingno = true; grant("missingno", "Merci pour le signalement"); };
  }
  // Ryu : code Konami
  async function konami() {
    if (S.flags.ryu) return API.toast("+30 VIES");
    S.view = "ultra"; stopFx(); root.classList.add("nf-arcade"); sfx("lvl");
    root.innerHTML = `<div class="nf-arc"><p class="nf-px">INSERT COIN</p><div class="nf-pack big px"><span class="nf-pk"><i>8-BIT</i><b>PLAYER 1</b><small>READY</small></span></div></div>`;
    await wait(2400); root.classList.remove("nf-arcade"); await rpc("nf_flag", { p_key: "ryu", p_val: true }); S.flags.ryu = true; grant("ryu", "↑↑↓↓←→←→BA");
  }
  // La Lune : 13 clics rapides (ambiance Halloween)
  function moonClick(el) {
    const now = Date.now(); S.moon = (S.moon || []).filter(t => now - t < 4000).concat(now); el.style.setProperty("--red", Math.min(1, S.moon.length / 13)); sfx("click");
    if (S.moon.length < 13) return; S.moon = [];
    if (S.flags.lune) { API.toast("🔔 Dong…"); return; }
    (async () => { S.view = "ultra"; stopFx(); root.classList.add("nf-fall"); await wait(1200);
      for (const n of [3, 2, 1]) { root.querySelector(".nf-title").textContent = n; sfx("click"); await wait(800); }
      root.classList.add("nf-impact"); sfx("legendary"); await wait(900); root.classList.remove("nf-fall", "nf-impact");
      await rpc("nf_flag", { p_key: "lune", p_val: true }); S.flags.lune = true; grant("lune", "La Lune est tombée"); })();
  }

  /* ---------- faune du menu Halloween : chauves-souris → serpents → dinosaures ---------- */
  function stage() { const f = S.flags; return !f.dracula ? "bat" : !f.shenron ? "snake" : !f.denver ? "dino" : "done"; }
  function fauna() {
    const box = $("#nf-fauna"); if (!box) return; const st = stage();
    const spawn = () => { if (!root || S.view !== "menu") return; const k = st === "done" ? "bat" : st, c = document.createElement("button"); c.className = "nf-crit " + k + (st === "done" ? " idle" : "");
      c.innerHTML = { bat: "🦇", snake: "🐍", dino: "🦖" }[k]; const dir = Math.random() < .5 ? 1 : -1; c.style.top = (k === "dino" ? 78 + Math.random() * 10 : 12 + Math.random() * 45) + "%"; c.style.setProperty("--dir", dir); c.style.animationDuration = (9 + Math.random() * 6) + "s";
      box.appendChild(c); setTimeout(() => c.remove(), 16000); };
    spawn(); S.fx.push(setInterval(spawn, 7000));
  }
  function critter(c) { if (c.classList.contains("idle")) return; const st = stage(); if (st === "bat") return flappy(); if (st === "snake") return snake(); if (st === "dino") return dino(); }

  /* ---------- mini-jeux (canvas) ---------- */
  function gameShell(name, goal, unit, recKey, draw, onWin) {
    stopFx(); S.view = "game";
    root.innerHTML = `<div class="nf-bg"></div><div class="nf-game"><div class="nf-ghead"><b>${name}</b><span id="nf-gs">0 / ${goal} ${unit}</span><span>record : ${(S.flags.rec || {})[recKey] || 0}</span><button class="nf-b small" data-act="q">Quitter</button></div><canvas id="nf-cv" width="900" height="520"></canvas><p class="nf-hint" id="nf-gh">Clic, espace ou flèches pour jouer</p></div>`;
    const cv = $("#nf-cv"), cx = cv.getContext("2d"); const G = { score: 0, over: false, started: false, t: 0 };
    const finish = async won => { if (G.done) return; G.done = true; cancelAnimationFrame(G.raf); if (won) { await rpc("nf_flag", { p_key: recKey, p_val: true }); S.flags[recKey] = true; onWin(); } };
    G.win = () => finish(true);
    S.game = { win: () => finish(true), key: e => { if (G.key) G.key(e); } };
    root.onclick = e => { if (e.target.closest("[data-act=q]")) { S.game = null; G.done = true; cancelAnimationFrame(G.raf); return menu(); } if (G.over) { G.reset(); return; } G.click && G.click(); };
    let last = performance.now(), acc = 0;
    const loop = now => { if (G.done || !root) return; acc += Math.min(200, (now || performance.now()) - last); last = now || performance.now(); if (acc < 1000 / 60) { G.raf = requestAnimationFrame(loop); return; } while (acc >= 1000 / 60) { acc -= 1000 / 60; G.t++; draw(cx, G, cv); } const s = $("#nf-gs"); if (s) s.textContent = `${G.score} / ${goal} ${unit}`; if (!G.over && G.score >= goal) return finish(true); if (G.over && !G.recd) { G.recd = 1; const rec = Object.assign({}, S.flags.rec || {}); if (G.score > (rec[recKey] || 0)) { rec[recKey] = G.score; S.flags.rec = rec; rpc("nf_flag", { p_key: "rec", p_val: rec }); } } if (!G.over) G.recd = 0; if (G.over) { cx.fillStyle = "#000a"; cx.fillRect(0, 0, 900, 520); cx.fillStyle = "#f0c45c"; cx.font = "bold 40px Cinzel, serif"; cx.textAlign = "center"; cx.fillText("PERDU", 450, 240); cx.font = "20px serif"; cx.fillText("touche pour rejouer", 450, 285); } G.raf = requestAnimationFrame(loop); };
    return { G, start: () => { G.raf = requestAnimationFrame(loop); } };
  }
  function flappy() {
    const { G, start } = gameShell("🦇 Flappy Bat", 50, "passages", "dracula", (c, G) => {
      c.fillStyle = "#140c1e"; c.fillRect(0, 0, 900, 520); c.fillStyle = "#2a1838"; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(150 * i + (G.t * .3 % 150), 520, 90, Math.PI, 0); c.fill(); }
      if (!G.over && G.started) { G.vy += .32; G.y += G.vy; if (G.t % 115 === 0) G.p.push({ x: 920, gap: 140 + Math.random() * 240, ok: 0 }); G.p.forEach(p => { p.x -= 2.6; if (!p.ok && p.x < 150) { p.ok = 1; G.score++; sfx("click"); } }); G.p = G.p.filter(p => p.x > -80); }
      G.p.forEach(p => { c.fillStyle = "#3b2552"; c.fillRect(p.x, 0, 70, p.gap - 100); c.fillRect(p.x, p.gap + 100, 70, 520); c.fillStyle = "#5c3a7c"; c.fillRect(p.x - 6, p.gap - 120, 82, 20); c.fillRect(p.x - 6, p.gap + 100, 82, 20); if (!G.over && 176 > p.x && 144 < p.x + 70 && (G.y - 12 < p.gap - 100 || G.y + 12 > p.gap + 100)) G.over = true; });
      if (G.y > 505 || G.y < 0) G.over = G.started;
      c.font = "38px serif"; c.textAlign = "center"; c.fillText("🦇", 160, G.y + 12);
      if (!G.started) { c.fillStyle = "#fff"; c.font = "22px serif"; c.fillText("Touche pour voler · 50 passages", 450, 260); } }, () => grant("dracula", "Flappy Bat : 50 passages"));
    G.reset = () => { Object.assign(G, { y: 250, vy: 0, p: [], score: 0, over: false, started: false }); }; G.reset();
    G.click = () => { G.started = true; G.vy = -6.2; }; G.key = e => { if (e.key === " " || e.key === "ArrowUp") { e.preventDefault(); G.click(); } };
    start();
  }
  function snake() {
    const N = 30, M = 17, sz = 30;
    const { G, start } = gameShell("🐍 Snake", 20, "perles d'or", "shenron", (c, G) => {
      c.fillStyle = "#0c1a12"; c.fillRect(0, 0, 900, 520);
      if (!G.over && G.started && G.t % 7 === 0) { G.d = G.nd; const h = G.s[0], n = { x: h.x + G.d[0], y: h.y + G.d[1] }; if (n.x < 0 || n.y < 0 || n.x >= N || n.y >= M || G.s.some(q => q.x === n.x && q.y === n.y)) G.over = true; else { G.s.unshift(n); if (n.x === G.f.x && n.y === G.f.y) { G.score++; sfx("click"); G.f = food(G); } else G.s.pop(); } }
      c.fillStyle = "#f0c45c"; c.beginPath(); c.arc(G.f.x * sz + 15, G.f.y * sz + 15, 9, 0, 7); c.fill();
      G.s.forEach((q, i) => { c.fillStyle = i ? (G.score >= 15 ? "#3fa06a" : "#4e9658") : "#9ef0b0"; c.fillRect(q.x * sz + 2, q.y * sz + 2, sz - 4, sz - 4); });
      if (!G.started) { c.fillStyle = "#fff"; c.font = "22px serif"; c.textAlign = "center"; c.fillText("Flèches pour diriger · 20 perles d'or", 450, 260); } }, () => grant("shenron", "Snake : le serpent devient dragon"));
    const food = G => { let f; do { f = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * M) }; } while (G.s.some(q => q.x === f.x && q.y === f.y)); return f; };
    G.reset = () => { Object.assign(G, { s: [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }], d: [1, 0], nd: [1, 0], score: 0, over: false, started: false }); G.f = food(G); }; G.reset();
    G.key = e => { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!m) return; e.preventDefault(); G.started = true; if (m[0] !== -G.d[0] || m[1] !== -G.d[1]) G.nd = m; };
    G.click = () => { G.started = true; };
    const cv = $("#nf-cv"); let tx = 0, ty = 0; cv.addEventListener("touchstart", e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true }); cv.addEventListener("touchend", e => { const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; G.key({ key: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "ArrowRight" : "ArrowLeft") : (dy > 0 ? "ArrowDown" : "ArrowUp"), preventDefault() {} }); });
    start();
  }
  function dino() {
    const { G, start } = gameShell("🦖 Dino Run", 50, "obstacles", "denver", (c, G) => {
      c.fillStyle = "#120a1e"; c.fillRect(0, 0, 900, 520); c.fillStyle = "#e646d2"; c.fillRect(0, 440, 900, 3);
      if (!G.over && G.started) { G.vy += .9; G.y = Math.min(400, G.y + G.vy); if (G.t % Math.max(42, 80 - G.score) === 0) G.o.push({ x: 920, h: 30 + Math.random() * 40, ok: 0 }); G.o.forEach(o => { o.x -= 6 + G.score * .08; if (!o.ok && o.x < 100) { o.ok = 1; G.score++; } if (o.x < 140 && o.x > 80 && G.y + 40 > 440 - o.h) G.over = true; }); G.o = G.o.filter(o => o.x > -50); }
      c.fillStyle = "#78f0e6"; G.o.forEach(o => c.fillRect(o.x, 440 - o.h, 26, o.h));
      c.font = "48px serif"; c.textAlign = "center"; c.fillText("🦖", 110, G.y + 40);
      if (!G.started) { c.fillStyle = "#fff"; c.font = "22px serif"; c.fillText("Espace ou clic pour sauter · 50 obstacles", 450, 240); } }, () => grant("denver", "Dino Run : 50 obstacles"));
    G.reset = () => { Object.assign(G, { y: 400, vy: 0, o: [], score: 0, over: false, started: false }); }; G.reset();
    G.click = () => { G.started = true; if (G.y >= 400) G.vy = -16; }; G.key = e => { if (e.key === " " || e.key === "ArrowUp") { e.preventDefault(); G.click(); } };
    start();
  }

  /* ---------- Rigobert : retourner la carte Vincent ---------- */
  async function flipVincent() {
    const b = root.querySelector(".nf-bigcard.vin"); if (!b) return;
    b.classList.toggle("flipped");
    if (!S.flags.rigobert) { const c = await rpc("nf_ultra", { p_key: "rigobert" }); S.flags.rigobert = true; rpc("nf_flag", { p_key: "rigobert", p_val: true }); const rig = root.querySelector("#nf-rig"); if (rig) rig.innerHTML = `<img src="${esc(c.img)}" alt="">`;
      const t = document.createElement("div"); t.className = "nf-ach"; t.innerHTML = `<i>56</i><div><small>Succès débloqué</small><b>Regarder derrière la carte</b></div>`; root.appendChild(t); sfx("legendary"); setTimeout(() => t.remove(), 4200); }
  }
  async function vincentBack() { const L = await rpc("nf_catalog", { p_serie: "2" }); const r = L.find(c => /rigobert/i.test(c.nom)); const rig = root && root.querySelector("#nf-rig"); if (r && rig) rig.innerHTML = `<img src="${esc(r.img)}" alt="">`; }

  W.NeverForget = { open, close, _t: { get S() { return S; } } };
})();
