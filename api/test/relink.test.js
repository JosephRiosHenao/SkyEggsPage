// Re-vinculación de Discord: el admin genera un enlace privado y la persona entra con su Discord nuevo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.js";
import { createApp } from "../src/app.js";
import { hashPassword } from "../src/auth.js";
import { gamePull } from "../src/logic.js";
import * as C from "../src/creators.js";
import { createRelink, completeRelink, peekRelink, relinkHash, relinkOverview, accountSummary } from "../src/relink.js";

const ROLE = { admin: "1560889139375898775", moderator: "1563742282392543312", creator: "1561051688125730897" };
const STAFF = { Helper: "1563735797444771961", ModeratorJr: "1563736116300087337", Moderator: "1563736465522036736" };
const cfg = () => ({
  gameKey: "k".repeat(40), adminUser: "PochiDev", adminPasswordHash: hashPassword("clave-super-segura"),
  cookieSecure: false, maxPerDay: { mythic: 5, legendary: 5 }, minLevel: 10, codeTtlHours: 72,
  tzOffsetMin: -300, rollsPerMinute: 1000, ipHeader: "x-real-ip", robloxTimeoutMs: 500,
  siteUrl: "https://skyeggs.pro", uploadsDir: mkdtempSync(join(tmpdir(), "se-up-")),
  discord: { clientId: "cid", clientSecret: "sec", guildId: "g1", redirectUri: "https://skyeggs.pro/api/auth/discord/callback", webhookUrl: "", roles: ROLE, staffRoles: STAFF, levelRoles: {}, botToken: "bot" },
  creators: { claimGraceDaysWeek: 3, claimGraceDaysMonth: 5 },
  views: { enabled: false, ytdlpPath: "/no/existe", pipPath: "", youtubeApiKey: "", refreshHours: 6, maxFails: 3, timeoutMs: 2000 },
});
const silent = { info() {}, warn() {}, error() {} };
const actor = (id, role = "moderator") => ({ id, name: `@${id}`, role });
const ADMIN = actor("10099", "admin");
const NOW = Date.parse("2026-12-02T12:00:00-05:00");

// Discord simulado: identidad por código (el código es el ID), miembros con roles y registro de PUT/DELETE de roles.
function fakeDiscord(rolesById) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    const method = init.method || "GET";
    const j = (status, body) => ({ ok: status < 300, status, json: async () => body });
    if (u.endsWith("/oauth2/token")) return j(200, { access_token: `tok-${new URLSearchParams(init.body).get("code")}` });
    const who = (init.headers?.authorization || "").replace("Bearer tok-", "");
    if (u.endsWith("/users/@me")) return j(200, { id: who, username: `user_${who}`, global_name: null, avatar: null });
    const m = /\/guilds\/g1\/members\/(\d+)\/roles\/(\d+)$/.exec(u);
    if (m && (method === "PUT" || method === "DELETE")) { calls.push(`${method} ${m[1]} ${m[2]}`); return { ok: true, status: 204, json: async () => null }; }
    if (u.includes("/guilds/g1/member")) return rolesById[who] ? j(200, { roles: rolesById[who] }) : j(404, {});
    return j(404, {});
  };
  return { calls, fetchImpl };
}

async function withServer(fn, rolesById) {
  const db = openDb(":memory:"); const c = cfg(); const net = fakeDiscord(rolesById);
  const srv = createServer(createApp({ db, cfg: c, log: silent, fetchImpl: net.fetchImpl, probe: async () => ({ ok: false, error: "sin red en pruebas" }) }));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try { await fn(base, db, c, net); } finally { srv.close(); }
}
async function login(base, code) {
  const r1 = await fetch(`${base}/api/auth/discord/login?next=/creadores/panel/`, { redirect: "manual" });
  const state = new URL(r1.headers.get("location")).searchParams.get("state");
  const stateCookie = r1.headers.get("set-cookie").split(";")[0];
  const r2 = await fetch(`${base}/api/auth/discord/callback?code=${code}&state=${state}`, { redirect: "manual", headers: { cookie: stateCookie } });
  assert.equal(r2.headers.get("location"), "/creadores/panel/");
  return r2.headers.getSetCookie().find((x) => x.startsWith("se_user=")).split(";")[0];
}
let rid = 3000;
async function loginLinked(base, db, c, code) {
  const cookie = await login(base, code);
  const userId = rid++;
  gamePull(db, c, { players: [{ userId, name: `R_${code}`, displayName: code, level: 20 }] });
  assert.equal((await fetch(`${base}/api/account/roblox`, json({ robloxUserId: userId }, cookie))).status, 200);
  return cookie;
}
const json = (body, cookie) => ({ method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(body) });

// Creador aprobado con Roblox, una evidencia aprobada y la bienvenida confirmada.
function seedCreator(db, c, id, robloxId, name) {
  C.upsertDiscordUser(db, { id, username: `user_${id}` }, { inGuild: true, creator: true });
  gamePull(db, c, { players: [{ userId: robloxId, name, displayName: name, level: 30 }] });
  const app = C.submitApplication(db, id, { age13: true, robloxUserId: robloxId, platforms: [{ type: "YouTube", url: `https://youtube.com/@${name}`, followers: 900 }], about: "Hago videos de Roblox cada semana." }, NOW);
  C.reviewApplication(db, actor("10090"), { id: app.id, action: "approve" });
  const e = C.addEvidence(db, id, { kind: "video", platform: "YouTube", url: `https://youtu.be/${name}`, publishedOn: "2026-12-01", title: "Mi video" }, NOW);
  C.reviewEvidence(db, actor("10090"), { id: e.id, action: "approve", views: 3200 }, NOW);
  db.prepare("INSERT INTO onboarding (discord_id, program, acked_at) VALUES (?, 'creator', 1)").run(id);
  return e.id;
}

test("re-vincular: el enlace mueve creador, evidencias y Roblox al Discord nuevo y cambia los roles", async () => {
  const net = { 10001: [ROLE.creator], 10002: [], 10090: [ROLE.moderator], 10099: [ROLE.admin] };
  await withServer(async (base, db, c, dc) => {
    const evId = seedCreator(db, c, "10001", 500, "CreadorPro");
    const mod = await loginLinked(base, db, c, "10090");
    const adm = await loginLinked(base, db, c, "10099");

    // Solo el admin crea enlaces.
    assert.equal((await fetch(`${base}/api/mod/relink`, json({ discordId: "10001" }, mod))).status, 403);
    assert.equal((await fetch(`${base}/api/mod/relink`, json({ discordId: "10001" }))).status, 401);
    assert.equal((await fetch(`${base}/api/mod/relink`, json({ discordId: "10099" }, adm))).status, 403); // no se mueve a un admin
    assert.equal((await fetch(`${base}/api/mod/relink`, json({ discordId: "99999" }, adm))).status, 404);
    const made = await fetch(`${base}/api/mod/relink`, json({ discordId: "10001", note: "Perdió su Discord" }, adm));
    assert.equal(made.status, 200);
    const { url, token, expiresAt } = await made.json();
    assert.match(url, /^https:\/\/skyeggs\.pro\/api\/auth\/relink\?t=[\w-]{40,}$/);
    assert.ok(expiresAt > Date.now() + 23 * 3_600_000);
    // Solo se guarda el hash.
    assert.equal(JSON.stringify(db.prepare("SELECT * FROM discord_relinks").all()).includes(token), false);

    // Enlace inventado: no lleva a Discord.
    const bad = await fetch(`${base}/api/auth/relink?t=${"x".repeat(43)}`, { redirect: "manual" });
    assert.match(bad.headers.get("location"), /error=relink_invalid/);

    // El enlace verdadero lleva a Discord pidiendo elegir cuenta (prompt=consent).
    const start = await fetch(`${base}/api/auth/relink?t=${token}`, { redirect: "manual" });
    const loc = new URL(start.headers.get("location"));
    assert.equal(loc.host, "discord.com");
    assert.equal(loc.searchParams.get("prompt"), "consent");
    const state = loc.searchParams.get("state");
    const stateCookie = start.headers.get("set-cookie").split(";")[0];

    // Volver de Discord con la cuenta NUEVA (10002).
    const back = await fetch(`${base}/api/auth/discord/callback?code=10002&state=${state}`, { redirect: "manual", headers: { cookie: stateCookie } });
    assert.equal(back.headers.get("location"), "/creadores/panel/?relink=ok");
    const cookie = back.headers.getSetCookie().find((x) => x.startsWith("se_user=")).split(";")[0];

    // Todo lo de la cuenta vieja ahora es de la nueva.
    assert.equal(C.getCreator(db, "10002").link_status, "approved");
    assert.ok(!C.getCreator(db, "10001"));
    assert.equal(db.prepare("SELECT discord_id FROM evidences WHERE id = ?").get(evId).discord_id, "10002");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM applications WHERE discord_id = '10002'").get().n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM onboarding WHERE discord_id = '10002'").get().n, 1);
    assert.equal(db.prepare("SELECT roblox_user_id FROM discord_users WHERE id = '10002'").get().roblox_user_id, 500);
    assert.equal(db.prepare("SELECT roblox_user_id FROM discord_users WHERE id = '10001'").get().roblox_user_id, null);
    // El bot quitó el rol de la vieja y se lo puso a la nueva.
    assert.ok(dc.calls.includes(`DELETE 10001 ${ROLE.creator}`), dc.calls.join(", "));
    assert.ok(dc.calls.includes(`PUT 10002 ${ROLE.creator}`), dc.calls.join(", "));
    // Quedó con sesión y con sus datos en el panel.
    const me = await (await fetch(`${base}/api/me`, { headers: { cookie } })).json();
    assert.equal(me.user.id, "10002");
    assert.equal(me.user.roles.creator, true);
    assert.equal(me.user.roblox.userId, 500);
    assert.equal((await fetch(`${base}/api/creators/me`, { headers: { cookie } })).status, 200);
    // El Registro lo cuenta.
    const audit = (await (await fetch(`${base}/api/mod/audit`, { headers: { cookie: adm } })).json()).audit.map((a) => a.action);
    assert.ok(audit.includes("relink.create") && audit.includes("relink.complete"));

    // El enlace es de un solo uso.
    const again = await fetch(`${base}/api/auth/relink?t=${token}`, { redirect: "manual" });
    assert.match(again.headers.get("location"), /error=relink_invalid/);
    const list = await (await fetch(`${base}/api/mod/relink`, { headers: { cookie: adm } })).json();
    assert.equal(list.links[0].status, "used");
    assert.equal(list.links[0].newId, "10002");
  }, net);
});

test("re-vincular: moderador y staff pasan de cuenta; no se mezcla con una cuenta que ya tiene programa; revocar y vencer", () => {
  const db = openDb(":memory:"); const c = cfg();
  // Viejo: moderador de Discord y Helper vinculado.
  C.upsertDiscordUser(db, { id: "20001", username: "viejo" }, { inGuild: true, moderator: true });
  gamePull(db, c, { players: [{ userId: 700, name: "StaffViejo", displayName: "StaffViejo", level: 40 }] });
  C.syncAccount(db, "20001", 700);
  db.prepare("INSERT INTO staff (discord_id, roblox_user_id, roblox_name, rank, link_status, joined_at) VALUES ('20001', 700, 'StaffViejo', 'Helper', 'approved', 1)").run();
  C.upsertDiscordUser(db, { id: "20002", username: "nuevo" }, { inGuild: true });

  // Sin nada que mover o admin: no se genera.
  C.upsertDiscordUser(db, { id: "20003", username: "vacio" }, { inGuild: true });
  assert.throws(() => createRelink(db, c, ADMIN, "20003", {}, NOW), /nothing_to_move/);
  assert.throws(() => createRelink(db, c, ADMIN, "abc", {}, NOW), /bad_user/);
  C.upsertDiscordUser(db, { id: "20004", username: "jefe" }, { inGuild: true, admin: true, moderator: true });
  assert.throws(() => createRelink(db, c, ADMIN, "20004", {}, NOW), /cannot_relink_admin/);

  // Crear otro enlace revoca el anterior; uno revocado o vencido no sirve.
  const a = createRelink(db, c, ADMIN, "20001", { hours: 2 }, NOW);
  assert.equal(peekRelink(db, a.token, NOW + 1000).old_discord_id, "20001");
  assert.equal(peekRelink(db, a.token, NOW + 3 * 3_600_000), null); // vencido
  const b = createRelink(db, c, ADMIN, "20001", {}, NOW + 5000);
  assert.equal(peekRelink(db, a.token, NOW + 6000), null);
  assert.equal(relinkOverview(db, NOW + 6000).links.find((l) => l.id === a.id).status, "revoked");
  assert.ok(relinkOverview(db).accounts.some((x) => x.id === "20001" && x.staff.rank === "Helper" && x.moderator));
  assert.throws(() => completeRelink(db, relinkHash("no-existe"), "20002", NOW), /relink_invalid/);

  // La cuenta nueva no puede ser la misma ni una con programa propio.
  assert.throws(() => completeRelink(db, relinkHash(b.token), "20001", NOW + 7000), /relink_same_account/);
  C.upsertDiscordUser(db, { id: "20005", username: "ocupado" }, { inGuild: true });
  db.prepare("INSERT INTO staff (discord_id, roblox_user_id, roblox_name, rank, link_status, joined_at) VALUES ('20005', 701, 'Otro', 'Moderator', 'approved', 1)").run();
  assert.throws(() => completeRelink(db, relinkHash(b.token), "20005", NOW + 7000), /relink_account_in_use/);
  assert.equal(accountSummary(db, "20001").staffOn, true); // el intento fallido no movió nada

  // Cuenta limpia: pasa todo.
  const done = completeRelink(db, relinkHash(b.token), "20002", NOW + 8000);
  assert.equal(done.staffRank, "Helper");
  assert.equal(done.moderator, true);
  assert.equal(db.prepare("SELECT rank FROM staff WHERE discord_id = '20002'").get().rank, "Helper");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM staff WHERE discord_id = '20001'").get().n, 0);
  assert.equal(db.prepare("SELECT roblox_user_id FROM discord_users WHERE id = '20002'").get().roblox_user_id, 700);
  const old = db.prepare("SELECT is_mod, staff_discord FROM discord_users WHERE id = '20001'").get();
  assert.equal(old.is_mod, 0);
  assert.equal(old.staff_discord, null);
  assert.throws(() => completeRelink(db, relinkHash(b.token), "20002", NOW + 9000), /relink_invalid/); // un solo uso
});
