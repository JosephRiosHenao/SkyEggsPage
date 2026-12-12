// Menú de la página en celular (2026-12-08): en pantallas chicas los enlaces de arriba no cabían y solo se
// podía ver la portada. Ahora hay un botón ☰ que abre un menú con las secciones de la página actual y
// todas las páginas (Inicio, Creadores, Staff, Novedades, Discord, Mi panel) + el cambio de idioma ES/EN.
// Sirve en la portada, /creadores/ y /staff/ sin tocar su HTML: lee los enlaces de .nav__links.
(() => {
  const nav = document.querySelector("header.nav");
  if (!nav) return;
  const T = (es, en) => (window.SE ? window.SE.t(es, en) : es);
  const track = (...a) => { if (window.SE_TRACK) window.SE_TRACK(...a); };
  const here = location.pathname.replace(/index\.html$/, "");
  const DISCORD = "https://discord.gg/sTgtR7KdGQ";
  const PAGES = [
    ["/", "nav.home", "Inicio", "🏠"],
    ["/creadores/", "nav.creators", "Creadores", "🎥"],
    ["/staff/", "nav.staff", "Staff", "🛡️"],
    ["/changelog/", "nav.changelog", "Novedades", "📜"],
    [DISCORD, "nav.discord", "Discord", "💬"],
    ["/creadores/panel/", "nav.panel", "Mi panel", "🔑"],
  ];
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids) if (k != null) n.append(k);
    return n;
  };

  // Enlaces globales que faltan en el menú de escritorio (p. ej. Staff en /creadores/).
  const links = nav.querySelector(".nav__links");

  // ---------- Botón de idioma (también en escritorio) ----------
  const langBtn = el("button", { class: "nav__lang", type: "button", "data-i18n-attr": "aria-label:nav.lang", "aria-label": "Idioma / Language" });
  const paintLang = () => {
    const l = window.SE ? window.SE.lang : "es";
    langBtn.replaceChildren(el("span", { class: l === "es" ? "is-on" : null }, "ES"), el("span", { class: l === "en" ? "is-on" : null }, "EN"));
    langBtn.title = l === "es" ? "Switch to English" : "Cambiar a español";
  };
  langBtn.addEventListener("click", () => {
    if (!window.SE) return;
    const next = window.SE.lang === "es" ? "en" : "es";
    window.SE.setLang(next, true);
    track("lang", next, null, "nav");
  });

  // ---------- Botón ☰ y menú ----------
  const burger = el("button", { class: "nav__burger", type: "button", "aria-expanded": "false", "aria-controls": "se-drawer", "data-i18n-attr": "aria-label:nav.menu", "aria-label": "Menú" },
    el("span", { class: "nav__burger-lines", "aria-hidden": "true" }, el("i"), el("i"), el("i")));
  const drawer = el("div", { class: "drawer", id: "se-drawer", role: "dialog", "aria-modal": "true", "aria-label": "Menú", hidden: true });
  const backdrop = el("div", { class: "drawer__backdrop", hidden: true });

  const buildDrawer = () => {
    const sections = links ? [...links.querySelectorAll("a")].filter((a) => {
      const href = a.getAttribute("href") || "";
      return href.startsWith("#");
    }) : [];
    const pageItems = PAGES.map(([href, key, es, icon]) => {
      const external = href.startsWith("http");
      const current = !external && (href === here || (href !== "/" && here.startsWith(href) && !(href === "/creadores/" && here.startsWith("/creadores/panel/"))));
      return el("li", {}, el("a", {
        class: `drawer__link${current ? " is-current" : ""}`, href, "aria-current": current ? "page" : null,
        target: external ? "_blank" : null, rel: external ? "noopener" : null, "data-track": `menu:${key.slice(4)}`,
      }, el("span", { class: "drawer__icon", "aria-hidden": "true" }, icon), el("span", { "data-i18n": key }, es)));
    });
    const close = el("button", { class: "drawer__close", type: "button", "data-i18n-attr": "aria-label:nav.close", "aria-label": "Cerrar menú", onclick: () => toggle(false) }, "✕");
    const play = nav.querySelector(".btn--yolk");
    const lang2 = el("div", { class: "drawer__lang" },
      el("p", { class: "drawer__title", "data-i18n": "nav.lang" }, "Idioma / Language"),
      el("div", { class: "drawer__langs" },
        ...["es", "en"].map((l) => el("button", { type: "button", class: `drawer__langbtn${window.SE && window.SE.lang === l ? " is-on" : ""}`, "data-lang": l,
          onclick: () => { if (window.SE) window.SE.setLang(l, true); track("lang", l, null, "menu"); paintDrawerLang(); } }, l === "es" ? "🇪🇸 Español" : "🇺🇸 English"))));
    drawer.replaceChildren(
      el("div", { class: "drawer__head" },
        el("a", { class: "nav__logo", href: "/" }, el("img", { src: "/favicon-32.png", width: "32", height: "32", alt: "" }), el("span", {}, "Sky Eggs")),
        close),
      sections.length ? el("p", { class: "drawer__title", "data-i18n": "nav.sections" }, "En esta página") : null,
      sections.length ? el("ul", { class: "drawer__list drawer__list--sections" }, ...sections.map((a) => el("li", {},
        el("a", { class: "drawer__link", href: a.getAttribute("href"), "data-track": `menu-section:${a.getAttribute("href").slice(1)}`,
          "data-i18n": a.getAttribute("data-i18n") || null }, a.textContent)))) : null,
      el("p", { class: "drawer__title", "data-i18n": "nav.site" }, "Sky Eggs"),
      el("ul", { class: "drawer__list" }, ...pageItems),
      lang2,
      play ? el("a", { class: "btn btn--yolk drawer__play", href: play.getAttribute("href"), target: play.getAttribute("target"), rel: play.getAttribute("rel"), "data-track": "play-menu" },
        el("span", { "data-i18n": play.getAttribute("href").includes("roblox.com") ? "nav.play" : "nav.panel" }, play.textContent.trim())) : null,
    );
    if (window.SE) window.SE.apply(drawer);
  };
  const paintDrawerLang = () => {
    for (const b of drawer.querySelectorAll(".drawer__langbtn")) b.classList.toggle("is-on", window.SE && b.dataset.lang === window.SE.lang);
  };

  let lastFocus = null;
  function toggle(open) {
    const isOpen = !drawer.hidden;
    if (open === isOpen) return;
    if (open) {
      buildDrawer();
      lastFocus = document.activeElement;
      drawer.hidden = false; backdrop.hidden = false;
      requestAnimationFrame(() => { drawer.classList.add("is-open"); backdrop.classList.add("is-open"); });
      document.documentElement.classList.add("drawer-open");
      burger.setAttribute("aria-expanded", "true");
      drawer.querySelector(".drawer__close").focus();
      track("menu", "open");
    } else {
      drawer.classList.remove("is-open"); backdrop.classList.remove("is-open");
      document.documentElement.classList.remove("drawer-open");
      burger.setAttribute("aria-expanded", "false");
      setTimeout(() => { drawer.hidden = true; backdrop.hidden = true; }, 220);
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }
  }
  burger.addEventListener("click", () => toggle(drawer.hidden));
  backdrop.addEventListener("click", () => toggle(false));
  drawer.addEventListener("click", (e) => { if (e.target.closest("a")) toggle(false); });
  document.addEventListener("keydown", (e) => {
    if (drawer.hidden) return;
    if (e.key === "Escape") { toggle(false); return; }
    if (e.key === "Tab") { // foco dentro del menú
      const f = [...drawer.querySelectorAll("a, button")];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  // Al pasar a escritorio se cierra.
  window.matchMedia("(min-width: 901px)").addEventListener?.("change", (m) => { if (m.matches) toggle(false); });

  const actions = el("div", { class: "nav__actions" });
  const cta = nav.querySelector(".btn");
  nav.append(actions);
  actions.append(langBtn);
  if (cta) actions.append(cta);
  actions.append(burger);
  document.body.append(backdrop, drawer);
  paintLang();
  if (window.SE) window.SE.apply(nav);
  document.addEventListener("se:lang", () => { paintLang(); paintDrawerLang(); });

  // Barra fija en celular: aparece con sombra al bajar (siempre a mano para abrir el menú).
  const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 40);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
})();
