// Invitaciones al staff por enlace (2026-12-11).
// Un Moderator o el Admin crea un enlace privado para un rango (Helper o Moderator Jr; Moderator solo el Admin).
// La persona lo abre, entra con Discord (tiene que estar en el servidor y tener su Roblox vinculado al panel)
// y con un clic queda en el staff con ese rango: rango en la página, rol en Discord (bot) y tag en el juego
// (kind "staffset"), sin llenar el formulario. Un solo uso, vence (72 h por defecto) y solo se guarda el hash.
// Si ya es staff de un rango menor, el enlace lo asciende; si ya tiene ese rango o uno mayor, no cambia nada.
import { randomBytes, createHash } from "node:crypto";
import { Fail, audit, getDiscordUser, syncAccount } from "./creators.js";
import { getStaff, setStaffRank, actorRankIdx } from "./staff.js";
import { RANK_KEYS, rankIndex } from "./staffProgram.js";

const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
const clean = (v, max) => (typeof v === "string" ? v.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
export const INVITE_DEFAULT_HOURS = 72;
export const INVITE_MAX_HOURS = 24 * 14;
const RANK_NAME = { Helper: "Helper", ModeratorJr: "Moderator Jr", Moderator: "Moderator" };

// ¿Puede este actor invitar a ese rango? Admin: cualquiera. Moderator: Helper o Moderator Jr.
export function canInvite(actor, rank) {
  if (!RANK_KEYS.includes(rank)) return false;
  if (actor.role === "admin") return true;
  if (rank === "Moderator") return false;
  return actorRankIdx(actor) >= 3;
}

export function createInvite(db, cfg, actor, body, now = Date.now()) {
  const rank = String(body?.rank || "");
  if (!RANK_KEYS.includes(rank)) throw new Fail("bad_rank");
  if (!canInvite(actor, rank)) throw new Fail("admin_only", 403);
  const hours = Math.min(INVITE_MAX_HOURS, Math.max(1, Math.round(Number(body?.hours) || INVITE_DEFAULT_HOURS)));
  const note = clean(body?.note, 120) || null;
  const token = randomBytes(24).toString("base64url");
  const info = db.prepare("INSERT INTO staff_invites (token_hash, rank, note, created_by, created_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(sha(token), rank, note, actor.name, String(actor.id), now, now + hours * 3_600_000);
  audit(db, actor, "invite.create", RANK_NAME[rank], { id: Number(info.lastInsertRowid), para: note, horas: hours });
  return { ok: true, id: Number(info.lastInsertRowid), url: `${cfg.siteUrl}/creadores/panel/?invitacion=${token}`, expiresAt: now + hours * 3_600_000, rank };
}

function expireOld(db, now) {
  db.prepare("UPDATE staff_invites SET status = 'expired' WHERE status = 'active' AND expires_at <= ?").run(now);
}

export function listInvites(db, now = Date.now()) {
  expireOld(db, now);
  return db.prepare("SELECT id, rank, note, created_by AS createdBy, created_at AS createdAt, expires_at AS expiresAt, status, used_name AS usedName, used_by AS usedBy, used_at AS usedAt, revoked_by AS revokedBy, revoked_at AS revokedAt FROM staff_invites ORDER BY id DESC LIMIT 100").all();
}

export function revokeInvite(db, actor, id, now = Date.now()) {
  const inv = db.prepare("SELECT * FROM staff_invites WHERE id = ?").get(Number(id));
  if (!inv || inv.status !== "active") throw new Fail("not_active");
  if (!canInvite(actor, inv.rank) && inv.created_id !== String(actor.id)) throw new Fail("admin_only", 403);
  db.prepare("UPDATE staff_invites SET status = 'revoked', revoked_by = ?, revoked_at = ? WHERE id = ?").run(actor.name, now, inv.id);
  audit(db, actor, "invite.revoke", RANK_NAME[inv.rank], { id: inv.id });
  return { ok: true };
}

function findActive(db, token, now) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new Fail("invite_invalid", 404);
  expireOld(db, now);
  const inv = db.prepare("SELECT * FROM staff_invites WHERE token_hash = ?").get(sha(token));
  if (!inv || inv.status !== "active") throw new Fail("invite_invalid", 404);
  return inv;
}

// Lo que ve la persona antes de aceptar.
export function peekInvite(db, token, user, now = Date.now()) {
  const inv = findActive(db, token, now);
  const s = getStaff(db, user.id);
  const current = s && s.link_status === "approved" && s.rank !== "None" ? s.rank : null;
  return { rank: inv.rank, rankName: RANK_NAME[inv.rank], createdBy: inv.created_by, expiresAt: inv.expires_at, note: inv.note, current,
    alreadyHigher: Boolean(current && rankIndex(current) >= rankIndex(inv.rank)) };
}

// Acepta: crea (o asciende) al miembro del staff. Devuelve el trabajo de roles de Discord.
export function acceptInvite(db, token, user, now = Date.now()) {
  const inv = findActive(db, token, now);
  if (!user.roblox?.userId) throw new Fail("link_roblox", 403);
  const rid = Number(user.roblox.userId);
  const s = getStaff(db, user.id);
  const current = s && s.link_status === "approved" && s.rank !== "None" ? s.rank : null;
  if (current && rankIndex(current) >= rankIndex(inv.rank)) throw new Fail("already_staff");
  const taken = db.prepare("SELECT 1 FROM staff WHERE roblox_user_id = ? AND link_status = 'approved' AND rank != 'None' AND discord_id != ?").get(rid, String(user.id));
  if (taken) throw new Fail("roblox_taken");
  const by = { id: inv.created_id, name: `${inv.created_by} (invitación)`, role: "moderator" };
  if (!current) {
    const p = db.prepare("SELECT name, display_name FROM players WHERE user_id = ?").get(rid) || { name: user.roblox.name, display_name: user.roblox.displayName || user.roblox.name };
    db.prepare(`INSERT INTO staff (discord_id, roblox_user_id, roblox_name, roblox_display, rank, link_status, joined_at, reviewed_by, reviewed_at, note)
      VALUES (?, ?, ?, ?, 'None', 'approved', ?, ?, ?, 'invitación')
      ON CONFLICT(discord_id) DO UPDATE SET roblox_user_id = excluded.roblox_user_id, roblox_name = excluded.roblox_name, roblox_display = excluded.roblox_display,
        rank = 'None', link_status = 'approved', joined_at = excluded.joined_at, strikes = 0, eval_month = NULL, warn_month = NULL, removal_due_at = NULL,
        reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at, note = excluded.note`)
      .run(String(user.id), rid, p.name, p.display_name, now, inv.created_by, now);
    syncAccount(db, String(user.id), rid, now);
  }
  const job = setStaffRank(db, by, String(user.id), inv.rank, null, now);
  // Si tenía una solicitud de Helper abierta, queda resuelta por la invitación.
  db.prepare("UPDATE staff_applications SET status = 'approved', reviewed_by = ?, reviewed_at = ?, review_note = 'Entró con una invitación' WHERE discord_id = ? AND status IN ('pending','contacted')")
    .run(inv.created_by, now, String(user.id));
  const u = getDiscordUser(db, user.id);
  const who = u ? (u.globalName ? `${u.globalName} (@${u.username})` : `@${u.username}`) : `#${user.id}`;
  db.prepare("UPDATE staff_invites SET status = 'used', used_by = ?, used_name = ?, used_at = ? WHERE id = ?").run(String(user.id), `${who} · Roblox @${user.roblox.name}`, now, inv.id);
  audit(db, { id: user.id, name: who, role: "user" }, "invite.accept", RANK_NAME[inv.rank], { id: inv.id, invitó: inv.created_by, roblox: `${user.roblox.name} (${rid})`, antes: current });
  return { ok: true, rank: inv.rank, job, from: current };
}
