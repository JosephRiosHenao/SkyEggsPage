// Programa de staff (2026-11-23): Helper → Moderator Jr → Moderator.
// Solicitudes (formulario), vínculo Discord + Roblox, rango sincronizado con el juego (kind "staffset")
// y con Discord (bot), tareas mensuales con evidencias, ascensos, staff antiguo (fecha límite de
// vínculo), reportes del juego y métricas de actividad.
import { randomBytes } from "node:crypto";
import { Fail, audit, monthOf, monthStartMs, getDiscordUser, weekOf, weekStartMs, syncAccount } from "./creators.js";
import { RANK_KEYS, rankIndex, RANK_BY_KEY, TASKS, TASK_BY_KEY, QUESTIONS } from "./staffProgram.js";
import { getStaffSettings } from "./staffSettings.js";
import { discordMinutesByDay } from "./discordActivity.js";

const DAY = 86_400_000;
const OFFSET_MS = -5 * 3_600_000;
const SYSTEM = { id: "system", name: "Sistema", role: "system" };
const newId = () => randomBytes(12).toString("hex");
const dayKey = (ms) => new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
const hourKey = (ms) => new Date(ms + OFFSET_MS).toISOString().slice(0, 13);
const dateCol = (ms) => new Date(ms + OFFSET_MS).toISOString().slice(0, 10).split("-").reverse().join("/");
const prevMonth = (m) => { const [y, mo] = m.split("-").map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`; };
const nextMonth = (m) => { const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };
const clean = (v, max) => (typeof v === "string" ? v.normalize("NFKC").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const httpUrl = (v) => { const s = clean(v, 400); try { const u = new URL(s); return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : ""; } catch { return ""; } };

export const STAFF_NOTICES = ["staff_welcome", "staff_promoted", "staff_demoted", "staff_task_warning", "staff_removed", "staff_link_reminder", "staff_removal_warning"];

// ---------- Cola hacia el juego ----------
function queueStaffSet(db, userId, rank, now) {
  if (!userId) return null;
  db.prepare("UPDATE rewards SET status = 'cancelled' WHERE user_id = ? AND kind = 'staffset' AND status = 'pending'").run(userId);
  const id = newId();
  db.prepare("INSERT INTO rewards (id, user_id, tier, source, day, created_at, kind, pack) VALUES (?, ?, 'staff', 'creator', ?, ?, 'staffset', ?)")
    .run(id, userId, dayKey(now), now, rank);
  return id;
}
function queueStaffNotice(db, { robloxUserId, discordId = null, kind, param = "", actor = SYSTEM.name }, now) {
  if (!robloxUserId || !STAFF_NOTICES.includes(kind)) return null;
  const id = newId();
  const p = String(param ?? "").replace(/[^A-Za-z0-9/ -]/g, "").slice(0, 24);
  db.prepare("INSERT INTO rewards (id, user_id, tier, source, day, created_at, kind, pack, period) VALUES (?, ?, 'staff', 'creator', ?, ?, 'notice', ?, ?)")
    .run(id, robloxUserId, dayKey(now), now, kind, p);
  db.prepare("INSERT INTO notices (roblox_user_id, discord_id, kind, param, reward_id, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(robloxUserId, discordId, kind, p, id, actor, now);
  return id;
}

// ---------- Quién es quién ----------
export const getStaff = (db, discordId) => db.prepare("SELECT * FROM staff WHERE discord_id = ?").get(String(discordId)) || null;
const activeStaff = (s) => s && s.link_status === "approved" && RANK_KEYS.includes(s.rank);
const nameOf = (db, id) => {
  const u = db.prepare("SELECT username, global_name FROM discord_users WHERE id = ?").get(String(id));
  return u ? (u.global_name ? `${u.global_name} (@${u.username})` : `@${u.username}`) : `#${id}`;
};

// Roles efectivos para el panel. El rango de la página manda; el de Discord solo vale para el staff
// antiguo que aún no vinculó y solo hasta la fecha límite.
export function withStaffRoles(db, cfg, user, now = Date.now()) {
  if (!user) return null;
  const s = getStaff(db, user.id);
  let rank = activeStaff(s) ? s.rank : null;
  const legacy = !rank && user.roles.staffDiscord && now < cfg.staff.linkDeadline ? user.roles.staffDiscord : null;
  rank = rank || legacy;
  const r = user.roles;
  const moderator = r.admin || r.moderator || rank === "Moderator";
  const modjr = moderator || rank === "ModeratorJr";
  return {
    ...user,
    roles: { ...r, moderator, modjr, helper: modjr || rank === "Helper", staffRank: rank, staffLinked: activeStaff(s), staffLegacy: Boolean(legacy) },
  };
}
export const actorRankIdx = (actor) => (actor.role === "admin" ? 9 : rankIndex(actor.staffRank) || (actor.role === "moderator" ? 3 : 0));

// ---------- Solicitud de Helper ----------
export function myStaffApplication(db, discordId) {
  const a = db.prepare("SELECT * FROM staff_applications WHERE discord_id = ? ORDER BY id DESC LIMIT 1").get(String(discordId));
  return a ? { ...a, answers: JSON.parse(a.answers) } : null;
}

export function submitStaffApplication(db, discordId, body, now = Date.now()) {
  const s = getStaff(db, discordId);
  if (activeStaff(s)) throw new Fail("already_staff");
  const last = myStaffApplication(db, discordId);
  if (last && (last.status === "pending" || last.status === "contacted")) throw new Fail("already_pending");
  if (last && last.status === "rejected" && now - (last.reviewed_at || last.created_at) < 14 * DAY) throw new Fail("wait_after_reject");
  const userId = Number(body?.robloxUserId);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new Fail("pick_account");
  const p = db.prepare("SELECT user_id, name, played FROM players WHERE user_id = ?").get(userId);
  if (!p || !p.played) throw new Fail("must_play");
  if (db.prepare("SELECT 1 FROM staff WHERE roblox_user_id = ? AND link_status = 'approved' AND rank != 'None' AND discord_id != ?").get(userId, String(discordId))) throw new Fail("roblox_taken");
  const answers = {};
  for (const q of QUESTIONS) {
    let v = body?.answers?.[q.key];
    if (q.type === "yesno") v = v === "si" || v === "no" ? v : "";
    else v = clean(v, q.type === "long" ? 1200 : 200);
    if (q.required && !v) throw Object.assign(new Fail("missing_answer"), { field: q.key });
    if (q.required && q.type === "long" && v.length < 10) throw Object.assign(new Fail("answer_short"), { field: q.key });
    answers[q.key] = v;
  }
  if (body?.age13 !== true) throw new Fail("age_required");
  const info = db.prepare("INSERT INTO staff_applications (discord_id, roblox_user_id, roblox_name, answers, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(String(discordId), userId, p.name, JSON.stringify(answers), now);
  return { ok: true, id: Number(info.lastInsertRowid) };
}

export function staffApplicationsQueue(db) {
  return db.prepare("SELECT * FROM staff_applications WHERE status IN ('pending','contacted') ORDER BY id").all().map((a) => {
    const p = db.prepare("SELECT level, first_seen, last_seen FROM players WHERE user_id = ?").get(a.roblox_user_id);
    return { ...a, answers: JSON.parse(a.answers), user: getDiscordUser(db, a.discord_id), player: p ? { level: p.level, firstSeen: p.first_seen, lastSeen: p.last_seen } : null };
  });
}

// ---------- Rango ----------
// Pone el rango de un miembro (o "None" = fuera del staff). Devuelve el trabajo de roles de Discord.
export function setStaffRank(db, actor, discordId, rank, why = null, now = Date.now()) {
  const s = getStaff(db, discordId);
  if (!s || s.link_status !== "approved") return null;
  if (rank !== "None" && !RANK_KEYS.includes(rank)) throw new Fail("bad_rank");
  const before = s.rank;
  if (before === rank) return null;
  db.prepare("UPDATE staff SET rank = ?, rank_changed_at = ?, strikes = CASE WHEN ? = 'None' THEN 0 ELSE strikes END WHERE discord_id = ?").run(rank, now, rank, s.discord_id);
  queueStaffSet(db, s.roblox_user_id, rank, now);
  const kind = rank === "None" ? "staff_removed" : !RANK_KEYS.includes(before) ? "staff_welcome" : rankIndex(rank) > rankIndex(before) ? "staff_promoted" : "staff_demoted";
  const param = rank === "None" ? (why || "") : RANK_BY_KEY[rank].name;
  queueStaffNotice(db, { robloxUserId: s.roblox_user_id, discordId: s.discord_id, kind, param, actor: actor.name }, now);
  audit(db, actor, `staff.${kind.replace("staff_", "")}`, `${s.roblox_name} (${s.roblox_user_id})`, { de: before, a: rank, motivo: why });
  return { discordId: s.discord_id, staffRank: rank, reason: `staff ${before} → ${rank}` };
}

function canManage(actor, fromRank, toRank) {
  if (actor.role === "admin") return true;
  // Solo el Admin pone o quita Moderators.
  if (fromRank === "Moderator" || toRank === "Moderator") return false;
  return actorRankIdx(actor) >= 3;
}

export function reviewStaffApplication(db, actor, body, now = Date.now()) {
  if (actorRankIdx(actor) < 3) throw new Fail("forbidden", 403);
  const a = db.prepare("SELECT * FROM staff_applications WHERE id = ?").get(Number(body?.id));
  if (!a) throw new Fail("not_found", 404);
  if (a.discord_id === String(actor.id)) throw new Fail("own_item", 403);
  const status = { approve: "approved", reject: "rejected", contacted: "contacted" }[body?.action];
  if (!status) throw new Fail("bad_action");
  if (a.status === "approved" || a.status === "rejected") throw new Fail("already_reviewed");
  const note = clean(body?.note, 500) || null;
  db.prepare("UPDATE staff_applications SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ?").run(status, actor.name, now, note, a.id);
  let job = null;
  if (status === "approved") {
    const taken = db.prepare("SELECT 1 FROM staff WHERE roblox_user_id = ? AND link_status = 'approved' AND rank != 'None' AND discord_id != ?").get(a.roblox_user_id, a.discord_id);
    if (taken) throw new Fail("roblox_taken");
    const p = db.prepare("SELECT name, display_name FROM players WHERE user_id = ?").get(a.roblox_user_id) || { name: a.roblox_name, display_name: a.roblox_name };
    db.prepare(`INSERT INTO staff (discord_id, roblox_user_id, roblox_name, roblox_display, rank, link_status, joined_at, reviewed_by, reviewed_at)
      VALUES (?, ?, ?, ?, 'None', 'approved', ?, ?, ?)
      ON CONFLICT(discord_id) DO UPDATE SET roblox_user_id = excluded.roblox_user_id, roblox_name = excluded.roblox_name, roblox_display = excluded.roblox_display,
        rank = 'None', link_status = 'approved', joined_at = excluded.joined_at, strikes = 0, eval_month = NULL, warn_month = NULL,
        reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at`)
      .run(a.discord_id, a.roblox_user_id, p.name, p.display_name, now, actor.name, now);
    syncAccount(db, a.discord_id, a.roblox_user_id, now);
    job = setStaffRank(db, actor, a.discord_id, "Helper", null, now);
  }
  audit(db, actor, `staffapp.${body.action}`, nameOf(db, a.discord_id), { id: a.id, roblox: `${a.roblox_name} (${a.roblox_user_id})`, note });
  return { ok: true, status, job };
}

export function changeStaffRank(db, actor, body, now = Date.now()) {
  const s = getStaff(db, body?.discordId);
  if (!activeStaff(s) && body?.rank !== "None") throw new Fail("not_found", 404);
  if (s.discord_id === String(actor.id)) throw new Fail("own_item", 403);
  const rank = String(body?.rank || "");
  if (!canManage(actor, s.rank, rank)) throw new Fail("admin_only", 403);
  const job = setStaffRank(db, actor, s.discord_id, rank, rank === "None" ? "manual" : null, now);
  if (!job) throw new Fail("same_rank");
  return { ok: true, job };
}

// ---------- Ascensos ----------
export function requestPromotion(db, actor, body, now = Date.now(), cfg = null) {
  const s = getStaff(db, body?.discordId || actor.id);
  if (!activeStaff(s)) throw new Fail("not_found", 404);
  const to = RANK_KEYS[rankIndex(s.rank)]; // siguiente
  if (!to) throw new Fail("max_rank");
  if (db.prepare("SELECT 1 FROM staff_promotions WHERE discord_id = ? AND status = 'pending'").get(s.discord_id)) throw new Fail("already_pending");
  // Lo pide el propio miembro o alguien de un rango superior.
  const self = s.discord_id === String(actor.id);
  if (!self && actorRankIdx(actor) <= rankIndex(s.rank)) throw new Fail("forbidden", 403);
  // El propio miembro tiene que cumplir los requisitos; un rango superior puede proponerlo igual.
  if (self && cfg) {
    const st = promotionStatus(db, getStaffSettings(db, cfg), s, now);
    if (!st.eligible) throw Object.assign(new Fail("not_eligible"), { field: st.checks.find((c) => !c.ok)?.label });
  }
  const reason = clean(body?.reason, 600);
  if (reason.length < 10) throw new Fail("request_short");
  db.prepare("INSERT INTO staff_promotions (discord_id, from_rank, to_rank, requested_by, requested_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(s.discord_id, s.rank, to, actor.name, String(actor.id), reason, now);
  return { ok: true, to };
}

export function reviewPromotion(db, actor, body, now = Date.now()) {
  const p = db.prepare("SELECT * FROM staff_promotions WHERE id = ?").get(Number(body?.id));
  if (!p || p.status !== "pending") throw new Fail("not_found", 404);
  if (p.discord_id === String(actor.id)) throw new Fail("own_item", 403);
  if (!canManage(actor, p.from_rank, p.to_rank)) throw new Fail("admin_only", 403);
  const action = body?.action;
  if (action !== "approve" && action !== "reject") throw new Fail("bad_action");
  const note = clean(body?.note, 500) || null;
  db.prepare("UPDATE staff_promotions SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ?").run(action === "approve" ? "approved" : "rejected", actor.name, now, note, p.id);
  let job = null;
  if (action === "approve") {
    const s = getStaff(db, p.discord_id);
    if (!activeStaff(s) || s.rank !== p.from_rank) throw new Fail("already_reviewed");
    job = setStaffRank(db, actor, p.discord_id, p.to_rank, null, now);
  } else audit(db, actor, "staff.promotion_rejected", nameOf(db, p.discord_id), { a: p.to_rank, note });
  return { ok: true, job };
}

// Las listas de staff antiguo solo pasaban a "vinculado" desde "Vincular cuenta". Quien entró por
// otro camino (solicitud de Helper aprobada, rango puesto a mano, o vinculó antes de que el bot o el
// juego lo anotaran) se quedaba en "sin vincular" para siempre. Esto lo corrige al leer las listas.
export function healLegacyLists(db) {
  const ranks = RANK_KEYS.map(() => "?").join(", ");
  db.prepare(`UPDATE staff_legacy_discord SET status = 'linked', removed_at = NULL WHERE status != 'linked'
    AND discord_id IN (SELECT discord_id FROM staff WHERE link_status = 'approved' AND rank IN (${ranks}))`).run(...RANK_KEYS);
  db.prepare(`UPDATE staff_legacy_game SET status = 'linked' WHERE status != 'linked'
    AND roblox_user_id IN (SELECT roblox_user_id FROM staff WHERE link_status = 'approved' AND rank IN (${ranks}))`).run(...RANK_KEYS);
}

export function legacyPendingCount(db) {
  healLegacyLists(db);
  return db.prepare("SELECT COUNT(*) AS n FROM staff_legacy_discord WHERE status = 'pending'").get().n
    + db.prepare("SELECT COUNT(*) AS n FROM staff_legacy_game WHERE status = 'notified'").get().n;
}

// ---------- Staff antiguo: vincular cuenta ----------
// Quien ya tiene un rol de staff en Discord elige su Roblox. Si el juego ya vio esa cuenta con una
// etiqueta de staff, se confirma sola; si no, la confirma un Moderator o el Admin.
export function requestStaffLink(db, cfg, user, body, now = Date.now()) {
  const rank = user.roles.staffDiscord;
  if (!rank) throw new Fail("not_staff");
  const cur = getStaff(db, user.id);
  if (activeStaff(cur)) throw new Fail("already_linked");
  if (now >= cfg.staff.linkDeadline) throw new Fail("link_deadline");
  const userId = Number(body?.userId);
  const p = Number.isSafeInteger(userId) ? db.prepare("SELECT user_id, name, display_name, played, staff_tier FROM players WHERE user_id = ?").get(userId) : null;
  if (!p || !p.played) throw new Fail("must_play");
  if (db.prepare("SELECT 1 FROM staff WHERE roblox_user_id = ? AND link_status = 'approved' AND rank != 'None' AND discord_id != ?").get(userId, String(user.id))) throw new Fail("roblox_taken");
  const auto = (p.staff_tier || 0) >= 1;
  db.prepare(`INSERT INTO staff (discord_id, roblox_user_id, roblox_name, roblox_display, rank, link_status, legacy, joined_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    ON CONFLICT(discord_id) DO UPDATE SET roblox_user_id = excluded.roblox_user_id, roblox_name = excluded.roblox_name, roblox_display = excluded.roblox_display,
      rank = excluded.rank, link_status = excluded.link_status, legacy = 1`)
    .run(String(user.id), p.user_id, p.name, p.display_name, auto ? "None" : rank, auto ? "approved" : "pending", now);
  let job = null;
  if (auto) {
    syncAccount(db, user.id, p.user_id, now);
    job = setStaffRank(db, { id: user.id, name: nameOf(db, user.id), role: "staff" }, user.id, rank, null, now);
    db.prepare("UPDATE staff_legacy_discord SET status = 'linked' WHERE discord_id = ?").run(String(user.id));
    db.prepare("UPDATE staff_legacy_game SET status = 'linked', updated_at = ? WHERE roblox_user_id = ?").run(now, p.user_id);
  }
  return { ok: true, auto, rank, roblox: { userId: p.user_id, name: p.name }, job };
}

export function reviewStaffLink(db, actor, body, now = Date.now()) {
  const s = getStaff(db, body?.discordId);
  if (!s || s.link_status !== "pending") throw new Fail("not_found", 404);
  if (s.discord_id === String(actor.id)) throw new Fail("own_item", 403);
  if (!canManage(actor, s.rank, s.rank)) throw new Fail("admin_only", 403);
  const action = body?.action;
  if (action === "reject") {
    db.prepare("DELETE FROM staff WHERE discord_id = ?").run(s.discord_id);
    audit(db, actor, "staff.link_rejected", nameOf(db, s.discord_id), { roblox: `${s.roblox_name} (${s.roblox_user_id})` });
    return { ok: true, job: null };
  }
  if (action !== "approve") throw new Fail("bad_action");
  const rank = s.rank;
  db.prepare("UPDATE staff SET link_status = 'approved', rank = 'None', reviewed_by = ?, reviewed_at = ? WHERE discord_id = ?").run(actor.name, now, s.discord_id);
  syncAccount(db, s.discord_id, s.roblox_user_id, now);
  const job = setStaffRank(db, actor, s.discord_id, rank, null, now);
  db.prepare("UPDATE staff_legacy_discord SET status = 'linked' WHERE discord_id = ?").run(s.discord_id);
  db.prepare("UPDATE staff_legacy_game SET status = 'linked', updated_at = ? WHERE roblox_user_id = ?").run(now, s.roblox_user_id);
  return { ok: true, job };
}

// ---------- Actividad que manda el juego (dentro del tx de /game/pull) ----------
// p = { userId, name, staffTier, afk, staffActions }, prevSeen = last_seen anterior de ese jugador.
export function handleGameStaff(db, cfg, p, prevSeen, now = Date.now(), jobId = null) {
  const tier = Number.isInteger(p.staffTier) ? p.staffTier : null;
  if (tier != null) db.prepare("UPDATE players SET staff_tier = ? WHERE user_id = ?").run(tier, p.userId);
  const linked = db.prepare("SELECT * FROM staff WHERE roblox_user_id = ? AND link_status = 'approved' AND rank != 'None'").get(p.userId);
  if (!(tier > 0) && !linked) return;
  // Servidor donde está (para "Unirme a su servidor" en /staff/).
  if (jobId && jobId !== "studio") db.prepare("UPDATE players SET job_id = ? WHERE user_id = ?").run(jobId, p.userId);
  // Tiempo conectado desde el pull anterior (máx. 150 s: si hubo un hueco largo no se cuenta).
  const gap = prevSeen ? now - prevSeen : 0;
  const secs = gap > 0 && gap <= 150_000 ? Math.round(gap / 1000) : 0;
  const a = p.staffActions || {};
  const num = (v) => Math.max(0, Math.min(500, Math.floor(Number(v) || 0)));
  // Tiempo activo (cuenta para la cuota) y tiempo AFK (solo se muestra): el juego marca AFK a quien
  // lleva más de 3 min sin moverse, sin escribir y sin usar comandos.
  const active = p.afk ? 0 : secs, afk = p.afk ? secs : 0;
  db.prepare(`INSERT INTO staff_days (day, user_id, seconds, afk_seconds, actions, sanctions, helps) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(day, user_id) DO UPDATE SET seconds = seconds + excluded.seconds, afk_seconds = afk_seconds + excluded.afk_seconds,
      actions = actions + excluded.actions, sanctions = sanctions + excluded.sanctions, helps = helps + excluded.helps`)
    .run(dayKey(now), p.userId, active, afk, num(a.total), num(a.sanctions), num(a.helps));
  if (active) db.prepare("INSERT INTO staff_hours (hour, user_id, seconds) VALUES (?, ?, ?) ON CONFLICT(hour, user_id) DO UPDATE SET seconds = seconds + excluded.seconds").run(hourKey(now), p.userId, active);
  // Staff antiguo en el juego (etiqueta sin vincular en la página).
  if (tier > 0 && !linked) {
    const row = db.prepare("SELECT * FROM staff_legacy_game WHERE roblox_user_id = ?").get(p.userId);
    const pendingRemoval = db.prepare("SELECT 1 FROM rewards WHERE user_id = ? AND kind = 'staffset' AND pack = 'None' AND status = 'pending'").get(p.userId);
    if (pendingRemoval) return;
    if (now >= cfg.staff.linkDeadline) {
      queueStaffSet(db, p.userId, "None", now);
      queueStaffNotice(db, { robloxUserId: p.userId, kind: "staff_removed", param: "link" }, now);
      db.prepare(`INSERT INTO staff_legacy_game (roblox_user_id, name, staff_tier, status, notified_at, updated_at) VALUES (?, ?, ?, 'removed', ?, ?)
        ON CONFLICT(roblox_user_id) DO UPDATE SET status = 'removed', staff_tier = excluded.staff_tier, updated_at = excluded.updated_at`).run(p.userId, p.name, tier, now, now);
      audit(db, SYSTEM, "staff.legacy_removed", `${p.name} (${p.userId})`, { rango: RANK_KEYS[tier - 1] });
    } else if (!row) {
      db.prepare("INSERT INTO staff_legacy_game (roblox_user_id, name, staff_tier, status, notified_at, updated_at) VALUES (?, ?, ?, 'notified', ?, ?)").run(p.userId, p.name, tier, now, now);
      queueStaffNotice(db, { robloxUserId: p.userId, kind: "staff_link_reminder", param: dateCol(cfg.staff.linkDeadline - 1) }, now);
    }
  }
}

export function recordPullHour(db, jobId, players, now = Date.now()) {
  db.prepare("INSERT INTO pull_hours (hour, job_id, players) VALUES (?, ?, ?) ON CONFLICT(hour, job_id) DO UPDATE SET players = MAX(players, excluded.players)")
    .run(hourKey(now), jobId, players);
}

// Miembros de Discord con rol de staff (lista del bot). Antes de la fecha límite se anotan como
// pendientes; después, a quien no vinculó se le quitan los roles.
export function syncDiscordStaff(db, cfg, members, now = Date.now()) {
  const jobs = [];
  for (const m of members) {
    const s = getStaff(db, m.id);
    const st = cfg.discord.staffRoles;
    const rank = m.roles.includes(st.Moderator) ? "Moderator" : m.roles.includes(st.ModeratorJr) ? "ModeratorJr" : "Helper";
    if (activeStaff(s)) {
      // Vinculado: Discord debe tener solo el rol de su rango.
      const want = st[s.rank];
      if (!m.roles.includes(want) || m.roles.some((r) => r !== want)) jobs.push({ discordId: m.id, staffRank: s.rank, reason: "sincronizar rango" });
      db.prepare("UPDATE staff_legacy_discord SET status = 'linked', removed_at = NULL WHERE discord_id = ? AND status != 'linked'").run(m.id);
      continue;
    }
    db.prepare(`INSERT INTO staff_legacy_discord (discord_id, username, rank, seen_at, status) VALUES (?, ?, ?, ?, 'pending')
      ON CONFLICT(discord_id) DO UPDATE SET username = excluded.username, rank = excluded.rank, seen_at = excluded.seen_at`)
      .run(m.id, m.globalName || m.username, rank, now);
    if (now >= cfg.staff.linkDeadline && !(s && s.link_status === "pending")) {
      jobs.push({ discordId: m.id, staffRank: "None", reason: "no vinculó su cuenta antes de la fecha límite" });
      db.prepare("UPDATE staff_legacy_discord SET status = 'removed', removed_at = ? WHERE discord_id = ?").run(now, m.id);
    }
  }
  return jobs;
}

// ---------- Tareas ----------
function monthRange(month) {
  const start = monthStartMs(month);
  const end = monthStartMs(nextMonth(month));
  return { start, end, d0: dayKey(start), d1: dayKey(end - 1) };
}

// ---------- Cuota semanal (juego + Discord) ----------
// Semana = lunes 00:00 a domingo 23:59 (UTC-5). Se cumple si: juego + crédito de Discord ≥ horas
// y el juego llega al mínimo. Con mucha actividad en Discord el juego que se pide baja, nunca por
// debajo de minGameHours. Una excusa aprobada para esa semana la da por cumplida.
const round1 = (v) => Math.round(v * 10) / 10;
export function weekStatus(db, settings, s, week, now = Date.now()) {
  const start = weekStartMs(week), end = weekStartMs(week + 1);
  const d0 = dayKey(start), d1 = dayKey(end - 1);
  const rank = RANK_KEYS.includes(s.rank) ? s.rank : "Helper";
  const q = settings.weekly[rank];
  const gameSecs = s.roblox_user_id ? db.prepare("SELECT COALESCE(SUM(seconds),0) AS v FROM staff_days WHERE user_id = ? AND day BETWEEN ? AND ?").get(s.roblox_user_id, d0, d1).v : 0;
  const dmin = Object.values(discordMinutesByDay(db, settings, s.discord_id, d0, d1)).reduce((x, y) => x + y, 0);
  const game = gameSecs / 3600, credit = dmin / 60;
  const requiredGame = Math.max(q.minGameHours, q.hours - credit);
  const excused = Boolean(db.prepare("SELECT 1 FROM staff_excuses WHERE discord_id = ? AND scope = 'week' AND period = ? AND status = 'approved'").get(s.discord_id, d0));
  const met = excused || (game + 1e-9 >= requiredGame && game + credit + 1e-9 >= q.hours);
  return {
    week, start: d0, end: d1, ended: now >= end, current: now >= start && now < end,
    gameHours: round1(game), discordHours: round1(credit), totalHours: round1(game + credit),
    targetHours: q.hours, minGameHours: q.minGameHours, requiredGameHours: round1(requiredGame),
    missingGameHours: round1(Math.max(0, requiredGame - game)), missingHours: round1(Math.max(0, q.hours - game - credit)),
    met, excused,
  };
}
// Semanas que cuentan para un mes: las que empiezan (lunes) dentro de ese mes.
function weeksOfMonth(month) {
  const start = monthStartMs(month), end = monthStartMs(nextMonth(month));
  const out = [];
  for (let w = weekOf(start); weekStartMs(w) < end; w++) if (weekStartMs(w) >= start) out.push(w);
  return out;
}

export function taskProgress(db, s, month, settings) {
  const { start, end, d0, d1 } = monthRange(month);
  const days = s.roblox_user_id ? db.prepare(`SELECT COALESCE(SUM(seconds),0) AS secs, COALESCE(SUM(afk_seconds),0) AS afk, COALESCE(SUM(sanctions),0) AS sanctions,
    COALESCE(SUM(actions),0) AS actions, COALESCE(SUM(helps),0) AS helps FROM staff_days WHERE user_id = ? AND day BETWEEN ? AND ?`).get(s.roblox_user_id, d0, d1) : {};
  // Días activos: ≥ 10 min en el juego o (si está activado) ≥ 10 min de actividad en Discord.
  const gameDays = s.roblox_user_id ? db.prepare("SELECT day FROM staff_days WHERE user_id = ? AND day BETWEEN ? AND ? AND seconds >= 600").all(s.roblox_user_id, d0, d1).map((r) => r.day) : [];
  const dByDay = discordMinutesByDay(db, settings, s.discord_id, d0, d1);
  const activeDays = new Set(gameDays);
  if (settings.discord.countsForDays) for (const [d, m] of Object.entries(dByDay)) if (m >= 10) activeDays.add(d);
  const discordMsgs = db.prepare("SELECT COALESCE(SUM(messages),0) AS n FROM staff_discord_days WHERE discord_id = ? AND day BETWEEN ? AND ?").get(s.discord_id, d0, d1).n;
  const reportsFiled = s.roblox_user_id ? db.prepare("SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ? AND created_at >= ? AND created_at < ?").get(s.roblox_user_id, start, end).n : 0;
  const reviews = db.prepare(`SELECT COUNT(*) AS n FROM audit WHERE actor_id = ? AND ts >= ? AND ts < ? AND (action LIKE 'evidence.%' OR action LIKE 'application.%'
    OR action LIKE 'bonus.%' OR action LIKE 'link.%' OR action LIKE 'report.%' OR action LIKE 'staffev.%' OR action LIKE 'staffapp.%' OR action LIKE 'excuse.%')`).get(s.discord_id, start, end).n;
  const ev = Object.fromEntries(db.prepare("SELECT task, COALESCE(SUM(approved),0) AS v, SUM(status = 'pending') AS p FROM staff_evidence WHERE discord_id = ? AND month = ? GROUP BY task")
    .all(s.discord_id, month).map((r) => [r.task, r]));
  const weeks = weeksOfMonth(month).map((w) => weekStatus(db, settings, s, w));
  const auto = {
    weeks: weeks.filter((w) => w.met).length,
    days: activeDays.size,
    moderation: (days.sanctions || 0) + reportsFiled,
    reviews,
  };
  const rank = RANK_KEYS.includes(s.rank) ? s.rank : "Helper";
  const tasks = TASKS.map((t) => {
    // min = cuota obligatoria, goal = meta opcional. Las semanas nunca pasan de las que tiene el mes.
    let min = settings.targets[t.key]?.min?.[rank] ?? t.min[rank] ?? 0;
    let goal = Math.max(min, settings.targets[t.key]?.goal?.[rank] ?? t.goal[rank] ?? 0);
    if (t.key === "weeks") { min = Math.min(min, weeks.length); goal = Math.min(goal, weeks.length); }
    // En las automáticas también cuentan los puntos que sume el Admin a mano (staff_evidence.manual).
    const value = (t.track === "auto" ? auto[t.key] || 0 : 0) + (ev[t.key]?.v || 0);
    return {
      key: t.key, name: t.name, unit: t.unit, track: t.track, required: min > 0, optional: min === 0,
      min, goal, target: min || goal, value, pending: ev[t.key]?.p || 0,
      done: min === 0 || value >= min, goalDone: goal > 0 && value >= goal,
    };
  }).filter((t) => t.min > 0 || t.goal > 0);
  const required = tasks.filter((t) => t.required);
  const withGoal = tasks.filter((t) => t.goal > 0);
  const doneCount = required.filter((t) => t.done).length;
  const excuse = db.prepare("SELECT id, reason, reviewed_by AS reviewedBy FROM staff_excuses WHERE discord_id = ? AND scope = 'month' AND period = ? AND status = 'approved'").get(s.discord_id, month) || null;
  return {
    month, tasks, weeks, required: required.length, done: doneCount, complete: doneCount === required.length || Boolean(excuse), excused: Boolean(excuse), excuse,
    percent: required.length ? Math.round(required.reduce((a, t) => a + Math.min(1, t.value / t.min), 0) / required.length * 100) : 100,
    // Desempeño: % de las metas opcionales (cada tarea cuenta hasta 100 %). Sirve para pedir ascenso.
    performance: withGoal.length ? Math.round(withGoal.reduce((a, t) => a + Math.min(1, t.value / t.goal), 0) / withGoal.length * 100) : 0,
    goalsDone: withGoal.filter((t) => t.goalDone).length, goalsTotal: withGoal.length,
    activity: { actions: days.actions || 0, helps: days.helps || 0, sanctions: days.sanctions || 0, reportsFiled, gameHours: round1((days.secs || 0) / 3600), afkHours: round1((days.afk || 0) / 3600), discordHours: round1(Object.values(dByDay).reduce((x, y) => x + y, 0) / 60), discordMessages: discordMsgs },
  };
}

export function addStaffEvidence(db, discordId, body, now = Date.now()) {
  const s = getStaff(db, discordId);
  if (!activeStaff(s)) throw new Fail("not_staff", 403);
  const t = TASK_BY_KEY[body?.task];
  if (!t || t.track !== "evidence") throw new Fail("bad_task");
  const amount = Math.floor(Number(body?.amount));
  if (!(amount >= 1 && amount <= 500)) throw new Fail("bad_amount");
  const url = httpUrl(body?.url);
  const file = typeof body?.file === "string" && /^[a-f0-9]{32}\.(png|jpg|webp)$/.test(body.file) ? body.file : null;
  if (!url && !file) throw new Fail("need_proof");
  const note = clean(body?.note, 600);
  if (note.length < 5) throw new Fail("note_short");
  const recent = db.prepare("SELECT COUNT(*) AS n FROM staff_evidence WHERE discord_id = ? AND created_at > ?").get(s.discord_id, now - DAY).n;
  if (recent >= 15) throw new Fail("too_many", 429);
  // Hasta 3 días después de fin de mes se puede subir al mes anterior.
  const month = body?.month === "previous" && now < monthStartMs(monthOf(now)) + 3 * DAY ? prevMonth(monthOf(now)) : monthOf(now);
  const info = db.prepare("INSERT INTO staff_evidence (discord_id, task, month, amount, url, file, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(s.discord_id, t.key, month, amount, url || null, file, note, now);
  return { ok: true, id: Number(info.lastInsertRowid), month };
}

export function reviewStaffEvidence(db, actor, body, now = Date.now()) {
  const e = db.prepare("SELECT * FROM staff_evidence WHERE id = ?").get(Number(body?.id));
  if (!e) throw new Fail("not_found", 404);
  if (e.discord_id === String(actor.id)) throw new Fail("own_item", 403);
  if (e.status !== "pending") throw new Fail("already_reviewed");
  const owner = getStaff(db, e.discord_id);
  // Revisa alguien de rango superior al dueño (ModJr revisa Helpers; Moderator revisa Jr; Admin a todos).
  if (actorRankIdx(actor) <= rankIndex(owner?.rank)) throw new Fail("forbidden", 403);
  const note = clean(body?.note, 500) || null;
  if (body?.action === "reject") {
    if (!note) throw new Fail("note_required");
    db.prepare("UPDATE staff_evidence SET status = 'rejected', approved = 0, reviewed_by = ?, reviewed_id = ?, reviewed_at = ?, review_note = ? WHERE id = ?").run(actor.name, String(actor.id), now, note, e.id);
  } else if (body?.action === "approve") {
    const approved = body?.amount == null ? e.amount : Math.floor(Number(body.amount));
    if (!(approved >= 0 && approved <= 500)) throw new Fail("bad_amount");
    db.prepare("UPDATE staff_evidence SET status = 'approved', approved = ?, reviewed_by = ?, reviewed_id = ?, reviewed_at = ?, review_note = ? WHERE id = ?").run(approved, actor.name, String(actor.id), now, note, e.id);
  } else throw new Fail("bad_action");
  audit(db, actor, `staffev.${body.action}`, nameOf(db, e.discord_id), { id: e.id, tarea: e.task, pide: e.amount, suma: body?.action === "approve" ? (body?.amount ?? e.amount) : 0, note });
  return { ok: true };
}

// ---------- Puntos manuales del Admin ----------
// El dueño suma puntos a cualquier tarea (también las automáticas) de cualquier mes, ya aprobados,
// p. ej. para quien no pudo adjuntar su evidencia. Si el mes ya cerró con falta y ahora se cumple, se quita la falta.
const GRANT_MONTHS_BACK = 12;
function grantMonths(now) {
  const out = [monthOf(now)];
  while (out.length <= GRANT_MONTHS_BACK) out.push(prevMonth(out[out.length - 1]));
  return out;
}
function recheckClosedMonth(db, cfg, s, month) {
  const r = db.prepare("SELECT * FROM staff_month_results WHERE discord_id = ? AND month = ?").get(s.discord_id, month);
  if (!r) return null;
  const settings = getStaffSettings(db, cfg);
  const p = taskProgress(db, s, month, settings);
  db.prepare("UPDATE staff_month_results SET percent = ?, performance = ? WHERE discord_id = ? AND month = ?").run(p.percent, p.performance, s.discord_id, month);
  if (!(r.strike && p.complete)) return { cleared: false };
  db.prepare("UPDATE staff_month_results SET strike = 0, complete = 1 WHERE discord_id = ? AND month = ?").run(s.discord_id, month);
  db.prepare("UPDATE staff SET strikes = MAX(0, strikes - 1) WHERE discord_id = ?").run(s.discord_id);
  const after = getStaff(db, s.discord_id);
  if (after?.removal_due_at && (settings.rules.failMonthsToRemove === 0 || after.strikes < settings.rules.failMonthsToRemove)) {
    db.prepare("UPDATE staff SET removal_due_at = NULL WHERE discord_id = ?").run(s.discord_id);
  }
  return { cleared: true };
}

export function grantStaffPoints(db, cfg, actor, body, now = Date.now()) {
  const s = getStaff(db, String(body?.discordId || ""));
  if (!activeStaff(s)) throw new Fail("not_staff", 404);
  const t = TASK_BY_KEY[body?.task];
  if (!t) throw new Fail("bad_task");
  const amount = Math.floor(Number(body?.amount));
  if (!(amount >= 1 && amount <= 500)) throw new Fail("bad_amount");
  const month = String(body?.month || "");
  if (!grantMonths(now).includes(month)) throw new Fail("bad_month");
  const url = httpUrl(body?.url) || null;
  const file = typeof body?.file === "string" && /^[a-f0-9]{32}\.(png|jpg|webp)$/.test(body.file) ? body.file : null;
  const note = clean(body?.note, 600) || "Sumado por el Admin";
  const info = db.prepare(`INSERT INTO staff_evidence (discord_id, task, month, amount, approved, url, file, note, status, created_at, reviewed_by, reviewed_id, reviewed_at, review_note, manual)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?, 1)`)
    .run(s.discord_id, t.key, month, amount, amount, url, file, note, now, actor.name, String(actor.id), now, "Sumado a mano por el Admin");
  const closed = recheckClosedMonth(db, cfg, s, month);
  audit(db, actor, "staffpts.grant", nameOf(db, s.discord_id), { id: Number(info.lastInsertRowid), tarea: t.key, mes: month, suma: amount, note });
  return { ok: true, id: Number(info.lastInsertRowid), month, strikeCleared: Boolean(closed?.cleared) };
}

export function revokeStaffPoints(db, cfg, actor, body, now = Date.now()) {
  const e = db.prepare("SELECT * FROM staff_evidence WHERE id = ? AND manual = 1").get(Number(body?.id));
  if (!e) throw new Fail("not_found", 404);
  if (e.status !== "approved") throw new Fail("already_reviewed");
  db.prepare("UPDATE staff_evidence SET status = 'rejected', approved = 0, reviewed_by = ?, reviewed_id = ?, reviewed_at = ?, review_note = ? WHERE id = ?")
    .run(actor.name, String(actor.id), now, "Quitado por el Admin", e.id);
  const s = getStaff(db, e.discord_id);
  if (s) recheckClosedMonth(db, cfg, s, e.month);
  audit(db, actor, "staffpts.revoke", nameOf(db, e.discord_id), { id: e.id, tarea: e.task, mes: e.month, resta: e.approved });
  return { ok: true };
}

export function staffPointsInfo(db, now = Date.now()) {
  const staff = db.prepare("SELECT discord_id, rank, roblox_name FROM staff WHERE link_status = 'approved' AND rank != 'None' ORDER BY rank, roblox_name").all()
    .map((s) => { const u = getDiscordUser(db, s.discord_id); return { discordId: s.discord_id, rank: s.rank, roblox: s.roblox_name, name: u?.globalName || u?.username || s.roblox_name || s.discord_id }; });
  const grants = db.prepare("SELECT id, discord_id, task, month, approved, note, status, url, file, created_at AS createdAt, reviewed_by AS by FROM staff_evidence WHERE manual = 1 ORDER BY id DESC LIMIT 60").all()
    .map((g) => ({ ...g, name: nameOf(db, g.discord_id) }));
  return { staff, grants, months: grantMonths(now), tasks: TASKS.map((t) => ({ key: t.key, name: t.name, unit: t.unit, track: t.track })) };
}

export function staffEvidenceQueue(db, actor) {
  return db.prepare("SELECT e.*, s.rank, s.roblox_name FROM staff_evidence e JOIN staff s ON s.discord_id = e.discord_id WHERE e.status = 'pending' ORDER BY e.id").all()
    .filter((e) => actorRankIdx(actor) > rankIndex(e.rank) && e.discord_id !== String(actor.id))
    .map((e) => ({ ...e, user: getDiscordUser(db, e.discord_id) }));
}

// Cierre de mes y avisos (cada 15 min junto con los creadores).
// Al llegar al tope de meses sin cumplir (2 por defecto) no baja al instante: tiene excuseDays para
// presentar una excusa. Si se la aprueban se le quita esa falta y sigue; si no, BAJA UN RANGO
// (Moderator → Moderator Jr → Helper → fuera del staff) y empieza de cero en el nuevo rango.
export function evaluateStaff(db, cfg, now = Date.now()) {
  const settings = getStaffSettings(db, cfg);
  const R = settings.rules;
  const out = { removed: 0, warnings: 0, removalWarnings: 0, roleJobs: [] };
  const m = monthOf(now);
  const prev = prevMonth(m);
  const closeAt = monthStartMs(m) + R.graceDays * DAY;
  const dayOfMonth = Number(dayKey(now).slice(8, 10));
  for (let s of db.prepare("SELECT * FROM staff WHERE link_status = 'approved' AND rank != 'None'").all()) {
    // 1) Cerrar el mes anterior (solo si estuvo el mes completo).
    if (now >= closeAt && s.eval_month !== prev) {
      const fullMonth = s.joined_at <= monthStartMs(prev) && (!s.legacy || (s.reviewed_at || s.joined_at) <= monthStartMs(prev));
      let strikes = s.strikes;
      if (fullMonth) {
        const p = taskProgress(db, s, prev, settings);
        strikes = p.complete ? 0 : strikes + 1;
        db.prepare(`INSERT INTO staff_month_results (discord_id, month, percent, performance, complete, excused, strike, evaluated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(discord_id, month) DO UPDATE SET percent = excluded.percent, performance = excluded.performance, complete = excluded.complete, excused = excluded.excused, strike = excluded.strike, evaluated_at = excluded.evaluated_at`)
          .run(s.discord_id, prev, p.percent, p.performance, p.complete ? 1 : 0, p.excused ? 1 : 0, p.complete ? 0 : 1, now);
      }
      db.prepare("UPDATE staff SET eval_month = ?, strikes = ? WHERE discord_id = ?").run(prev, strikes, s.discord_id);
      s = { ...s, eval_month: prev, strikes };
      if (fullMonth && R.failMonthsToRemove > 0 && strikes >= R.failMonthsToRemove && !s.removal_due_at) {
        const due = now + R.excuseDays * DAY;
        db.prepare("UPDATE staff SET removal_due_at = ? WHERE discord_id = ?").run(due, s.discord_id);
        s.removal_due_at = due;
        queueStaffNotice(db, { robloxUserId: s.roblox_user_id, discordId: s.discord_id, kind: "staff_removal_warning", param: dateCol(due) }, now);
        audit(db, SYSTEM, "staff.removal_warning", nameOf(db, s.discord_id), { faltas: strikes, hasta: dateCol(due) });
        out.removalWarnings++;
      }
    }
    // 2) Salida pendiente: se aplica al vencer el plazo si sigue con las faltas (sin excusa aprobada).
    if (s.removal_due_at) {
      const pendingExcuse = db.prepare("SELECT 1 FROM staff_excuses WHERE discord_id = ? AND status = 'pending'").get(s.discord_id);
      if (R.failMonthsToRemove === 0 || s.strikes < R.failMonthsToRemove) {
        db.prepare("UPDATE staff SET removal_due_at = NULL WHERE discord_id = ?").run(s.discord_id);
      } else if (now >= s.removal_due_at && !pendingExcuse) {
        db.prepare("UPDATE staff SET removal_due_at = NULL WHERE discord_id = ?").run(s.discord_id);
        const lower = RANK_KEYS[rankIndex(s.rank) - 2] || "None"; // un rango menos; Helper → fuera
        const job = setStaffRank(db, SYSTEM, s.discord_id, lower, lower === "None" ? "tasks" : "tareas sin cumplir", now);
        db.prepare("UPDATE staff SET strikes = 0 WHERE discord_id = ?").run(s.discord_id);
        if (job) { out.roleJobs.push(job); if (lower === "None") out.removed++; else out.demoted = (out.demoted || 0) + 1; }
        if (lower === "None") continue;
        s = getStaff(db, s.discord_id);
      }
    }
    // 3) Aviso a mitad de mes si va por debajo del porcentaje.
    if (dayOfMonth >= R.warnDay && s.warn_month !== m && s.joined_at <= monthStartMs(m)) {
      const p = taskProgress(db, s, m, settings);
      if (!p.complete && p.percent < R.warnPercent) {
        queueStaffNotice(db, { robloxUserId: s.roblox_user_id, discordId: s.discord_id, kind: "staff_task_warning", param: m }, now);
        db.prepare("UPDATE staff SET warn_month = ? WHERE discord_id = ?").run(m, s.discord_id);
        out.warnings++;
      }
    }
  }
  return out;
}

// ---------- Excusas ----------
// Semana: la actual o la anterior (lunes AAAA-MM-DD). Mes: el actual o el anterior mientras no
// pasen excuseDays desde el cierre (o mientras tenga una salida pendiente).
// Cada excusa lleva su rango de fechas (del lunes al domingo, o del 1 al último día del mes) y,
// opcional, los días exactos de ausencia dentro de ese rango.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const noonMs = (d) => Date.parse(`${d}T12:00:00-05:00`);
const realDate = (d) => DATE_RE.test(d || "") && !Number.isNaN(noonMs(d)) && dayKey(noonMs(d)) === d;
export function excuseRange(scope, period) {
  if (scope === "week") return { from: period, to: dayKey(weekStartMs(weekOf(noonMs(period)) + 1) - 1) };
  return { from: dayKey(monthStartMs(period)), to: dayKey(monthStartMs(nextMonth(period)) - 1) };
}
// Periodo válido escrito a mano (lo usa el Admin al editar): lunes real o mes AAAA-MM.
function checkPeriod(scope, period) {
  if (scope === "week") {
    if (!realDate(period) || dayKey(weekStartMs(weekOf(noonMs(period)))) !== period) throw new Fail("bad_period");
  } else if (scope === "month") {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || "")) throw new Fail("bad_period");
  } else throw new Fail("bad_scope");
  return period;
}
// Días de ausencia: los dos o ninguno, en orden y dentro del periodo.
function awayDays(body, range) {
  const from = clean(body?.awayFrom, 10), to = clean(body?.awayTo, 10);
  if (!from && !to) return { from: null, to: null };
  if (!realDate(from) || !realDate(to) || from > to) throw new Fail("bad_dates");
  if (from < range.from || to > range.to) throw new Fail("dates_outside");
  return { from, to };
}
// Opciones del formulario con su rango exacto y si todavía se pueden pedir.
export function excuseOptions(settings, s, now = Date.now()) {
  const w = weekOf(now), m = monthOf(now);
  const limit = monthStartMs(m) + (settings.rules.graceDays + settings.rules.excuseDays) * DAY;
  const prevOpen = now <= limit || Boolean(s?.removal_due_at && s.eval_month === prevMonth(m));
  const opt = (key, scope, period, label, open = true, until = null) => ({ key, scope, period, label, ...excuseRange(scope, period), open, until });
  return [
    opt("week:current", "week", dayKey(weekStartMs(w)), "Esta semana"),
    opt("week:previous", "week", dayKey(weekStartMs(w - 1)), "La semana pasada"),
    opt("month:current", "month", m, "Este mes"),
    opt("month:previous", "month", prevMonth(m), "El mes pasado", prevOpen, now <= limit ? limit : null),
  ];
}

export function submitExcuse(db, cfg, discordId, body, now = Date.now()) {
  const settings = getStaffSettings(db, cfg);
  const s = getStaff(db, discordId);
  if (!activeStaff(s)) throw new Fail("not_staff", 403);
  const scope = body?.scope === "week" ? "week" : body?.scope === "month" ? "month" : null;
  if (!scope) throw new Fail("bad_scope");
  const o = excuseOptions(settings, s, now).find((x) => x.key === `${scope}:${body?.which === "previous" ? "previous" : "current"}`);
  if (!o.open) throw new Fail("excuse_late");
  const period = o.period;
  const reason = clean(body?.reason, 800);
  if (reason.length < 15) throw new Fail("reason_short");
  const away = awayDays(body, o);
  if (db.prepare("SELECT 1 FROM staff_excuses WHERE discord_id = ? AND scope = ? AND period = ? AND status IN ('pending','approved')").get(s.discord_id, scope, period)) throw new Fail("already_pending");
  const year = dayKey(now).slice(0, 4);
  const used = db.prepare("SELECT COUNT(*) AS n FROM staff_excuses WHERE discord_id = ? AND status = 'approved' AND substr(period, 1, 4) = ?").get(s.discord_id, year).n;
  if (used >= settings.rules.maxExcusesPerYear) throw new Fail("excuse_limit");
  const info = db.prepare("INSERT INTO staff_excuses (discord_id, scope, period, reason, url, away_from, away_to, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(s.discord_id, scope, period, reason, httpUrl(body?.url) || null, away.from, away.to, now);
  return { ok: true, id: Number(info.lastInsertRowid), scope, period, range: { from: o.from, to: o.to } };
}

// Quien la presentó puede corregirla mientras sigue en revisión (motivo, prueba y días de ausencia).
export function editMyExcuse(db, discordId, body, now = Date.now()) {
  const x = db.prepare("SELECT * FROM staff_excuses WHERE id = ?").get(Number(body?.id));
  if (!x || x.discord_id !== String(discordId)) throw new Fail("not_found", 404);
  if (x.status !== "pending") throw new Fail("already_reviewed");
  const reason = clean(body?.reason, 800);
  if (reason.length < 15) throw new Fail("reason_short");
  const away = awayDays(body, excuseRange(x.scope, x.period));
  db.prepare("UPDATE staff_excuses SET reason = ?, url = ?, away_from = ?, away_to = ?, edited_by = ?, edited_at = ? WHERE id = ?")
    .run(reason, httpUrl(body?.url) || null, away.from, away.to, nameOf(db, discordId), now, x.id);
  return { ok: true };
}

const withRange = (x) => ({ ...x, range: excuseRange(x.scope, x.period) });
export function excuseQueue(db, actor) {
  return db.prepare("SELECT x.*, s.rank, s.strikes, s.removal_due_at FROM staff_excuses x JOIN staff s ON s.discord_id = x.discord_id WHERE x.status = 'pending' ORDER BY s.removal_due_at IS NULL, x.id").all()
    .filter((x) => actorRankIdx(actor) > rankIndex(x.rank) && x.discord_id !== String(actor.id))
    .map((x) => ({ ...withRange(x), user: getDiscordUser(db, x.discord_id) }));
}

// Todas las excusas (cualquier estado) de los rangos que el actor puede revisar; el Admin ve todas.
// Filtros: status, scope, month (AAAA-MM: las de ese mes o de sus semanas), q (nombre, motivo o periodo).
export function allExcuses(db, actor, f = {}) {
  const where = [], args = [];
  if (["pending", "approved", "rejected"].includes(f.status)) { where.push("x.status = ?"); args.push(f.status); }
  if (f.scope === "week" || f.scope === "month") { where.push("x.scope = ?"); args.push(f.scope); }
  if (/^\d{4}-\d{2}$/.test(f.month || "")) { where.push("substr(x.period, 1, 7) = ?"); args.push(f.month); }
  const rows = db.prepare(`SELECT x.*, s.rank, s.strikes, s.removal_due_at, s.roblox_name FROM staff_excuses x LEFT JOIN staff s ON s.discord_id = x.discord_id
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY x.id DESC LIMIT 1000`).all(...args);
  const admin = actor.role === "admin";
  const q = clean(f.q, 60).toLowerCase();
  return rows.filter((x) => admin || (actorRankIdx(actor) > rankIndex(x.rank) && x.discord_id !== String(actor.id)))
    .map((x) => ({ ...withRange(x), user: getDiscordUser(db, x.discord_id) }))
    .filter((x) => !q || [x.reason, x.period, x.roblox_name, x.user?.username, x.user?.globalName, x.discord_id].some((v) => String(v || "").toLowerCase().includes(q)))
    .slice(0, 300);
}

// Efectos de aprobar una excusa: quita la falta del mes (o lo recalcula si era una semana) y cancela
// la salida pendiente si ya no llega al tope.
function applyApproval(db, settings, x, owner) {
  // Mes ya cerrado con falta: se quita esa falta (y con ella la salida pendiente si baja del tope).
  if (x.scope === "month") {
    const r = db.prepare("SELECT * FROM staff_month_results WHERE discord_id = ? AND month = ?").get(x.discord_id, x.period);
    if (r && r.strike) {
      db.prepare("UPDATE staff_month_results SET strike = 0, excused = 1 WHERE discord_id = ? AND month = ?").run(x.discord_id, x.period);
      db.prepare("UPDATE staff SET strikes = MAX(0, strikes - 1) WHERE discord_id = ?").run(x.discord_id);
    }
  }
  // Semana excusada en un mes ya cerrado: se vuelve a calcular ese mes.
  if (x.scope === "week") {
    const month = x.period.slice(0, 7);
    const r = db.prepare("SELECT * FROM staff_month_results WHERE discord_id = ? AND month = ?").get(x.discord_id, month);
    if (r && r.strike && owner) {
      if (taskProgress(db, owner, month, settings).complete) {
        db.prepare("UPDATE staff_month_results SET strike = 0, complete = 1 WHERE discord_id = ? AND month = ?").run(x.discord_id, month);
        db.prepare("UPDATE staff SET strikes = MAX(0, strikes - 1) WHERE discord_id = ?").run(x.discord_id);
      }
    }
  }
  // Si ya no llega al tope de faltas, la salida pendiente se cancela.
  const after = getStaff(db, x.discord_id);
  if (after?.removal_due_at && (settings.rules.failMonthsToRemove === 0 || after.strikes < settings.rules.failMonthsToRemove)) {
    db.prepare("UPDATE staff SET removal_due_at = NULL WHERE discord_id = ?").run(x.discord_id);
  }
}

export function reviewExcuse(db, cfg, actor, body, now = Date.now()) {
  const settings = getStaffSettings(db, cfg);
  const x = db.prepare("SELECT * FROM staff_excuses WHERE id = ?").get(Number(body?.id));
  if (!x) throw new Fail("not_found", 404);
  if (x.discord_id === String(actor.id)) throw new Fail("own_item", 403);
  if (x.status !== "pending") throw new Fail("already_reviewed");
  const owner = getStaff(db, x.discord_id);
  if (actorRankIdx(actor) <= rankIndex(owner?.rank)) throw new Fail("forbidden", 403);
  const note = clean(body?.note, 500) || null;
  if (body?.action === "reject") {
    if (!note) throw new Fail("note_required");
    db.prepare("UPDATE staff_excuses SET status = 'rejected', reviewed_by = ?, reviewed_id = ?, reviewed_at = ?, review_note = ? WHERE id = ?").run(actor.name, String(actor.id), now, note, x.id);
  } else if (body?.action === "approve") {
    db.prepare("UPDATE staff_excuses SET status = 'approved', reviewed_by = ?, reviewed_id = ?, reviewed_at = ?, review_note = ? WHERE id = ?").run(actor.name, String(actor.id), now, note, x.id);
    applyApproval(db, settings, x, owner);
  } else throw new Fail("bad_action");
  audit(db, actor, `excuse.${body.action}`, nameOf(db, x.discord_id), { id: x.id, [x.scope === "week" ? "semana" : "mes"]: x.period, note });
  return { ok: true };
}

// El Admin corrige cualquier excusa: tipo y periodo, días de ausencia, motivo, prueba, respuesta y estado.
// Una aprobada no puede volver atrás (ya quitó faltas); una pendiente o rechazada sí puede aprobarse aquí.
export function editExcuse(db, cfg, actor, body, now = Date.now()) {
  if (actor.role !== "admin") throw new Fail("forbidden", 403);
  const settings = getStaffSettings(db, cfg);
  const x = db.prepare("SELECT * FROM staff_excuses WHERE id = ?").get(Number(body?.id));
  if (!x) throw new Fail("not_found", 404);
  const scope = body?.scope ?? x.scope;
  const period = checkPeriod(scope, clean(body?.period ?? x.period, 10));
  const reason = clean(body?.reason ?? x.reason, 800);
  if (reason.length < 15) throw new Fail("reason_short");
  const keepAway = body?.awayFrom === undefined && body?.awayTo === undefined;
  const away = awayDays(keepAway ? { awayFrom: x.away_from || "", awayTo: x.away_to || "" } : body, excuseRange(scope, period));
  const status = body?.status ?? x.status;
  if (!["pending", "approved", "rejected"].includes(status)) throw new Fail("bad_action");
  if (x.status === "approved" && status !== "approved") throw new Fail("approved_locked");
  const note = body?.note === undefined ? x.review_note : clean(body.note, 500) || null;
  if (status === "rejected" && !note) throw new Fail("note_required");
  const moved = scope !== x.scope || period !== x.period;
  if (status !== "rejected" && db.prepare("SELECT 1 FROM staff_excuses WHERE discord_id = ? AND scope = ? AND period = ? AND status IN ('pending','approved') AND id != ?").get(x.discord_id, scope, period, x.id)) throw new Fail("already_pending");
  const url = body?.url === undefined ? x.url : httpUrl(body.url) || null;
  const reviewed = status !== x.status;
  db.prepare(`UPDATE staff_excuses SET scope = ?, period = ?, reason = ?, url = ?, away_from = ?, away_to = ?, status = ?, review_note = ?, edited_by = ?, edited_at = ?
    ${reviewed ? ", reviewed_by = ?, reviewed_id = ?, reviewed_at = ?" : ""} WHERE id = ?`)
    .run(scope, period, reason, url, away.from, away.to, status, note, actor.name, now, ...(reviewed ? [actor.name, String(actor.id), now] : []), x.id);
  // Aprobada ahora, o aprobada que pasa a otro periodo: se aplican los efectos al periodo nuevo.
  if (status === "approved" && (reviewed || moved)) applyApproval(db, settings, { ...x, scope, period }, getStaff(db, x.discord_id));
  const diff = {};
  if (moved) diff.periodo = `${x.scope}:${x.period} → ${scope}:${period}`;
  if (away.from !== x.away_from || away.to !== x.away_to) diff.ausencia = away.from ? `${away.from} a ${away.to}` : "sin días";
  if (reason !== x.reason) diff.motivo = "editado";
  if (reviewed) diff.estado = `${x.status} → ${status}`;
  audit(db, actor, "excuse.edit", nameOf(db, x.discord_id), { id: x.id, ...diff, note });
  return { ok: true, range: excuseRange(scope, period) };
}

// ---------- Ascensos: requisitos ----------
export function promotionStatus(db, settings, s, now = Date.now()) {
  const next = RANK_KEYS[rankIndex(s.rank)];
  if (!next) return { next: null, eligible: false, checks: [] };
  const rule = settings.promotion[next];
  const since = s.rank_changed_at || s.joined_at;
  const days = Math.floor((now - since) / DAY);
  const cur = taskProgress(db, s, monthOf(now), settings);
  const last = db.prepare("SELECT performance FROM staff_month_results WHERE discord_id = ? AND evaluated_at >= ? ORDER BY month DESC LIMIT 1").get(s.discord_id, since);
  const perf = Math.max(cur.performance, last?.performance || 0);
  const months = db.prepare("SELECT month, complete FROM staff_month_results WHERE discord_id = ? AND evaluated_at >= ? ORDER BY month DESC LIMIT ?").all(s.discord_id, since, Math.max(1, rule.completeMonths));
  let streak = 0;
  for (const r of months) { if (r.complete) streak++; else break; }
  const checks = [
    { label: `${rule.minDays} días en tu rango`, ok: days >= rule.minDays, detail: `llevas ${days}` },
    { label: "Cuotas obligatorias cumplidas (este mes o el anterior)", ok: cur.complete || Boolean(months[0]?.complete), detail: `este mes vas en ${cur.percent} %` },
    { label: `Desempeño de ${rule.minPerformance} % en las tareas opcionales`, ok: perf >= rule.minPerformance, detail: `tienes ${perf} % (este mes o el anterior)` },
  ];
  if (rule.completeMonths > 0) checks.push({ label: `${rule.completeMonths} mes(es) cumplidos seguidos`, ok: streak >= rule.completeMonths, detail: `tienes ${streak}` });
  if (s.strikes > 0) checks.push({ label: "Sin meses sin cumplir", ok: false, detail: `tienes ${s.strikes}` });
  return { next, eligible: checks.every((c) => c.ok), checks, rule };
}

// ---------- Reportes del juego ----------
export function recordReport(db, body, now = Date.now()) {
  const reporterId = Number(body?.reporterId), targetId = Number(body?.targetId);
  if (!Number.isSafeInteger(reporterId) || !Number.isSafeInteger(targetId) || reporterId <= 0 || targetId <= 0) return { ok: false, error: "bad_request" };
  const reason = clean(body?.reason, 300);
  if (reason.length < 4) return { ok: false, error: "bad_reason" };
  const recent = db.prepare("SELECT COUNT(*) AS n FROM reports WHERE reporter_id = ? AND created_at > ?").get(reporterId, now - 3_600_000).n;
  if (recent >= 30) return { ok: false, error: "slow_down" };
  const info = db.prepare("INSERT INTO reports (reporter_id, reporter_name, target_id, target_name, reason, online, job_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(reporterId, clean(body?.reporterName, 20) || String(reporterId), targetId, clean(body?.targetName, 20) || String(targetId), reason, body?.online ? 1 : 0,
      typeof body?.jobId === "string" ? body.jobId.replace(/[^A-Za-z0-9-]/g, "").slice(0, 64) : null, now);
  return { ok: true, id: Number(info.lastInsertRowid) };
}

export function reportsList(db, status = "open") {
  const rows = status === "all" ? db.prepare("SELECT * FROM reports ORDER BY id DESC LIMIT 200").all() : db.prepare("SELECT * FROM reports WHERE status = ? ORDER BY id DESC LIMIT 200").all(status);
  return rows.map((r) => ({ ...r, previous: db.prepare("SELECT COUNT(*) AS n FROM reports WHERE target_id = ? AND id != ?").get(r.target_id, r.id).n }));
}

export function reviewReport(db, actor, body, now = Date.now()) {
  if (actorRankIdx(actor) < 2) throw new Fail("forbidden", 403);
  const r = db.prepare("SELECT * FROM reports WHERE id = ?").get(Number(body?.id));
  if (!r) throw new Fail("not_found", 404);
  if (r.status !== "open") throw new Fail("already_reviewed");
  const status = { resolve: "resolved", dismiss: "dismissed" }[body?.action];
  if (!status) throw new Fail("bad_action");
  const note = clean(body?.note, 500);
  if (!note) throw new Fail("note_required");
  db.prepare("UPDATE reports SET status = ?, resolved_by = ?, resolved_id = ?, resolved_at = ?, note = ? WHERE id = ?").run(status, actor.name, String(actor.id), now, note, r.id);
  audit(db, actor, `report.${body.action}`, `${r.target_name} (${r.target_id})`, { id: r.id, reportó: r.reporter_name, note });
  return { ok: true };
}

// ---------- Estado de un miembro y panel del staff ----------
export function myStaffState(db, cfg, user, now = Date.now()) {
  const settings = getStaffSettings(db, cfg);
  const s = getStaff(db, user.id);
  const m = monthOf(now);
  const base = { staff: s ? { rank: s.rank, linkStatus: s.link_status, legacy: !!s.legacy, roblox: s.roblox_user_id ? { userId: s.roblox_user_id, name: s.roblox_name } : null, joinedAt: s.joined_at, strikes: s.strikes, publicProfile: s.public_profile !== 0 } : null,
    application: myStaffApplication(db, user.id), discordRank: user.roles.staffDiscord, linkDeadline: cfg.staff.linkDeadline };
  if (!activeStaff(s)) return base;
  return {
    ...base,
    current: taskProgress(db, s, m, settings),
    previous: taskProgress(db, s, prevMonth(m), settings),
    week: weekStatus(db, settings, s, weekOf(now), now),
    promotion: promotionStatus(db, settings, s, now),
    removalDueAt: s.removal_due_at || null,
    excuses: db.prepare("SELECT id, scope, period, reason, url, away_from AS awayFrom, away_to AS awayTo, status, review_note AS reviewNote, reviewed_by AS reviewedBy, reviewed_at AS reviewedAt, edited_at AS editedAt, created_at AS createdAt FROM staff_excuses WHERE discord_id = ? ORDER BY id DESC LIMIT 100").all(s.discord_id)
      .map((x) => ({ ...x, range: excuseRange(x.scope, x.period) })),
    excuseOptions: excuseOptions(settings, s, now),
    excuseRules: { days: settings.rules.excuseDays, maxPerYear: settings.rules.maxExcusesPerYear, usedThisYear: db.prepare("SELECT COUNT(*) AS n FROM staff_excuses WHERE discord_id = ? AND status = 'approved' AND substr(period, 1, 4) = ?").get(s.discord_id, dayKey(now).slice(0, 4)).n },
    evidences: db.prepare("SELECT id, task, month, amount, approved, url, file, note, status, review_note AS reviewNote, created_at AS createdAt FROM staff_evidence WHERE discord_id = ? ORDER BY id DESC LIMIT 40").all(s.discord_id),
    promotions: db.prepare("SELECT id, from_rank AS fromRank, to_rank AS toRank, status, reason, review_note AS note, created_at AS createdAt FROM staff_promotions WHERE discord_id = ? ORDER BY id DESC LIMIT 10").all(s.discord_id),
    notices: db.prepare("SELECT kind, param, created_at AS createdAt FROM notices WHERE roblox_user_id = ? AND kind LIKE 'staff_%' ORDER BY id DESC LIMIT 10").all(s.roblox_user_id),
  };
}

export function staffDashboard(db, cfg, now = Date.now()) {
  const settings = getStaffSettings(db, cfg);
  const m = monthOf(now);
  const onlineCut = now - 3 * 60_000;
  const rows = db.prepare(`SELECT s.*, d.username, d.global_name, d.avatar AS d_avatar, p.last_seen, p.level, p.staff_tier FROM staff s
    LEFT JOIN discord_users d ON d.id = s.discord_id LEFT JOIN players p ON p.user_id = s.roblox_user_id ORDER BY s.rank DESC, s.roblox_name`).all();
  const today = dayKey(now);
  const week0 = dayKey(now - 6 * DAY);
  const members = rows.map((s) => {
    const isActive = s.link_status === "approved" && RANK_KEYS.includes(s.rank);
    const prog = isActive ? taskProgress(db, s, m, settings) : null;
    const wk = isActive ? weekStatus(db, settings, s, weekOf(now), now) : null;
    const t = s.roblox_user_id ? db.prepare("SELECT COALESCE(SUM(CASE WHEN day = ? THEN seconds END),0) AS today, COALESCE(SUM(seconds),0) AS week, COALESCE(SUM(afk_seconds),0) AS afkWeek FROM staff_days WHERE user_id = ? AND day >= ?").get(today, s.roblox_user_id, week0) : {};
    return {
      discordId: s.discord_id, discord: s.global_name ? `${s.global_name} (@${s.username})` : s.username ? `@${s.username}` : `#${s.discord_id}`,
      roblox: s.roblox_user_id ? { userId: s.roblox_user_id, name: s.roblox_name } : null,
      rank: s.rank, linkStatus: s.link_status, legacy: !!s.legacy, joinedAt: s.joined_at, strikes: s.strikes,
      gameRank: s.staff_tier ? RANK_KEYS[s.staff_tier - 1] : s.staff_tier === 0 ? "None" : null,
      online: Boolean(s.last_seen && s.last_seen > onlineCut), lastSeen: s.last_seen, level: s.level,
      hoursToday: Math.round((t.today || 0) / 360) / 10, hoursWeek: Math.round((t.week || 0) / 360) / 10, afkWeek: Math.round((t.afkWeek || 0) / 360) / 10,
      progress: prog ? { percent: prog.percent, performance: prog.performance, done: prog.done, required: prog.required, complete: prog.complete, excused: prog.excused, tasks: prog.tasks, activity: prog.activity } : null,
      week: wk, removalDueAt: s.removal_due_at || null,
    };
  });
  const active = members.filter((x) => x.linkStatus === "approved" && RANK_KEYS.includes(x.rank));
  // Cobertura por hora del día (últimos 14 días): minutos promedio de staff conectado vs jugadores.
  const since = hourKey(now - 14 * DAY);
  const staffByHour = Array.from({ length: 24 }, () => 0);
  for (const r of db.prepare("SELECT substr(hour, 12, 2) AS h, SUM(seconds) AS s FROM staff_hours WHERE hour >= ? GROUP BY h").all(since)) staffByHour[Number(r.h)] = Math.round(r.s / 60 / 14);
  const playersByHour = Array.from({ length: 24 }, () => 0);
  for (const r of db.prepare("SELECT substr(hour, 12, 2) AS h, SUM(players) AS p, COUNT(DISTINCT substr(hour, 1, 10)) AS d FROM pull_hours WHERE hour >= ? GROUP BY h").all(since)) playersByHour[Number(r.h)] = Math.round(r.p / Math.max(1, r.d));
  const reports = db.prepare("SELECT SUM(status = 'open') AS open, SUM(status != 'open' AND resolved_at >= ?) AS closedMonth, AVG(CASE WHEN status != 'open' AND resolved_at >= ? THEN resolved_at - created_at END) AS avgMs FROM reports").get(monthStartMs(m), monthStartMs(m));
  healLegacyLists(db);
  const legacyDiscord = db.prepare("SELECT * FROM staff_legacy_discord ORDER BY status, rank DESC").all();
  const legacyGame = db.prepare("SELECT l.*, p.last_seen FROM staff_legacy_game l LEFT JOIN players p ON p.user_id = l.roblox_user_id ORDER BY l.status, l.staff_tier DESC").all();
  return {
    month: m,
    summary: {
      total: active.length, byRank: Object.fromEntries(RANK_KEYS.map((k) => [k, active.filter((x) => x.rank === k).length])),
      online: active.filter((x) => x.online).length,
      complete: active.filter((x) => x.progress?.complete).length,
      atRisk: active.filter((x) => x.progress && !x.progress.complete && x.progress.percent < settings.rules.warnPercent).length,
      weekMet: active.filter((x) => x.week?.met).length,
      discordHoursMonth: Math.round(active.reduce((a, x) => a + (x.progress?.activity.discordHours || 0), 0) * 10) / 10,
      removalsPending: active.filter((x) => x.removalDueAt).length,
      hoursWeek: Math.round(active.reduce((a, x) => a + x.hoursWeek, 0) * 10) / 10,
      reportsOpen: reports.open || 0, reportsClosedMonth: reports.closedMonth || 0, reportAvgHours: reports.avgMs ? Math.round(reports.avgMs / 360_000) / 10 : null,
      pendingLinks: members.filter((x) => x.linkStatus === "pending").length,
      legacyPending: legacyDiscord.filter((x) => x.status === "pending").length + legacyGame.filter((x) => x.status === "notified").length,
      linkDeadline: cfg.staff.linkDeadline,
    },
    coverage: { staffMinutes: staffByHour, players: playersByHour },
    members, legacyDiscord, legacyGame,
    promotions: db.prepare("SELECT * FROM staff_promotions WHERE status = 'pending' ORDER BY id").all().map((p) => {
      const s = getStaff(db, p.discord_id);
      return { ...p, user: getDiscordUser(db, p.discord_id), check: s && activeStaff(s) ? promotionStatus(db, settings, s, now) : null };
    }),
  };
}
