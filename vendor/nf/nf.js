/* Never Forget TCG : mode à part dans Wiki Cards (admin seulement tant que Cyril ne l'ouvre pas). */
(function () {
  "use strict";
  const W = window;
  const RN = { commune: "Commune", rare: "Rare", epique: "Épique", legendaire: "Légendaire", secrete: "Secrète", ultra_secrete: "Ultra Secrète" };
  const RO = ["commune", "rare", "epique", "legendaire", "secrete", "ultra_secrete"];
  const RC = { commune: "#9aa1ab", rare: "#3b82f6", epique: "#b44cf0", legendaire: "#f5b301", secrete: "#ff3b4f", ultra_secrete: "#2ee6d6" };
  const CRAFT = { commune: 5, rare: 15, epique: 40, legendaire: 120 };
  const SER = { 1: { nom: "Série I" }, 2: { nom: "Série II", theme: "halloween" } };
  const PK = { classique: ["Classique", 0], prestige: ["Prestige", 80], completion: ["Complétion", 40], legendaire: ["Légendaire", 0] };
  const GLOW = { commune: "#9aa1ab", rare: "holo", epique: "#b44cf0", legendaire: "#f5b301", secrete: "#ff3b4f" };
  const CHEAT = "alyssa", PER = 10;
  let API = null, DB = null, root = null, S = { serie: "1", st: null, view: "menu", legKnown: {} }, keyBuf = [], typed = "";
  const $ = s => root.querySelector(s), esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const sfx = n => { try { API.SFX && API.SFX.play(n); } catch (_) {} };
  const rpc = async (f, a) => { const { data, error } = await DB.rpc(f, a || {}); if (error) { API.toast(API.cleanErr ? API.cleanErr(error) : error.message); throw error; } return data; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const theme = () => (SER[S.serie] || {}).theme || "";
  const roman = s => (SER[s] || {}).nom || "Série " + s;
  const num3 = n => String(n).padStart(3, "0");
  const th = u => u ? u.replace(/\.webp$/, "_t.webp") : "";
  const thumb = c => `<img src="${esc(th(c.img))}" onerror="this.onerror=null;this.src='${esc(c.img)}'" alt="${esc(c.nom || "")}" decoding="async" draggable="false">`;
  const pre = (src, max) => new Promise(r => { if (!src) return r(); const i = new Image(); i.onload = i.onerror = () => r(); i.src = src; setTimeout(r, max || 2500); });
  const own = r => (S.st.rar[r] || { own: 0 }).own, tot = r => (S.st.rar[r] || { tot: 0 }).tot;
  // Secrètes et Ultra Secrètes : le total reste caché (« ? ») tant qu'on ne les a pas toutes ; une fois tout obtenu, on affiche le vrai nombre
  const fin = r => tot(r) > 0 && own(r) >= tot(r), totS = r => fin(r) ? tot(r) : "?";

  /* ---------- ouverture / fermeture ---------- */
  async function open(api) {
    API = api; DB = api.DB; if (root) close();
    root = document.createElement("div"); root.className = "nf"; document.body.appendChild(root); document.documentElement.style.overflow = "hidden";
    document.addEventListener("keydown", onKey); document.addEventListener("keyup", onKeyUp);
    root.innerHTML = `<div class="nf-bg"></div><div class="nf-open"><p class="nf-hint">Chargement…</p></div>`;
    await loadState(); menu();
  }
  function close() { if (!root) return; stopFx(); S.game = null; root.remove(); root = null; document.documentElement.style.overflow = ""; document.removeEventListener("keydown", onKey); document.removeEventListener("keyup", onKeyUp); }
  async function loadState() { S.st = await rpc("nf_state", { p_serie: S.serie }); S.flags = S.st.flags || {}; }
  function stopFx() { (S.fx || []).forEach(f => { clearInterval(f); clearTimeout(f); }); S.fx = []; }
  function view(name, html, cls) { stopFx(); S.view = name; S.game = null; S.zoomEl = null; root.onclick = null; root.onwheel = null; root.className = "nf " + (cls || ""); root.innerHTML = `<div class="nf-bg"></div>` + html; }
  function ask(html, okLabel, disabled) {
    return new Promise(res => { const m = document.createElement("div"); m.className = "nf-dlg"; m.innerHTML = `<div>${html}<div class="nf-row"><button class="nf-b" data-k="0">Annuler</button><button class="nf-b gold" data-k="1" ${disabled ? "disabled" : ""}>${okLabel}</button></div></div>`;
      root.appendChild(m); m.onclick = e => { e.stopPropagation(); const k = e.target.dataset && e.target.dataset.k; if (k == null && e.target !== m) return; m.remove(); res(k === "1"); }; });
  }

  /* ---------- clavier ---------- */
  const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  function onKeyUp(e) { if (root && S.game && S.game.keyup) S.game.keyup(e); }
  function onKey(e) {
    if (!root) return;
    if (S.game) { if (e.key.length === 1) { typed = (typed + e.key.toLowerCase()).slice(-12); if (CHEAT && typed.endsWith(CHEAT)) { typed = ""; S.game.win(); } } S.game.key && S.game.key(e); return; }
    if (root.querySelector(".nf-dlg")) return;
    if (S.view === "menu") {
      keyBuf = keyBuf.concat(e.key.length === 1 ? e.key.toLowerCase() : e.key).slice(-10);
      if (KONAMI.every((k, i) => keyBuf[i] === k)) { keyBuf = []; return konami(); }
      if (e.key === " ") { e.preventDefault(); return openPack("classique"); }
      if (e.key === "p" || e.key === "P") return tryPack("prestige", 1);
      if (e.key === "k" || e.key === "K") return S.st.legend ? null : tryPack("completion", 1);
      if (e.key === "l" || e.key === "L") return S.st.legend ? openPack("legendaire") : null;
      if (e.key === "c" || e.key === "C") return book(S.serie);
      if (e.key === "ArrowRight" || e.key === "Tab") { e.preventDefault(); return switchSerie(1); }
      if (e.key === "ArrowLeft") return switchSerie(-1);
      if (e.key === "Escape") return close();
    } else if (S.view === "book") {
      if (e.key === "ArrowRight") return S.zoomEl ? znav(1) : turn(1); if (e.key === "ArrowLeft") return S.zoomEl ? znav(-1) : turn(-1);
      if (e.key === "Escape") return S.zoomEl ? unzoom() : menu();
    } else if (S.openKey) S.openKey(e);
  }

  /* ---------- écran principal ---------- */
  const packHTML = k => `<span class="nf-pk nf-p-${k}"><span class="nf-pk-top"></span><span class="nf-pk-body"><span class="nf-emb"><i>NF</i></span><b>${PK[k][0]}</b><small>${roman(S.serie)}</small><span class="nf-sheen"></span></span></span>`;
  async function switchSerie(d) { const L = (S.st.series || ["1"]).slice().sort(); S.serie = L[(L.indexOf(S.serie) + d + L.length) % L.length]; await loadState(); menu(); }
  function tryPack(k, n) { const price = PK[k][1] * n; if (price > S.st.eclats) return API.toast(`Il faut ${price} éclats : recycle tes doubles dans la Collection.`); openPack(k, n); }
  function menu() {
    const st = S.st, leg = st.legend; S.legKnown[S.serie] = leg;
    const col = k => { const [n, price] = PK[k], dis = price > st.eclats, dis10 = price * 10 > st.eclats;
      return `<div class="nf-pcol"><button class="nf-pack ${dis ? "dis" : ""}" data-pack="${k}" data-n="1" aria-label="Paquet ${n}">${packHTML(k)}</button><b>${n}</b><span class="nf-price">${price ? price + " ✦" : "gratuit"}</span><button class="nf-b small ${dis10 ? "dis" : ""}" data-pack="${k}" data-n="10">Ouvrir ×10${price ? ` · ${price * 10} ✦` : ""}</button></div>`; };
    const all = RO.slice(0, 4).reduce((a, r) => a + tot(r), 0), got = RO.slice(0, 4).reduce((a, r) => a + own(r), 0), series = (st.series || ["1"]).slice().sort();
    view("menu", `${theme() === "halloween" ? `<button class="nf-moon" aria-label="Lune"></button><div class="nf-web"></div><div class="nf-fauna" id="nf-fauna"></div>` : ""}
      <div class="nf-top"><button class="nf-x" data-act="quit">✕ Quitter</button><span class="nf-ecl"><b>${st.eclats}</b> ✦ éclats</span></div>
      <div class="nf-menu"><h1 class="nf-title">NEVER FORGET <span>TCG</span></h1>
      <div class="nf-seg">${series.map(s => `<button class="${s === S.serie ? "on" : ""}" data-ser="${s}">${roman(s)}</button>`).join("")}</div>
      <div class="nf-packs">${col("classique")}${col("prestige")}${leg ? col("legendaire") : col("completion")}</div>
      <div class="nf-bars"><div class="nf-all"><span>Collection</span><i><u style="width:${all ? got / all * 100 : 0}%"></u></i><b>${got} / ${all}</b></div>
        ${RO.slice(0, 4).map(r => `<div class="nf-bar r-${r}"><span>${RN[r]}</span><i><u style="width:${tot(r) ? own(r) / tot(r) * 100 : 0}%"></u></i><b>${own(r)}/${tot(r)}</b></div>`).join("")}
        <div class="nf-bar r-secrete"><span>Secrète</span><i><u style="width:${own("secrete") ? 100 : 0}%;opacity:${fin("secrete") ? 1 : .35}"></u></i><b>${own("secrete")}/${totS("secrete")}</b></div></div>
      <div class="nf-row"><button class="nf-b" data-act="book">📖 Collection</button><button class="nf-b" data-act="favs">★ Favoris</button></div>
      <p class="nf-keys">Espace : paquet Classique · P : Prestige · ${leg ? "L : Légendaire" : "K : Complétion"} · C : Collection</p></div>
      <button class="nf-bug" data-act="bug" title="Aide">?</button>`, theme() ? "nf-" + theme() : "");
    root.onclick = e => { const t = e.target;
      const b = t.closest("[data-pack]"); if (b) return tryPack(b.dataset.pack, +b.dataset.n);
      const s = t.closest("[data-ser]"); if (s) { if (s.dataset.ser === S.serie) return; S.serie = s.dataset.ser; return loadState().then(menu); }
      const a = t.closest("[data-act]"); if (a) { const k = a.dataset.act; if (k === "quit") return close(); if (k === "book") return book(S.serie); if (k === "favs") return book("favs"); if (k === "bug") return bugMenu(); }
      if (t.closest(".nf-moon")) return moonClick(t.closest(".nf-moon"));
      if (t.closest(".nf-crit")) return critter(t.closest(".nf-crit")); };
    if (theme() === "halloween") fauna();
  }

  /* ---------- ouverture d'un paquet ---------- */
  async function openPack(kind, n) {
    n = n || 1; if (S.busy) return; S.busy = true; let r;
    try { r = n > 1 ? await rpc("nf_open_many", { p_serie: S.serie, p_kind: kind, p_n: n }) : await rpc("nf_open", { p_serie: S.serie, p_kind: kind }); } catch (_) { S.busy = false; return; }
    S.busy = false; S.last = { kind, n }; S.st.eclats = r.eclats;
    r.cards.sort((a, b) => RO.indexOf(a.rar) - RO.indexOf(b.rar) || a.num - b.num);
    if (n === 1) r.cards.forEach(c => pre(c.img));
    const g = GLOW[r.best] || "#9aa1ab";
    view("open", `<div class="nf-open"><div class="nf-tear ${g === "holo" ? "holo" : ""}" style="--g:${g === "holo" ? "#7ae0ff" : g}"><div class="nf-pack big">${packHTML(kind)}</div>${n > 1 ? `<span class="nf-x10tag">×${n}</span>` : ""}</div><p class="nf-hint">Touche le paquet pour l'ouvrir</p></div>`);
    let torn = false; const tear = async () => { if (torn) return; torn = true; sfx("open"); $(".nf-tear").classList.add("torn"); $(".nf-hint").style.opacity = 0; await wait(700); if (!root || S.view !== "open") return; n > 1 ? many(r) : reveal(r, 0); };
    root.onclick = e => { if (e.target.closest(".nf-tear")) tear(); };
    S.openKey = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); tear(); } };
  }
  const cardStage = (c, extra, fast) => `<div class="nf-rev r-${c.rar} ${fast ? "fast" : ""}"><div class="nf-rays"></div><div class="nf-flash"></div><div class="nf-flip"><div class="nf-face back"><span>NF</span></div><div class="nf-face front"><img src="${esc(c.img)}" alt="" draggable="false"><span class="nf-glare"></span></div></div>
    <div class="nf-lbl"><b style="color:${RC[c.rar]}">${RN[c.rar]}</b><span>${esc(c.nom)}</span>${c.new ? "<em>NOUVELLE</em>" : c.new === false ? `<em class="old">double</em>` : ""}</div>${extra || ""}</div>`;
  async function runReveal(el, rar, fast) {
    const PRE = fast ? 0 : { commune: 0, rare: 120, epique: 450, legendaire: 800, secrete: 1300, ultra_secrete: 1100 }[rar] || 0, FL = fast ? 240 : { commune: 400, rare: 500, epique: 800, legendaire: 1250, secrete: 1850, ultra_secrete: 1650 }[rar] || 400;
    await wait(160); if (!el.isConnected || el.classList.contains("shown")) return;
    if (PRE) { el.classList.add("pre"); await wait(PRE); if (!el.isConnected || el.classList.contains("shown")) return; }
    el.classList.add("go"); sfx(rar === "secrete" || rar === "legendaire" || rar === "ultra_secrete" ? "legendary" : rar === "epique" ? "epic" : "click");
    await wait(FL); if (el.isConnected) el.classList.add("shown");
  }
  async function reveal(r, i) {
    if (!root || S.view !== "open") return; const L = r.cards; if (i >= L.length) return recap(r);
    const c = L[i], fast = c.rar !== "secrete" && own(c.rar) >= tot(c.rar) && tot(c.rar) > 0;
    $(".nf-open").innerHTML = cardStage(c, `<div class="nf-dots">${L.map((x, k) => `<i class="${k < i ? "d" : k === i ? "cur" : ""}" style="${k < i ? `background:${RC[x.rar]}` : ""}"></i>`).join("")}</div>`, fast) + `<button class="nf-skip" data-skip>Passer ›</button>`;
    const el = $(".nf-rev"); let gone = false;
    const next = () => { if (gone) return; if (!el.classList.contains("shown")) { el.classList.add("quick", "go", "shown"); return; } gone = true; el.classList.add("out"); setTimeout(() => reveal(r, i + 1), 160); };
    root.onclick = e => { if (e.target.closest("[data-skip]")) { gone = true; return recap(r); } next(); };
    S.openKey = e => { if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") { e.preventDefault(); next(); } if (e.key === "Escape") { gone = true; recap(r); } };
    await pre(c.img, 1200); runReveal(el, c.rar, fast);
  }
  const mini = (c, k) => `<button class="nf-mini r-${c.rar} ${c.new ? "new" : "dup"}" style="--k:${k}" data-z="${esc(c.img)}">${thumb(c)}${c.new ? "<em>NEW</em>" : ""}</button>`;
  function againBtns() {
    const { kind, n } = S.last, price = PK[kind][1], okKind = !(kind === "completion" && S.st.legend) && !(kind === "legendaire" && !S.st.legend);
    return `<div class="nf-row">${okKind ? `<button class="nf-b gold" data-pack="${kind}" data-n="${n}">Encore ${n > 1 ? "×" + n : "un paquet"}${price ? ` · ${price * n} ✦` : ""}</button>` : ""}${okKind && n === 1 ? `<button class="nf-b" data-pack="${kind}" data-n="10">Ouvrir ×10${price ? ` · ${price * 10} ✦` : ""}</button>` : ""}
      ${S.st.legend && kind !== "legendaire" ? `<button class="nf-b" data-pack="legendaire" data-n="1">Paquet Légendaire</button>` : ""}${S.st.dups ? `<button class="nf-b" data-act="recycle">♻ Recycler les doubles (+${S.st.dups} ✦)</button>` : ""}
      <button class="nf-b" data-act="book">📖 Collection</button><button class="nf-b" data-act="menu">Menu</button></div>`;
  }
  function recapWire() {
    root.onclick = async e => { const t = e.target; const b = t.closest("[data-pack]"); if (b) return tryPack(b.dataset.pack, +b.dataset.n);
      const a = t.closest("[data-act]"); if (a) { const k = a.dataset.act; if (k === "menu") return menu(); if (k === "book") return book(S.serie);
        if (k === "recycle") { const r = await rpc("nf_recycle", { p_serie: S.serie }); API.toast(`+${r.gained} éclats ✦`); sfx("buy"); await loadState(); const row = $(".nf-recap .nf-row"); if (row) row.outerHTML = againBtns(); const ec = $(".nf-ecl b"); if (ec) ec.textContent = S.st.eclats; return; } }
      const m = t.closest("[data-z]"); if (m) zoomImg(m.dataset.z); };
    S.openKey = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); tryPack(S.last.kind, S.last.n); } if (e.key === "Escape") menu(); if (e.key === "c" || e.key === "C") book(S.serie); };
  }
  function unlockMsg() { if (S.st.legend && S.legKnown[S.serie] === false) { S.legKnown[S.serie] = true; return `<p class="nf-unlock">✨ Paquet Légendaire débloqué : toutes les Communes, Rares et Épiques sont à toi !</p>`; } return ""; }
  const topBar = () => `<div class="nf-top"><button class="nf-x" data-act="menu">‹ Menu</button><span class="nf-ecl"><b>${S.st.eclats}</b> ✦ éclats</span></div>`;
  async function recap(r) {
    if (!root) return; await loadState(); const nw = r.cards.filter(c => c.new).length;
    view("open", `${topBar()}<div class="nf-open"><div class="nf-recap"><h3>${nw ? `${nw} nouvelle${nw > 1 ? "s" : ""} carte${nw > 1 ? "s" : ""}` : "Que des doubles cette fois"}</h3><div class="nf-five">${r.cards.map(mini).join("")}</div>${unlockMsg()}${againBtns()}</div></div>`);
    recapWire();
  }
  async function many(r) {
    if (!root) return; await loadState(); const L = r.cards.slice().sort((a, b) => RO.indexOf(b.rar) - RO.indexOf(a.rar) || (b.new ? 1 : 0) - (a.new ? 1 : 0) || a.num - b.num), nw = L.filter(c => c.new).length;
    view("open", `${topBar()}<div class="nf-open top"><div class="nf-recap"><h3>${r.n} paquets · <span class="ok">${nw} nouvelle${nw > 1 ? "s" : ""}</span> · ${L.length - nw} doubles</h3><div class="nf-grid10">${L.map(mini).join("")}</div>${unlockMsg()}${againBtns()}</div></div>`);
    recapWire(); sfx(RO.indexOf(r.best) >= 3 ? "legendary" : "epic");
  }
  function zoomImg(src) { const z = document.createElement("div"); z.className = "nf-zoom"; z.innerHTML = `<img src="${esc(src)}" alt="">`; root.appendChild(z); z.onclick = e => { e.stopPropagation(); z.remove(); }; }
  // une carte seule (Ultra Secrète, carte fabriquée)
  function showCard(c, hint, back) {
    view("card", `<div class="nf-open">${cardStage(c, `<p class="nf-hint">${esc(hint || "")}</p>`)}</div>`);
    const el = $(".nf-rev"); let done = false; const go = () => { if (!el.classList.contains("shown")) return; if (done) return; done = true; back(); };
    root.onclick = go; S.openKey = e => { if (e.key === " " || e.key === "Enter" || e.key === "Escape") { e.preventDefault(); go(); } };
    pre(c.img, 1500).then(() => runReveal(el, c.rar));
  }

  /* ---------- collection (album, 10 cartes par page) ---------- */
  async function book(which, page) {
    let cards;
    if (which === "favs") cards = await rpc("nf_favs"); else { S.serie = which; [cards] = await Promise.all([rpc("nf_catalog", { p_serie: which }), loadState()]); }
    if (!root) return; S.bookOf = which; S.all = cards; S.page = page || 0; S.miss = which === "favs" ? false : !!S.miss;
    const series = (S.st.series || ["1"]).slice().sort(), fav = which === "favs";
    view("book", `<div class="nf-top"><button class="nf-x" data-act="back">‹ Menu</button><span class="nf-ecl"><b>${S.st.eclats}</b> ✦ éclats</span></div>
      <div class="nf-tabs">${series.map(s => `<button class="${which === s ? "on" : ""}" data-tab="${s}">${roman(s)}</button>`).join("")}<button class="${fav ? "on" : ""}" data-tab="favs">★ Favoris</button></div>
      ${fav ? `<p class="nf-hint">${cards.length ? "Fais glisser une carte pour changer sa place." : "Aucun favori : agrandis une carte dans la Collection pour l'ajouter."}</p>` : `<div class="nf-chips">${RO.filter(r => tot(r) && (r !== "secrete" && r !== "ultra_secrete" || own(r))).map(r => `<button class="nf-rchip r-${r}" data-jump="${r}"><i></i>${RN[r]} <b>${own(r)}/${r === "secrete" || r === "ultra_secrete" ? totS(r) : tot(r)}</b></button>`).join("")}<button class="nf-rchip tog ${S.miss ? "on" : ""}" data-act="miss">Manquantes seulement</button></div>`}
      <div class="nf-book"><button class="nf-turn" data-turn="-1" aria-label="Page précédente">‹</button><div class="nf-pages" id="nf-pages"></div><button class="nf-turn" data-turn="1" aria-label="Page suivante">›</button></div>
      <div class="nf-bfoot"><span class="nf-pnum" id="nf-pnum"></span>${fav ? "" : `<button class="nf-b small gold" data-act="recycle">♻ Recycler les doubles${S.st.dups ? ` (+${S.st.dups} ✦)` : ""}</button><button class="nf-link" data-act="reset">réinitialiser cette série</button>`}</div>`, !fav && theme() ? "nf-" + theme() : "");
    filter(); drawPages(0);
    root.onclick = e => { const t = e.target;
      const tab = t.closest("[data-tab]"); if (tab) return book(tab.dataset.tab);
      const tr = t.closest("[data-turn]"); if (tr) return turn(+tr.dataset.turn);
      const zn = t.closest("[data-zn]"); if (zn) return znav(+zn.dataset.zn);
      const j = t.closest("[data-jump]"); if (j) { const i = S.slots.findIndex(c => c.rar === j.dataset.jump); if (i >= 0) { const p = Math.floor(i / PER), d = p > S.page ? 1 : -1; S.page = p; drawPages(d); } return; }
      const a = t.closest("[data-act]"); if (a) { const k = a.dataset.act; if (k === "back") return menu(); if (k === "recycle") return recycle(); if (k === "reset") return resetSerie(); if (k === "fav") return toggleFav(); if (k === "unzoom") return unzoom();
        if (k === "miss") { S.miss = !S.miss; a.classList.toggle("on", S.miss); S.page = 0; filter(); return drawPages(0); } }
      if (t.closest(".nf-bigcard.vin")) return flipVincent();
      const sl = t.closest(".nf-slot"); if (sl && !S.dragged) return sl.classList.contains("has") ? zoom(+sl.dataset.i) : craftAsk(+sl.dataset.i); };
    let wl = 0; root.onwheel = e => { if (S.zoomEl || root.querySelector(".nf-dlg") || innerWidth < 700) return; const now = Date.now(); if (now - wl < 220) return; wl = now; turn(e.deltaY > 0 ? 1 : -1); };
  }
  function filter() { S.slots = S.miss ? S.all.filter(c => !c.n) : S.all; }
  function drawPages(dir) {
    const n = Math.max(1, Math.ceil(S.slots.length / PER)); S.page = Math.max(0, Math.min(n - 1, S.page));
    const L = S.slots.slice(S.page * PER, S.page * PER + PER), fav = S.bookOf === "favs";
    $("#nf-pages").innerHTML = `<div class="nf-page ${dir > 0 ? "tr" : dir < 0 ? "tl" : ""}">${L.map((c, k) => { const i = S.page * PER + k;
      return c.n > 0 || fav ? `<button class="nf-slot has r-${c.rar}" data-i="${i}" ${fav ? 'draggable="true"' : ""}>${thumb(c)}${c.n > 1 ? `<b class="nf-cnt">×${c.n}</b>` : ""}${c.fav && !fav ? `<i class="nf-star">★</i>` : ""}</button>`
        : `<button class="nf-slot miss r-${c.rar}" data-i="${i}"><b>${num3(c.num)}</b><small>${RN[c.rar]}</small>${CRAFT[c.rar] ? `<em>Fabriquer · ${CRAFT[c.rar]} ✦</em>` : ""}</button>`; }).join("") || `<p class="nf-hint nf-empty">${S.miss ? "Il ne te manque plus aucune carte ici 🎉" : "Rien à afficher."}</p>`}</div>`;
    $("#nf-pnum").textContent = `Page ${S.page + 1} / ${n}`;
    const tb = root.querySelectorAll(".nf-turn"); if (tb[0]) { tb[0].disabled = S.page === 0; tb[1].disabled = S.page >= n - 1; }
    S.slots.slice((S.page + 1) * PER, (S.page + 2) * PER).forEach(c => { if (c.img) pre(th(c.img)); });
    if (fav) favDrag();
  }
  function turn(d) { const n = Math.ceil(S.slots.length / PER), p = S.page + d; if (p < 0 || p >= n) return; S.page = p; sfx("click"); drawPages(d); }
  function zoom(i) {
    unzoom(); const c = S.slots[i]; S.zoomI = i; const vin = /vincent/i.test(c.nom || "") && S.bookOf === "2" && c.n > 0;
    const z = document.createElement("div"); z.className = "nf-zoom nf-zcard";
    z.innerHTML = `<button class="nf-znav" data-zn="-1" aria-label="Carte précédente">‹</button><div class="nf-zwrap"><div class="nf-bigcard r-${c.rar} ${vin ? "vin" : ""}"><div class="nf-face front"><img src="${esc(c.img)}" alt="" draggable="false"><span class="nf-glare"></span></div>${vin ? `<div class="nf-face back rig" id="nf-rig"></div>` : ""}</div>
      <div class="nf-zinfo"><span><b style="color:${RC[c.rar]}">${RN[c.rar]}</b> · ${esc(c.nom)} · N° ${num3(c.num)}${c.n > 1 ? ` · ×${c.n}` : ""}</span><div class="nf-row"><button class="nf-b small" data-act="fav">${c.fav ? "★ Retirer des favoris" : "☆ Ajouter aux favoris"}</button><button class="nf-b small" data-act="unzoom">Fermer</button></div></div></div><button class="nf-znav" data-zn="1" aria-label="Carte suivante">›</button>`;
    root.appendChild(z); S.zoomEl = z; const card = z.querySelector(".nf-bigcard");
    z.addEventListener("click", e => { if (e.target === z) { e.stopPropagation(); unzoom(); } });
    z.addEventListener("pointermove", e => { const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; if (Math.abs(x) > 1 || Math.abs(y) > 1) { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); return; }
      card.style.setProperty("--ry", (x * 16).toFixed(1) + "deg"); card.style.setProperty("--rx", (-y * 12).toFixed(1) + "deg"); card.style.setProperty("--gx", ((x + .5) * 100).toFixed(0) + "%"); card.style.setProperty("--gy", ((y + .5) * 100).toFixed(0) + "%"); });
    if (vin && S.flags.rigobert) vincentBack();
  }
  function znav(d) { let i = S.zoomI + d; while (i >= 0 && i < S.slots.length && !(S.slots[i].n > 0 || S.bookOf === "favs")) i += d; if (i < 0 || i >= S.slots.length) return; const p = Math.floor(i / PER); if (p !== S.page) { S.page = p; drawPages(d); } zoom(i); }
  function unzoom() { if (S.zoomEl) S.zoomEl.remove(); S.zoomEl = null; }
  async function toggleFav() { const c = S.slots[S.zoomI]; await rpc("nf_fav", { p_card: c.id, p_on: !c.fav }); API.toast(c.fav ? "Retirée des favoris" : "Ajoutée aux favoris ★"); c.fav = c.fav ? null : 1; unzoom(); if (S.bookOf === "favs") return book("favs", S.page); drawPages(0); }
  async function recycle() {
    if (!S.st.dups) return API.toast("Aucun double à recycler dans cette série.");
    if (!await ask(`<b>♻ Recycler les doubles</b><p>Tu gardes un exemplaire de chaque carte, les autres deviennent <b>${S.st.dups} éclats ✦</b>.</p>`, "Recycler")) return;
    const r = await rpc("nf_recycle", { p_serie: S.serie }); API.toast(`+${r.gained} éclats ✦`); sfx("buy"); book(S.serie, S.page);
  }
  async function resetSerie() { if (!await ask(`<b>Réinitialiser la ${roman(S.serie)}</b><p>Toutes tes cartes, tes éclats et tes compteurs de cette série seront effacés. Les autres séries ne bougent pas.</p>`, "Tout effacer")) return; await rpc("nf_reset", { p_serie: S.serie }); book(S.serie); }
  async function craftAsk(i) {
    const c = S.slots[i], p = CRAFT[c.rar]; if (!p) return;
    const ok = await ask(`<b>Carte N° ${num3(c.num)} · <span style="color:${RC[c.rar]}">${RN[c.rar]}</span></b><p>Tu ne l'as pas encore. La fabriquer pour <b>${p} ✦</b> ?</p><p class="nf-hint">Tu as ${S.st.eclats} ✦${S.st.dups ? ` · tes doubles valent ${S.st.dups} ✦ de plus` : ""}.</p>`, `Fabriquer · ${p} ✦`, S.st.eclats < p);
    if (!ok) return; let card; try { card = await rpc("nf_craft", { p_card: c.id }); } catch (_) { return; }
    const pg = S.page; showCard(card, "Carte fabriquée · touche pour revenir", () => book(S.serie, pg));
  }
  function favDrag() {
    let from = null;
    root.querySelectorAll(".nf-slot[draggable]").forEach(el => {
      el.ondragstart = () => { from = +el.dataset.i; S.dragged = true; el.classList.add("drag"); };
      el.ondragend = () => { el.classList.remove("drag"); setTimeout(() => S.dragged = false, 50); };
      el.ondragover = e => e.preventDefault();
      el.ondrop = async e => { e.preventDefault(); const to = +el.dataset.i; if (from == null || from === to) return; const x = S.slots.splice(from, 1)[0]; S.slots.splice(to, 0, x); drawPages(0); await rpc("nf_fav_order", { p_ids: S.slots.map(c => c.id) }); };
    });
    const pg = $("#nf-pages"); pg.ondragover = e => { e.preventDefault(); const r = pg.getBoundingClientRect(); if (S.tt) return; if (e.clientX > r.right - 40) S.tt = setTimeout(() => { S.tt = 0; turn(1); }, 600); else if (e.clientX < r.left + 40) S.tt = setTimeout(() => { S.tt = 0; turn(-1); }, 600); };
  }

  /* ---------- Ultra Secrètes ---------- */
  async function grant(key, title) {
    let c; try { c = await rpc("nf_ultra", { p_key: key }); } catch (_) { return menu(); }
    showCard(c, (title || "") + " · touche pour revenir", async () => { await loadState(); menu(); });
  }
  function bugMenu() {
    const m = document.createElement("div"); m.className = "nf-dlg"; m.innerHTML = `<div><b>Aide</b><p>Never Forget TCG · ${roman(S.serie)}</p><div class="nf-row"><button class="nf-b small" data-k="bug">Signaler un bug</button><button class="nf-b small" data-k="x">Fermer</button></div></div>`;
    root.appendChild(m); m.onclick = e => { e.stopPropagation(); const k = e.target.dataset.k; if (k === "x" || e.target === m) return m.remove(); if (k !== "bug") return; m.remove(); if (S.flags.missingno) return API.toast("Merci pour ton signalement ! 🐞"); glitch(); };
  }
  async function glitch() {
    stopFx(); S.view = "ultra"; root.onclick = null; root.classList.add("nf-glitch"); sfx("open"); await wait(2000); if (!root) return;
    view("ultra", `<div class="nf-open"><button class="nf-pack big glitchy"><span class="nf-pk nf-p-classique"><span class="nf-pk-top"></span><span class="nf-pk-body"><span class="nf-emb"><i>??</i></span><b>M̷I̸S̵S̷I̶N̴G̸</b><small>??????</small></span></span></button><p class="nf-hint">… ?</p></div>`);
    root.onclick = async e => { if (!e.target.closest(".glitchy")) return; root.onclick = null; await rpc("nf_flag", { p_key: "missingno", p_val: true }); S.flags.missingno = true; grant("missingno", "Merci pour le signalement"); };
  }
  async function konami() {
    if (S.flags.ryu) return API.toast("+30 VIES");
    view("ultra", `<div class="nf-arc"><p class="nf-px">INSERT COIN</p><div class="nf-pack big px"><span class="nf-pk"><span class="nf-pk-body"><b>PLAYER 1</b><small>READY</small></span></span></div></div>`, "nf-arcade"); sfx("lvl");
    await wait(2300); if (!root) return; await rpc("nf_flag", { p_key: "ryu", p_val: true }); S.flags.ryu = true; grant("ryu", "↑↑↓↓←→←→BA");
  }
  function moonClick(el) {
    const now = Date.now(); S.moon = (S.moon || []).filter(t => now - t < 4000).concat(now); el.style.setProperty("--red", Math.min(1, S.moon.length / 13)); sfx("click");
    if (S.moon.length < 13) return; S.moon = [];
    if (S.flags.lune) return API.toast("🔔 Dong…");
    (async () => { stopFx(); S.view = "ultra"; root.onclick = null; root.classList.add("nf-fall"); await wait(1200); const t = $(".nf-title");
      for (const n of [3, 2, 1]) { if (!root) return; if (t) t.textContent = n; sfx("click"); await wait(750); }
      if (!root) return; root.classList.add("nf-impact"); sfx("legendary"); await wait(800); if (!root) return;
      await rpc("nf_flag", { p_key: "lune", p_val: true }); S.flags.lune = true; grant("lune", "La Lune est tombée"); })();
  }
  const stage = () => { const f = S.flags; return !f.dracula ? "bat" : !f.shenron ? "snake" : !f.denver ? "dino" : "done"; };
  function fauna() {
    const box = $("#nf-fauna"); if (!box) return; const st = stage();
    const spawn = () => { if (!root || S.view !== "menu" || document.hidden) return; const k = st === "done" ? "bat" : st, c = document.createElement("button"); c.className = "nf-crit " + k + (st === "done" ? " idle" : "");
      c.textContent = { bat: "🦇", snake: "🐍", dino: "🦖" }[k]; c.style.top = (k === "bat" ? 10 + Math.random() * 40 : 80 + Math.random() * 8) + "%"; c.style.animationDuration = (10 + Math.random() * 5) + "s";
      box.appendChild(c); c.addEventListener("animationend", () => c.remove()); };
    S.fx.push(setTimeout(spawn, 1200)); S.fx.push(setInterval(spawn, 7000));
  }
  function critter(c) { if (c.classList.contains("idle")) return; const st = stage(); if (st === "bat") return flappy(); if (st === "snake") return snake(); if (st === "dino") return dino(); }
  async function flipVincent() {
    const b = root.querySelector(".nf-bigcard.vin"); if (!b) return; b.classList.add("flipping"); b.classList.toggle("flipped"); setTimeout(() => b.classList.remove("flipping"), 750);
    if (S.flags.rigobert) return; S.flags.rigobert = true;
    const c = await rpc("nf_ultra", { p_key: "rigobert" }); rpc("nf_flag", { p_key: "rigobert", p_val: true }); const rig = root.querySelector("#nf-rig"); if (rig) rig.innerHTML = `<img src="${esc(c.img)}" alt="">`;
    const t = document.createElement("div"); t.className = "nf-ach"; t.innerHTML = `<i>56</i><div><small>Succès débloqué</small><b>Regarder derrière la carte</b></div>`; root.appendChild(t); sfx("legendary"); setTimeout(() => t.remove(), 4200);
  }
  async function vincentBack() { const L = await rpc("nf_catalog", { p_serie: "2" }), r = L.find(c => /rigobert/i.test(c.nom || "")), rig = root && root.querySelector("#nf-rig"); if (r && rig) rig.innerHTML = `<img src="${esc(r.img)}" alt="">`; }

  /* ---------- mini-jeux (canvas, 60 pas par seconde quel que soit l'écran) ---------- */
  function gameShell(name, goal, unit, recKey, draw, onWin, o) {
    o = o || {}; const CW = o.w || 900, CH = o.h || 520;
    view("game", `<div class="nf-game"><div class="nf-ghead"><b>${name}</b><span class="nf-gscore" id="nf-gs">0 / ${goal}</span><span>${unit}</span><span class="nf-grec">record : ${(S.flags.rec || {})[recKey] || 0}</span><button class="nf-b small" data-act="q">Quitter</button></div><canvas id="nf-cv" width="${CW}" height="${CH}" style="aspect-ratio:${CW}/${CH}"></canvas><p class="nf-hint">${o.hint || "Clic, espace ou flèches pour jouer"}</p></div>`);
    const cv = $("#nf-cv"), cx = cv.getContext("2d"), G = { score: 0, over: false, started: false, t: 0, cv };
    const finish = async () => { if (G.done) return; G.done = true; cancelAnimationFrame(G.raf); S.game = null; await rpc("nf_flag", { p_key: recKey, p_val: true }); S.flags[recKey] = true; onWin(); };
    const retry = () => { if (G.over && performance.now() - G.overAt > 500) { G.reset(); return true; } return false; };
    S.game = { win: finish, key: e => { if (G.over) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); retry(); } return; } G.key && G.key(e); }, keyup: e => G.keyup && G.keyup(e) };
    root.onclick = e => { if (e.target.closest("[data-act=q]")) { G.done = true; cancelAnimationFrame(G.raf); S.game = null; return menu(); } if (G.over) return retry(); G.click && G.click(e); };
    let last = performance.now(), acc = 0;
    const loop = now => { if (G.done || !root) return; acc += Math.min(200, now - last); last = now; let stepped = false;
      while (acc >= 1000 / 60) { acc -= 1000 / 60; G.t++; if (!G.over) G.step && G.step(); stepped = true; if (!G.over && G.score >= goal) return finish(); }
      if (stepped) { draw(cx, G); const s = $("#nf-gs"); if (s) s.textContent = `${G.score} / ${goal}`;
        if (G.over) { if (!G.overAt) { G.overAt = now; const rec = Object.assign({}, S.flags.rec || {}); if (G.score > (rec[recKey] || 0)) { rec[recKey] = G.score; S.flags.rec = rec; rpc("nf_flag", { p_key: "rec", p_val: rec }).catch(() => {}); const g = $(".nf-grec"); if (g) g.textContent = "record : " + G.score; } }
          cx.fillStyle = "#000a"; cx.fillRect(0, 0, CW, CH); cx.fillStyle = "#fff"; cx.textAlign = "center"; cx.font = `800 ${CH / 11}px system-ui`; cx.fillText("PERDU", CW / 2, CH * .45); cx.font = `${CH / 26}px system-ui`; cx.fillText(`${G.score} / ${goal} · clic ou espace pour rejouer`, CW / 2, CH * .55); } }
      G.raf = requestAnimationFrame(loop); };
    return { G, CW, CH, start: () => { const r0 = G.reset; G.reset = () => { r0(); G.overAt = 0; }; G.reset(); G.raf = requestAnimationFrame(loop); } };
  }
  function flappy() {
    const { G, start } = gameShell("🦇 Flappy Bat", 50, "passages", "dracula", (c, G) => {
      c.fillStyle = "#140c1e"; c.fillRect(0, 0, 900, 520); c.fillStyle = "#2a1838"; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(150 * i - (G.t * .3 % 150), 520, 90, Math.PI, 0); c.fill(); }
      G.p.forEach(p => { c.fillStyle = "#3b2552"; c.fillRect(p.x, 0, 70, p.gap - 100); c.fillRect(p.x, p.gap + 100, 70, 520); c.fillStyle = "#5c3a7c"; c.fillRect(p.x - 6, p.gap - 120, 82, 20); c.fillRect(p.x - 6, p.gap + 100, 82, 20); });
      c.font = "38px serif"; c.textAlign = "center"; c.fillText("🦇", 160, G.y + 12);
      if (!G.started) { c.fillStyle = "#fff"; c.font = "22px system-ui"; c.fillText("Touche pour voler · 50 passages", 450, 260); } },
      () => grant("dracula", "Flappy Bat : 50 passages"));
    G.step = () => { if (!G.started) return; G.vy += .32; G.y += G.vy; if (G.t % 115 === 0) G.p.push({ x: 920, gap: 140 + Math.random() * 240, ok: 0 });
      G.p.forEach(p => { p.x -= 2.6; if (!p.ok && p.x < 150) { p.ok = 1; G.score++; sfx("click"); } if (176 > p.x && 144 < p.x + 70 && (G.y - 12 < p.gap - 100 || G.y + 12 > p.gap + 100)) G.over = true; });
      G.p = G.p.filter(p => p.x > -80); if (G.y > 505 || G.y < 0) G.over = true; };
    G.reset = () => Object.assign(G, { y: 250, vy: 0, p: [], score: 0, over: false, started: false });
    G.click = () => { G.started = true; G.vy = -6.2; }; G.key = e => { if (e.key === " " || e.key === "ArrowUp") { e.preventDefault(); G.click(); } };
    start();
  }
  function snake() {
    const N = 30, M = 17, sz = 30;
    const food = G => { let f; do { f = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * M) }; } while (G.s.some(q => q.x === f.x && q.y === f.y)); return f; };
    const { G, start } = gameShell("🐍 Snake", 20, "perles d'or", "shenron", (c, G) => {
      c.fillStyle = "#0c1a12"; c.fillRect(0, 0, 900, 520);
      c.fillStyle = "#f5b301"; c.beginPath(); c.arc(G.f.x * sz + 15, G.f.y * sz + 15, 9, 0, 7); c.fill();
      G.s.forEach((q, i) => { c.fillStyle = i ? (G.score >= 15 ? "#3fa06a" : "#4e9658") : "#9ef0b0"; c.fillRect(q.x * sz + 2, q.y * sz + 2, sz - 4, sz - 4); });
      if (!G.started) { c.fillStyle = "#fff"; c.font = "22px system-ui"; c.textAlign = "center"; c.fillText("Flèches pour diriger · 20 perles d'or", 450, 260); } },
      () => grant("shenron", "Snake : le serpent devient dragon"), { hint: "Flèches du clavier, ou glisse le doigt" });
    G.step = () => { if (!G.started || G.t % 7) return; G.d = G.nd; const h = G.s[0], n = { x: h.x + G.d[0], y: h.y + G.d[1] };
      if (n.x < 0 || n.y < 0 || n.x >= N || n.y >= M || G.s.some(q => q.x === n.x && q.y === n.y)) { G.over = true; return; }
      G.s.unshift(n); if (n.x === G.f.x && n.y === G.f.y) { G.score++; sfx("click"); G.f = food(G); } else G.s.pop(); };
    G.reset = () => { Object.assign(G, { s: [{ x: 8, y: 8 }, { x: 7, y: 8 }, { x: 6, y: 8 }], d: [1, 0], nd: [1, 0], score: 0, over: false, started: false }); G.f = food(G); };
    G.key = e => { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!m) return; e.preventDefault && e.preventDefault(); G.started = true; if (m[0] !== -G.d[0] || m[1] !== -G.d[1]) G.nd = m; };
    G.click = () => { G.started = true; };
    let tx = 0, ty = 0; G.cv.addEventListener("touchstart", e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
    G.cv.addEventListener("touchend", e => { const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; if (Math.abs(dx) + Math.abs(dy) < 20) return; G.key({ key: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "ArrowRight" : "ArrowLeft") : (dy > 0 ? "ArrowDown" : "ArrowUp") }); });
    start();
  }
  /* Dino Run : repris du jeu d'origine (mêmes vitesses, mêmes obstacles, mêmes zones de collision) */
  function dino() {
    const CW = 1280, CH = 720, SOL = 610, DX = 180, DT = 1 / 60;
    const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const speed = G => Math.min(1150, 640 + 13 * G.score);
    const rDino = G => G.duck && G.y <= .5 ? { x: DX - 34, y: SOL - 40, w: 72, h: 40 } : { x: DX - 26, y: SOL - G.y - 70, w: 50, h: 68 };
    const rObs = o => ({ x: o.x + 4, y: SOL - o.alt - o.h + 4, w: o.w - 8, h: o.h - 6 });
    const pick = a => a[Math.floor(Math.random() * a.length)];
    function drawDino(c, x, y, k, ph, duck) {
      c.save(); c.translate(x, y); if (duck) c.scale(1.25, .58);
      const P = [[-1.6, 1.4], [-.6, 1], [.2, 1.1], [.7, 1.6], [.9, 2.6], [1.6, 2.8], [1.9, 2.5], [1.5, 2.3], [1.1, 2.2], [1, 1.4], [.6, .9], [-.2, .7], [-.8, .9]];
      c.beginPath(); P.forEach(([px, py], i) => i ? c.lineTo(px * k, -py * k) : c.moveTo(px * k, -py * k)); c.closePath(); c.fillStyle = "#180a28"; c.fill(); c.lineWidth = 3; c.strokeStyle = "#ff50e6"; c.lineJoin = "round"; c.stroke();
      const pas = Math.sin(ph); c.lineWidth = k * .22; c.lineCap = "round";
      [[-.1, 1], [.35, -1]].forEach(([dx, sg]) => { c.beginPath(); c.moveTo(dx * k, -.8 * k); c.lineTo((dx + .25 * pas * sg) * k, 0); c.stroke(); });
      c.fillStyle = "#78faf0"; c.fillRect(1.45 * k - 2, -2.55 * k - 2, 4, 4); c.restore();
    }
    function drawObs(c, o) {
      const x = o.x, y = SOL - o.alt - o.h; c.lineWidth = 2; c.lineJoin = "round";
      if (o.type === "cactus") { for (let i = 0; i < o.n; i++) { const cx = x + 13 + i * 32; c.fillStyle = "#0a1e14"; c.strokeStyle = "#3cff8c"; c.beginPath(); c.roundRect(cx - 9, y, 18, o.h, 8); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(cx - 9, y + 22); c.lineTo(cx - 16, y + 22); c.lineTo(cx - 16, y + 10); c.moveTo(cx + 9, y + 30); c.lineTo(cx + 16, y + 30); c.lineTo(cx + 16, y + 16); c.stroke(); } }
      else if (o.type === "rocher") { c.beginPath(); [[0, o.h], [6, 12], [20, 0], [36, 8], [o.w, o.h]].forEach(([a, b], i) => i ? c.lineTo(x + a, y + b) : c.moveTo(x + a, y + b)); c.closePath(); c.fillStyle = "#0a1428"; c.fill(); c.strokeStyle = "#50e6ff"; c.stroke(); }
      else { const cx = x + o.w / 2, cy = y + o.h / 2, a = 14 * Math.sin(o.ph); c.fillStyle = "#1e061e"; c.strokeStyle = "#ff5adc";
        c.beginPath(); [[-30, 0], [-8, -4], [18, -2], [30, -8], [22, 2], [-6, 5]].forEach(([p, q], i) => i ? c.lineTo(cx + p, cy + q) : c.moveTo(cx + p, cy + q)); c.closePath(); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(cx - 6, cy - 2); c.lineTo(cx + 4, cy - 18 - a); c.lineTo(cx + 12, cy - 2); c.closePath(); c.fill(); c.stroke(); }
    }
    let sky = null, sun = null;
    const { G, start } = gameShell("🦖 Dino Run", 50, "obstacles", "denver", (c, G) => {
      if (!sky) { sky = c.createLinearGradient(0, 0, 0, SOL); sky.addColorStop(0, "#18062e"); sky.addColorStop(1, "#6e145a");
        sun = document.createElement("canvas"); sun.width = sun.height = 300; const s = sun.getContext("2d"); for (let y = 0; y < 300; y++) { if (y > 150 && (y / 12 | 0) % 2 === 1) continue; const dx = Math.sqrt(Math.max(0, 22500 - (y - 150) ** 2)); s.fillStyle = `rgb(255,${220 - 140 * y / 300 | 0},${90 + 60 * y / 300 | 0})`; s.fillRect(150 - dx, y, dx * 2, 1); } }
      c.fillStyle = sky; c.fillRect(0, 0, CW, SOL); c.drawImage(sun, CW / 2 + 50, SOL - 270);
      c.beginPath(); c.moveTo(0, SOL); for (let x = 0; x <= CW + 40; x += 40) c.lineTo(x, SOL - 90 - 60 * Math.abs(Math.sin(x * .006)) - 30 * Math.sin(x * .017)); c.lineTo(CW, SOL); c.fillStyle = "#1e0832"; c.fill(); c.lineWidth = 1.5; c.strokeStyle = "#f03cdc"; c.stroke();
      c.fillStyle = "#0e041a"; c.fillRect(0, SOL, CW, CH - SOL); c.strokeStyle = "#781e8c"; c.lineWidth = 1; c.beginPath();
      for (let i = 1; i < 9; i++) { const y = SOL + Math.pow(i / 8, 1.8) * (CH - SOL); c.moveTo(0, y); c.lineTo(CW, y); }
      for (let i = -20; i < 21; i++) { const x0 = CW / 2 + i * 80 - (G.decor * .6) % 80; c.moveTo(CW / 2 + (x0 - CW / 2) * .25, SOL); c.lineTo(x0 + (x0 - CW / 2) * 1.5, CH); } c.stroke();
      c.strokeStyle = "#ff50e6"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, SOL); c.lineTo(CW, SOL); c.stroke();
      G.obs.forEach(o => drawObs(c, o));
      drawDino(c, DX, SOL - (G.duck && G.y <= .5 ? 0 : G.y), 26, G.y <= 0 ? G.ph : 0, G.duck && G.y <= .5);
      if (!G.started) { c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "800 34px system-ui"; c.fillText("Saute par-dessus 50 obstacles", CW / 2, 250); c.font = "22px system-ui"; c.fillText("Espace, flèche du haut ou clic : sauter  ·  flèche du bas : se baisser", CW / 2, 295); } },
      () => grant("denver", "Dino Run : 50 obstacles"), { w: CW, h: CH, hint: "Espace, ↑ ou clic : sauter · ↓ (ou toucher le bas de l'écran) : se baisser" });
    const jump = () => { G.started = true; if (G.y <= .5) { G.vy = 1000; sfx("click"); } };
    const spawn = () => { const v = speed(G), lo = Math.max(420, v * .58);
      if (G.score >= 10 && Math.random() < .35) G.obs.push({ type: "ptero", x: CW + 60, w: 60, h: 34, alt: pick([38, 92, 150]), ok: false, ph: 0 });
      else { const n = pick([1, 1, 2, 3]); if (Math.random() < .5) G.obs.push({ type: "cactus", x: CW + 60, w: 26 * n + 6 * (n - 1), h: pick([50, 64]), n, alt: 0, ok: false }); else G.obs.push({ type: "rocher", x: CW + 60, w: 44, h: 40, alt: 0, ok: false }); }
      G.next = lo + Math.random() * (v * 1.2 - lo); };
    G.step = () => { if (!G.started) { G.ph += .12; return; } const v = speed(G); G.decor += v * DT; G.ph += DT * v / 40;
      G.vy -= 3200 * (G.duck && G.y > 0 ? 2.5 : 1) * DT; G.y = Math.max(0, G.y + G.vy * DT); if (G.y <= 0) G.vy = 0;
      G.next -= v * DT; if (G.next <= 0) spawn(); const rd = rDino(G);
      for (const o of G.obs) { o.x -= v * DT; if (o.type === "ptero") o.ph += DT * 10; if (hit(rObs(o), rd)) { G.over = true; return; } if (!o.ok && o.x + o.w < DX - 30) { o.ok = true; G.score++; } }
      G.obs = G.obs.filter(o => o.x > -120); };
    G.reset = () => Object.assign(G, { score: 0, y: 0, vy: 0, duck: false, obs: [], next: 700, decor: 0, ph: 0, over: false, started: false });
    G.key = e => { if (e.key === " " || e.key === "ArrowUp" || e.key === "z" || e.key === "w") { e.preventDefault(); jump(); } else if (e.key === "ArrowDown" || e.key === "s") { e.preventDefault(); G.started = true; G.duck = true; } };
    G.keyup = e => { if (e.key === "ArrowDown" || e.key === "s") G.duck = false; };
    G.cv.addEventListener("pointerdown", e => { if (G.over) return; const r = G.cv.getBoundingClientRect(); if (e.pointerType !== "mouse" && (e.clientY - r.top) / r.height > .66) { G.started = true; G.duck = true; } else jump(); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(ev => G.cv.addEventListener(ev, () => { G.duck = false; }));
    start();
  }

  W.NeverForget = { open, close, _t: { get S() { return S; }, flappy, snake, dino, showCard } };
})();
