// Changelog público (GET /api/changelog). Cada entrada trae sus textos en español e inglés: se pinta en el
// idioma de la página y se vuelve a pintar al cambiar ES/EN. Enlaces de Discord: #game-1.4.0 / #web-1.2.0.
(() => {
  const list = document.getElementById("cl-entries");
  if (!list) return;
  const more = document.getElementById("cl-more");
  const empty = document.getElementById("cl-empty");
  const error = document.getElementById("cl-error");
  const lang = () => (window.SE && window.SE.lang === "en" ? "en" : "es");
  const T = (es, en) => (lang() === "en" ? en : es);
  const SECTIONS = [
    ["new", "✨", "Novedades", "New"],
    ["improved", "🚀", "Mejoras", "Improvements"],
    ["balance", "⚖️", "Ajustes", "Adjustments"],
    ["fixed", "🛠️", "Correcciones", "Fixes"],
    ["removed", "🧹", "Retirado", "Removed"],
  ];
  let entries = [];
  let filter = "all";
  let hasMore = false;
  let loading = false;

  const el = (tag, cls, ...kids) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const k of kids) if (k != null && k !== "") n.append(k);
    return n;
  };
  const txt = (p) => (p ? p[lang()] || p.es || p.en || "" : "");
  const fmtDate = (ms) => new Date(ms).toLocaleDateString(lang() === "en" ? "en-US" : "es-ES", { day: "numeric", month: "long", year: "numeric" });

  function card(e) {
    const n = e.notes || {};
    const game = e.track === "game";
    const li = el("li", `cl-entry cl-entry--${e.track}`);
    li.id = `${e.track}-${e.version}`;
    const head = el("header", "cl-entry__head",
      el("span", "cl-badge", game ? T("🎮 Juego", "🎮 Game") : T("🌐 Página web", "🌐 Website")),
      el("span", "cl-version", `v${e.version}`),
      el("time", "cl-date", fmtDate(e.createdAt)));
    head.querySelector("time").dateTime = new Date(e.createdAt).toISOString();
    const link = el("a", "cl-anchor", "#");
    link.href = `#${li.id}`;
    link.setAttribute("aria-label", T("Enlace a esta versión", "Link to this version"));
    head.append(link);
    li.append(head, el("h2", "cl-entry__title", txt(n.title)));
    if (n.summary) li.append(el("p", "cl-entry__summary", txt(n.summary)));
    if (n.reason) li.append(el("div", "cl-why", el("strong", "", `💡 ${T("Por qué este cambio", "Why this change")}`), el("p", "", txt(n.reason))));
    for (const [key, icon, es, en] of SECTIONS) {
      const s = (n.sections || []).find((x) => x.key === key);
      if (!s || !s.items.length) continue;
      const ul = el("ul", "cl-items");
      for (const it of s.items) ul.append(el("li", "", txt(it)));
      li.append(el("section", `cl-section cl-section--${key}`, el("h3", "", `${icon} ${T(es, en)}`), ul));
    }
    if (e.servers && e.servers.length) {
      const chips = el("div", "cl-servers", el("span", "cl-servers__label", T("Versión del servidor", "Server version")));
      for (const s of e.servers) chips.append(el("span", "cl-server", `${s[lang()] || s.en} · ${s.version}`));
      li.append(chips);
    }
    return li;
  }

  function render() {
    const shown = entries.filter((e) => filter === "all" || e.track === filter);
    list.replaceChildren(...shown.map(card));
    empty.hidden = shown.length > 0 || loading || !error.hidden;
    more.hidden = !hasMore;
  }

  async function load() {
    if (loading) return;
    loading = true;
    more.disabled = true;
    try {
      const before = entries.length ? entries[entries.length - 1].id : 0;
      const r = await fetch(`/api/changelog?limit=20${before ? `&before=${before}` : ""}`, { headers: { accept: "application/json" } });
      if (!r.ok) throw new Error(`http_${r.status}`);
      const j = await r.json();
      entries = entries.concat(j.entries || []);
      hasMore = Boolean(j.more);
      error.hidden = true;
    } catch {
      error.hidden = false;
    } finally {
      loading = false;
      more.disabled = false;
      render();
    }
  }

  // Enlace directo (#game-1.4.0): se carga hasta encontrarla y se resalta.
  async function focusHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!/^(game|web)-\d+\.\d+\.\d+$/.test(id)) return;
    for (let i = 0; i < 10 && !document.getElementById(id) && hasMore; i++) await load();
    const target = document.getElementById(id);
    if (!target) return;
    target.classList.add("is-focus");
    target.scrollIntoView({ block: "start" });
  }

  for (const b of document.querySelectorAll("[data-track-filter]")) {
    b.addEventListener("click", () => {
      filter = b.dataset.trackFilter;
      for (const o of document.querySelectorAll("[data-track-filter]")) {
        o.classList.toggle("is-on", o === b);
        o.setAttribute("aria-selected", String(o === b));
      }
      render();
      if (window.SE_TRACK) window.SE_TRACK("changelog-filter", filter);
    });
  }
  more.addEventListener("click", load);
  document.addEventListener("se:lang", render);
  window.addEventListener("hashchange", focusHash);
  load().then(focusHash);
})();
