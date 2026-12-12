// Idioma de TODA la web (2026-12-08): español si el país de la IP habla español o si el navegador está en
// español; inglés en el resto. El visitante puede cambiarlo con ES/EN (se recuerda), ?lang=en|es, y
// ?lang=auto vuelve a la detección automática. Se carga en <head> SIN defer para no parpadear.
//
// Dos formas de traducir:
//  1. data-i18n="clave" / data-i18n-attr="aria-label:clave" con el diccionario EN de abajo (portada).
//  2. Diccionario de frases: cada página registra { "texto en español": "English" } con SE.addDict()
//     (archivos /js/lang/*.js) y se traducen todos los textos y atributos de la página, también los que
//     los scripts agregan después (MutationObserver). SE.addPatterns() para textos con números.
// Los textos de los scripts también pueden usar SE.t("es", "en").
(() => {
  const KEY = "se-lang";
  const GEO = "se-geo2";
  const GEO_TTL = 86_400_000; // 1 día (si no se supo el país, se vuelve a preguntar en la próxima visita)
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
  const del = (k) => { try { localStorage.removeItem(k); } catch { /* nada */ } };
  const ok = (l) => l === "es" || l === "en";

  let qs = null;
  try { qs = new URLSearchParams(location.search).get("lang"); } catch { /* URL rara */ }
  if (ok(qs)) set(KEY, qs);
  if (qs === "auto") del(KEY);
  try { localStorage.removeItem("se-geo"); } catch { /* formato viejo */ }
  const manual = ok(get(KEY)) ? get(KEY) : null;
  let geo = null;
  try { geo = JSON.parse(get(GEO) || "null"); } catch { geo = null; }
  const geoFresh = Boolean(geo && geo.cc && Date.now() - geo.at < GEO_TTL);
  const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""]).map((x) => String(x).toLowerCase());
  const browserEs = langs.some((x) => x.startsWith("es"));
  // Español gana si cualquiera de las dos señales lo dice (público principal: Latinoamérica).
  const decide = (ipLang) => (browserEs || ipLang === "es" ? "es" : ipLang || (langs[0] && !langs[0].startsWith("es") ? "en" : "es"));
  const first = manual || decide(geoFresh ? geo.lang : null);
  const html = document.documentElement;

  const EN = {
    // Navegación común (nav.js)
    "nav.home": "Home", "nav.how": "How to play", "nav.egg": "Open an egg", "nav.mythic": "Mythic eggs", "nav.creators": "Creators", "nav.staff": "Staff", "nav.changelog": "Changelog",
    "nav.discord": "Discord", "nav.panel": "My panel", "nav.play": "Play", "nav.menu": "Menu", "nav.close": "Close menu", "nav.sections": "On this page",
    "nav.site": "Sky Eggs", "nav.lang": "Idioma / Language", "nav.skip": "Skip to content",
    // Portada
    "meta.title": "Sky Eggs | Free Roblox game",
    "hero.kicker": "A Roblox game",
    "hero.title": "Jump between sky islands and open eggs full of pets",
    "hero.lead": "Do parkour, glide with your parachute, hatch giant eggs and collect super rare pets. Free on computer, phone, tablet and console.",
    "hero.play": "Play free on Roblox", "hero.discord": "Join the Discord",
    "hero.alt": "Sky Eggs cover: a Roblox character holds an egg next to two dragon pets, with floating islands behind",
    "steps.title": "How to play", "steps.lead": "Four steps and you're already collecting.",
    "steps.1.t": "Explore the islands", "steps.1.p": "Jump from island to island doing parkour. The cannon launches you to each one, from Sakura to Mushroom Island and beyond.",
    "steps.2.t": "Catch eggs", "steps.2.p": "Eggs appear all over the sky. Every island has its own, and the rarest ones spawn on the farthest islands.",
    "steps.3.t": "Hatch them", "steps.3.p": "Take them to your plot and wait for them to grow. At night they hatch ten times faster.",
    "steps.4.t": "Collect pets", "steps.4.p": "Crack the egg and see who comes out. The rarest pets give you way more coins.",
    "extras.title": "And much more",
    "extras.1.t": "Parachute", "extras.1.p": "Glide through the sky without fear of falling.",
    "extras.2.t": "Mutations", "extras.2.p": "Rain, snow and storms change your pets.",
    "extras.3.t": "Trading", "extras.3.p": "Trade pets with friends at the Trading Plaza.",
    "extras.4.t": "Rewards", "extras.4.p": "Free spin every hour and gifts for playing.",
    "myth.kicker": "New rarity",
    "myth.title": "Mythic eggs",
    "myth.lead": "From Volcanic Island on, 13 Mythic eggs appear. They are <b>fragile</b>: when you grab one a timer starts, and if it doesn't reach your base in time it breaks! From them come the <b class=\"tag-ancestral\">Ancestral</b> pets, the rarest in the game.",
    "myth.f1": "13 Mythic eggs", "myth.f2": "Fragile: run to your base", "myth.f3": "19 Ancestral pets", "myth.f4": "Mythic Lab in the skill tree",
    "myth.note": "Mythic eggs spawn on Volcanic Island, Beach, Mushroom Island and Abyssal Reef.",
    "egg.title": "Try your luck",
    "egg.lead": "Tap the egg until it cracks. If you get a <b class=\"tag-legend\">Legendary</b>, <b class=\"tag-mythic\">Mythic</b> or <b class=\"tag-ancestral\">Ancestral</b> pet, you take it to the game!",
    "egg.tabs": "How to get the prize", "egg.tab.mail": "To my mailbox", "egg.tab.code": "I want a code",
    "egg.finder.label": "Your Roblox username or display name", "egg.finder.ph": "E.g. PepitoGamer", "egg.finder.btn": "Search",
    "egg.finder.help": "Type your @username or the name above your character. Accounts show up as you type.",
    "egg.found": "Accounts found", "egg.me.label": "The prize goes to", "egg.me.change": "Change",
    "egg.code.info": "If you get a Legendary, Mythic or Ancestral pet, we give you a code. Redeem it in the game in <b>Shop → Codes</b> and it will arrive in your mailbox.",
    "egg.taps": "<b>3</b> taps left",
    "egg.again": "Open another", "egg.real": "Open real eggs",
    "egg.odds.title": "Odds of this egg",
    "egg.note": "Much easier than in the game! The limit resets every day at midnight (Colombia time).",
    "egg.limits.title": "Daily limit per account:", "egg.limits.rest": "Common, Uncommon, Rare and Epic don't give a prize in the game.",
    "egg.aria": "Tap the egg",
    "cc.title": "Our creators", "cc.lead": "They make Sky Eggs videos. Follow them!", "cc.count": "in the program",
    "cc.prev": "See previous creators", "cc.next": "See more creators", "cc.track": "Sky Eggs content creators",
    "cc.cta": "Do you make Sky Eggs videos? Join the creator program →",
    "dc.title": "Join the community",
    "dc.p": "On our Discord you hear about updates first, find codes, trade and play with other players.",
    "dc.btn": "Join the Discord", "dc.alt": "Sky Eggs Discord banner with pets and the Discord logo",
    "ft.title": "Ready for takeoff?", "ft.play": "Play free on Roblox", "ft.changelog": "Updates and versions",
    "ft.legal": "Sky Eggs is a game made on Roblox. This page is not affiliated with Roblox Corporation. Roblox is a registered trademark of Roblox Corporation.",
    // Rarezas (tabla de probabilidades)
    "tier.common": "Common", "tier.uncommon": "Uncommon", "tier.rare": "Rare", "tier.epic": "Epic", "tier.legendary": "Legendary", "tier.mythic": "Mythic", "tier.ancestral": "Ancestral",
  };

  const originals = new WeakMap(); // nodo → { html, attrs }
  // Diccionario de frases (español → inglés) y patrones para textos con números.
  const norm = (x) => String(x).replace(/\s+/g, " ").trim();
  const TEXT = new Map();
  const PATTERNS = [];
  const textOrig = new WeakMap(); // nodo de texto → { es, en }
  const attrOrig = new WeakMap(); // elemento → { attr: { es, en } }
  const ATTRS = ["alt", "aria-label", "placeholder", "title"];
  const lookup = (es) => {
    const k = norm(es);
    if (!k) return null;
    if (TEXT.has(k)) return TEXT.get(k);
    for (const [re, fn] of PATTERNS) { const m = k.match(re); if (m) return typeof fn === "function" ? fn(...m) : k.replace(re, fn); }
    return null;
  };
  const SKIP = new Set(["SCRIPT", "STYLE", "CODE", "KBD", "PRE", "TEXTAREA", "NOSCRIPT"]);
  const translateText = (node, lang) => {
    const parent = node.parentElement;
    if (!parent || SKIP.has(parent.tagName) || parent.closest("[data-i18n], [data-no-i18n], [contenteditable]")) return;
    let o = textOrig.get(node);
    if (!o || (node.data !== o.es && node.data !== o.en)) { o = { es: node.data, en: null }; textOrig.set(node, o); } // texto nuevo del script
    if (lang === "en") {
      if (o.en == null) {
        const tr = lookup(o.es);
        if (tr == null) return;
        const lead = o.es.match(/^\s*/)[0], trail = o.es.match(/\s*$/)[0];
        o.en = lead + tr + trail;
      }
      if (node.data !== o.en) node.data = o.en;
    } else if (node.data !== o.es) node.data = o.es;
  };
  const translateAttrs = (elmt, lang) => {
    if (elmt.closest("[data-no-i18n]")) return;
    let o = attrOrig.get(elmt);
    for (const a of ATTRS) {
      if (!elmt.hasAttribute(a) || (a === "data-i18n-attr")) continue;
      if (elmt.hasAttribute("data-i18n-attr") && elmt.getAttribute("data-i18n-attr").includes(`${a}:`)) continue;
      if (!o) { o = {}; attrOrig.set(elmt, o); }
      const cur = elmt.getAttribute(a);
      if (!o[a] || (cur !== o[a].es && cur !== o[a].en)) o[a] = { es: cur, en: lookup(cur) };
      const v = lang === "en" && o[a].en != null ? o[a].en : o[a].es;
      if (cur !== v) elmt.setAttribute(a, v);
    }
  };
  const translateTree = (root, lang) => {
    if (!TEXT.size && !PATTERNS.length) return;
    if (root.nodeType === 3) { translateText(root, lang); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (w.nextNode()) texts.push(w.currentNode);
    for (const t of texts) translateText(t, lang);
    if (root.nodeType === 1) translateAttrs(root, lang);
    for (const e of root.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(","))) translateAttrs(e, lang);
  };

  const apply = (root = document) => {
    const lang = window.SE.lang;
    html.lang = lang;
    html.dataset.lang = lang;
    for (const node of root.querySelectorAll("[data-i18n]")) {
      if (!originals.has(node)) originals.set(node, { html: node.innerHTML, attrs: {} });
      const key = node.getAttribute("data-i18n");
      // Textos propios (sin datos del visitante): innerHTML es seguro aquí.
      const v = lang === "en" ? (EN[key] != null ? EN[key] : lookup(originals.get(node).html)) : null;
      node.innerHTML = v != null ? v : originals.get(node).html;
    }
    for (const node of root.querySelectorAll("[data-i18n-attr]")) {
      if (!originals.has(node)) originals.set(node, { html: null, attrs: {} });
      const o = originals.get(node);
      for (const pair of node.getAttribute("data-i18n-attr").split(";")) {
        const [attr, key] = pair.split(":").map((x) => x && x.trim());
        if (!attr || !key) continue;
        if (!(attr in o.attrs)) o.attrs[attr] = node.getAttribute(attr);
        const v = lang === "en" && EN[key] != null ? EN[key] : o.attrs[attr];
        if (v != null) node.setAttribute(attr, v);
      }
    }
    if (document.body) translateTree(root === document ? document.body : root, lang);
    const t = document.querySelector("title");
    if (t) {
      if (!t.dataset.es) t.dataset.es = t.textContent;
      const tr = lang === "en" ? (t.dataset.i18nTitle && EN[t.dataset.i18nTitle]) || lookup(t.dataset.es) : null;
      t.textContent = tr || t.dataset.es;
    }
    html.classList.add("i18n-ready");
  };

  // Contenido que agregan los scripts (carruseles, panel): se traduce al aparecer.
  let observer = null;
  const watch = () => {
    if (observer || !document.body || !("MutationObserver" in window)) return;
    observer = new MutationObserver((muts) => {
      if (window.SE.lang !== "en") return;
      for (const m of muts) {
        if (m.type === "characterData") translateText(m.target, "en");
        else if (m.type === "attributes") translateAttrs(m.target, "en");
        else for (const n of m.addedNodes) { translateTree(n, "en"); if (n.nodeType === 1) for (const d of [n, ...n.querySelectorAll("[data-i18n]")]) if (d.hasAttribute && d.hasAttribute("data-i18n")) apply(d.parentElement || d); }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };

  window.SE = {
    lang: first,
    source: manual ? "manual" : geoFresh ? "ip" : "browser",
    country: geoFresh ? geo.cc || null : null,
    t: (es, en) => (window.SE.lang === "en" ? en : es),
    en: (key) => EN[key],
    apply,
    addDict(dict) {
      for (const [es, en] of Object.entries(dict || {})) TEXT.set(norm(es), en);
      if (document.body && window.SE.lang === "en") apply();
    },
    addPatterns(list) { PATTERNS.push(...(list || [])); if (document.body && window.SE.lang === "en") apply(); },
    setLang(lang, isManual) {
      if (!ok(lang)) return;
      if (isManual) { set(KEY, lang); window.SE.source = "manual"; }
      if (lang === window.SE.lang) return;
      window.SE.lang = lang;
      apply();
      document.dispatchEvent(new CustomEvent("se:lang", { detail: { lang, manual: Boolean(isManual) } }));
    },
    // Volver a la detección automática (quita la elección manual).
    auto() { del(KEY); window.SE.source = "auto"; window.SE.setLang(decide(window.SE.ipLang || null), false); },
  };
  html.lang = first;
  html.dataset.lang = first;

  // Botones ES/EN sueltos (panel): [data-lang-toggle] alterna el idioma y muestra cuál está activo.
  const paintToggles = () => {
    for (const b of document.querySelectorAll("[data-lang-toggle]")) {
      b.textContent = window.SE.lang === "en" ? "EN · ES" : "ES · EN";
      b.title = window.SE.lang === "en" ? "Cambiar a español" : "Switch to English";
      if (!b.dataset.bound) {
        b.dataset.bound = "1";
        b.setAttribute("data-no-i18n", "");
        b.addEventListener("click", () => { window.SE.setLang(window.SE.lang === "en" ? "es" : "en", true); if (window.SE_TRACK) window.SE_TRACK("lang", window.SE.lang, null, "toggle"); });
      }
    }
  };
  document.addEventListener("se:lang", paintToggles);
  const ready = () => { apply(); watch(); paintToggles(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready, { once: true });
  else ready();
  // Por si algo falla: nunca dejar la página oculta.
  setTimeout(() => html.classList.add("i18n-ready"), 1500);

  // País por la IP (una vez al día). Si el visitante no eligió a mano, se aplica.
  if (!geoFresh) {
    fetch("/api/geo", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        if (j.country) set(GEO, JSON.stringify({ lang: j.lang || null, cc: j.country, at: Date.now() }));
        window.SE.country = j.country || null;
        window.SE.ipLang = j.lang || null;
        if (!manual) { window.SE.source = j.country ? "ip" : "browser"; window.SE.setLang(decide(j.lang || null), false); }
      })
      .catch(() => { /* sin red: queda la decisión por el navegador */ });
  } else window.SE.ipLang = geo.lang;
})();
