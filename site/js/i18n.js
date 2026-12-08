// Idioma de la página (2026-12-08): español en países hispanohablantes, inglés en el resto, según la IP
// (GET /api/geo). Mientras llega la respuesta (solo la primera visita) se usa el idioma del navegador.
// El visitante puede cambiarlo con el botón ES/EN (se recuerda) o con ?lang=en / ?lang=es.
// Se carga en <head> SIN defer para poner el idioma antes de pintar.
//
// Marcado: data-i18n="clave" (reemplaza el contenido) y data-i18n-attr="aria-label:clave;placeholder:clave".
// El HTML trae el español; aquí solo está el inglés. Los textos de los scripts usan SE.t("es", "en").
(() => {
  const KEY = "se-lang";
  const GEO = "se-geo";
  const GEO_TTL = 7 * 86_400_000;
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
  const ok = (l) => l === "es" || l === "en";

  let qs = null;
  try { qs = new URLSearchParams(location.search).get("lang"); } catch { /* URL rara */ }
  if (ok(qs)) set(KEY, qs);
  const manual = ok(get(KEY)) ? get(KEY) : null;
  let geo = null;
  try { geo = JSON.parse(get(GEO) || "null"); } catch { geo = null; }
  const geoFresh = geo && Date.now() - geo.at < GEO_TTL;
  const browser = String((navigator.languages && navigator.languages[0]) || navigator.language || "es").toLowerCase().startsWith("es") ? "es" : "en";
  const first = manual || (geoFresh && ok(geo.lang) ? geo.lang : null) || browser;
  const html = document.documentElement;

  const EN = {
    // Navegación común (nav.js)
    "nav.home": "Home", "nav.how": "How to play", "nav.egg": "Open an egg", "nav.mythic": "Mythic eggs", "nav.creators": "Creators", "nav.staff": "Staff",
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
    "ft.title": "Ready for takeoff?", "ft.play": "Play free on Roblox",
    "ft.legal": "Sky Eggs is a game made on Roblox. This page is not affiliated with Roblox Corporation. Roblox is a registered trademark of Roblox Corporation.",
    // Rarezas (tabla de probabilidades)
    "tier.common": "Common", "tier.uncommon": "Uncommon", "tier.rare": "Rare", "tier.epic": "Epic", "tier.legendary": "Legendary", "tier.mythic": "Mythic", "tier.ancestral": "Ancestral",
  };

  const originals = new WeakMap(); // nodo → { html, attrs }
  const apply = (root = document) => {
    const lang = window.SE.lang;
    // Páginas aún solo en español (/creadores/, /staff/): se traduce el menú, el contenido queda en español.
    html.lang = html.hasAttribute("data-i18n-partial") ? "es" : lang;
    html.dataset.lang = lang;
    for (const node of root.querySelectorAll("[data-i18n]")) {
      if (!originals.has(node)) originals.set(node, { html: node.innerHTML, attrs: {} });
      const key = node.getAttribute("data-i18n");
      // Textos propios (sin datos del visitante): innerHTML es seguro aquí.
      node.innerHTML = lang === "en" && EN[key] != null ? EN[key] : originals.get(node).html;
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
    const t = document.querySelector("title[data-i18n-title]");
    if (t) {
      if (!t.dataset.es) t.dataset.es = t.textContent;
      t.textContent = lang === "en" && EN[t.dataset.i18nTitle] ? EN[t.dataset.i18nTitle] : t.dataset.es;
    }
    html.classList.add("i18n-ready");
  };

  window.SE = {
    lang: first,
    source: manual ? "manual" : geoFresh ? "ip" : "browser",
    country: geoFresh ? geo.cc || null : null,
    t: (es, en) => (window.SE.lang === "en" ? en : es),
    en: (key) => EN[key],
    apply,
    setLang(lang, isManual) {
      if (!ok(lang)) return;
      if (isManual) { set(KEY, lang); window.SE.source = "manual"; }
      if (lang === window.SE.lang) return;
      window.SE.lang = lang;
      apply();
      document.dispatchEvent(new CustomEvent("se:lang", { detail: { lang, manual: Boolean(isManual) } }));
    },
  };
  if (!html.hasAttribute("data-i18n-partial")) html.lang = first;
  html.dataset.lang = first;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => apply(), { once: true });
  else apply();
  // Por si algo falla: nunca dejar la página oculta.
  setTimeout(() => html.classList.add("i18n-ready"), 1500);

  // Primera visita (o geo vieja): pregunta el país por la IP y cambia si no lo eligió el visitante.
  if (!geoFresh) {
    fetch("/api/geo", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        set(GEO, JSON.stringify({ lang: j.lang || null, cc: j.country || null, at: Date.now() }));
        window.SE.country = j.country || null;
        if (!manual && ok(j.lang) && j.lang !== window.SE.lang) { window.SE.source = "ip"; window.SE.setLang(j.lang, false); }
        else if (!manual && ok(j.lang)) window.SE.source = "ip";
      })
      .catch(() => { /* sin red: queda el idioma del navegador */ });
  }
})();
