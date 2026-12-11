import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.js";
import { gamePull } from "../src/logic.js";
import * as C from "../src/creators.js";
import * as S from "../src/staff.js";
import * as R from "../src/reports.js";
import { createInvite, acceptInvite, peekInvite, listInvites, revokeInvite } from "../src/invites.js";
import { history, historyTypes } from "../src/history.js";
import { Limiter } from "../src/app.js";

const cfg = () => ({ siteUrl: "https://skyeggs.pro", roblox: { placeId: "77372347150746" }, minLevel: 0, tzOffsetMin: -300, discord: { staffRoles: {}, roles: {} }, staff: { linkDeadline: 0 } });
const T0 = Date.parse("2026-12-11T14:00:00-05:00");
const MIN = 60_000;
const pull = (db, c, players, now, jobId = "job-a") => gamePull(db, c, { jobId, placeId: 77372347150746, players: players.map(([userId, name]) => ({ userId, name, displayName: name, level: 20 })) }, now);
const actor = (id, role, staffRank = null, robloxId = null) => ({ id, name: `@${id}`, role, staffRank, robloxId });
const rep = (reporterId, reporterName, targetId, targetName, extra = {}) => ({ reporterId, reporterName, targetId, targetName, reason: "vuela por el mapa con hacks", category: "exploit", ...extra });

test("reportes: se acumulan en un caso por jugador, sin duplicados ni autorreportes", () => {
  const db = openDb(":memory:"); const c = cfg();
  pull(db, c, [[500, "Hacker_1"], [101, "Nino_A"]], T0);
  assert.equal(R.submitReport(db, rep(500, "Hacker_1", 500, "Hacker_1"), T0).error, "self");
  assert.equal(R.submitReport(db, rep(101, "Nino_A", 500, "Hacker_1", { reason: "x" }), T0).error, "bad_reason");
  const a = R.submitReport(db, rep(101, "Nino_A", 500, "Hacker_1", { jobId: "job-a" }), T0);
  assert.equal(a.ok, true); assert.equal(a.created, true);
  // La misma persona otra vez antes de 10 min: se suma a la historia, no cuenta como otro reporte
  const again = R.submitReport(db, rep(101, "Nino_A", 500, "Hacker_1"), T0 + MIN);
  assert.equal(again.merged, true);
  const b = R.submitReport(db, rep(102, "Nina_B", 500, "Hacker_1", { category: "harassment" }), T0 + 2 * MIN);
  assert.equal(b.caseId, a.caseId); assert.equal(b.created, false);
  const list = R.listCases(db, { status: "open" }, T0 + 2 * MIN);
  assert.equal(list.cases.length, 1);
  const k = list.cases[0];
  assert.equal(k.reports, 2); assert.equal(k.reporters, 2);
  assert.equal(k.category, "exploit"); // la más grave
  assert.equal(k.presence.online, true);
  assert.equal(k.priority.level, "critical");
  assert.equal(k.unanswered, true);
  const d = R.caseDetail(db, c, a.caseId, T0 + 2 * MIN);
  assert.equal(d.reports[0].sameServer, true);
  assert.match(d.target.joinUrl, /gameInstanceId=job-a/);
  assert.deepEqual(d.events.map((e) => e.kind), ["report", "report_extra", "report"]);
  // Anti-spam: 8 por hora por persona
  for (let i = 0; i < 7; i++) R.submitReport(db, rep(103, "Spam_C", 600 + i, `Otro_${i}`, { category: "spam" }), T0 + i);
  assert.equal(R.submitReport(db, rep(103, "Spam_C", 700, "Otro_x"), T0 + 10).ok, true);
  assert.equal(R.submitReport(db, rep(103, "Spam_C", 701, "Otro_y"), T0 + 11).error, "slow_down");
});

test("casos: el Helper opina y sigue; el veredicto es de Moderator Jr o más; premios y advertencias", () => {
  const db = openDb(":memory:"); const c = cfg();
  pull(db, c, [[500, "Hacker_1"]], T0);
  const a = R.submitReport(db, rep(101, "Nino_A", 500, "Hacker_1"), T0);
  R.submitReport(db, rep(102, "Nina_B", 500, "Hacker_1"), T0 + MIN);
  R.submitReport(db, rep(101, "Nino_A", 500, "Hacker_1", { reason: "otra vez con hacks de vuelo" }), T0 + 20 * MIN);
  const helper = actor("h1", "helper", "Helper", 900);
  R.caseAction(db, helper, { id: a.caseId, action: "claim" }, T0 + 21 * MIN);
  R.caseAction(db, helper, { id: a.caseId, action: "follow" }, T0 + 22 * MIN);
  R.caseAction(db, helper, { id: a.caseId, action: "comment", stance: "confirm", text: "Lo vi volando en el lobby" }, T0 + 23 * MIN);
  assert.throws(() => R.caseAction(db, helper, { id: a.caseId, action: "verdict", result: "valid", note: "ok" }, T0), /forbidden/);
  // Quien es parte del caso no lo decide
  assert.throws(() => R.caseAction(db, actor("m9", "modjr", "ModeratorJr", 101), { id: a.caseId, action: "verdict", result: "valid", note: "lo vi" }), /own_item/);
  const sum = R.caseSummary(db, db.prepare("SELECT * FROM report_cases WHERE id = ?").get(a.caseId), T0 + 24 * MIN);
  assert.equal(sum.stances.confirm, 1); assert.equal(sum.claimed.name, "@h1"); assert.equal(sum.unanswered, false);
  const out = R.caseAction(db, actor("m2", "modjr", "ModeratorJr", 901), { id: a.caseId, action: "verdict", result: "valid", sanction: "timeban", note: "Confirmado con video del Helper" }, T0 + 30 * MIN);
  assert.equal(out.rewards, 2); // una vez por persona, aunque Nino_A reportó dos veces
  const prizes = db.prepare("SELECT user_id, kind, pack, period FROM rewards WHERE kind = 'report' ORDER BY user_id").all();
  assert.deepEqual(prizes.map((p) => `${p.user_id}:${p.pack}:${p.period}`), [`101:reward:${a.caseId}`, `102:reward:${a.caseId}`]);
  assert.equal(R.credibility(db, 101).valid, 2);
  assert.throws(() => R.caseAction(db, actor("m2", "modjr", "ModeratorJr"), { id: a.caseId, action: "verdict", result: "valid", note: "otra" }), /already_reviewed/);

  // Caso falso: advertencia al reportante, baja su credibilidad y la prioridad de sus próximos reportes
  const f = R.submitReport(db, rep(103, "Troll_C", 501, "Inocente", { category: "exploit" }), T0 + HOURS(2));
  const rid = db.prepare("SELECT id FROM reports WHERE case_id = ?").get(f.caseId).id;
  const o2 = R.caseAction(db, actor("m3", "moderator", "Moderator"), { id: f.caseId, action: "verdict", result: "invalid", note: "Lo seguimos 20 min, juega normal", falseReports: [rid] }, T0 + HOURS(3));
  assert.equal(o2.warnings, 1); assert.equal(o2.rewards, 0);
  const cr = R.credibility(db, 103);
  assert.equal(cr.warnings, 1); assert.equal(cr.score, 50); assert.equal(cr.level, "medium");
  assert.deepEqual(db.prepare("SELECT pack FROM rewards WHERE user_id = 103").all().map((r) => r.pack), ["warning"]);
  // Reabrir anula la advertencia
  R.caseAction(db, actor("m3", "moderator", "Moderator"), { id: f.caseId, action: "reopen", text: "Hay un video nuevo" }, T0 + HOURS(4));
  assert.equal(R.credibility(db, 103).warnings, 0);
  // Advertencia manual (abuso del botón) solo Moderator Jr o más
  assert.throws(() => R.warnPlayer(db, helper, { userId: 103, reason: "spam de reportes" }), /forbidden/);
  R.warnPlayer(db, actor("m2", "modjr", "ModeratorJr"), { userId: 103, reason: "spam de reportes" }, T0);
  assert.equal(R.playerFile(db, c, "Troll_C").credibility.warnings, 1);
});

const HOURS = (h) => h * 3_600_000;

test("presencia: sesiones por servidor y horario de conexión por hora", () => {
  const db = openDb(":memory:"); const c = cfg();
  for (let m = 0; m <= 60; m += 1) pull(db, c, [[500, "Hacker_1"]], T0 + m * MIN, "job-a");
  // Se fue 10 min y volvió a otro servidor
  for (let m = 70; m <= 90; m += 1) pull(db, c, [[500, "Hacker_1"]], T0 + m * MIN, "job-b");
  const s = R.schedule(db, 500, 14, T0 + 91 * MIN);
  assert.equal(s.sessions.length, 2);
  assert.equal(s.sessions[0].jobId, "job-b");
  const dow = (new Date(T0 - 5 * 3_600_000).getUTCDay() + 6) % 7;
  assert.ok(s.grid[dow][14] >= 59 && s.grid[dow][15] >= 20);
  const p = R.presenceOf(db, 500, T0 + 91 * MIN);
  assert.equal(p.online, true); assert.equal(p.jobId, "job-b");
  assert.equal(R.presenceOf(db, 500, T0 + 100 * MIN).online, false);
});

test("invitaciones al staff: rango por enlace, un solo uso, permisos", () => {
  const db = openDb(":memory:"); const c = cfg();
  gamePull(db, c, { jobId: "j", players: [{ userId: 4001, name: "Nuevo_Mod", displayName: "Nuevo", level: 5 }] }, T0);
  C.upsertDiscordUser(db, { id: "40001", username: "nuevo" }, { inGuild: true });
  C.linkAccount(db, "40001", 4001);
  const mod = actor("m3", "moderator", "Moderator");
  assert.throws(() => createInvite(db, c, mod, { rank: "Moderator" }), /admin_only/);
  assert.throws(() => createInvite(db, c, actor("j2", "modjr", "ModeratorJr"), { rank: "Helper" }), /admin_only/);
  const inv = createInvite(db, c, mod, { rank: "ModeratorJr", hours: 24, note: "para Nuevo" }, T0);
  const token = new URL(inv.url).searchParams.get("invitacion");
  const user = C.getDiscordUser(db, "40001");
  assert.equal(peekInvite(db, token, user, T0).rankName, "Moderator Jr");
  const out = acceptInvite(db, token, user, T0 + MIN);
  assert.equal(out.rank, "ModeratorJr");
  assert.equal(S.getStaff(db, "40001").rank, "ModeratorJr");
  assert.deepEqual(db.prepare("SELECT kind, pack FROM rewards WHERE user_id = 4001 AND kind = 'staffset'").all().map((r) => r.pack), ["ModeratorJr"]);
  assert.throws(() => acceptInvite(db, token, user, T0 + 2 * MIN), /invite_invalid/);
  assert.equal(listInvites(db, T0)[0].status, "used");
  // Vencido y revocado
  const old = createInvite(db, c, mod, { rank: "Helper", hours: 1 }, T0);
  assert.throws(() => peekInvite(db, new URL(old.url).searchParams.get("invitacion"), user, T0 + HOURS(2)), /invite_invalid/);
  const r = createInvite(db, c, actor("adm", "admin"), { rank: "Moderator" }, T0);
  assert.throws(() => revokeInvite(db, mod, r.id, T0), /admin_only/);
  revokeInvite(db, actor("adm", "admin"), r.id, T0);
  assert.equal(listInvites(db, T0).find((x) => x.id === r.id).status, "revoked");
});

test("historial: todo lo enviado con filtro, búsqueda y permisos por rango", () => {
  const db = openDb(":memory:"); const c = cfg();
  R.submitReport(db, rep(101, "Nino_A", 500, "Hacker_1"), T0);
  R.submitReport(db, rep(102, "Nina_B", 501, "Otro_Malo", { category: "scam", reason: "me robó en el intercambio" }), T0);
  const helper = actor("h1", "helper", "Helper");
  assert.deepEqual(historyTypes(helper).map((t) => t.key), ["reports"]);
  assert.throws(() => history(db, helper, { type: "staff_applications" }), /forbidden/);
  const all = history(db, helper, { type: "reports" });
  assert.equal(all.total, 2);
  assert.equal(history(db, helper, { type: "reports", q: "intercambio" }).items[0].target.name, "Otro_Malo");
  assert.ok(historyTypes(actor("m3", "moderator", "Moderator")).length >= 8);
});

test("límite de formularios: los intentos fallidos no gastan cupo", () => {
  const l = new Limiter(2, 60_000);
  assert.equal(l.can("a", 0), true);
  l.take("a", 0); l.take("a", 1000);
  assert.equal(l.can("a", 2000), false);
  assert.equal(l.retryAfter("a", 2000), 58);
  assert.equal(l.can("a", 60_001), true);
});

test("Discord: un mensaje por caso que se edita, y aviso si sigue sin respuesta con el reportado conectado", async () => {
  const db = openDb(":memory:");
  const c = { ...cfg(), discord: { botToken: "tok", guildId: "9", announceChannel: "123456789012345678", staffRoles: { Helper: "111111111111111111", ModeratorJr: "222222222222222222", Moderator: "333333333333333333" }, roles: { admin: "444444444444444444" } } };
  const calls = [];
  let n = 0;
  const fetchImpl = async (url, init) => { calls.push({ url: String(url), method: init?.method, body: init?.body ? JSON.parse(init.body) : null }); n++; return new Response(JSON.stringify({ id: String(9000 + n) }), { status: 200, headers: { "content-type": "application/json" } }); };
  pull(db, c, [[500, "Hacker_1"]], T0);
  const a = R.submitReport(db, rep(101, "Nino_A", 500, "Hacker_1"), T0);
  await R.syncCaseMessage(db, c, a.caseId, fetchImpl, T0);
  const post = calls.find((x) => x.method === "POST");
  assert.match(post.body.content, /<@&111111111111111111>/);   // menciona también a los Helpers
  assert.match(post.body.embeds[0].title, /Caso #1 · @Hacker_1/);
  assert.ok(post.body.components[0].components.some((b) => /gameInstanceId=job-a/.test(b.url || "")));
  // Aviso: conectado y sin respuesta
  pull(db, c, [[500, "Hacker_1"]], T0 + MIN);
  const s1 = await R.sweepReportAlerts(db, c, fetchImpl, T0 + MIN);
  assert.equal(s1.pinged, 1);
  const s2 = await R.sweepReportAlerts(db, c, fetchImpl, T0 + 2 * MIN);
  assert.equal(s2.pinged, 0); // máx. uno cada 30 min
  // Veredicto → el mismo mensaje se edita (PATCH)
  R.caseAction(db, actor("m3", "moderator", "Moderator"), { id: a.caseId, action: "verdict", result: "valid", sanction: "ban", note: "Confirmado" }, T0 + 3 * MIN);
  await R.syncCaseMessage(db, c, a.caseId, fetchImpl, T0 + 3 * MIN);
  const edit = calls.filter((x) => x.method === "PATCH").pop();
  assert.match(edit.body.embeds[0].title, /Válido/);
  assert.ok(edit.body.embeds[0].fields.some((f) => /5 huevos/.test(f.value)));
});
