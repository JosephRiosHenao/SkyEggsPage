// Bot de Discord: firma de los botones, alertas de huevos, anuncios de videos y caché de imágenes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.js";
import { createApp } from "../src/app.js";
import { hashPassword } from "../src/auth.js";
import { gamePull } from "../src/logic.js";
import * as C from "../src/creators.js";
import { verifyInteraction, langOf } from "../src/bot.js";
import { receiveEggAlert, updateEggAlert, handleEggButton, expireOldAlerts, resendEggAlert } from "../src/eggAlerts.js";
import { announceVideo, handleVideoButton, resendVideo } from "../src/videos.js";
import { saveCatalog, assetImage, sniffImage } from "../src/assets.js";
import { receivePortalNotice, buildPortalMessage, closePortalMessage, readLive } from "../src/eventPortal.js";

const ROLE = { admin: "1560889139375898775", moderator: "1563742282392543312", creator: "1561051688125730897" };
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const PUBLIC_HEX = publicKey.export({ format: "der", type: "spki" }).subarray(12).toString("hex");
const cfg = () => ({
  gameKey: "k".repeat(40), adminUser: "PochiDev", adminPasswordHash: hashPassword("clave-super-segura"),
  cookieSecure: false, maxPerDay: { mythic: 5, legendary: 5 }, minLevel: 10, codeTtlHours: 72, tzOffsetMin: -300, rollsPerMinute: 1000,
  ipHeader: "x-real-ip", robloxTimeoutMs: 500, siteUrl: "https://skyeggs.pro", uploadsDir: mkdtempSync(join(tmpdir(), "se-up-")),
  mediaDir: mkdtempSync(join(tmpdir(), "se-media-")),
  discord: { clientId: "cid", clientSecret: "sec", guildId: "g1", redirectUri: "x", webhookUrl: "", roles: ROLE, staffRoles: {}, levelRoles: {},
    botToken: "bot-token", publicKey: PUBLIC_HEX, videoChannel: "1560771030228799510", videoPingRole: "", eggChannel: "1567675436681662604", eggPingRole: "1567693893963612250", eggLang: "es" },
  roblox: { apiKey: "", universeId: "10768674210", placeId: "77372347150746" },
  creators: { claimGraceDaysWeek: 3, claimGraceDaysMonth: 5 },
  views: { enabled: false, ytdlpPath: "/no", pipPath: "", youtubeApiKey: "", refreshHours: 6, maxFails: 3, timeoutMs: 2000 },
});
const silent = { info() {}, warn() {}, error() {} };
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");

// Discord + Roblox simulados. Guarda cada llamada.
function fakeNet() {
  const calls = [];
  let msg = 1000;
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    const method = init.method || "GET";
    calls.push({ method, url: u, body: init.body });
    const j = (status, body) => ({ ok: status < 300, status, json: async () => body, arrayBuffer: async () => new ArrayBuffer(0) });
    if (u.includes("thumbnails.roblox.com/v1/assets")) return j(200, { data: [{ state: "Completed", imageUrl: "https://tr.rbxcdn.com/egg.png" }] });
    if (u.includes("thumbnails.roblox.com/v1/users")) return j(200, { data: [{ targetId: 777, state: "Completed", imageUrl: "https://tr.rbxcdn.com/face.png" }] });
    if (u === "https://tr.rbxcdn.com/egg.png") return { ok: true, status: 200, arrayBuffer: async () => PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.length) };
    if (u.includes("/messages") && method === "POST") return j(200, { id: String(msg++), attachments: [{ id: "att1", filename: "egg.png" }] });
    if (u.includes("/messages/") && method === "PATCH") return j(200, { id: "x" });
    if (u.includes("/reactions/")) return { ok: true, status: 204, json: async () => null };
    if (u.includes("/roles/")) return { ok: true, status: 204, json: async () => null };
    return j(404, {});
  };
  return { calls, fetchImpl };
}
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

test("firma de los botones de Discord (Ed25519)", () => {
  const body = Buffer.from(JSON.stringify({ type: 1 }));
  const ts = "1700000000";
  const sig = sign(null, Buffer.concat([Buffer.from(ts), body]), privateKey).toString("hex");
  assert.equal(verifyInteraction(PUBLIC_HEX, sig, ts, body), true);
  assert.equal(verifyInteraction(PUBLIC_HEX, sig, "1700000001", body), false);
  assert.equal(verifyInteraction("", sig, ts, body), false);
  assert.equal(langOf("pt-BR"), "pt"); assert.equal(langOf("es-419"), "es"); assert.equal(langOf("fr"), "en");
});

test("alerta de huevo absurdo: compacta, ícono en el mensaje, Unirse con cupo, Egg Ping, agarrado y reenviar", async () => {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeNet();
  saveCatalog(db, [{ kind: "egg", name: "Galactic Faberge Egg", rarity: "Legendary", icon: "rbxassetid://129186172275552" }]);
  gamePull(db, c, { jobId: "abcdef12-3456", players: [{ userId: 1, name: "Uno", displayName: "Uno", level: 30 }] });
  const body = {
    key: "job-1:1", asset: "Galactic Faberge Egg", rarity: "Legendary", size: "absurdo", weight: 812.4, value: 2_500_000, place: "Level8",
    iconId: "rbxassetid://129186172275552", jobId: "abcdef12-3456", placeId: 77372347150746, studio: false, players: 7, maxPlayers: 12,
    i18n: { en: { asset: "Galactic Faberge Egg", rarity: "Legendary", place: "Abyssal Reef" }, es: { asset: "Huevo Fabergé Galáctico", rarity: "Legendario", place: "Arrecife Abisal" } },
  };
  const out = await receiveEggAlert(db, c, body, net.fetchImpl, silent);
  assert.equal(out.ok, true);
  assert.equal((await receiveEggAlert(db, c, body, net.fetchImpl, silent)).duplicate, true);
  await wait(60);
  const post = net.calls.find((x) => x.method === "POST" && x.url.includes(`/channels/${c.discord.eggChannel}/messages`));
  assert.ok(post, "publicó en el canal de huevos");
  assert.equal(typeof post.body, "string", "sin archivos adjuntos");
  const p = JSON.parse(post.body);
  assert.equal(p.content, "<@&1567693893963612250> 🥚 **ABSURD egg** on **Abyssal Reef**!");
  assert.deepEqual(p.allowed_mentions.roles, ["1567693893963612250"]);
  const e = p.embeds[0];
  assert.equal(e.title, "🥚 Galactic Faberge Egg");
  assert.equal(e.thumbnail.url, "https://skyeggs.pro/api/media/asset/129186172275552"); // ícono dentro del mensaje
  assert.match(e.description, /🟡 Legendary · ⚖️ \*\*812 kg\*\*/);
  assert.match(e.description, /📍 \*\*Abyssal Reef\*\* · 👥 \*\*1\/12\*\*/); // jugadores reales del último /pull
  assert.ok(!JSON.stringify(e).includes("2.5M"), "sin el valor");
  assert.equal(e.fields, undefined, "compacto: sin campos");
  const ids = p.components.flatMap((r) => r.components.map((b) => b.custom_id));
  assert.deepEqual(ids, [`ejoin:${out.id}`, "eping"]);

  const press = (custom_id, locale = "es-ES", user = "42") => handleEggButton(db, c, { data: { custom_id }, locale, member: { user: { id: user }, roles: [] } }, net.fetchImpl);
  // Unirse: hay espacio → enlace privado y cuenta como "va en camino" (una sola vez por persona).
  const join = await press(`ejoin:${out.id}`);
  assert.equal(join.data.flags, 64);
  assert.match(join.data.content, /Hay espacio/);
  assert.match(join.data.components[0].components[0].url, /gameInstanceId=abcdef12-3456/);
  await press(`ejoin:${out.id}`);
  await wait(30);
  const edit = JSON.parse(net.calls.filter((x) => x.method === "PATCH").pop().body);
  assert.equal(edit.components[0].components[0].label, "Join · 1 going");
  // Servidor lleno: no da el enlace.
  gamePull(db, c, { jobId: "abcdef12-3456", players: Array.from({ length: 12 }, (_, i) => ({ userId: 100 + i, name: `P${i}x`, displayName: `P${i}`, level: 30 })) });
  const full = await press(`ejoin:${out.id}`, "en-US", "50");
  assert.match(full.data.content, /full.*12\/12/);
  assert.equal(full.data.components, undefined);
  // Egg Ping: pone el rol (en portugués).
  const ping = await press("eping", "pt-BR");
  assert.match(ping.data.content, /Egg Ping ativado/);
  assert.ok(net.calls.some((x) => x.method === "PUT" && x.url.endsWith("/members/42/roles/1567693893963612250")));
  // Botones de la versión anterior.
  assert.match((await press("estats")).data.content, /ya no se usa/);

  // Alguien lo agarra: el mensaje cambia y queda solo Egg Ping.
  assert.equal((await updateEggAlert(db, c, { key: "job-1:1", status: "grabbed", by: { userId: 9, name: "pepito", displayName: "Pepito" } }, net.fetchImpl)).ok, true);
  await wait(30);
  const ep = JSON.parse(net.calls.filter((x) => x.method === "PATCH").pop().body);
  assert.equal(ep.embeds[0].title, "✅ Grabbed by Pepito");
  assert.deepEqual(ep.components[0].components.map((b) => b.custom_id), ["eping"]);
  assert.match((await press(`ejoin:${out.id}`, "es-ES", "43")).data.content, /ya no está/);
  // Reenviar: borra el mensaje anterior y publica otro.
  const before = net.calls.length;
  const re = await resendEggAlert(db, c, out.id, net.fetchImpl, silent);
  assert.equal(re.sent, true);
  assert.ok(net.calls.slice(before).some((x) => x.method === "DELETE" && x.url.includes("/messages/")));
  // Servidor que dejó de mandar /pull: la alerta pasa a "se fue".
  await receiveEggAlert(db, c, { ...body, key: "job-2:1", jobId: "viejo-1234" }, net.fetchImpl, silent, Date.now() - 30 * 60_000);
  db.prepare("INSERT INTO live_servers (job_id, players, last_pull) VALUES ('viejo-1234', 3, ?)").run(Date.now() - 20 * 60_000);
  assert.equal(expireOldAlerts(db).length, 1);
});

test("huevo que desaparece sin que lo agarren (día nuevo): el mensaje dice despawned y ya no ofrece Unirse", async () => {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeNet();
  gamePull(db, c, { jobId: "vivo-1", players: [{ userId: 1, name: "Uno", displayName: "Uno", level: 30 }] });
  const body = { key: "vivo-1:1", asset: "Moon Egg", rarity: "Legendary", place: "Level3", jobId: "vivo-1", placeId: 77372347150746, players: 1, maxPlayers: 12 };
  await receiveEggAlert(db, c, body, net.fetchImpl, silent);
  await wait(60);
  // El juego avisa "gone" (EggAlertLogger.gone desde clearMapEggs).
  assert.equal((await updateEggAlert(db, c, { key: "vivo-1:1", status: "gone" }, net.fetchImpl)).ok, true);
  await wait(60);
  const patch = net.calls.filter((x) => x.method === "PATCH").pop();
  const msg = JSON.parse(patch.body);
  assert.equal(msg.embeds[0].title, "⌛ The egg despawned");
  const ids = msg.components.flatMap((r) => r.components.map((b) => b.custom_id || b.label));
  assert.ok(!ids.some((x) => String(x).startsWith("ejoin")), "sin botón Unirse");
  const press = await handleEggButton(db, c, { data: { custom_id: `ejoin:${db.prepare("SELECT id FROM egg_alerts").get().id}` }, locale: "es-ES", member: { user: { id: "9" } } }, net.fetchImpl);
  assert.match(press.data.content, /ya no está/);
  // Respaldo: aunque el servidor siga vivo, una alerta de más de 15 min (un ciclo de día dura 336 s) se cierra.
  const now = Date.now();
  await receiveEggAlert(db, c, { ...body, key: "vivo-1:2" }, net.fetchImpl, silent, now - 16 * 60_000);
  await receiveEggAlert(db, c, { ...body, key: "vivo-1:3" }, net.fetchImpl, silent, now - 5 * 60_000);
  db.prepare("UPDATE live_servers SET last_pull = ? WHERE job_id = 'vivo-1'").run(now);
  const expired = expireOldAlerts(db, now);
  assert.equal(expired.length, 1);
  assert.equal(db.prepare("SELECT status FROM egg_alerts WHERE alert_key = 'vivo-1:2'").get().status, "gone");
  assert.equal(db.prepare("SELECT status FROM egg_alerts WHERE alert_key = 'vivo-1:3'").get().status, "active");
});

test("anuncio del video aprobado y botón de me gusta", async () => {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeNet();
  C.upsertDiscordUser(db, { id: "cre", username: "luna" }, { inGuild: true });
  C.upsertDiscordUser(db, { id: "mod", username: "mod" }, { inGuild: true, moderator: true });
  gamePull(db, c, { jobId: "j", players: [{ userId: 777, name: "LunaYT", displayName: "Luna", level: 30 }] });
  const { id: appId } = C.submitApplication(db, "cre", { age13: true, robloxUserId: 777, about: "Hago videos de Sky Eggs cada semana!", platforms: [{ type: "YouTube", url: "https://youtube.com/@luna" }] });
  C.reviewApplication(db, { id: "mod", name: "@mod", role: "moderator" }, { id: appId, action: "approve" });
  const today = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
  const ev = C.addEvidence(db, "cre", { kind: "video", platform: "YouTube", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", publishedOn: today, title: "Encontré un huevo ABSURDO" });
  C.reviewEvidence(db, { id: "mod", name: "@mod", role: "moderator" }, { id: ev.id, action: "approve", mode: "fixed", views: 3200 });
  const r = await announceVideo(db, c, ev.id, net.fetchImpl, silent);
  assert.equal(r.sent, true);
  assert.equal((await announceVideo(db, c, ev.id, net.fetchImpl, silent)).reason, "done");
  const post = net.calls.find((x) => x.method === "POST" && x.url.includes(`/channels/${c.discord.videoChannel}/messages`));
  const p = JSON.parse(post.body);
  const v = p.embeds[0];
  assert.equal(v.image.url, "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  assert.equal(v.author.icon_url, "https://tr.rbxcdn.com/face.png");
  assert.equal(v.author.name, "Luna posted a new video");
  assert.equal(v.title, "Encontré un huevo ABSURDO");
  assert.match(v.description, /^📺 YouTube · 👀 \*\*3.2K\*\* views · <t:\d+:R>$/);
  assert.equal(v.fields, undefined, "compacto: sin rango ni campos");
  assert.equal(p.content, undefined, "sin texto extra cuando no hay rol de avisos");
  assert.deepEqual(p.components[0].components.map((b) => b.custom_id || b.label), ["Watch", `vlike:${ev.id}`, `vstats:${ev.id}`, "Play Sky Eggs"]);
  assert.ok(!net.calls.some((x) => x.url.includes("/reactions/")));
  const like = await handleVideoButton(db, c, { data: { custom_id: `vlike:${ev.id}` }, locale: "es-ES", member: { user: { id: "77" } }, message: { embeds: [{}] } }, net.fetchImpl);
  assert.equal(like.type, 7);
  assert.equal(like.data.components[0].components[1].label, "1");
  const again = await resendVideo(db, c, ev.id, net.fetchImpl, silent);
  assert.equal(again.sent, true);
  assert.ok(net.calls.some((x) => x.method === "DELETE"));
  const stats = await handleVideoButton(db, c, { data: { custom_id: `vstats:${ev.id}` }, locale: "en-US", member: { user: { id: "77" } } }, net.fetchImpl);
  assert.equal(stats.data.flags, 64);
  assert.match(stats.data.embeds[0].title, /More from this creator: Luna/);
  assert.ok(!stats.data.embeds[0].fields.some((f) => /Rank/.test(f.name)));
});

test("anuncio de TikTok con su miniatura (tikwm) y sin ella si no responde", async () => {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeNet();
  const cover = "https://p16-sign.tiktokcdn-us.com/obj/cover.jpeg?x-expires=1";
  const fetchImpl = async (url, init) => String(url).startsWith("https://www.tikwm.com/api/?url=")
    ? { ok: true, status: 200, json: async () => ({ code: 0, data: { origin_cover: cover } }) } : net.fetchImpl(url, init);
  C.upsertDiscordUser(db, { id: "cre", username: "luna" }, { inGuild: true });
  C.upsertDiscordUser(db, { id: "mod", username: "mod" }, { inGuild: true, moderator: true });
  gamePull(db, c, { jobId: "j", players: [{ userId: 777, name: "LunaYT", displayName: "Luna", level: 30 }] });
  const { id: appId } = C.submitApplication(db, "cre", { age13: true, robloxUserId: 777, about: "Hago videos de Sky Eggs cada semana!", platforms: [{ type: "TikTok", url: "https://www.tiktok.com/@luna" }] });
  C.reviewApplication(db, { id: "mod", name: "@mod", role: "moderator" }, { id: appId, action: "approve" });
  const today = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
  const add = (n) => C.addEvidence(db, "cre", { kind: "video", platform: "TikTok", url: `https://www.tiktok.com/@luna/video/771113494661367731${n}`, publishedOn: today, title: "Huevo" });
  const ev = add(1);
  C.reviewEvidence(db, { id: "mod", name: "@mod", role: "moderator" }, { id: ev.id, action: "approve", mode: "fixed", views: 900 });
  assert.equal((await announceVideo(db, c, ev.id, fetchImpl, silent)).sent, true);
  const image = () => JSON.parse(net.calls.filter((x) => x.method === "POST" && x.url.includes("/messages")).at(-1).body).embeds[0].image.url;
  assert.equal(image(), cover);
  const like = await handleVideoButton(db, c, { data: { custom_id: `vlike:${ev.id}` }, locale: "es-ES", member: { user: { id: "77" } }, message: { embeds: [{ image: { url: cover } }] } }, net.fetchImpl);
  assert.equal(like.data.embeds[0].image.url, cover, "el me gusta conserva la miniatura");
  // tikwm y oEmbed fallan (404 de fakeNet): imagen genérica, el anuncio igual sale.
  const ev2 = add(2);
  C.reviewEvidence(db, { id: "mod", name: "@mod", role: "moderator" }, { id: ev2.id, action: "approve", mode: "fixed", views: 900 });
  assert.equal((await announceVideo(db, c, ev2.id, net.fetchImpl, silent)).sent, true);
  assert.match(image(), /\/img\/og\.jpg$/);
});

test("HTTP: botones firmados, alerta desde el juego y catálogo de imágenes", async () => {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeNet();
  const srv = createServer(createApp({ db, cfg: c, log: silent, fetchImpl: net.fetchImpl, probe: async () => ({ ok: false, error: "x" }) }));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const signed = (obj) => {
      const body = JSON.stringify(obj); const ts = String(Math.floor(Date.now() / 1000));
      return { method: "POST", headers: { "content-type": "application/json", "x-signature-timestamp": ts, "x-signature-ed25519": sign(null, Buffer.from(ts + body), privateKey).toString("hex") }, body };
    };
    const pong = await fetch(`${base}/api/discord/interactions`, signed({ type: 1 }));
    assert.deepEqual(await pong.json(), { type: 1 });
    const bad = await fetch(`${base}/api/discord/interactions`, { method: "POST", headers: { "content-type": "application/json", "x-signature-timestamp": "1", "x-signature-ed25519": "00".repeat(64) }, body: "{\"type\":1}" });
    assert.equal(bad.status, 401);
    // Sin la clave del juego no se aceptan alertas.
    assert.equal((await fetch(`${base}/api/game/egg-alert`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, 401);
    const game = (path, body) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json", "x-game-key": c.gameKey }, body: JSON.stringify(body) });
    const cat = await (await game("/api/game/catalog", { items: [{ kind: "egg", name: "Moon Egg", rarity: "Legendary", icon: "rbxassetid://84731167730121" }, { kind: "pet", name: "Sin ícono" }] })).json();
    assert.equal(cat.saved, 1);
    await wait(80);
    const img = await fetch(`${base}/api/media/asset/84731167730121`);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get("content-type"), "image/png");
    assert.equal((await fetch(`${base}/api/media/asset/123456789`)).status, 404); // fuera del catálogo: no es un proxy
    const list = await (await fetch(`${base}/api/catalog`)).json();
    assert.equal(list.items[0].image, "https://skyeggs.pro/api/media/asset/84731167730121");
    const alert = await (await game("/api/game/egg-alert", { key: "j:9", asset: "Moon Egg", rarity: "Legendary", iconId: "84731167730121", place: "Level3", jobId: "j", placeId: 1, players: 1, maxPlayers: 12 })).json();
    assert.equal(alert.ok, true);
    // Servidor privado (VIP/reservado): no se guarda ni se publica en Discord.
    const before = net.calls.filter((x) => x.method === "POST" && x.url.includes(`/channels/${c.discord.eggChannel}/messages`)).length;
    const priv = await (await game("/api/game/egg-alert", { key: "vip:1", asset: "Moon Egg", rarity: "Legendary", place: "Level3", jobId: "vip", placeId: 1, players: 2, maxPlayers: 12, privateServer: true })).json();
    assert.equal(priv.skipped, "private_server");
    await wait(60);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM egg_alerts WHERE alert_key = 'vip:1'").get().n, 0);
    assert.equal(net.calls.filter((x) => x.method === "POST" && x.url.includes(`/channels/${c.discord.eggChannel}/messages`)).length, before);
    const press = await fetch(`${base}/api/discord/interactions`, signed({ type: 3, application_id: "app", token: "tok", locale: "es-ES", data: { custom_id: "estats" }, member: { user: { id: "5" }, roles: [] } }));
    const j = await press.json();
    assert.equal(j.type, 4);
    assert.equal(j.data.flags, 64);
  } finally { srv.close(); }
});

test("portal de Krampus: un solo mensaje que se edita, ping solo al abrir (republica y borra el anterior) y cierre automático", async () => {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeNet();
  const ch = `/channels/${c.discord.eggChannel}/messages`;
  const posts = () => net.calls.filter((x) => x.method === "POST" && x.url.includes(ch));
  const edits = () => net.calls.filter((x) => x.method === "PATCH" && x.url.includes(ch));
  const deletes = () => net.calls.filter((x) => x.method === "DELETE" && x.url.includes(ch));
  const now = 1_800_000_000_000;
  const soon = await receivePortalNotice(db, c, { key: "soon_10", kind: "soon", hour: 10, opensIn: 300, closesIn: 0, placeId: 77372347150746 }, net.fetchImpl, silent, now);
  assert.equal(soon.sent, true);
  const soonBody = JSON.parse(posts()[0].body);
  assert.equal(soonBody.content, undefined); // sin ping
  assert.match(soonBody.embeds[0].description, new RegExp(`<t:${now / 1000 + 300}:R>`));
  assert.equal(soonBody.components[0].components[0].url, "https://www.roblox.com/games/77372347150746");
  // El mismo aviso otra vez (reintento del juego): no se repite.
  assert.equal((await receivePortalNotice(db, c, { key: "soon_10", kind: "soon", hour: 10 }, net.fetchImpl, silent, now)).duplicate, true);
  assert.equal(posts().length, 1);
  const firstId = readLive(db).message;
  // Abrir: ping a @Egg Ping. Discord no avisa por ediciones: se publica de nuevo y se borra el anterior.
  const open = await receivePortalNotice(db, c, { key: "open_10", kind: "open", hour: 10, opensIn: 0, closesIn: 900 }, net.fetchImpl, silent, now + 300_000);
  assert.equal(open.sent, true);
  const openBody = JSON.parse(posts()[1].body);
  assert.match(openBody.content, new RegExp(`<@&${c.discord.eggPingRole}>`));
  assert.deepEqual(openBody.allowed_mentions.roles, [c.discord.eggPingRole]);
  assert.equal(deletes().length, 1);
  assert.match(deletes()[0].url, new RegExp(`/${firstId}$`));
  const openId = readLive(db).message;
  assert.notEqual(openId, firstId);
  // Cerrando pronto: se EDITA el mismo mensaje (sin mensaje nuevo) y se le quita el ping.
  const closing = await receivePortalNotice(db, c, { key: "closing_10", kind: "closing", hour: 10, closesIn: 120 }, net.fetchImpl, silent, now + 1_080_000);
  assert.equal(closing.edited, true);
  assert.equal(posts().length, 2);
  assert.match(edits()[0].url, new RegExp(`/${openId}$`));
  const closingBody = JSON.parse(edits()[0].body);
  assert.equal(closingBody.content, "");
  assert.deepEqual(closingBody.allowed_mentions.roles, []);
  assert.match(closingBody.embeds[0].title, /closes soon/);
  // Un aviso viejo que llega tarde (soon después de closing) se ignora.
  await receivePortalNotice(db, c, { key: "soon_10b", kind: "soon", hour: 10, opensIn: 0 }, net.fetchImpl, silent, now + 1_090_000);
  assert.equal(edits().length, 1);
  // Antes de que cierre la ventana no se toca; después, el mismo mensaje pasa a "cerrado" con la próxima apertura.
  const closesAt = (now + 1_080_000) / 1000 + 120;
  assert.equal(await closePortalMessage(db, c, net.fetchImpl, silent, (closesAt - 5) * 1000), false);
  assert.equal(await closePortalMessage(db, c, net.fetchImpl, silent, (closesAt + 5) * 1000), true);
  const closedBody = JSON.parse(edits()[1].body);
  assert.match(closedBody.embeds[0].title, /closed/);
  assert.match(closedBody.embeds[0].description, new RegExp(`<t:${closesAt - 900 + 3600}:R>`));
  assert.equal(await closePortalMessage(db, c, net.fetchImpl, silent, (closesAt + 65) * 1000), false); // una sola vez
  // La hora siguiente: el aviso "soon" EDITA el mismo mensaje; el ping de "open" lo republica y borra el viejo.
  await receivePortalNotice(db, c, { key: "soon_11", kind: "soon", hour: 11, opensIn: 300 }, net.fetchImpl, silent, now + 3_600_000);
  assert.equal(edits().length, 3);
  assert.equal(posts().length, 2);
  await receivePortalNotice(db, c, { key: "open_11", kind: "open", hour: 11, closesIn: 900 }, net.fetchImpl, silent, now + 3_900_000);
  assert.equal(posts().length, 3);
  assert.equal(deletes().length, 2);
  // Tipo desconocido: rechazado.
  assert.equal((await receivePortalNotice(db, c, { kind: "boom", hour: 1 }, net.fetchImpl, silent, now)).ok, false);
  // Sin bot: se guarda pero no se publica.
  const off = cfg(); off.discord.botToken = "";
  assert.equal((await receivePortalNotice(openDb(":memory:"), off, { kind: "open", hour: 3 }, net.fetchImpl, silent, now)).reason, "off");
  assert.equal(buildPortalMessage(c, { kind: "closing", closesIn: 120, text: "@everyone" }, now).embeds[0].fields[0].value.includes("@everyone"), false);
});

test("portal de Krampus: sin ping (EVENT_PORTAL_PING=false) todo es edición, y borra los mensajes sueltos de la versión anterior", async () => {
  const db = openDb(":memory:"); const c = cfg(); c.discord.eventPortalPing = false; const net = fakeNet();
  const ch = `/channels/${c.discord.eggChannel}/messages`;
  // Mensajes sueltos de la versión anterior (tres por hora).
  for (const [k, kind, id] of [["soon_9", "soon", "501"], ["open_9", "open", "502"], ["closing_9", "closing", "503"]])
    db.prepare("INSERT INTO event_portal_posts (notice_key, kind, hour, created_at, channel_id, message_id) VALUES (?, ?, 9, 1, ?, ?)").run(k, kind, c.discord.eggChannel, id);
  const now = 1_800_000_000_000;
  await receivePortalNotice(db, c, { key: "soon_10", kind: "soon", hour: 10, opensIn: 300 }, net.fetchImpl, silent, now);
  assert.equal(net.calls.filter((x) => x.method === "DELETE").length, 3);
  await receivePortalNotice(db, c, { key: "open_10", kind: "open", hour: 10, closesIn: 900 }, net.fetchImpl, silent, now + 300_000);
  const posts = net.calls.filter((x) => x.method === "POST" && x.url.includes(ch));
  assert.equal(posts.length, 1);
  const edit = JSON.parse(net.calls.find((x) => x.method === "PATCH" && x.url.includes(ch)).body);
  assert.equal(edit.content, "");
  assert.match(edit.embeds[0].title, /OPEN/);
  // Si alguien borra el mensaje a mano, el siguiente aviso publica uno nuevo.
  const lost = fakeNet(); const f = lost.fetchImpl;
  lost.fetchImpl = async (url, init = {}) => (init.method === "PATCH" && String(url).includes(ch) ? { ok: false, status: 404, json: async () => ({ code: 10008 }) } : f(url, init));
  await receivePortalNotice(db, c, { key: "closing_10", kind: "closing", hour: 10, closesIn: 120 }, lost.fetchImpl, silent, now + 1_080_000);
  assert.equal(lost.calls.filter((x) => x.method === "POST" && x.url.includes(ch)).length, 1);
});

test("HTTP: /api/game/event-portal pide la clave del juego", async () => {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeNet();
  const srv = createServer(createApp({ db, cfg: c, log: silent, fetchImpl: net.fetchImpl, probe: async () => ({ ok: false, error: "x" }) }));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    assert.equal((await fetch(`${base}/api/game/event-portal`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, 401);
    const r = await fetch(`${base}/api/game/event-portal`, { method: "POST", headers: { "content-type": "application/json", "x-game-key": c.gameKey }, body: JSON.stringify({ key: "open_5", kind: "open", hour: 5, closesIn: 900 }) });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).sent, true);
  } finally { srv.close(); }
});

test("alerta de huevo absurdo MÍTICO: roja, con aviso de huevo frágil y Ancestral", async () => {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeNet();
  const out = await receiveEggAlert(db, c, {
    key: "job-m:1", asset: "Glitched Egg", rarity: "Mythic", size: "absurdo", weight: 650, place: "Level6", jobId: "job-m", placeId: 77372347150746, players: 3, maxPlayers: 12,
    i18n: { en: { asset: "Glitched Egg", rarity: "Mythic", place: "Beach" } },
  }, net.fetchImpl, silent);
  assert.equal(out.ok, true);
  await wait(60);
  const p = JSON.parse(net.calls.find((x) => x.method === "POST" && x.url.includes(`/channels/${c.discord.eggChannel}/messages`)).body);
  assert.equal(p.content, "<@&1567693893963612250> 🔴 **MYTHIC ABSURD egg** on **Beach**! 💥 Fragile, hurry!");
  const e = p.embeds[0];
  assert.equal(e.color, 0xe74c3c);
  assert.equal(e.title, "🔴 Glitched Egg");
  assert.match(e.description, /🔴 Mythic · ⚖️ \*\*650 kg\*\*/);
  assert.match(e.description, /Fragile!.*Ancestral/);
});
