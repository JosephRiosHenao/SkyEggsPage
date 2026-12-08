// Métricas propias de la página (2026-12-08). Anónimas: sin cookies, sin servicios de terceros y sin datos
// personales. Cuenta qué páginas y secciones se ven, qué se toca, hasta dónde bajan, cuánto tiempo están,
// dónde falla algo (errores de JS y de la API) y el embudo de "Prueba tu suerte". Lo ve el admin en
// el panel → Administración → Métricas de la página. API: POST /api/t (api/src/webstats.js).
//
// Otros scripts pueden mandar eventos: window.SE_TRACK(tipo, objetivo, número, extra).
(() => {
  if (window.SE_TRACK) return;
  const ENDPOINT = "/api/t";
  const SS = (() => { try { return window.sessionStorage; } catch { return null; } })();
  const LS = (() => { try { return window.localStorage; } catch { return null; } })();
  const rnd = () => {
    const a = new Uint8Array(10);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; });
    return [...a].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20);
  };
  // Sesión: se renueva tras 30 min sin actividad.
  const now = Date.now();
  let sid = SS && SS.getItem("se-sid");
  const lastAt = Number(SS && SS.getItem("se-sid-at")) || 0;
  if (!sid || now - lastAt > 30 * 60_000) { sid = rnd(); if (SS) SS.setItem("se-sid", sid); }
  const touch = () => { if (SS) SS.setItem("se-sid-at", String(Date.now())); };
  touch();
  // ¿Ya vino otro día?
  const today = new Date().toISOString().slice(0, 10);
  const seen = LS && LS.getItem("se-seen");
  const returning = Boolean(seen && seen !== today);
  if (LS) LS.setItem("se-seen", today);

  const path = location.pathname.replace(/index\.html$/, "") || "/";
  const queue = [];
  let first = true;
  const send = (useBeacon) => {
    if (!queue.length) return;
    const body = JSON.stringify({
      s: sid, ret: returning, wd: navigator.webdriver === true,
      lang: (navigator.language || "").slice(0, 12), pl: (window.SE && window.SE.lang) || document.documentElement.lang || "es",
      e: queue.splice(0, 40),
    });
    first = false;
    try {
      if (useBeacon && navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }))) return;
    } catch { /* cae a fetch */ }
    fetch(ENDPOINT, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true, credentials: "same-origin" }).catch(() => {});
  };
  let timer = 0;
  const push = (ev) => {
    queue.push({ p: path, ...ev });
    touch();
    clearTimeout(timer);
    timer = setTimeout(() => send(false), first ? 1500 : 4000);
    if (queue.length >= 30) send(false);
  };
  window.SE_TRACK = (t, x, n, m) => push({ t, x: x == null ? undefined : String(x).slice(0, 120), n: n == null ? undefined : Number(n), m: m == null ? undefined : String(m).slice(0, 200) });

  // ---------- Vista de página ----------
  let ref = null;
  try { const r = new URL(document.referrer); if (r.host && r.host !== location.host) ref = r.hostname; } catch { /* sin referente */ }
  const qs = new URLSearchParams(location.search);
  push({ t: "pv", r: ref || undefined, us: qs.get("utm_source") || undefined, um: qs.get("utm_medium") || undefined, uc: qs.get("utm_campaign") || undefined,
    m: `${window.innerWidth}x${window.innerHeight}` });

  // ---------- Clics ----------
  const label = (node) => {
    const tracked = node.closest("[data-track]");
    if (tracked) return { t: "click", x: tracked.getAttribute("data-track") };
    const a = node.closest("a[href]");
    if (a) {
      let u = null;
      try { u = new URL(a.href, location.href); } catch { /* enlace raro */ }
      if (u && u.host !== location.host) return { t: "out", x: `out:${u.hostname.replace(/^www\./, "")}` };
      if (u) return { t: "click", x: `link:${u.pathname === location.pathname && u.hash ? u.hash : u.pathname + u.hash}` };
    }
    const b = node.closest("button, [role=tab], summary, .egg");
    if (b) return { t: "click", x: `btn:${(b.id ? `#${b.id}` : (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ")).slice(0, 40)}` };
    return null;
  };
  document.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const l = label(target);
    if (!l) return;
    const sec = target.closest("[data-section], section[id], header, footer");
    push({ ...l, m: sec ? (sec.getAttribute("data-section") || sec.id || sec.tagName.toLowerCase()) : undefined });
    if (l.t === "out") send(true); // se va de la página: mandar ya
  }, { capture: true, passive: true });

  // ---------- Secciones vistas (gancho) y tiempo en cada una ----------
  const start = performance.now();
  const seenSec = new Set();
  const visibleSince = new Map();
  const dwell = new Map();
  const secName = (n) => n.getAttribute("data-section") || n.id;
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        const name = secName(en.target);
        if (!name) continue;
        if (en.isIntersecting && en.intersectionRatio >= 0.35) {
          if (!seenSec.has(name)) { seenSec.add(name); push({ t: "section", x: name, n: Math.round((performance.now() - start) / 1000), m: "first" }); }
          if (!visibleSince.has(name)) visibleSince.set(name, performance.now());
        } else if (visibleSince.has(name)) {
          dwell.set(name, (dwell.get(name) || 0) + performance.now() - visibleSince.get(name));
          visibleSince.delete(name);
        }
      }
    }, { threshold: [0, 0.35, 0.6] });
    const watch = () => document.querySelectorAll("[data-section], main section[id]").forEach((n) => io.observe(n));
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch, { once: true }); else watch();
  }

  // ---------- Scroll ----------
  const marks = [25, 50, 75, 100];
  let maxDepth = 0;
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - window.innerHeight;
    const pct = h <= 0 ? 100 : Math.round((window.scrollY / h) * 100);
    for (const m of marks) if (pct >= m && maxDepth < m) { maxDepth = m; push({ t: "scroll", n: m }); }
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  // ---------- Tiempo activo (pestaña visible y con actividad en los últimos 30 s) ----------
  let active = 0;
  let lastInput = Date.now();
  let lastTick = Date.now();
  for (const ev of ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"]) window.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true });
  setInterval(() => {
    const t = Date.now();
    if (document.visibilityState === "visible" && t - lastInput < 30_000) active += t - lastTick;
    lastTick = t;
  }, 1000);
  const flushEngage = () => {
    const s = Math.round(active / 1000);
    if (s > 0) { push({ t: "engage", n: s }); active = 0; }
    for (const [name, since] of visibleSince) { dwell.set(name, (dwell.get(name) || 0) + performance.now() - since); visibleSince.set(name, performance.now()); }
    for (const [name, ms] of dwell) if (ms > 1000) push({ t: "section", x: name, n: Math.round(ms / 1000), m: "dwell" });
    dwell.clear();
  };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { flushEngage(); send(true); } });
  window.addEventListener("pagehide", () => { flushEngage(); send(true); });

  // ---------- Errores ----------
  let errCount = 0;
  const err = (msg, where) => {
    if (errCount++ >= 5) return;
    push({ t: "error", x: String(msg || "Error").slice(0, 120), m: String(where || "").slice(0, 200) });
  };
  window.addEventListener("error", (e) => {
    if (e.target && e.target !== window && (e.target.src || e.target.href)) { err(`No cargó ${e.target.tagName.toLowerCase()}`, (e.target.src || e.target.href).replace(location.origin, "")); return; }
    err(e.message, `${(e.filename || "").replace(location.origin, "")}:${e.lineno || 0}`);
  }, true);
  window.addEventListener("unhandledrejection", (e) => err(`Promesa: ${(e.reason && (e.reason.message || e.reason)) || "rechazada"}`, ""));

  // ---------- Rendimiento (LCP y carga) ----------
  try {
    new PerformanceObserver((list) => {
      const last = list.getEntries().pop();
      if (last) window.__seLcp = Math.round(last.startTime);
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch { /* navegador viejo */ }
  window.addEventListener("load", () => setTimeout(() => {
    const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    if (nav) push({ t: "vital", x: "load_ms", n: Math.round(nav.loadEventStart || nav.duration) });
    if (window.__seLcp) push({ t: "vital", x: "lcp_ms", n: window.__seLcp });
  }, 0));
})();
