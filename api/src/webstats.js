// Métricas de la página (2026-12-08, pedido del dueño): por dónde navegan los visitantes, qué tocan,
// dónde fallan, qué tanto enganchan las secciones y cuántas visitas son de bots.
//
// Dos fuentes:
//  1. /js/track.js (navegador) → POST /api/t: sesiones y eventos (vista de página, clics, secciones vistas,
//     scroll, tiempo activo, errores de JS, fallos de la API, embudo del huevo).
//  2. nginx (espejo de cada página pedida) → POST /api/_hit: lo ve TODO, también los bots que no ejecutan JS
//     (Google, escáneres de /wp-login.php, curl…).
// Sin cookies ni servicios de terceros: la IP nunca se guarda en claro (hash con sal), y el país sale de una
// consulta con caché (o de la cabecera CF-IPCountry si algún día hay Cloudflare delante).

import { createHash } from "node:crypto";

// ---------- Clasificación del user-agent ----------
const BOTS = [
  ["Googlebot", /googlebot|google-inspectiontool|googleother|apis-google|mediapartners-google|adsbot-google|storebot-google/i],
  ["Google (vista previa)", /google-read-aloud|feedfetcher-google|google-site-verification|googleproducer/i],
  ["Bingbot", /bingbot|bingpreview|msnbot|adidxbot/i],
  ["YandexBot", /yandex/i], ["Baiduspider", /baiduspider/i], ["DuckDuckBot", /duckduckbot|duckassistbot/i],
  ["Applebot", /applebot/i], ["PetalBot", /petalbot/i], ["Bytespider (TikTok)", /bytespider/i],
  ["AhrefsBot", /ahrefs/i], ["SemrushBot", /semrush/i], ["MJ12bot", /mj12bot/i], ["DotBot", /dotbot/i], ["DataForSeoBot", /dataforseo/i],
  ["GPTBot / ChatGPT", /gptbot|chatgpt-user|oai-searchbot/i], ["ClaudeBot", /claudebot|claude-web|anthropic-ai|claude-user|claude-searchbot/i],
  ["PerplexityBot", /perplexity/i], ["CCBot", /ccbot/i], ["Amazonbot", /amazonbot/i],
  ["Facebook", /facebookexternalhit|facebookcatalog|meta-externalagent|meta-externalfetcher/i], ["Twitter/X", /twitterbot/i],
  ["Discord", /discordbot/i], ["Telegram", /telegrambot/i], ["WhatsApp", /whatsapp/i], ["Slack", /slackbot|slack-imgproxy/i],
  ["LinkedIn", /linkedinbot/i], ["Pinterest", /pinterest/i], ["Skype/Teams", /skypeuripreview|teams/i],
  ["Monitor de uptime", /uptimerobot|pingdom|statuscake|uptime-kuma|betteruptime|hetrixtools|site24x7|freshping|updown\.io/i],
  ["Lighthouse / PageSpeed", /lighthouse|pagespeed|chrome-lighthouse|gtmetrix/i],
  ["Escáner de seguridad", /censys|zgrab|masscan|nmap|nuclei|expanse|l9explore|l9tcpid|internet-measurement|paloalto|shodan|netcraft|leakix|odin|visionheight|criminalip|zmap|httpx|nikto|sqlmap|wpscan|dirbuster|gobuster|ffuf|fuzz|scanner/i],
  ["Navegador automatizado", /headlesschrome|phantomjs|puppeteer|playwright|selenium|webdriver|electron\/.*headless/i],
  ["curl / wget", /^curl\/|^wget\//i],
  ["Script (Python, Go, Node…)", /python-requests|python-urllib|aiohttp|httpx\/|go-http-client|node-fetch|undici|axios|okhttp|java\/|libwww-perl|ruby|php\/|guzzle|scrapy|httpclient|postmanruntime|insomnia/i],
  ["Otro bot", /bot\b|bot\/|crawl|spider|slurp|scrape|fetcher|preview|monitor|checker|archiver|ia_archiver|validator/i],
];

export function classifyUA(rawUa) {
  const ua = String(rawUa || "").slice(0, 400);
  let bot = null;
  if (!ua.trim()) bot = "Sin user-agent";
  else for (const [name, re] of BOTS) if (re.test(ua)) { bot = name; break; }
  const device = /ipad|tablet|kindle|silk|playbook|(android(?!.*mobile))/i.test(ua) ? "tablet"
    : /mobi|iphone|ipod|android|windows phone|blackberry|opera mini/i.test(ua) ? "móvil"
      : /xbox|playstation|nintendo|smart-?tv|tizen|webos|roku|crkey/i.test(ua) ? "consola/TV" : "computadora";
  const browser = /edg\//i.test(ua) ? "Edge" : /opr\/|opera/i.test(ua) ? "Opera" : /samsungbrowser/i.test(ua) ? "Samsung Internet"
    : /firefox|fxios/i.test(ua) ? "Firefox" : /crios|chrome|chromium/i.test(ua) ? "Chrome" : /safari/i.test(ua) ? "Safari" : "Otro";
  const os = /windows/i.test(ua) ? "Windows" : /iphone|ipad|ipod|ios/i.test(ua) ? "iOS" : /android/i.test(ua) ? "Android"
    : /mac os|macintosh/i.test(ua) ? "macOS" : /cros/i.test(ua) ? "ChromeOS" : /linux/i.test(ua) ? "Linux" : "Otro";
  return { bot, device, browser, os };
}

// ---------- País por IP ----------
// Países donde se habla español: la página sale en español; en el resto, en inglés.
export const SPANISH_COUNTRIES = new Set(["ES", "MX", "CO", "AR", "PE", "VE", "CL", "EC", "GT", "CU", "BO", "DO", "HN", "PY", "SV", "NI", "CR", "PA", "UY", "PR", "GQ"]);
export const langForCountry = (cc) => (cc ? (SPANISH_COUNTRIES.has(cc) ? "es" : "en") : null);

const PRIVATE_IP = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|fc|fd|fe80:|::ffff:(10|127|192\.168)\.)/i;
const geoCache = new Map(); // ip → { cc, at }
const GEO_TTL = 24 * 3_600_000;

// Dos servicios gratuitos sin clave, en paralelo: si alguno dice un país hispanohablante, gana ese
// (algunas IP de Latinoamérica salen mal en una sola base). GEO_LOOKUP_URL cambia el primero; "off" apaga.
const parseCc = (j) => {
  const v = String(j?.country_code || j?.countryCode || (typeof j?.country === "string" && j.country.length === 2 ? j.country : "") || "").toUpperCase();
  return /^[A-Z]{2}$/.test(v) ? v : null;
};
async function ask(url, cfg, fetchImpl) {
  try {
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(cfg.geo?.timeoutMs || 1500), headers: { accept: "application/json" } });
    return r.ok ? parseCc(await r.json()) : null;
  } catch { return null; }
}
export async function countryOf(cfg, rawIp, headers = {}, fetchImpl = fetch) {
  const cf = String(headers["cf-ipcountry"] || "").toUpperCase();
  if (/^[A-Z]{2}$/.test(cf) && cf !== "XX" && cf !== "T1") return cf;
  const ip = String(rawIp || "").replace(/^::ffff:/i, "");
  if (!ip || ip === "?" || PRIVATE_IP.test(ip)) return null;
  const hit = geoCache.get(ip);
  if (hit && Date.now() - hit.at < GEO_TTL) return hit.cc;
  const base = cfg.geo?.url ?? "https://api.country.is/";
  if (!base || base === "off") return null;
  const urls = [`${base}${encodeURIComponent(ip)}`];
  if (cfg.geo?.fallback !== "off") urls.push(`${cfg.geo?.fallback || "https://ipwho.is/"}${encodeURIComponent(ip)}?fields=country_code`);
  const answers = (await Promise.all(urls.map((u) => ask(u, cfg, fetchImpl)))).filter(Boolean);
  const cc = answers.find((c) => SPANISH_COUNTRIES.has(c)) || answers[0] || null;
  // Sin respuesta: caché corta (5 min) para reintentar pronto.
  geoCache.set(ip, { cc, at: cc ? Date.now() : Date.now() - GEO_TTL + 5 * 60_000 });
  if (geoCache.size > 20_000) geoCache.delete(geoCache.keys().next().value);
  return cc;
}
export const _geoCache = geoCache; // pruebas

// ---------- Utilidades ----------
const dayOf = (ts, tz) => new Date(ts + tz * 60_000).toISOString().slice(0, 10);
const str = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : null) || null;
const path = (v) => {
  const p = str(v, 160);
  if (!p || !p.startsWith("/")) return null;
  return p.split("?")[0].split("#")[0].slice(0, 120) || "/";
};
const host = (v) => {
  const s = str(v, 200);
  if (!s) return null;
  try { return new URL(s.includes("://") ? s : `https://${s}`).hostname.replace(/^www\./, "").slice(0, 80); } catch { return null; }
};
const finite = (v, min, max) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : null);
export const hashIp = (cfg, ip) => createHash("sha256").update(`${cfg.gameKey}|ip|${ip}`).digest("hex").slice(0, 24);

const TYPES = new Set(["pv", "click", "out", "section", "scroll", "engage", "error", "fail", "egg", "search", "pick", "code", "lang", "menu", "form", "vital"]);
const MAX_EVENTS = 40;

// ---------- Ingesta desde el navegador ----------
// body: { s: id de sesión, ret: volvió otro día, wd: navigator.webdriver, lang, pl: idioma de la página, e: [eventos] }
// evento: { t: tipo, p: ruta, x: objetivo, n: número, m: extra, r: referente (pv), us/um/uc: utm (pv) }
export function ingest(db, cfg, { body, visitor, ua, country, now = Date.now() }) {
  const sid = String(body?.s || "");
  if (!/^[a-z0-9]{12,32}$/i.test(sid)) return { ok: false, error: "bad_session" };
  const events = Array.isArray(body?.e) ? body.e.slice(0, MAX_EVENTS) : [];
  const day = dayOf(now, cfg.tzOffsetMin);
  const info = classifyUA(ua);
  const bot = info.bot || (body?.wd === true ? "Navegador automatizado" : null);
  const exists = db.prepare("SELECT id, pages FROM web_sessions WHERE id = ?").get(sid);
  if (!exists) {
    db.prepare(`INSERT INTO web_sessions (id, visitor, day, started_at, last_at, country, lang, page_lang, device, browser, os, is_return, bot)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(sid, visitor, day, now, now, country || null, str(body?.lang, 12), str(body?.pl, 4),
      info.device, info.browser, info.os, body?.ret === true ? 1 : 0, bot);
  }
  let pages = exists?.pages || 0;
  const ins = db.prepare("INSERT INTO web_events (ts, day, session_id, type, path, target, value, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  let stored = 0;
  const upd = { clicks: 0, engaged: 0, scroll: 0, errors: 0, last: null };
  for (const e of events) {
    if (!e || typeof e !== "object" || !TYPES.has(e.t)) continue;
    const p = path(e.p);
    const target = str(e.x, 120);
    let value = finite(e.n, -1e9, 1e9);
    const meta = str(typeof e.m === "string" ? e.m : e.m == null ? null : JSON.stringify(e.m), 200);
    if (e.t === "pv") {
      pages += 1;
      upd.last = p;
      if (pages === 1) {
        db.prepare("UPDATE web_sessions SET landing = ?, ref_host = ?, utm_source = ?, utm_medium = ?, utm_campaign = ? WHERE id = ?")
          .run(p, host(e.r), str(e.us, 60), str(e.um, 60), str(e.uc, 80), sid);
      }
    } else if (e.t === "click" || e.t === "out") upd.clicks += 1;
    else if (e.t === "engage") { value = finite(value, 0, 1800); upd.engaged += Math.round((value || 0) * 1000); }
    else if (e.t === "scroll") { value = finite(value, 0, 100); upd.scroll = Math.max(upd.scroll, value || 0); }
    else if (e.t === "error") upd.errors += 1;
    ins.run(now, day, sid, e.t, p, target, value, meta);
    stored += 1;
  }
  db.prepare(`UPDATE web_sessions SET last_at = ?, pages = ?, events = events + ?, clicks = clicks + ?, engaged_ms = MIN(engaged_ms + ?, 7200000),
    max_scroll = MAX(max_scroll, ?), errors = errors + ?, last_path = COALESCE(?, last_path),
    page_lang = COALESCE(?, page_lang), country = COALESCE(country, ?) WHERE id = ?`)
    .run(now, pages, stored, upd.clicks, upd.engaged, upd.scroll, upd.errors, upd.last, str(body?.pl, 4), country || null, sid);
  return { ok: true, stored };
}

// ---------- Visitas vistas por nginx (también bots) ----------
const KNOWN = new Set(["/", "/index.html", "/creadores/", "/creadores/index.html", "/creadores/panel/", "/creadores/panel/index.html",
  "/staff/", "/staff/index.html", "/admin/", "/admin/index.html", "/robots.txt", "/sitemap.xml", "/site.webmanifest", "/favicon.ico"]);
const recentHits = new Map();
export function recordHit(db, cfg, { path: rawPath, method, ip, ua, ref }, now = Date.now()) {
  const p = path(rawPath) || "/";
  const key = `${ip}|${p}`;
  const prev = recentHits.get(key);
  // nginx puede mandar dos veces la misma petición (redirección interna a index.html).
  if (prev && now - prev < 3000) return { ok: true, duplicate: true };
  recentHits.set(key, now);
  if (recentHits.size > 5000) recentHits.delete(recentHits.keys().next().value);
  const { bot } = classifyUA(ua);
  const kind = KNOWN.has(p) ? "page" : "unknown";
  db.prepare("INSERT INTO web_hits (ts, day, path, method, ip_hash, ua, bot, kind, ref_host) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(now, dayOf(now, cfg.tzOffsetMin), p, str(method, 8), hashIp(cfg, ip), str(ua, 220), bot, kind, host(ref));
  return { ok: true };
}

// Limpieza (cada 15 min desde startLifecycle).
export function purgeWebStats(db, now = Date.now()) {
  db.prepare("DELETE FROM web_events WHERE ts < ?").run(now - 120 * 86_400_000);
  db.prepare("DELETE FROM web_hits WHERE ts < ?").run(now - 60 * 86_400_000);
  db.prepare("DELETE FROM web_sessions WHERE last_at < ?").run(now - 180 * 86_400_000);
}

// ---------- Informe para el panel ----------
export function webReport(db, cfg, days = 30, now = Date.now()) {
  days = Math.max(1, Math.min(120, days | 0));
  const tz = cfg.tzOffsetMin;
  const dayList = [];
  for (let i = days - 1; i >= 0; i--) dayList.push(dayOf(now - i * 86_400_000, tz));
  const from = dayList[0];
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const H = "s.bot IS NULL AND s.day >= ?"; // sesiones humanas del periodo
  const EV = `e.day >= ? AND e.session_id IN (SELECT id FROM web_sessions s WHERE ${H})`;

  const t = one(`SELECT COUNT(*) AS sessions, COUNT(DISTINCT visitor) AS visitors, COALESCE(SUM(pages),0) AS pageviews,
      AVG(NULLIF(engaged_ms,0)) AS avgEngaged, SUM(pages <= 1 AND clicks = 0 AND engaged_ms < 10000) AS bounces,
      SUM(is_return) AS ret, SUM(errors > 0) AS withErrors, AVG(max_scroll) AS avgScroll, SUM(clicks > 0) AS interacted
    FROM web_sessions s WHERE ${H}`, from);
  const sessions = t.sessions || 0;
  const clickedLike = (like) => one(`SELECT COUNT(DISTINCT e.session_id) AS n FROM web_events e WHERE e.type IN ('click','out') AND e.target LIKE ? AND ${EV}`, like, from, from).n;
  const botHits = one("SELECT COUNT(*) AS n FROM web_hits WHERE day >= ? AND bot IS NOT NULL", from).n;
  const humanHits = one("SELECT COUNT(*) AS n FROM web_hits WHERE day >= ? AND bot IS NULL", from).n;
  const botSessions = one("SELECT COUNT(*) AS n FROM web_sessions WHERE day >= ? AND bot IS NOT NULL", from).n;

  // Serie diaria
  const series = Object.fromEntries(dayList.map((d) => [d, { day: d, sessions: 0, visitors: 0, pageviews: 0, botHits: 0, humanHits: 0, errors: 0 }]));
  for (const r of all("SELECT day, COUNT(*) AS n, COUNT(DISTINCT visitor) AS v, SUM(pages) AS pv, SUM(errors) AS er FROM web_sessions s WHERE bot IS NULL AND day >= ? GROUP BY day", from))
    if (series[r.day]) Object.assign(series[r.day], { sessions: r.n, visitors: r.v, pageviews: r.pv || 0, errors: r.er || 0 });
  for (const r of all("SELECT day, SUM(bot IS NOT NULL) AS b, SUM(bot IS NULL) AS h FROM web_hits WHERE day >= ? GROUP BY day", from))
    if (series[r.day]) Object.assign(series[r.day], { botHits: r.b || 0, humanHits: r.h || 0 });

  // Hora del día (hora de Colombia)
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, sessions: 0 }));
  for (const r of all(`SELECT CAST(strftime('%H', (started_at + ${tz * 60_000}) / 1000, 'unixepoch') AS INTEGER) AS h, COUNT(*) AS n FROM web_sessions s WHERE ${H} GROUP BY h`, from))
    if (hours[r.h]) hours[r.h].sessions = r.n;

  const group = (col) => all(`SELECT COALESCE(${col}, '—') AS k, COUNT(*) AS n FROM web_sessions s WHERE ${H} GROUP BY 1 ORDER BY n DESC LIMIT 12`, from);

  const pages = all(`SELECT e.path AS path, COUNT(*) AS views, COUNT(DISTINCT e.session_id) AS sessions FROM web_events e WHERE e.type = 'pv' AND ${EV} GROUP BY e.path ORDER BY views DESC LIMIT 15`, from, from);
  const engageBy = Object.fromEntries(all(`SELECT e.path AS path, AVG(e.value) AS s FROM web_events e WHERE e.type = 'engage' AND e.value > 0 AND ${EV} GROUP BY e.path`, from, from).map((r) => [r.path, r.s]));
  for (const p of pages) p.avgSeconds = Math.round(engageBy[p.path] || 0);

  const homeSessions = one(`SELECT COUNT(DISTINCT e.session_id) AS n FROM web_events e WHERE e.type = 'pv' AND e.path = '/' AND ${EV}`, from, from).n;
  // Secciones de la portada: cuántas sesiones llegan (meta 'first', con los segundos que tardaron) y cuánto se quedan ('dwell').
  const sections = all(`SELECT e.target AS id, COUNT(DISTINCT e.session_id) AS sessions,
      AVG(CASE WHEN e.meta = 'first' THEN e.value END) AS reachSec,
      SUM(CASE WHEN e.meta = 'dwell' THEN e.value ELSE 0 END) * 1.0 / MAX(1, COUNT(DISTINCT CASE WHEN e.meta = 'dwell' THEN e.session_id END)) AS dwellSec
    FROM web_events e WHERE e.type = 'section' AND e.path = '/' AND ${EV} GROUP BY e.target ORDER BY sessions DESC`, from, from)
    .map((r) => ({ id: r.id, sessions: r.sessions, reachSec: Math.round(r.reachSec || 0), dwellSec: Math.round(r.dwellSec || 0), reach: homeSessions ? Math.min(1, r.sessions / homeSessions) : 0 }));
  const scroll = [25, 50, 75, 100].map((v) => ({ depth: v, sessions: one(`SELECT COUNT(DISTINCT e.session_id) AS n FROM web_events e WHERE e.type = 'scroll' AND e.value >= ? AND ${EV}`, v, from, from).n }));

  const sessWith = (type, target) => one(`SELECT COUNT(DISTINCT e.session_id) AS n FROM web_events e WHERE e.type = ? ${target ? "AND e.target = ?" : ""} AND ${EV}`, ...(target ? [type, target] : [type]), from, from).n;
  const funnel = [
    { key: "home", label: "Entraron a la portada", sessions: homeSessions },
    { key: "egg_seen", label: "Vieron «Prueba tu suerte»", sessions: one(`SELECT COUNT(DISTINCT e.session_id) AS n FROM web_events e WHERE e.type = 'section' AND e.target = 'huevo' AND ${EV}`, from, from).n },
    { key: "tap", label: "Tocaron el huevo", sessions: sessWith("egg", "tap") },
    { key: "open", label: "Abrieron un huevo", sessions: sessWith("egg", "open") },
    { key: "prize", label: "Ganaron premio (buzón o código)", sessions: sessWith("egg", "prize") },
    { key: "play", label: "Tocaron «Jugar»", sessions: clickedLike("play%") },
  ];
  const eggTiers = all(`SELECT e.meta AS tier, COUNT(*) AS n FROM web_events e WHERE e.type = 'egg' AND e.target = 'open' AND ${EV} GROUP BY e.meta ORDER BY n DESC`, from, from);
  const searches = one(`SELECT COUNT(*) AS total, SUM(e.value = 0) AS empty FROM web_events e WHERE e.type = 'search' AND ${EV}`, from, from);

  const clicks = all(`SELECT e.target AS target, COUNT(*) AS n, COUNT(DISTINCT e.session_id) AS sessions, MAX(e.path) AS path FROM web_events e WHERE e.type IN ('click','out') AND e.target IS NOT NULL AND ${EV} GROUP BY e.target ORDER BY n DESC LIMIT 25`, from, from);
  const misc = all(`SELECT e.type AS type, e.target AS target, COUNT(*) AS n FROM web_events e WHERE e.type IN ('lang','menu','code','pick','form') AND ${EV} GROUP BY 1, 2 ORDER BY n DESC LIMIT 20`, from, from);

  const errors = all(`SELECT e.target AS message, COUNT(*) AS n, COUNT(DISTINCT e.session_id) AS sessions, MAX(e.ts) AS last, MAX(e.meta) AS meta, MAX(e.path) AS path
    FROM web_events e WHERE e.type = 'error' AND ${EV} GROUP BY e.target ORDER BY n DESC LIMIT 15`, from, from);
  const fails = all(`SELECT e.target AS what, COALESCE(e.meta, '') AS code, COUNT(*) AS n, COUNT(DISTINCT e.session_id) AS sessions, MAX(e.ts) AS last
    FROM web_events e WHERE e.type = 'fail' AND ${EV} GROUP BY 1, 2 ORDER BY n DESC LIMIT 15`, from, from);
  const vitals = all(`SELECT e.target AS metric, AVG(e.value) AS avg, COUNT(*) AS n FROM web_events e WHERE e.type = 'vital' AND ${EV} GROUP BY e.target`, from, from);

  const bots = {
    byName: all("SELECT bot AS name, COUNT(*) AS hits, COUNT(DISTINCT ip_hash) AS ips, MAX(ts) AS last FROM web_hits WHERE day >= ? AND bot IS NOT NULL GROUP BY bot ORDER BY hits DESC LIMIT 20", from),
    jsSessions: all("SELECT bot AS name, COUNT(*) AS n FROM web_sessions WHERE day >= ? AND bot IS NOT NULL GROUP BY bot ORDER BY n DESC LIMIT 10", from),
    paths: all("SELECT path, COUNT(*) AS hits, SUM(bot IS NOT NULL) AS bots, kind FROM web_hits WHERE day >= ? GROUP BY path ORDER BY hits DESC LIMIT 15", from),
    unknown: all("SELECT path, COUNT(*) AS hits, SUM(bot IS NOT NULL) AS bots, COUNT(DISTINCT ip_hash) AS ips, MAX(ts) AS last FROM web_hits WHERE day >= ? AND kind = 'unknown' GROUP BY path ORDER BY hits DESC LIMIT 15", from),
    topIps: all("SELECT ip_hash AS ip, COUNT(*) AS hits, MAX(bot) AS bot, MAX(ua) AS ua FROM web_hits WHERE day >= ? GROUP BY ip_hash ORDER BY hits DESC LIMIT 10", from),
  };

  const recent = all(`SELECT started_at AS at, country, device, browser, os, landing, last_path AS lastPath, pages, clicks, engaged_ms AS engaged,
      max_scroll AS scroll, errors, ref_host AS ref, utm_source AS utm, page_lang AS lang, is_return AS ret
    FROM web_sessions s WHERE ${H} ORDER BY started_at DESC LIMIT 40`, from);

  return {
    generatedAt: now, days, from,
    tracking: { lastEvent: one("SELECT MAX(ts) AS t FROM web_events").t ?? null, lastHit: one("SELECT MAX(ts) AS t FROM web_hits").t ?? null },
    totals: {
      sessions, visitors: t.visitors || 0, pageviews: t.pageviews || 0,
      avgEngagedSec: Math.round((t.avgEngaged || 0) / 1000), bounceRate: sessions ? (t.bounces || 0) / sessions : 0,
      returningRate: sessions ? (t.ret || 0) / sessions : 0, interactionRate: sessions ? (t.interacted || 0) / sessions : 0,
      sessionsWithErrors: t.withErrors || 0, avgScroll: Math.round(t.avgScroll || 0),
      playRate: sessions ? clickedLike("play%") / sessions : 0, discordRate: sessions ? clickedLike("discord%") / sessions : 0,
      botHits, humanHits, botSessions, botShare: botHits + humanHits ? botHits / (botHits + humanHits) : 0,
    },
    series: dayList.map((d) => series[d]), hours,
    pages, entries: group("landing"), exits: group("last_path"),
    sections, homeSessions, scroll, funnel, eggTiers, searches: { total: searches.total || 0, empty: searches.empty || 0 },
    clicks, misc, errors, fails, vitals,
    sources: { referrers: group("ref_host"), utm: group("utm_source"), countries: group("country"), langs: group("page_lang"), devices: group("device"), browsers: group("browser"), os: group("os") },
    bots, recent,
  };
}
