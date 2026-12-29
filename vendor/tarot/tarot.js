/* Tarot de Wiki Cards.
   On choisit un thème (ou on écrit sa question), 5 lames sont tirées face cachée (les 78 cartes de la catégorie « tarot »),
   on ouvre un vrai pack de sa réserve, on pose une carte du pack sur chaque lame, puis les lames se retournent et Claude
   écrit la lecture. En tirage classique, pas de pack : on retourne les lames et elles parlent seules. En tirage simplifié,
   pas de pack non plus, et seulement les 22 arcanes majeurs. Sans pack, les lames sont de vraies cartes de tarot (l'image seule).
   Tout se décide sur le serveur (supabase/202_tarot.sql) : ce fichier ne fait qu'afficher. */
(function (W) {
  "use strict";
  let C = null, o = null, S = null, RUN = 0;
  const $ = (s, r) => (r || o).querySelector(s), $$ = (s, r) => [...(r || o).querySelectorAll(s)];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const rpc = async (fn, args) => { const { data, error } = await C.DB.rpc(fn, args || {}); if (error) throw new Error(C.cleanErr(error)); return data; };
  const sfx = n => { try { C.SFX && C.SFX.play(n); } catch (_) {} };
  const BACK = `<svg viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true"><rect x="4" y="4" width="92" height="132" rx="4" fill="none" stroke="currentColor" stroke-width="1"/><rect x="7.5" y="7.5" width="85" height="125" rx="3" fill="none" stroke="currentColor" stroke-width=".4" opacity=".7"/><g stroke="currentColor" fill="none" stroke-width=".8"><circle cx="50" cy="70" r="21"/><circle cx="50" cy="70" r="13.5" opacity=".6"/><path d="M50 41 54 64 77 70 54 76 50 99 46 76 23 70 46 64Z" fill="currentColor" fill-opacity=".16"/><path d="M36 56 64 84M64 56 36 84" opacity=".45"/></g><g fill="currentColor"><circle cx="50" cy="70" r="2.3"/><path d="M50 17a7 7 0 1 0 6 10.500a5.600 5.600 0 1 1-6-10.500Z"/><path d="M50 123a7 7 0 1 1-6-10.500a5.600 5.600 0 1 0 6 10.500Z"/><path d="M16 14l1.200 3.300 3.300 1.200-3.300 1.200L16 23l-1.200-3.300-3.300-1.200 3.300-1.200Z"/><path d="M84 14l1.200 3.300 3.300 1.200-3.300 1.200L84 23l-1.200-3.300-3.300-1.200 3.300-1.200Z"/><path d="M16 117l1.200 3.300 3.300 1.200-3.300 1.200L16 126l-1.200-3.300-3.300-1.200 3.300-1.200Z"/><path d="M84 117l1.200 3.300 3.300 1.200-3.300 1.200L84 126l-1.200-3.300-3.300-1.200 3.300-1.200Z"/></g></svg>`;
  // texte de la lecture : seulement du gras, de l'italique et des paragraphes (un titre en gras seul sur sa ligne reste collé à son paragraphe)
  const md = t => esc(t).replace(/(\*\*[^*\n]+\*\*)[ \t]*\n{2,}/g, "$1\n").split(/\n{2,}/).map(p => `<p>${p.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>").replace(/\n/g, "<br>")}</p>`).join("");
  const card = (id, shiny) => { const c = C.byId.get(id); return c ? C.cardHTML(c, !!shiny) : `<div class="trt-miss">?</div>`; };
  // sans pack (classique ou simplifié) : la lame est montrée comme une vraie carte de tarot, l'image seule ; le cadre Wiki Cards ne sert qu'aux tirages avec pack
  const plain = id => { const c = C.byId.get(id); return c && c.img ? `<span class="trt-plain" role="img" aria-label="${esc(c.name)}" style="background-image:url('${String(c.img).replace(/['\\\n]/g, "")}')"></span>` : card(id); };
  const face = (d, id) => d.classic ? plain(id) : card(id);
  const MODES = ["pack", "classic", "simple"];
  const nameOf = id => { const c = C.byId.get(id); return c ? c.name : "Carte"; };
  const lameName = id => nameOf(id).replace(/^[0IVXL]+ · /, "");
  const packOf = (d, id) => (d.pack || []).find(p => p.id === id) || {};
  const day = t => { try { return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); } catch (_) { return ""; } };

  function shell() {
    o = document.createElement("div"); o.className = "trt"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Tarot");
    o.innerHTML = `<div class="trt-top"><b class="trt-title">🔮 Tarot</b><span class="trt-sp"></span><button type="button" class="btn ghost" data-a="hist" hidden>📜 Mes tirages</button><button type="button" class="btn ghost" data-a="close">Fermer</button></div><div class="trt-body"><p class="trt-wait">Les cartes se mélangent…</p></div>`;
    document.body.append(o); document.documentElement.style.overflow = "hidden";
    o.addEventListener("click", onClick);
    o.addEventListener("submit", e => { e.preventDefault(); const q = ($("#trt-q") || {}).value || ""; if (q.trim().length < 3) { C.toast("Écris d'abord ta question."); return; } start("libre", q); });
  }
  const body = h => { $(".trt-body").innerHTML = h; $(".trt-body").scrollTop = 0; o.scrollTop = 0; if (C.fit) C.fit(o); };
  const histBtn = () => { const b = $('[data-a="hist"]'); b.hidden = !(S.st && S.st.n > 0) || S.step === "hist"; b.textContent = `📜 Mes tirages${S.st && S.st.n ? ` (${S.st.n})` : ""}`; };
  const fail = e => { C.toast(e && e.message ? e.message : "Ça n'a pas marché, réessaie."); };

  /* ---------- Choix du thème ---------- */
  function menu() {
    S.step = "menu"; S.d = null; RUN++; histBtn();
    const n = S.st.packs | 0, m = S.mode, cl = m !== "pack", off = !cl && n < 1;
    const MB = [["pack", "🎴 Avec un pack", "Tu ouvres un pack et tu poses une carte sur chaque lame"], ["classic", "🌙 Classique", "Les 78 lames du tarot, sans pack"], ["simple", "⭐ Simplifié", "Les 22 arcanes majeurs seulement, sans pack"]];
    body(`<div class="trt-menu">
      <div class="trt-modes" role="group" aria-label="Type de tirage">${MB.map(([k, t, d]) => `<button type="button" class="trt-mode" data-a="mode" data-m="${k}" aria-pressed="${m === k}"><b>${t}</b><small>${d}</small></button>`).join("")}</div>
      <p class="trt-lead">${m === "simple" ? "Choisis ce que tu veux demander aux cartes. Cinq lames sont tirées face cachée parmi les 22 arcanes majeurs, les grandes figures du tarot (le Fou, la Lune, le Soleil…), puis tu les retournes."
        : cl ? "Choisis ce que tu veux demander aux cartes. Cinq lames sont tirées face cachée, puis tu les retournes : elles parlent seules, comme dans un tirage de tarot classique."
        : "Choisis ce que tu veux demander aux cartes. Cinq lames sont tirées face cachée, tu ouvres un pack, puis tu poses une carte sur chaque lame : elle ajoutera sa nuance au message."}</p>
      <div class="trt-themes">${S.st.themes.map(t => `<button type="button" class="trt-th${t.k === "libre" && S.ask ? " on" : ""}" data-a="${t.k === "libre" ? "ask" : "theme"}" data-k="${esc(t.k)}"${off ? " disabled" : ""}><span class="trt-thi">${esc(t.ic)}</span><b>${esc(t.n)}</b><small>${esc(t.d || "")}</small></button>`).join("")}</div>
      ${S.ask && !off ? `<form class="trt-ask"><label for="trt-q">Ta question, ou le sujet que tu veux éclairer</label><div><input id="trt-q" type="text" maxlength="140" autocomplete="off" placeholder="Ex. : Dois-je accepter ce nouveau poste ?" value="${esc(S.q || "")}"><button type="submit" class="btn">Tirer les cartes</button></div></form>` : ""}
      <p class="trt-note">${cl ? "Aucun pack n'est ouvert pour ce tirage, ta réserve ne bouge pas."
        : off ? "Il te faut au moins un pack en réserve pour ce tirage. En attendant, les tirages classique et simplifié se font sans pack."
        : `Ce tirage ouvre un vrai pack de ta réserve (${n} en réserve) : ses 5 cartes rejoignent ta collection.`}</p>
      <p class="trt-note">Le tarot est un jeu. Les lames gardent leur sens traditionnel, mais ce qu'elles racontent n'est ni une prédiction ni un conseil médical ou financier.</p>
    </div>`);
    if (S.ask && !off) { const q = $("#trt-q"); if (q) { q.focus(); q.addEventListener("input", () => { S.q = q.value; }); } }
  }
  function setMode(m) { S.mode = MODES.includes(m) ? m : "pack"; try { localStorage.setItem("wc-trt-mode", String(MODES.indexOf(S.mode))); } catch (_) {} menu(); }

  /* ---------- La table : 5 positions, la main, les boutons ---------- */
  function slotHTML(i) {
    const d = S.d, pos = d.theme.pos[i], up = S.shown > i, lame = d.cards && d.cards[i], wid = S.place[i];
    return `<div class="trt-slot${S.step === "place" ? " can" : ""}" data-i="${i}">
      <div class="trt-pos"><i>${i + 1}</i>${esc(pos[0])}</div>
      <button type="button" class="trt-lame${up ? " is-up" : ""}${up && lame && lame.r ? " is-rev" : ""}" data-a="lame" data-i="${i}" aria-label="${up && lame ? esc(nameOf(lame.c)) + (lame.r ? ", renversée" : "") : "Lame face cachée, position " + esc(pos[0])}">
        <span class="trt-bk">${BACK}</span><span class="trt-ft">${up && lame ? `<span class="trt-rv">${face(d, lame.c)}</span>` : ""}</span>
      </button>
      ${d.classic ? "" : `<div class="trt-dock${wid ? " has" : ""}" data-a="dock" data-i="${i}">${wid ? card(wid, packOf(d, wid).shiny) : `<span>${S.step === "place" ? "Pose une carte ici" : ""}</span>`}</div>`}
      <div class="trt-cap">${up && lame ? capHTML(lame) : ""}</div>
    </div>`;
  }
  const capHTML = l => `<b>${esc(lameName(l.c))}</b>${l.r ? `<em>renversée</em>` : ""}<small>${esc(l.r ? l.rev : l.up)}</small>`;
  function table() {
    const d = S.d, hand = (d.pack || []).filter(p => !S.place.includes(p.id));
    const tip = S.step === "deal" ? (d.classic ? "Cinq lames t'attendent, face cachée. Retourne-les quand tu es prêt." : "Cinq lames t'attendent, face cachée. Ouvre ton pack pour savoir qui les accompagnera.")
      : S.step === "place" ? "Pose chaque carte sur une lame : touche une carte, puis l'emplacement de ton choix."
      : S.hist ? `Tirage du ${day(d.at)}` : SEE(d);
    body(`<div class="trt-table step-${S.step}${d.classic ? " is-classic" : ""}${d.simple ? " is-simple" : ""}">
      <div class="trt-head"><b>${esc(d.theme.ic)} ${esc(d.theme.n)}</b>${d.question ? `<p class="trt-q">« ${esc(d.question)} »</p>` : ""}<p class="trt-tip">${esc(tip)}</p></div>
      <div class="trt-slots">${[0, 1, 2, 3, 4].map(slotHTML).join("")}</div>
      ${S.step === "place" ? `<div class="trt-hand">${hand.map(p => `<button type="button" class="trt-hc${S.sel === p.id ? " sel" : ""}" data-a="pick" data-id="${esc(p.id)}">${card(p.id, p.shiny)}${p.new ? `<i class="trt-new">nouvelle</i>` : ""}<small>${esc(nameOf(p.id))}</small></button>`).join("") || `<p class="trt-tip">Toutes les cartes sont posées. Tu peux encore en reprendre une en la touchant.</p>`}</div>` : ""}
      <div class="trt-acts">${S.step === "deal" ? `<button type="button" class="btn ghost" data-a="menu">Changer de thème</button>${d.classic ? `<button type="button" class="btn primary trt-go" data-a="flipc">✨ Retourner les lames</button>` : `<button type="button" class="btn primary trt-go" data-a="pack">🎴 Ouvrir mon pack</button>`}`
        : S.step === "place" ? `<button type="button" class="btn ghost" data-a="rand">🎲 Poser au hasard</button><button type="button" class="btn primary trt-go" data-a="reveal"${S.place.every(Boolean) ? "" : " disabled"}>✨ Retourner les lames</button>`
        : S.hist ? `<button type="button" class="btn ghost" data-a="hist">← Mes tirages</button>` : ""}</div>
      <div class="trt-read" id="trt-read">${S.step === "reveal" && d.reading ? readHTML(d) : ""}</div>
    </div>`);
  }
  const SEE = d => d.classic ? "Touche une lame pour la regarder de près." : "Touche une lame ou une carte pour la regarder de près.";
  const NONE = () => [null, null, null, null, null];
  const readHTML = d => `<div class="trt-txt">${md(d.reading)}</div>${d.src === "ia" ? `<p class="trt-sign">Lecture écrite par Claude à partir de ton tirage. C'est un jeu, pas une prédiction.</p>` : ""}${S.hist ? "" : `<div class="trt-acts"><button type="button" class="btn primary" data-a="again">Nouveau tirage</button></div>`}`;

  /* ---------- Déroulé ---------- */
  async function start(k, q) {
    if (S.busy) return; S.busy = 1;
    try { S.d = await rpc("tarot_start", { p_theme: k, p_classic: S.mode !== "pack", p_question: q || null, p_simple: S.mode === "simple" }); S.ask = 0; S.q = ""; S.step = "deal"; S.place = [null, null, null, null, null]; S.sel = null; S.shown = 0; S.hist = 0; histBtn(); table(); sfx("swipe"); }
    catch (e) { fail(e); }
    S.busy = 0;
  }
  async function openPack() {
    if (S.busy) return; S.busy = 1; const b = $('[data-a="pack"]'); if (b) { b.disabled = true; b.textContent = "Le pack s'ouvre…"; }
    try {
      const d = await rpc("tarot_pack", { p_id: S.d.id });
      S.st.packs = Math.max(0, (S.st.packs | 0) - 1);
      if (C.onPack) await C.onPack(d.pack);
      S.d = d; S.step = "place"; table(); sfx("open");
    } catch (e) { fail(e); if (b) { b.disabled = false; b.textContent = "🎴 Ouvrir mon pack"; } }
    S.busy = 0;
  }
  async function flipc() {
    if (S.busy) return; S.busy = 1; const b = $('[data-a="flipc"]'); if (b) b.disabled = true;
    try { S.d = await rpc("tarot_reveal", { p_id: S.d.id }); S.st.n = (S.st.n | 0) + 1; await play(); }
    catch (e) { fail(e); if (b) b.disabled = false; }
    S.busy = 0;
  }
  function pick(id) { S.sel = S.sel === id ? null : id; sfx("tick"); table(); }
  function put(i) {
    if (S.step !== "place") return;
    if (S.sel) { S.place = S.place.map(x => x === S.sel ? null : x); S.place[i] = S.sel; S.sel = null; sfx("toggle"); }
    else if (S.place[i]) { S.place[i] = null; sfx("tick"); }
    else { const left = (S.d.pack || []).filter(p => !S.place.includes(p.id)); if (left.length === 1) { S.place[i] = left[0].id; sfx("toggle"); } else { C.toast("Choisis d'abord une carte de ton pack."); return; } }
    table();
  }
  function rand() {
    const left = (S.d.pack || []).map(p => p.id).filter(id => !S.place.includes(id));
    for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
    S.place = S.place.map(x => x || left.pop()); S.sel = null; sfx("swipe"); table();
  }
  const descOf = id => { const c = C.byId.get(id); if (!c) return ""; const cat = C.catName ? C.catName(c) : ""; return (cat ? cat + " · " : "") + (c.text || c.short || ""); };
  async function reveal() {
    if (S.busy || !S.place.every(Boolean)) return; S.busy = 1; const b = $('[data-a="reveal"]'); if (b) b.disabled = true;
    try {
      const desc = {}; S.place.forEach(id => desc[id] = descOf(id));
      S.d = await rpc("tarot_bind", { p_id: S.d.id, p_order: S.place, p_desc: desc });
      S.st.n = (S.st.n | 0) + 1;
      await play();
    } catch (e) { fail(e); if (b) b.disabled = false; }
    S.busy = 0;
  }
  // retourne les lames une à une, puis attend la lecture
  async function play() {
    const run = ++RUN, d = S.d; S.step = "reveal"; S.shown = 0; S.place = d.ord ? d.ord.slice() : NONE(); histBtn(); table();
    const rd = $("#trt-read"); rd.innerHTML = `<p class="trt-wait">${d.ia === false ? "Les lames se retournent…" : "Claude se penche sur ton tirage…"}</p>`;
    const reading = read(d.id, run);
    await wait(500);
    for (let i = 0; i < 5; i++) {
      if (run !== RUN) return;
      const el = $(`.trt-lame[data-i="${i}"]`), l = d.cards[i]; if (!el) return;
      el.classList.add("flip-a"); sfx(i === 4 ? "epic" : "swipe"); await wait(260); if (run !== RUN) return;
      $(".trt-ft", el).innerHTML = `<span class="trt-rv">${face(d, l.c)}</span>`; el.classList.add("is-up"); el.classList.remove("flip-a"); S.shown = i + 1;
      el.setAttribute("aria-label", nameOf(l.c) + (l.r ? ", renversée" : ""));
      $(".trt-cap", el.parentNode).innerHTML = capHTML(l); if (C.fit) C.fit(el);
      await wait(320); if (l.r) { el.classList.add("is-rev"); await wait(450); }
      await wait(350);
    }
    const r = await reading; if (run !== RUN) return;
    const tip = $(".trt-tip"); if (tip) tip.textContent = SEE(d);
    if (r) { S.d = Object.assign({}, d, r); rd.innerHTML = readHTML(S.d); rd.classList.add("in"); sfx("legendary"); try { rd.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (_) {} }
    else rd.innerHTML = `<p class="trt-wait">La lecture met du temps à arriver.</p><div class="trt-acts"><button type="button" class="btn primary" data-a="retry">Réessayer</button></div>`;
  }
  async function read(id, run) {
    for (let k = 0; k < 40; k++) {
      if (run !== RUN) return null;
      try { const r = await rpc("tarot_read", { p_id: id }); if (r && r.done) return r; } catch (e) { if (k > 2) { fail(e); return null; } }
      await wait(k < 3 ? 1200 : 2000);
    }
    return null;
  }
  function resume(d) {
    S.d = d; S.hist = 0; S.sel = null;
    if (d.state === "pack") { S.step = "place"; S.place = [null, null, null, null, null]; S.shown = 0; histBtn(); table(); C.toast("Ton tirage t'attendait : pose tes cartes."); }
    else play();
  }

  /* ---------- Mes tirages ---------- */
  async function hist() {
    RUN++; S.step = "hist"; histBtn(); body(`<p class="trt-wait">Chargement…</p>`);
    let L = []; try { L = await rpc("tarot_mine"); } catch (e) { fail(e); }
    S.list = L || [];
    body(`<div class="trt-menu"><div class="trt-acts"><button type="button" class="btn ghost" data-a="menu">← Retour</button></div>
      ${S.list.length ? `<div class="trt-hl">${S.list.map((d, i) => `<button type="button" class="trt-hi" data-a="see" data-n="${i}"><span class="trt-thi">${esc(d.theme.ic)}</span><span><b>${esc(d.theme.n)}${d.simple ? ` <i>simplifié</i>` : d.classic ? ` <i>classique</i>` : ""}</b>${d.question ? `<small>« ${esc(d.question)} »</small>` : ""}<small>${esc(day(d.at))} · ${d.cards.map(l => esc(lameName(l.c))).join(", ")}</small></span></button>`).join("")}</div>` : `<p class="trt-note">Tu n'as pas encore de tirage.</p>`}</div>`);
  }
  function see(n) { const d = S.list && S.list[n]; if (!d) return; RUN++; S.d = d; S.step = "reveal"; S.hist = 1; S.shown = 5; S.place = d.ord ? d.ord.slice() : NONE(); histBtn(); table(); $("#trt-read").classList.add("in"); }

  /* ---------- Regarder une carte de près ---------- */
  function zoom(html, txt) {
    const z = document.createElement("div"); z.className = "trt-zoom"; z.innerHTML = `<div class="trt-zc">${html}</div>${txt ? `<div class="trt-zt">${txt}</div>` : ""}<button type="button" class="btn ghost">Fermer</button>`;
    z.addEventListener("click", e => { if (!e.target.closest(".nsfw-tag")) z.remove(); }); o.append(z); if (C.fit) C.fit(z);
  }
  function onClick(e) {
    if (e.target.closest(".trt-zoom")) return;
    const b = e.target.closest("[data-a]"); if (!b || b.disabled) return; const a = b.dataset.a, i = +b.dataset.i;
    if (a === "close") return close();
    if (a === "menu" || a === "again") return refresh().then(menu);
    if (a === "hist") return hist();
    if (a === "see") return see(+b.dataset.n);
    if (a === "theme") return start(b.dataset.k);
    if (a === "mode") return setMode(b.dataset.m);
    if (a === "ask") { S.ask = !S.ask; return menu(); }
    if (a === "flipc") return flipc();
    if (a === "pack") return openPack();
    if (a === "pick") return pick(b.dataset.id);
    if (a === "rand") return rand();
    if (a === "reveal") return reveal();
    if (a === "retry") return play();
    if (a === "lame" || a === "dock") {
      if (S.step === "place") return put(i);
      if (S.step !== "reveal") return;
      if (e.target.closest(".nsfw-tag")) return;
      const d = S.d, l = d.cards && d.cards[i];
      if (a === "lame" && l && S.shown > i) return zoom(`<span class="trt-rv${l.r ? " rev" : ""}">${face(d, l.c)}</span>`, `<b>${esc(nameOf(l.c))}${l.r ? " · renversée" : ""}</b><p><i>${esc(d.theme.pos[i][0])}</i></p><p><u>À l'endroit</u> ${esc(l.up)}</p><p><u>Renversée</u> ${esc(l.rev)}</p>`);
      if (a === "dock" && S.place[i]) return zoom(card(S.place[i], packOf(d, S.place[i]).shiny), `<b>${esc(nameOf(S.place[i]))}</b><p><i>posée sur ${esc(l && S.shown > i ? lameName(l.c) : "une lame")}</i></p>`);
    }
  }
  async function refresh() { try { const st = await rpc("tarot_state"); if (st && st.ok) S.st = st; } catch (_) {} }

  async function open(ctx) {
    if (o) return; C = ctx; S = { st: null, d: null, step: "menu", place: [], sel: null, shown: 0, hist: 0, busy: 0, ask: 0, q: "", mode: "pack" }; try { S.mode = MODES[+localStorage.getItem("wc-trt-mode")] || "pack"; } catch (_) {} shell();
    try {
      const st = await rpc("tarot_state");
      if (!st || !st.ok) { C.toast("Le tarot n'est pas encore ouvert."); return close(); }
      S.st = st; if (st.cur) resume(st.cur); else menu();
    } catch (e) { fail(e); close(); }
  }
  function close() { RUN++; if (o) { o.remove(); o = null; } document.documentElement.style.overflow = ""; if (C && C.onClose) C.onClose(); }
  W.WikiTarot = { open, close, _t: { get S() { return S; } } };
})(window);
