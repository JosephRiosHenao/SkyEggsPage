import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { openDb } from "../src/db.js";
import { createApp } from "../src/app.js";
import { hashPassword } from "../src/auth.js";
import { classifyUA, ingest, recordHit, webReport, countryOf, langForCountry, purgeWebStats, _geoCache } from "../src/webstats.js";

const cfg = () => ({
  gameKey: "k".repeat(40), adminUser: "joseph", adminPasswordHash: hashPassword("clave-super-segura"),
  cookieSecure: false, maxPerDay: { mythic: 5, legendary: 5, ancestral: 2 }, minLevel: 10, codeTtlHours: 72,
  tzOffsetMin: -300, rollsPerMinute: 1000, ipHeader: "x-real-ip", robloxTimeoutMs: 500, geo: { url: "https://geo.test/", timeoutMs: 300 },
});
const silent = { info() {}, warn() {}, error() {} };
const CHROME_PHONE = "Mozilla/5.0 (Linux; Android 14; SM-A146M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

test("user-agent: bots, dispositivos y navegadores", () => {
  assert.equal(classifyUA("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)").bot, "Googlebot");
  assert.equal(classifyUA("curl/8.5.0").bot, "curl / wget");
  assert.equal(classifyUA("python-requests/2.31").bot, "Script (Python, Go, Node…)");
  assert.equal(classifyUA("").bot, "Sin user-agent");
  assert.equal(classifyUA("Mozilla/5.0 (compatible; Discordbot/2.0)").bot, "Discord");
  assert.equal(classifyUA("Mozilla/5.0 zgrab/0.x").bot, "Escáner de seguridad");
  const phone = classifyUA(CHROME_PHONE);
  assert.deepEqual([phone.bot, phone.device, phone.browser, phone.os], [null, "móvil", "Chrome", "Android"]);
  const ipad = classifyUA("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1");
  assert.equal(ipad.device, "tablet"); assert.equal(ipad.os, "iOS"); assert.equal(ipad.browser, "Safari");
});

test("idioma por país", () => {
  assert.equal(langForCountry("CO"), "es");
  assert.equal(langForCountry("MX"), "es");
  assert.equal(langForCountry("US"), "en");
  assert.equal(langForCountry("BR"), "en");
  assert.equal(langForCountry(null), null);
});

test("país por IP: cabecera de Cloudflare, IP privada, caché y fallo del servicio", async () => {
  const c = cfg();
  _geoCache.clear();
  let calls = 0;
  const ok = async (url) => { calls++; assert.match(url, /8\.8\.8\.8/); return { ok: true, json: async () => (url.includes("geo.test") ? { ip: "8.8.8.8", country: "US" } : { country_code: "US" }) }; };
  assert.equal(await countryOf(c, "1.2.3.4", { "cf-ipcountry": "co" }, ok), "CO");
  assert.equal(await countryOf(c, "192.168.1.5", {}, ok), null);
  assert.equal(await countryOf(c, "8.8.8.8", {}, ok), "US");
  assert.equal(await countryOf(c, "::ffff:8.8.8.8", {}, ok), "US");
  assert.equal(calls, 2); // dos servicios la primera vez, luego caché
  // los servicios no coinciden: gana el país hispanohablante
  const split = async (url) => ({ ok: true, json: async () => (url.includes("geo.test") ? { country: "US" } : { country_code: "CO" }) });
  assert.equal(await countryOf(c, "181.50.1.1", {}, split), "CO");
  const down = async () => { throw new Error("timeout"); };
  assert.equal(await countryOf(c, "9.9.9.9", {}, down), null);
  assert.equal(await countryOf({ ...c, geo: { url: "off" } }, "7.7.7.7", {}, ok), null);
});

test("ingesta: sesión, páginas, clics, secciones, tiempo y errores → informe", () => {
  const db = openDb(":memory:"); const c = cfg();
  const now = Date.parse("2026-12-08T16:00:00Z");
  const s = "abc123def456ghi7";
  const r = ingest(db, c, { body: { s, pl: "en", lang: "en-US", e: [
    { t: "pv", p: "/", r: "https://www.youtube.com/watch?v=1", us: "tiktok" },
    { t: "section", p: "/", x: "huevo", n: 12, m: "first" },
    { t: "section", p: "/", x: "huevos-miticos", n: 6, m: "first" },
    { t: "click", p: "/", x: "play-hero", m: "portada" },
    { t: "egg", p: "/", x: "tap" }, { t: "egg", p: "/", x: "open", m: "ancestral" }, { t: "egg", p: "/", x: "prize", m: "ancestral:code" },
    { t: "scroll", p: "/", n: 75 }, { t: "engage", p: "/", n: 42 },
    { t: "error", p: "/", x: "TypeError: x is undefined", m: "/js/main.js:10" },
    { t: "search", p: "/", x: "submit", n: 0 },
    { t: "fail", p: "/", x: "roll", m: "http_429" },
    { t: "hack", p: "/", x: "nope" }, // tipo desconocido: se ignora
  ] }, visitor: "v1", ua: CHROME_PHONE, country: "US", now });
  assert.equal(r.ok, true); assert.equal(r.stored, 12);
  // otra sesión que rebota
  ingest(db, c, { body: { s: "zzz999yyy888xxx7", e: [{ t: "pv", p: "/creadores/" }] }, visitor: "v2", ua: CHROME_PHONE, country: "CO", now });
  // un bot con JS (navegador automatizado)
  ingest(db, c, { body: { s: "bot000bot000bot0", wd: true, e: [{ t: "pv", p: "/" }] }, visitor: "v3", ua: CHROME_PHONE, country: "US", now });
  assert.equal(ingest(db, c, { body: { s: "x", e: [] }, visitor: "v", ua: "", now }).error, "bad_session");

  recordHit(db, c, { path: "/wp-login.php", method: "GET", ip: "5.5.5.5", ua: "Mozilla/5.0 zgrab/0.x" }, now);
  recordHit(db, c, { path: "/", method: "GET", ip: "6.6.6.6", ua: "Googlebot/2.1" }, now);
  assert.equal(recordHit(db, c, { path: "/", method: "GET", ip: "6.6.6.6", ua: "Googlebot/2.1" }, now + 500).duplicate, true);
  recordHit(db, c, { path: "/?utm=1", method: "GET", ip: "7.7.7.7", ua: CHROME_PHONE }, now);

  const w = webReport(db, c, 7, now);
  assert.equal(w.totals.sessions, 2); // el bot no cuenta como persona
  assert.equal(w.totals.botSessions, 1);
  assert.equal(w.totals.pageviews, 2);
  assert.equal(w.totals.bounceRate, 0.5);
  assert.equal(w.totals.avgEngagedSec, 42);
  assert.equal(w.totals.playRate, 0.5);
  assert.equal(w.totals.botHits, 2); assert.equal(w.totals.humanHits, 1);
  assert.equal(w.funnel.find((f) => f.key === "egg_seen").sessions, 1);
  assert.equal(w.funnel.find((f) => f.key === "prize").sessions, 1);
  assert.equal(w.sections.find((x) => x.id === "huevo").reach, 1);
  assert.equal(w.clicks[0].target, "play-hero");
  assert.equal(w.errors[0].message, "TypeError: x is undefined");
  assert.equal(w.fails[0].code, "http_429");
  assert.equal(w.searches.empty, 1);
  assert.equal(w.sources.referrers.find((x) => x.k === "youtube.com").n, 1);
  assert.equal(w.sources.utm.find((x) => x.k === "tiktok").n, 1);
  assert.equal(w.sources.langs.find((x) => x.k === "en").n, 1);
  assert.equal(w.bots.unknown[0].path, "/wp-login.php");
  assert.ok(w.bots.byName.some((b) => b.name === "Googlebot"));
  assert.equal(w.recent.length, 2);
  assert.ok(!JSON.stringify(w).includes("5.5.5.5")); // nunca la IP en claro

  purgeWebStats(db, now + 200 * 86_400_000);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM web_events").get().n, 0);
});

async function withServer(fn, fetchImpl) {
  const db = openDb(":memory:"); const c = cfg();
  const srv = createServer(createApp({ db, cfg: c, log: silent, fetchImpl }));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try { await fn(base, db, c); } finally { srv.close(); }
}
const json = (body, extra = {}) => ({ method: "POST", headers: { "content-type": "application/json", ...extra }, body: JSON.stringify(body) });

test("HTTP: /api/t guarda, /api/geo responde, /api/_hit solo desde nginx y el informe exige admin", async () => {
  _geoCache.clear();
  const fakeFetch = async () => ({ ok: true, json: async () => ({ country: "MX" }) });
  await withServer(async (base, db) => {
    const t = await (await fetch(`${base}/api/t`, json({ s: "sess1234567890ab", e: [{ t: "pv", p: "/" }] }, { "x-real-ip": "200.1.1.1", "user-agent": CHROME_PHONE }))).json();
    assert.equal(t.ok, true);
    assert.equal(db.prepare("SELECT country FROM web_sessions").get().country, "MX");
    const g = await (await fetch(`${base}/api/geo`, { headers: { "x-real-ip": "200.1.1.1" } })).json();
    assert.deepEqual(g, { country: "MX", lang: "es" });
    // de otro sitio: rechazado
    assert.equal((await fetch(`${base}/api/t`, json({ s: "sess1234567890ab", e: [] }, { origin: "https://malo.com" }))).status, 403);
    // _hit: por Traefik (con X-Forwarded-For / X-Real-Ip) no vale
    assert.equal((await fetch(`${base}/api/_hit`, { headers: { "x-se-mirror": "1", "x-forwarded-for": "1.1.1.1", "x-hit-uri": "/" } })).status, 404);
    assert.equal((await fetch(`${base}/api/_hit`, { headers: { "x-hit-uri": "/" } })).status, 404);
    assert.equal((await fetch(`${base}/api/_hit`, { headers: { "x-se-mirror": "1", "x-hit-uri": "/staff/", "x-hit-ip": "3.3.3.3", "x-hit-ua": "Googlebot/2.1" } })).status, 200);
    assert.equal(db.prepare("SELECT bot FROM web_hits").get().bot, "Googlebot");
    // informe del panel
    assert.equal((await fetch(`${base}/api/admin/web`)).status, 401);
    const login = await fetch(`${base}/api/admin/login`, json({ user: "joseph", password: "clave-super-segura" }));
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const w = await (await fetch(`${base}/api/admin/web?days=7`, { headers: { cookie } })).json();
    assert.equal(w.totals.sessions, 1);
    assert.equal(w.totals.botHits, 1);
  }, fakeFetch);
});
