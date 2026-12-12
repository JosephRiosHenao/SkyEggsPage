// Reportes de jugadores con seguimiento (2026-12-11).
//
// Los jugadores reportan desde el juego (botón 🚩 arriba a la derecha, en inglés o español) o con ;Report.
// Todos los reportes contra el mismo jugador se acumulan en UN caso abierto (report_cases) con:
//   - prioridad: categoría más grave + cuántas personas reportan (pesadas por su credibilidad) + si está conectado
//   - credibilidad de cada reportante: baja con advertencias por reportes falsos, sube con reportes válidos
//   - horario de conexión del reportado (player_sessions, lo llena cada /api/game/pull) y su servidor actual
//   - trazabilidad completa (report_events): reportes, comentarios, opiniones de Helpers, seguimiento,
//     «me uní a su servidor», veredicto, premios, advertencias y avisos de Discord.
// Quién hace qué:
//   Helper: comenta, da su opinión (confirmar / descartar), sigue el caso y se une al servidor.
//   Moderator Jr / Moderator / Admin: además dan el veredicto final (válido / falso / sin pruebas) y reabren.
// Veredicto válido → cada persona que reportó recibe 5 huevos aleatorios en el buzón (kind "report", pack "reward").
// Reportes marcados como falsos → advertencia al reportante (baja su credibilidad) y aviso a su buzón.
// Discord: cada caso es UN mensaje en el canal del staff que se edita solo con cada cambio. Si el caso sigue
// sin respuesta y el reportado está conectado, sale un aviso con mención (máx. uno cada 30 min por caso).
import { randomBytes } from "node:crypto";
import { Fail, audit } from "./creators.js";
import { announce } from "./announce.js";
import { editMessage, deleteMessage, sendMessage, linkButton, row, safe } from "./bot.js";
import { botEnabled } from "./discord.js";
import { roleIdsFor } from "./announce.js";
import { getStaffSettings } from "./staffSettings.js";

const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const OFFSET_MS = -5 * HOUR; // hora de Colombia
export const ONLINE_MS = 3 * MIN;          // visto en un pull en los últimos 3 min = conectado
const SESSION_GAP = 5 * MIN;               // más de 5 min sin verlo = sesión nueva
const PING_EVERY = 30 * MIN;               // aviso «conectado y sin respuesta» como mucho cada 30 min por caso
const UNANSWERED = 2 * HOUR;               // sin acciones del staff en 2 h = «sin respuesta»
const newId = () => randomBytes(12).toString("hex");
const dayKey = (ms) => new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
const clean = (v, max) => (typeof v === "string" ? v.normalize("NFKC").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const cleanJob = (j) => (typeof j === "string" ? j.replace(/[^A-Za-z0-9-]/g, "").slice(0, 64) : "");
const cleanName = (v) => { const s = typeof v === "string" ? v.slice(0, 20) : ""; return /^[A-Za-z0-9_]{3,20}$/.test(s) ? s : ""; };

// Categorías (mismo orden y claves que ReportServiceConfig del juego). weight = prioridad base.
export const CATEGORIES = [
  { key: "exploit", es: "Hacks / exploits", en: "Hacking / exploits", emoji: "💀", weight: 100 },
  { key: "scam", es: "Estafa en intercambio", en: "Trade scam", emoji: "💰", weight: 80 },
  { key: "harassment", es: "Acoso o insultos", en: "Bullying / insults", emoji: "😡", weight: 60 },
  { key: "inappropriate", es: "Contenido inapropiado", en: "Inappropriate behavior", emoji: "🔞", weight: 60 },
  { key: "bug_abuse", es: "Abuso de bugs", en: "Bug abuse", emoji: "🐛", weight: 50 },
  { key: "spam", es: "Spam / molestar", en: "Spam / trolling", emoji: "📢", weight: 30 },
  { key: "other", es: "Otro", en: "Other", emoji: "❓", weight: 20 },
];
export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));
const catOf = (k) => CATEGORY[k] || CATEGORY.other;
export const SANCTIONS = ["none", "warn", "mute", "kick", "jail", "timeban", "serverban", "ban", "other"];
export const SANCTION_LABEL = { none: "Sin sanción", warn: "Advertencia", mute: "Silenciado", kick: "Expulsado del servidor", jail: "Cárcel", timeban: "Ban temporal", serverban: "Ban del servidor", ban: "Ban permanente", other: "Otra" };
const STATUS_LABEL = { open: "Abierto", valid: "Válido", invalid: "Falso", inconclusive: "Sin pruebas" };
const RANK_NAME = { Helper: "Helper", ModeratorJr: "Moderator Jr", Moderator: "Moderator" };

// ---------- Presencia ----------
// Llamado en cada /api/game/pull por cada jugador conectado. Barato: actualiza o abre una fila.
export function trackSession(db, userId, jobId, placeId, now = Date.now()) {
  const job = cleanJob(jobId) || "studio";
  const last = db.prepare("SELECT id, job_id, end_at FROM player_sessions WHERE user_id = ? ORDER BY end_at DESC LIMIT 1").get(userId);
  if (last && last.job_id === job && now - last.end_at <= SESSION_GAP) {
    db.prepare("UPDATE player_sessions SET end_at = ? WHERE id = ?").run(Math.max(now, last.end_at), last.id);
  } else {
    db.prepare("INSERT INTO player_sessions (user_id, job_id, place_id, start_at, end_at) VALUES (?, ?, ?, ?, ?)").run(userId, job, Number(placeId) || null, now, now);
  }
}
export function presenceOf(db, userId, now = Date.now()) {
  const s = db.prepare("SELECT job_id, place_id, start_at, end_at FROM player_sessions WHERE user_id = ? ORDER BY end_at DESC LIMIT 1").get(userId);
  const p = db.prepare("SELECT last_seen, played FROM players WHERE user_id = ?").get(userId);
  const lastSeen = Math.max(s?.end_at || 0, p?.played ? p.last_seen || 0 : 0) || null;
  const online = Boolean(s && now - s.end_at <= ONLINE_MS);
  return { online, lastSeen, jobId: online ? s.job_id : null, placeId: online ? s.place_id : null, since: online ? s.start_at : null };
}
export const joinUrl = (cfg, jobId, placeId) =>
  jobId && jobId !== "studio" ? `https://www.roblox.com/games/start?placeId=${Number(placeId) || cfg.roblox.placeId}&gameInstanceId=${encodeURIComponent(jobId)}` : null;

// Horario de conexión: sesiones recientes y mapa día de la semana × hora (minutos, hora de Colombia).
export function schedule(db, userId, days = 14, now = Date.now()) {
  const since = now - days * DAY;
  const sessions = db.prepare("SELECT job_id AS jobId, place_id AS placeId, start_at AS start, end_at AS end FROM player_sessions WHERE user_id = ? AND end_at >= ? ORDER BY start_at DESC LIMIT 400").all(userId, since);
  const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
  let total = 0;
  for (const s of sessions) {
    // Se reparte minuto a minuto por bloques de hora (máx. 24 h por sesión).
    let t = Math.max(s.start, since);
    const end = Math.min(s.end + MIN, t + DAY);
    total += end - t;
    while (t < end) {
      const local = new Date(t + OFFSET_MS);
      const nextHour = t + (HOUR - (local.getUTCMinutes() * MIN + local.getUTCSeconds() * 1000 + local.getUTCMilliseconds()));
      const slice = Math.min(end, nextHour) - t;
      grid[(local.getUTCDay() + 6) % 7][local.getUTCHours()] += slice / MIN;
      t += slice;
    }
  }
  const days7 = Array.from({ length: Math.min(days, 14) }, (_, i) => dayKey(now - i * DAY));
  const byDay = Object.fromEntries(days7.map((d) => [d, 0]));
  for (const s of sessions) { const d = dayKey(s.start); if (d in byDay) byDay[d] += Math.max(1, Math.round((s.end - s.start) / MIN)); }
  return {
    days, totalHours: Math.round(total / HOUR * 10) / 10,
    grid: grid.map((r) => r.map((m) => Math.round(m))),
    byDay: Object.entries(byDay).map(([day, minutes]) => ({ day, minutes })),
    sessions: sessions.slice(0, 60),
  };
}

// ---------- Credibilidad ----------
// 80 de base, +5 por cada reporte válido (hasta +20), −30 por cada advertencia vigente. 0–100.
export function credibility(db, userId) {
  const w = db.prepare("SELECT COUNT(*) AS n FROM report_warnings WHERE user_id = ? AND revoked_at IS NULL").get(userId).n;
  const v = db.prepare("SELECT SUM(verdict = 'valid') AS valid, SUM(verdict = 'invalid') AS invalid, COUNT(*) AS total FROM reports WHERE reporter_id = ?").get(userId);
  const valid = v.valid || 0, invalid = v.invalid || 0;
  const score = Math.max(0, Math.min(100, 80 + 5 * Math.min(valid, 4) - 30 * w));
  return { score, level: score >= 80 ? "high" : score >= 50 ? "medium" : "low", warnings: w, valid, invalid, total: v.total || 0 };
}

// ---------- Recibir un reporte (juego) ----------
export function submitReport(db, body, now = Date.now()) {
  const reporterId = Number(body?.reporterId), targetId = Number(body?.targetId);
  if (!Number.isSafeInteger(reporterId) || !Number.isSafeInteger(targetId) || reporterId <= 0 || targetId <= 0) return { ok: false, error: "bad_request" };
  if (reporterId === targetId) return { ok: false, error: "self" };
  const category = CATEGORY[body?.category] ? body.category : "other";
  const reason = clean(body?.reason, 500);
  if (reason.length < 3) return { ok: false, error: "bad_reason" };
  // Anti-spam: 8 reportes por hora por persona y 1 por jugador cada 10 min (el segundo se suma como detalle).
  const recent = db.prepare("SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ? AND created_at > ?").get(reporterId, now - HOUR).n;
  if (recent >= 8) return { ok: false, error: "slow_down" };
  const dup = db.prepare("SELECT id, case_id FROM reports WHERE reporter_id = ? AND target_id = ? AND created_at > ? ORDER BY id DESC LIMIT 1").get(reporterId, targetId, now - 10 * MIN);
  const known = db.prepare("SELECT name FROM players WHERE user_id = ?").get(targetId);
  const targetName = cleanName(body?.targetName) || known?.name || String(targetId);
  const reporterName = cleanName(body?.reporterName) || String(reporterId);
  const pres = presenceOf(db, targetId, now);
  const cred = credibility(db, reporterId);
  const lang = body?.lang === "es" ? "es" : body?.lang === "en" ? "en" : null;
  const source = body?.source === "button" ? "button" : "command";
  let c = db.prepare("SELECT * FROM report_cases WHERE target_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(targetId);
  let created = false;
  if (dup && c && dup.case_id === c.id) {
    // Misma persona otra vez antes de 10 min: no se duplica el reporte, se anota en la historia.
    addEvent(db, c.id, { id: `roblox:${reporterId}`, name: `@${reporterName}`, role: "player" }, "report_extra", reason, { category }, now);
    db.prepare("UPDATE report_cases SET updated_at = ? WHERE id = ?").run(now, c.id);
    return { ok: true, id: dup.id, caseId: c.id, created: false, merged: true };
  }
  if (!c) {
    const ins = db.prepare("INSERT INTO report_cases (target_id, target_name, category, created_at, updated_at, last_report_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(targetId, targetName, category, now, now, now);
    c = { id: Number(ins.lastInsertRowid), category };
    created = true;
  } else {
    const worse = catOf(category).weight > catOf(c.category).weight ? category : c.category;
    db.prepare("UPDATE report_cases SET category = ?, updated_at = ?, last_report_at = ?, target_name = ? WHERE id = ?").run(worse, now, now, targetName, c.id);
  }
  const info = db.prepare(`INSERT INTO reports (reporter_id, reporter_name, target_id, target_name, reason, online, job_id, created_at, case_id, category, lang, source, place_id, target_job, credibility)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(reporterId, reporterName, targetId, targetName, reason, pres.online || body?.online ? 1 : 0, cleanJob(body?.jobId) || null, now, c.id, category, lang, source,
      Number(body?.placeId) || null, pres.jobId, cred.score);
  const id = Number(info.lastInsertRowid);
  addEvent(db, c.id, { id: `roblox:${reporterId}`, name: `@${reporterName}`, role: "player" }, "report", reason,
    { reportId: id, category, credibility: cred.score, online: pres.online, sameServer: Boolean(pres.jobId && pres.jobId === cleanJob(body?.jobId)) }, now);
  return { ok: true, id, caseId: c.id, created };
}

export function addEvent(db, caseId, actor, kind, text = null, data = null, now = Date.now(), stance = null) {
  db.prepare("INSERT INTO report_events (case_id, ts, actor_id, actor_name, actor_role, kind, stance, text, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(caseId, now, actor ? String(actor.id) : null, actor?.name || null, actor?.role || null, kind, stance, text, data ? JSON.stringify(data) : null);
}

// ---------- Lectura ----------
function stancesOf(db, caseId) {
  // Última opinión de cada persona del staff.
  const rows = db.prepare("SELECT actor_id, actor_name, stance FROM report_events WHERE case_id = ? AND stance IS NOT NULL ORDER BY ts").all(caseId);
  const last = new Map();
  for (const r of rows) last.set(r.actor_id, r);
  const list = [...last.values()];
  return { confirm: list.filter((r) => r.stance === "confirm").map((r) => r.actor_name), dismiss: list.filter((r) => r.stance === "dismiss").map((r) => r.actor_name) };
}

export function caseSummary(db, c, now = Date.now()) {
  const reps = db.prepare("SELECT reporter_id, reporter_name, category, credibility, created_at FROM reports WHERE case_id = ?").all(c.id);
  const reporters = new Map();
  for (const r of reps) reporters.set(r.reporter_id, r);
  const credSum = [...reporters.keys()].reduce((s, uid) => s + credibility(db, uid).score / 100, 0);
  const pres = presenceOf(db, c.target_id, now);
  const st = stancesOf(db, c.id);
  const hoursOpen = (now - c.created_at) / HOUR;
  const open = c.status === "open";
  const score = Math.round(catOf(c.category).weight + 15 * Math.min(credSum, 5) + (open && pres.online ? 25 : 0) + (open ? Math.min(20, hoursOpen * 2) : 0));
  const level = score >= 140 ? "critical" : score >= 105 ? "high" : score >= 70 ? "medium" : "low";
  const unanswered = open && !c.claimed_id && (!c.last_staff_at || now - c.last_staff_at > UNANSWERED);
  const prior = db.prepare("SELECT COUNT(*) AS n, SUM(status = 'valid') AS valid FROM report_cases WHERE target_id = ? AND id != ?").get(c.target_id, c.id);
  return {
    id: c.id, status: c.status, statusLabel: STATUS_LABEL[c.status],
    target: { id: c.target_id, name: c.target_name },
    category: c.category, categoryLabel: catOf(c.category).es, emoji: catOf(c.category).emoji,
    reports: reps.length, reporters: reporters.size, credibilityAvg: reporters.size ? Math.round(credSum / reporters.size * 100) : null,
    priority: { score, level }, presence: pres, stances: { confirm: st.confirm.length, dismiss: st.dismiss.length, confirmBy: st.confirm, dismissBy: st.dismiss },
    claimed: c.claimed_id ? { id: c.claimed_id, name: c.claimed_name, at: c.claimed_at } : null,
    createdAt: c.created_at, updatedAt: c.updated_at, lastReportAt: c.last_report_at, lastStaffAt: c.last_staff_at, unanswered,
    verdict: c.verdict_at ? { by: c.verdict_by, at: c.verdict_at, note: c.verdict_note, sanction: c.sanction, sanctionLabel: SANCTION_LABEL[c.sanction] || c.sanction } : null,
    prior: { cases: prior.n || 0, valid: prior.valid || 0 },
    lastReason: db.prepare("SELECT reason FROM reports WHERE case_id = ? ORDER BY id DESC LIMIT 1").get(c.id)?.reason || "",
  };
}

const LEVEL_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
export function listCases(db, { status = "open", q = "", limit = 100, offset = 0 } = {}, now = Date.now()) {
  const where = [], args = [];
  if (status === "open") where.push("status = 'open'");
  else if (status === "closed") where.push("status != 'open'");
  else if (["valid", "invalid", "inconclusive"].includes(status)) { where.push("status = ?"); args.push(status); }
  const term = clean(q, 40).toLowerCase().replace(/^@/, "");
  if (term) {
    if (/^\d+$/.test(term)) { where.push("(target_id = ? OR id = ? OR EXISTS (SELECT 1 FROM reports r WHERE r.case_id = report_cases.id AND r.reporter_id = ?))"); args.push(Number(term), Number(term), Number(term)); }
    else { where.push("(LOWER(target_name) LIKE ? OR EXISTS (SELECT 1 FROM reports r WHERE r.case_id = report_cases.id AND LOWER(r.reporter_name) LIKE ?))"); args.push(`%${term}%`, `%${term}%`); }
  }
  const sql = `SELECT * FROM report_cases ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY updated_at DESC LIMIT ? OFFSET ?`;
  const rows = db.prepare(sql).all(...args, Math.min(200, Math.max(1, limit)), Math.max(0, offset));
  const total = db.prepare(`SELECT COUNT(*) AS n FROM report_cases ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`).get(...args).n;
  const cases = rows.map((c) => caseSummary(db, c, now));
  // Abiertos: primero los más urgentes (prioridad, luego conectados, luego los más viejos).
  if (status === "open") cases.sort((a, b) => LEVEL_ORDER[a.priority.level] - LEVEL_ORDER[b.priority.level] || b.priority.score - a.priority.score || a.createdAt - b.createdAt);
  const stats = db.prepare("SELECT SUM(status = 'open') AS open, SUM(status = 'valid') AS valid, SUM(status = 'invalid') AS invalid, SUM(status = 'inconclusive') AS inconclusive FROM report_cases").get();
  const openList = status === "open" ? cases : db.prepare("SELECT * FROM report_cases WHERE status = 'open'").all().map((c) => caseSummary(db, c, now));
  return {
    cases, total,
    stats: { open: stats.open || 0, valid: stats.valid || 0, invalid: stats.invalid || 0, inconclusive: stats.inconclusive || 0,
      online: openList.filter((c) => c.presence.online).length, critical: openList.filter((c) => c.priority.level === "critical").length,
      unanswered: openList.filter((c) => c.unanswered).length },
    categories: CATEGORIES, sanctions: SANCTIONS.map((k) => ({ key: k, label: SANCTION_LABEL[k] })),
  };
}

export function caseDetail(db, cfg, id, now = Date.now()) {
  const c = db.prepare("SELECT * FROM report_cases WHERE id = ?").get(Number(id));
  if (!c) throw new Fail("not_found", 404);
  const sum = caseSummary(db, c, now);
  const reports = db.prepare("SELECT * FROM reports WHERE case_id = ? ORDER BY id").all(c.id).map((r) => {
    const cred = credibility(db, r.reporter_id);
    return { id: r.id, reporter: { id: r.reporter_id, name: r.reporter_name }, category: r.category, categoryLabel: catOf(r.category).es, reason: r.reason, createdAt: r.created_at,
      online: !!r.online, sameServer: Boolean(r.job_id && r.target_job && r.job_id === r.target_job), lang: r.lang, source: r.source,
      credibilityThen: r.credibility, credibility: cred, verdict: r.verdict, rewarded: Boolean(r.reward_id) };
  });
  const events = db.prepare("SELECT * FROM report_events WHERE case_id = ? ORDER BY ts, id").all(c.id)
    .map((e) => ({ id: e.id, ts: e.ts, actor: e.actor_name, role: e.actor_role, kind: e.kind, stance: e.stance, text: e.text, data: e.data ? JSON.parse(e.data) : null }));
  const others = db.prepare("SELECT * FROM report_cases WHERE target_id = ? AND id != ? ORDER BY id DESC LIMIT 20").all(c.target_id, c.id).map((x) => caseSummary(db, x, now));
  const p = db.prepare("SELECT name, display_name, level, first_seen, last_seen, played FROM players WHERE user_id = ?").get(c.target_id);
  return {
    case: sum, reports, events, others,
    target: { id: c.target_id, name: c.target_name, displayName: p?.display_name || null, level: p?.level ?? null, firstSeen: p?.first_seen || null,
      played: Boolean(p?.played), joinUrl: joinUrl(cfg, sum.presence.jobId, sum.presence.placeId),
      warnings: warningsOf(db, c.target_id), asReporter: credibility(db, c.target_id) },
    schedule: schedule(db, c.target_id, 14, now),
    categories: CATEGORIES, sanctions: SANCTIONS.map((k) => ({ key: k, label: SANCTION_LABEL[k] })),
  };
}

export function warningsOf(db, userId) {
  return db.prepare("SELECT id, case_id AS caseId, report_id AS reportId, reason, by_name AS byName, created_at AS createdAt, revoked_at AS revokedAt, revoked_by AS revokedBy FROM report_warnings WHERE user_id = ? ORDER BY id DESC LIMIT 50").all(userId);
}

// Ficha de un jugador: como reportado, como reportante, advertencias y horario.
export function playerFile(db, cfg, q, now = Date.now()) {
  const term = clean(String(q ?? ""), 40).replace(/^@/, "");
  if (!term) throw new Fail("not_found", 404);
  const p = /^\d+$/.test(term)
    ? db.prepare("SELECT * FROM players WHERE user_id = ?").get(Number(term))
    : db.prepare("SELECT * FROM players WHERE name_lc = ? OR display_lc = ? ORDER BY last_seen DESC LIMIT 1").get(term.toLowerCase(), term.toLowerCase());
  const uid = p?.user_id || (/^\d+$/.test(term) ? Number(term) : db.prepare("SELECT target_id AS id FROM report_cases WHERE LOWER(target_name) = ? UNION SELECT reporter_id FROM reports WHERE LOWER(reporter_name) = ? LIMIT 1").get(term.toLowerCase(), term.toLowerCase())?.id);
  if (!uid) throw new Fail("not_found", 404);
  const pres = presenceOf(db, uid, now);
  return {
    player: { id: uid, name: p?.name || term, displayName: p?.display_name || null, level: p?.level ?? null, firstSeen: p?.first_seen || null, played: Boolean(p?.played) },
    presence: { ...pres, joinUrl: joinUrl(cfg, pres.jobId, pres.placeId) },
    credibility: credibility(db, uid), warnings: warningsOf(db, uid),
    cases: db.prepare("SELECT * FROM report_cases WHERE target_id = ? ORDER BY id DESC LIMIT 30").all(uid).map((c) => caseSummary(db, c, now)),
    reportsMade: db.prepare("SELECT r.id, r.case_id AS caseId, r.target_name AS targetName, r.target_id AS targetId, r.category, r.reason, r.created_at AS createdAt, r.verdict FROM reports r WHERE reporter_id = ? ORDER BY id DESC LIMIT 50").all(uid),
    schedule: schedule(db, uid, 14, now),
  };
}

// ---------- Acciones del staff ----------
// actor: { id, name, role, staffRank, robloxId }. Rango: Helper 1, Moderator Jr 2, Moderator 3, Admin 9.
const rankIdx = (a) => (a.role === "admin" ? 9 : { Helper: 1, ModeratorJr: 2, Moderator: 3 }[a.staffRank] || (a.role === "moderator" ? 3 : a.role === "modjr" ? 2 : a.role === "helper" ? 1 : 0));

function queueReportMail(db, userId, pack, caseId, now) {
  const id = newId();
  db.prepare("INSERT INTO rewards (id, user_id, tier, source, day, created_at, kind, pack, period) VALUES (?, ?, 'report', 'admin', ?, ?, 'report', ?, ?)")
    .run(id, userId, dayKey(now), now, pack, String(caseId));
  return id;
}

export function caseAction(db, actor, body, now = Date.now()) {
  const lvl = rankIdx(actor);
  if (lvl < 1) throw new Fail("forbidden", 403);
  const c = db.prepare("SELECT * FROM report_cases WHERE id = ?").get(Number(body?.id));
  if (!c) throw new Fail("not_found", 404);
  const action = String(body?.action || "");
  const isParty = actor.robloxId && (Number(actor.robloxId) === c.target_id || db.prepare("SELECT 1 FROM reports WHERE case_id = ? AND reporter_id = ?").get(c.id, Number(actor.robloxId)));
  const touch = () => db.prepare("UPDATE report_cases SET updated_at = ?, last_staff_at = ? WHERE id = ?").run(now, now, c.id);
  const out = { ok: true, action, rewards: 0, warnings: 0 };

  if (action === "comment") {
    const text = clean(body?.text, 1000);
    const stance = body?.stance === "confirm" || body?.stance === "dismiss" ? body.stance : null;
    if (!text && !stance) throw new Fail("note_required");
    if (stance && c.status !== "open") throw new Fail("bad_action");
    if (stance && isParty) throw new Fail("own_item", 403);
    addEvent(db, c.id, actor, "comment", text || null, null, now, stance);
    touch();
    audit(db, actor, stance ? `case.${stance}` : "case.comment", `${c.target_name} (${c.target_id})`, { caso: c.id, texto: text || null });
    return out;
  }
  if (action === "claim" || action === "release") {
    if (c.status !== "open") throw new Fail("bad_action");
    if (action === "claim") {
      if (c.claimed_id && c.claimed_id !== String(actor.id) && lvl < 2) throw new Fail("already_claimed");
      db.prepare("UPDATE report_cases SET claimed_id = ?, claimed_name = ?, claimed_at = ? WHERE id = ?").run(String(actor.id), actor.name, now, c.id);
    } else {
      if (c.claimed_id && c.claimed_id !== String(actor.id) && lvl < 2) throw new Fail("forbidden", 403);
      db.prepare("UPDATE report_cases SET claimed_id = NULL, claimed_name = NULL, claimed_at = NULL WHERE id = ?").run(c.id);
    }
    addEvent(db, c.id, actor, action, clean(body?.text, 300) || null, null, now);
    touch();
    return out;
  }
  if (action === "follow") {
    // «Me uní a su servidor»: queda en la historia con el servidor y si estaba conectado.
    const pres = presenceOf(db, c.target_id, now);
    addEvent(db, c.id, actor, "follow", null, { jobId: pres.jobId, online: pres.online }, now);
    touch();
    return { ...out, presence: pres };
  }
  if (action === "verdict") {
    if (lvl < 2) throw new Fail("forbidden", 403);  // solo Moderator Jr, Moderator o Admin
    if (c.status !== "open") throw new Fail("already_reviewed");
    if (isParty) throw new Fail("own_item", 403);
    const result = body?.result;
    if (!["valid", "invalid", "inconclusive"].includes(result)) throw new Fail("bad_action");
    const note = clean(body?.note, 1000);
    if (note.length < 3) throw new Fail("note_required");
    const sanction = result === "valid" ? (SANCTIONS.includes(body?.sanction) ? body.sanction : "none") : null;
    const sanctionText = sanction === "other" ? clean(body?.sanctionText, 120) : null;
    db.prepare("UPDATE report_cases SET status = ?, verdict_by = ?, verdict_id = ?, verdict_at = ?, verdict_note = ?, sanction = ?, claimed_id = NULL, claimed_name = NULL, updated_at = ?, last_staff_at = ? WHERE id = ?")
      .run(result, actor.name, String(actor.id), now, note, sanctionText ? `other:${sanctionText}` : sanction, now, now, c.id);
    const reps = db.prepare("SELECT * FROM reports WHERE case_id = ?").all(c.id);
    const legacyStatus = result === "valid" ? "resolved" : "dismissed";
    // Reportes que el moderador marcó como falsos (solo si el caso no es válido).
    const falseIds = new Set(result === "valid" ? [] : (Array.isArray(body?.falseReports) ? body.falseReports.map(Number) : []));
    const rewarded = new Set();
    const warned = new Set();
    for (const r of reps) {
      let verdict = result === "valid" ? "valid" : falseIds.has(r.id) ? "invalid" : "inconclusive";
      let rewardId = null;
      if (verdict === "valid" && !rewarded.has(r.reporter_id)) {
        rewarded.add(r.reporter_id);
        rewardId = queueReportMail(db, r.reporter_id, "reward", c.id, now);
        addEvent(db, c.id, actor, "reward", `5 huevos aleatorios al buzón de @${r.reporter_name}`, { userId: r.reporter_id, rewardId }, now);
      }
      if (verdict === "invalid" && !warned.has(r.reporter_id)) {
        warned.add(r.reporter_id);
        db.prepare("INSERT INTO report_warnings (user_id, user_name, case_id, report_id, reason, by_id, by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .run(r.reporter_id, r.reporter_name, c.id, r.id, `Reporte falso o sin motivo contra @${c.target_name}`, String(actor.id), actor.name, now);
        queueReportMail(db, r.reporter_id, "warning", c.id, now);
        addEvent(db, c.id, actor, "warning", `Advertencia a @${r.reporter_name} por reporte falso`, { userId: r.reporter_id }, now);
      }
      db.prepare("UPDATE reports SET verdict = ?, reward_id = COALESCE(?, reward_id), status = ?, resolved_by = ?, resolved_id = ?, resolved_at = ?, note = ? WHERE id = ?")
        .run(verdict, rewardId, legacyStatus, actor.name, String(actor.id), now, note, r.id);
    }
    out.rewards = rewarded.size;
    out.warnings = warned.size;
    addEvent(db, c.id, actor, "verdict", note, { result, sanction: sanctionText ? `other:${sanctionText}` : sanction, rewards: out.rewards, warnings: out.warnings }, now);
    audit(db, actor, `case.${result}`, `${c.target_name} (${c.target_id})`, { caso: c.id, sanción: sanction, premios: out.rewards, advertencias: out.warnings, nota: note });
    return out;
  }
  if (action === "reopen") {
    if (lvl < 2) throw new Fail("forbidden", 403);
    if (c.status === "open") throw new Fail("bad_action");
    if (db.prepare("SELECT 1 FROM report_cases WHERE target_id = ? AND status = 'open' AND id != ?").get(c.target_id, c.id)) throw new Fail("already_pending");
    const note = clean(body?.text, 500);
    if (note.length < 3) throw new Fail("note_required");
    // Los premios ya enviados no se quitan; las advertencias de este caso se anulan.
    db.prepare("UPDATE report_warnings SET revoked_at = ?, revoked_by = ? WHERE case_id = ? AND revoked_at IS NULL").run(now, actor.name, c.id);
    db.prepare("UPDATE report_cases SET status = 'open', verdict_by = NULL, verdict_id = NULL, verdict_at = NULL, verdict_note = NULL, sanction = NULL, updated_at = ?, last_staff_at = ? WHERE id = ?").run(now, now, c.id);
    db.prepare("UPDATE reports SET status = 'open', verdict = NULL WHERE case_id = ? AND reward_id IS NULL").run(c.id);
    addEvent(db, c.id, actor, "reopen", note, null, now);
    audit(db, actor, "case.reopen", `${c.target_name} (${c.target_id})`, { caso: c.id, nota: note });
    return out;
  }
  throw new Fail("bad_action");
}

// Advertencia manual a un jugador (p. ej. abusa del botón de reportes) o anularla.
export function warnPlayer(db, actor, body, now = Date.now()) {
  if (rankIdx(actor) < 2) throw new Fail("forbidden", 403);
  if (body?.revoke) {
    const w = db.prepare("SELECT * FROM report_warnings WHERE id = ?").get(Number(body.revoke));
    if (!w || w.revoked_at) throw new Fail("not_found", 404);
    db.prepare("UPDATE report_warnings SET revoked_at = ?, revoked_by = ? WHERE id = ?").run(now, actor.name, w.id);
    if (w.case_id) addEvent(db, w.case_id, actor, "warning_revoked", `Advertencia anulada a @${w.user_name}`, { userId: w.user_id }, now);
    audit(db, actor, "warning.revoke", `${w.user_name} (${w.user_id})`, { id: w.id });
    return { ok: true };
  }
  const userId = Number(body?.userId);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new Fail("not_found", 404);
  const reason = clean(body?.reason, 300);
  if (reason.length < 5) throw new Fail("reason_short");
  const name = db.prepare("SELECT name FROM players WHERE user_id = ?").get(userId)?.name || db.prepare("SELECT reporter_name AS name FROM reports WHERE reporter_id = ? LIMIT 1").get(userId)?.name || String(userId);
  db.prepare("INSERT INTO report_warnings (user_id, user_name, reason, by_id, by_name, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(userId, name, reason, String(actor.id), actor.name, now);
  audit(db, actor, "warning.add", `${name} (${userId})`, { motivo: reason });
  return { ok: true };
}

// Pendientes para Inicio y la barra lateral.
export function reportCounts(db, now = Date.now()) {
  const open = db.prepare("SELECT * FROM report_cases WHERE status = 'open'").all().map((c) => caseSummary(db, c, now));
  return { open: open.length, online: open.filter((c) => c.presence.online).length, unanswered: open.filter((c) => c.unanswered).length,
    critical: open.filter((c) => c.priority.level === "critical").length, oldest: open.reduce((m, c) => Math.min(m, c.createdAt), Infinity) };
}

// ---------- Discord: un mensaje por caso que se edita solo ----------
const ts = (ms, s = "R") => `<t:${Math.floor(ms / 1000)}:${s}>`;
const LEVEL = { critical: ["🔴", "Crítica", 0xdc2626], high: ["🟠", "Alta", 0xf97316], medium: ["🟡", "Media", 0xeab308], low: ["🟢", "Baja", 0x22c55e] };
const CLOSED_COLOR = { valid: 0x16a34a, invalid: 0x6b7280, inconclusive: 0x64748b };
const EVENT_LINE = {
  report: (e) => `🚩 **${e.actor}** reportó${e.data?.category ? ` (${catOf(e.data.category).es})` : ""}`,
  report_extra: (e) => `➕ **${e.actor}** añadió detalles`,
  comment: (e) => `${e.stance === "confirm" ? "✅" : e.stance === "dismiss" ? "❎" : "💬"} **${e.actor}** ${e.stance === "confirm" ? "cree que es válido" : e.stance === "dismiss" ? "cree que es falso" : "comentó"}`,
  claim: (e) => `👀 **${e.actor}** sigue el caso`,
  release: (e) => `↩️ **${e.actor}** dejó el caso`,
  follow: (e) => `🎮 **${e.actor}** se unió a su servidor`,
  verdict: (e) => `⚖️ **${e.actor}** cerró el caso`,
  reopen: (e) => `🔓 **${e.actor}** reabrió el caso`,
  reward: () => null, warning: () => null, warning_revoked: () => null,
  online: () => `🟢 Aviso: conectado y sin respuesta`,
};

export function renderCase(db, cfg, id, now = Date.now()) {
  const d = caseDetail(db, cfg, id, now);
  const c = d.case;
  const [lvEmoji, lvName, lvColor] = LEVEL[c.priority.level];
  const open = c.status === "open";
  const panel = `${cfg.siteUrl}/creadores/panel/#staff-reportes?caso=${c.id}`;
  const pres = c.presence;
  const fields = [
    { name: "Categoría", value: `${c.emoji} ${c.categoryLabel}`, inline: true },
    { name: "Prioridad", value: open ? `${lvEmoji} ${lvName} (${c.priority.score})` : "—", inline: true },
    { name: "Reportes", value: `${c.reports} de ${c.reporters} ${c.reporters === 1 ? "persona" : "personas"}${c.credibilityAvg != null ? ` · credibilidad ${c.credibilityAvg} %` : ""}`, inline: true },
    { name: "Estado del jugador", value: pres.online ? `🟢 Conectado ahora (desde ${ts(pres.since)})` : pres.lastSeen ? `⚫ Desconectado · visto ${ts(pres.lastSeen)}` : "⚫ Nunca lo vimos en el juego", inline: true },
    { name: "Seguimiento", value: c.claimed ? `👀 ${safe(c.claimed.name, 80)}` : open ? "Nadie todavía" : "—", inline: true },
    { name: "Opinión de Helpers", value: `✅ ${c.stances.confirm} válido · ❎ ${c.stances.dismiss} falso`, inline: true },
  ];
  if (c.prior.cases) fields.push({ name: "Historial", value: `${c.prior.cases} caso(s) antes · ${c.prior.valid} válido(s)`, inline: true });
  const reasons = d.reports.slice(-3).reverse().map((r) => `> **@${safe(r.reporter.name, 20)}** (${r.credibility.score} %): ${safe(r.reason, 180).replace(/\n/g, " ")}`).join("\n");
  if (reasons) fields.push({ name: "Últimos motivos", value: reasons.slice(0, 1000) });
  const lines = d.events.map((e) => { const f = EVENT_LINE[e.kind]; const t = f ? f(e) : null; return t ? `${ts(e.ts)} ${t}` : null; }).filter(Boolean);
  if (lines.length) fields.push({ name: "Trazabilidad", value: lines.slice(-6).join("\n").slice(0, 1000) });
  if (!open && c.verdict) {
    const san = c.verdict.sanction?.startsWith("other:") ? c.verdict.sanction.slice(6) : c.verdict.sanctionLabel;
    const rewards = d.reports.filter((r) => r.rewarded).length;
    fields.push({ name: `⚖️ Veredicto: ${c.statusLabel}`, value: `Por **${safe(c.verdict.by, 80)}** ${ts(c.verdict.at)}${san && c.status === "valid" ? ` · Sanción: ${safe(san, 80)}` : ""}\n> ${safe(c.verdict.note, 500)}${c.status === "valid" ? `\n🥚 5 huevos enviados a ${new Set(d.reports.filter((r) => r.rewarded).map((r) => r.reporter.id)).size || rewards} reportante(s)` : ""}`.slice(0, 1000) });
  }
  const embed = {
    title: `${open ? "🚨" : c.status === "valid" ? "✅" : "🗃️"} Caso #${c.id} · @${safe(c.target.name, 20)}${open ? "" : ` · ${c.statusLabel}`}`.slice(0, 250),
    url: panel,
    color: open ? lvColor : CLOSED_COLOR[c.status],
    description: open ? (c.unanswered ? "⏳ **Sin respuesta del staff.** Un Helper puede seguirlo y comentar; Moderator Jr o Moderator dan el veredicto." : "Caso en seguimiento.") : undefined,
    fields: fields.slice(0, 25).map((f) => ({ name: f.name.slice(0, 250), value: String(f.value || "—").slice(0, 1024), inline: !!f.inline })),
    footer: { text: `Sky Eggs · Reportes · ${open ? "Abierto" : c.statusLabel} · actualizado` },
    timestamp: new Date(c.updatedAt).toISOString(),
  };
  if (!embed.description) delete embed.description;
  const links = [linkButton("Abrir caso", panel, "🧭")];
  if (open && d.target.joinUrl) links.push(linkButton("Unirme a su servidor", d.target.joinUrl, "🎮"));
  links.push(linkButton("Perfil de Roblox", `https://www.roblox.com/users/${c.target.id}/profile`, "👤"));
  return { embeds: [embed], components: [row(...links)], summary: d };
}

// Publica (la primera vez) o edita el mensaje del caso. Nunca lanza.
export async function syncCaseMessage(db, cfg, id, fetchImpl = fetch, now = Date.now()) {
  try {
    const c = db.prepare("SELECT * FROM report_cases WHERE id = ?").get(Number(id));
    if (!c || !botEnabled(cfg)) return { sent: false, reason: "no_bot" };
    const view = renderCase(db, cfg, id, now);
    const sum = view.summary.case;
    const content = `${sum.status === "open" ? "🚨" : "⚖️"} **Caso #${c.id}** · @${c.target_name} · ${sum.emoji} ${sum.categoryLabel}${sum.status === "open" ? "" : ` · ${sum.statusLabel}`}`;
    if (c.message_id && c.channel_id) {
      const r = await editMessage(cfg, c.channel_id, c.message_id, { content, embeds: view.embeds, components: view.components, allowed_mentions: { parse: [] } }, { fetchImpl });
      if (r.ok || r.status !== 404) return { sent: r.ok, edited: true };
      // Alguien borró el mensaje: se publica de nuevo.
    }
    if (c.status !== "open" && !c.message_id) return { sent: false, reason: "closed" };
    const r = await announce(db, cfg, "game_report", { text: `🚨 **Nuevo caso #${c.id}**: @${c.target_name} reportado por ${sum.categoryLabel.toLowerCase()}. Un Helper puede seguirlo; Moderator Jr o Moderator dan el veredicto.`, embeds: view.embeds, components: view.components }, fetchImpl, now);
    if (r.sent && r.messageId) {
      db.prepare("UPDATE report_cases SET channel_id = ?, message_id = ? WHERE id = ?").run(String(cfg.discord.announceChannel), String(r.messageId), c.id);
      addEvent(db, c.id, { id: "system", name: "Bot de Discord", role: "system" }, "discord", "Publicado en el canal del staff", null, now);
    }
    return r;
  } catch (e) {
    return { sent: false, reason: e.message };
  }
}

// Cada minuto: refresca los mensajes de casos abiertos cuyo estado de conexión cambió y avisa
// (con mención) de los casos sin respuesta cuyo reportado está conectado. Nunca lanza.
const lastOnline = new Map();
export async function sweepReportAlerts(db, cfg, fetchImpl = fetch, now = Date.now()) {
  const out = { refreshed: 0, pinged: 0 };
  if (!botEnabled(cfg)) return out;
  const settings = getStaffSettings(db, cfg);
  const ev = settings.announce?.events?.report_online;
  for (const c of db.prepare("SELECT * FROM report_cases WHERE status = 'open' ORDER BY id LIMIT 100").all()) {
    try {
      const pres = presenceOf(db, c.target_id, now);
      const key = `${pres.online}:${pres.jobId || ""}`;
      if (lastOnline.get(c.id) !== key) {
        const first = !lastOnline.has(c.id);
        lastOnline.set(c.id, key);
        if (!first || !c.message_id) { await syncCaseMessage(db, cfg, c.id, fetchImpl, now); out.refreshed++; }
      }
      const unanswered = !c.claimed_id && (!c.last_staff_at || now - c.last_staff_at > UNANSWERED);
      const due = !c.last_ping_at || now - c.last_ping_at >= PING_EVERY;
      // Si alguien lo sigue, se le avisa solo a esa persona (cuando el reportado se conecta).
      const claimedPing = c.claimed_id && /^\d{5,25}$/.test(c.claimed_id) && pres.online && due && (!c.last_ping_at || c.last_ping_at < (pres.since || 0));
      if (!pres.online || !due || !(unanswered || claimedPing) || !c.message_id) continue;
      if (ev && ev.on === false) continue;
      const roles = claimedPing ? [] : roleIdsFor(cfg, ev?.mention?.length ? ev.mention.filter((m) => m !== "auto") : ["Helper", "ModeratorJr", "Moderator"]);
      const users = claimedPing ? [c.claimed_id] : [];
      const url = joinUrl(cfg, pres.jobId, pres.placeId);
      const text = `${roles.map((r) => `<@&${r}>`).join(" ")}${users.map((u) => ` <@${u}>`).join("")} 🟢 **@${c.target_name}** está conectado ahora y el **caso #${c.id}** ${claimedPing ? "que sigues está abierto" : "sigue sin respuesta"}. ¡Únete y verifica!`.trim();
      const r = await sendMessage(cfg, c.channel_id, {
        content: text.slice(0, 1900),
        allowed_mentions: { parse: [], roles, users },
        message_reference: { message_id: c.message_id, fail_if_not_exists: false },
        components: [row(linkButton("Abrir caso", `${cfg.siteUrl}/creadores/panel/#staff-reportes?caso=${c.id}`, "🧭"), url ? linkButton("Unirme a su servidor", url, "🎮") : null)],
      }, { fetchImpl });
      if (r.ok) {
        if (c.ping_message_id) await deleteMessage(cfg, c.channel_id, c.ping_message_id, { fetchImpl }).catch(() => {});
        db.prepare("UPDATE report_cases SET ping_message_id = ?, last_ping_at = ? WHERE id = ?").run(String(r.body?.id || ""), now, c.id);
        addEvent(db, c.id, { id: "system", name: "Bot de Discord", role: "system" }, "online", claimedPing ? `Aviso a ${c.claimed_name}` : "Aviso al staff: conectado y sin respuesta", { jobId: pres.jobId }, now);
        out.pinged++;
      }
    } catch { /* sigue con el siguiente caso */ }
  }
  return out;
}

// Limpieza: sesiones de más de 60 días (se guardan las de jugadores con casos).
export function purgeSessions(db, now = Date.now()) {
  db.prepare("DELETE FROM player_sessions WHERE end_at < ? AND user_id NOT IN (SELECT target_id FROM report_cases)").run(now - 60 * DAY);
}

// Casos viejos (antes de 2026-12-11) que no tenían caso: se agrupan una sola vez.
export function migrateLegacyReports(db) {
  const rows = db.prepare("SELECT * FROM reports WHERE case_id IS NULL ORDER BY id").all();
  for (const r of rows) {
    let c = db.prepare("SELECT id FROM report_cases WHERE target_id = ? AND status = ? ORDER BY id DESC LIMIT 1").get(r.target_id, r.status === "open" ? "open" : "__none");
    if (!c) {
      const status = r.status === "open" ? "open" : r.status === "resolved" ? "valid" : "inconclusive";
      const ins = db.prepare("INSERT INTO report_cases (target_id, target_name, status, category, created_at, updated_at, last_report_at, verdict_by, verdict_at, verdict_note) VALUES (?, ?, ?, 'other', ?, ?, ?, ?, ?, ?)")
        .run(r.target_id, r.target_name, status, r.created_at, r.resolved_at || r.created_at, r.created_at, r.resolved_by || null, r.resolved_at || null, r.note || null);
      c = { id: Number(ins.lastInsertRowid) };
    }
    db.prepare("UPDATE reports SET case_id = ? WHERE id = ?").run(c.id, r.id);
    addEvent(db, c.id, { id: `roblox:${r.reporter_id}`, name: `@${r.reporter_name}`, role: "player" }, "report", r.reason, { reportId: r.id, category: "other" }, r.created_at);
  }
  return rows.length;
}
