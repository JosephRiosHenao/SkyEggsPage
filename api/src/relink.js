// Re-vinculación de Discord (2026-12-02): el admin genera un enlace privado para alguien que perdió el acceso a su
// Discord. Con ese enlace la persona entra con su Discord NUEVO y la página mueve todo lo que tenía la cuenta vieja
// (creador, staff, evidencias, bonos, cuenta de Roblox…) a la cuenta nueva. Los roles de Discord los mueve el bot
// (los pone en la nueva y los quita de la vieja).
//
// Reglas:
// - Solo el admin crea y revoca enlaces. El enlace es de un solo uso, vence (24 h por defecto) y se guarda solo su hash.
// - Cada cuenta vieja tiene como máximo un enlace activo: crear otro revoca el anterior.
// - La cuenta nueva no puede tener ya su propio programa (creador o staff aprobado, evidencias…): no se mezclan dos
//   cuentas con historial. Tampoco se mueve una cuenta de admin.
// - Todo pasa en una transacción y queda en el Registro (audit).
import { randomBytes, createHash } from "node:crypto";
import { tx } from "./db.js";
import { Fail, audit } from "./creators.js";

export const RELINK_DEFAULT_HOURS = 24;
export const RELINK_MAX_HOURS = 168;
const sha = (s) => createHash("sha256").update(String(s)).digest("hex");
const isId = (v) => /^\d{5,25}$/.test(String(v ?? ""));

// Tablas que tienen una columna discord_id (dueño de los datos). `sessions` y `discord_users` se tratan aparte.
function ownedTables(db) {
  return db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()
    .map((t) => t.name)
    .filter((name) => !["sessions", "discord_users"].includes(name))
    .filter((name) => db.prepare(`PRAGMA table_info("${name}")`).all().some((c) => c.name === "discord_id"));
}

// ¿Qué tiene esta cuenta de Discord en la página?
export function accountSummary(db, discordId) {
  const id = String(discordId);
  const u = db.prepare("SELECT * FROM discord_users WHERE id = ?").get(id);
  if (!u) return null;
  const creator = db.prepare("SELECT link_status, tier FROM creators WHERE discord_id = ?").get(id);
  const staff = db.prepare("SELECT rank, link_status FROM staff WHERE discord_id = ?").get(id);
  const rows = {};
  for (const t of ownedTables(db)) {
    const n = db.prepare(`SELECT COUNT(*) AS n FROM "${t}" WHERE discord_id = ?`).get(id).n;
    if (n) rows[t] = n;
  }
  const creatorOn = creator?.link_status === "approved" && (creator.tier || "Creator") !== "None";
  const staffOn = staff?.link_status === "approved" && staff.rank !== "None";
  return {
    user: u, creator, staff, rows, creatorOn, staffOn,
    moderator: Boolean(u.is_mod) && !u.is_admin,
    // Con progreso propio (aprobado o con historial de trabajo): no se puede usar como cuenta NUEVA.
    hasProgram: creatorOn || staffOn || ["evidences", "claims", "bonuses", "specials", "staff_evidence", "staff_month_results"].some((t) => rows[t]),
    isEmpty: !Object.keys(rows).length && !u.is_mod,
  };
}

export function createRelink(db, cfg, actor, oldId, { hours, note } = {}, now = Date.now()) {
  if (!isId(oldId)) throw new Fail("bad_user");
  const sum = accountSummary(db, oldId);
  if (!sum) throw new Fail("unknown_user", 404);
  if (sum.user.is_admin) throw new Fail("cannot_relink_admin", 403);
  if (sum.isEmpty) throw new Fail("nothing_to_move");
  const h = Math.min(RELINK_MAX_HOURS, Math.max(1, Math.round(Number(hours) || RELINK_DEFAULT_HOURS)));
  const token = randomBytes(32).toString("base64url");
  const expiresAt = now + h * 3_600_000;
  const cleanNote = typeof note === "string" ? note.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 200) : "";
  const id = tx(db, () => {
    db.prepare("UPDATE discord_relinks SET revoked_at = ?, revoked_by = ? WHERE old_discord_id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?")
      .run(now, "reemplazado por otro enlace", String(oldId), now);
    const r = db.prepare("INSERT INTO discord_relinks (token_hash, old_discord_id, created_by, created_by_name, created_at, expires_at, note) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(sha(token), String(oldId), String(actor.id), actor.name, now, expiresAt, cleanNote || null);
    audit(db, actor, "relink.create", `#${oldId}`, { cuenta: nameOf(sum.user), horas: h, nota: cleanNote || null });
    return Number(r.lastInsertRowid);
  });
  return { id, token, url: `${cfg.siteUrl}/api/auth/relink?t=${token}`, expiresAt, hours: h };
}

// Fila del enlace si sirve (sin gastarlo), o null. Por hash (lo que guarda el estado de OAuth) o por el token.
export function peekRelinkHash(db, hash, now = Date.now()) {
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) return null;
  const r = db.prepare("SELECT * FROM discord_relinks WHERE token_hash = ?").get(hash);
  if (!r || r.used_at || r.revoked_at || r.expires_at <= now) return null;
  return r;
}
export function peekRelink(db, token, now = Date.now()) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  return peekRelinkHash(db, sha(token), now);
}
export const relinkHash = sha;

export function revokeRelink(db, actor, id, now = Date.now()) {
  const r = db.prepare("SELECT * FROM discord_relinks WHERE id = ?").get(Number(id));
  if (!r) throw new Fail("not_found", 404);
  if (r.used_at || r.revoked_at) throw new Fail("not_active");
  db.prepare("UPDATE discord_relinks SET revoked_at = ?, revoked_by = ? WHERE id = ?").run(now, actor.name, r.id);
  audit(db, actor, "relink.revoke", `#${r.old_discord_id}`, { enlace: r.id });
  return { ok: true };
}

const nameOf = (u) => (u.global_name ? `${u.global_name} (@${u.username})` : `@${u.username}`);

// Panel del admin: enlaces recientes y cuentas a las que se les puede generar uno.
export function relinkOverview(db, now = Date.now()) {
  const links = db.prepare(`SELECT r.*, o.username AS old_username, o.global_name AS old_global, n.username AS new_username, n.global_name AS new_global
    FROM discord_relinks r LEFT JOIN discord_users o ON o.id = r.old_discord_id LEFT JOIN discord_users n ON n.id = r.new_discord_id
    ORDER BY r.id DESC LIMIT 40`).all().map((r) => ({
    id: r.id, oldId: r.old_discord_id, oldName: nameOf({ username: r.old_username || r.old_discord_id, global_name: r.old_global }),
    newId: r.new_discord_id, newName: r.new_discord_id ? nameOf({ username: r.new_username || r.new_discord_id, global_name: r.new_global }) : null,
    createdBy: r.created_by_name, createdAt: r.created_at, expiresAt: r.expires_at, usedAt: r.used_at, revokedAt: r.revoked_at, note: r.note,
    status: r.used_at ? "used" : r.revoked_at ? "revoked" : r.expires_at <= now ? "expired" : "active",
  }));
  const accounts = db.prepare(`
    SELECT d.id, d.username, d.global_name, d.is_mod, d.roblox_user_id, p.name AS roblox_name,
           c.link_status AS creator_status, c.tier, s.rank AS staff_rank, s.link_status AS staff_status
    FROM discord_users d
    LEFT JOIN players p ON p.user_id = d.roblox_user_id
    LEFT JOIN creators c ON c.discord_id = d.id AND c.link_status IN ('approved', 'pending')
    LEFT JOIN staff s ON s.discord_id = d.id AND s.rank != 'None'
    WHERE d.is_admin = 0 AND (c.discord_id IS NOT NULL OR s.discord_id IS NOT NULL OR d.is_mod = 1)
    ORDER BY lower(COALESCE(d.global_name, d.username))`).all().map((r) => ({
    id: r.id, name: nameOf(r), robloxName: r.roblox_name || null, moderator: Boolean(r.is_mod),
    creator: r.creator_status ? { status: r.creator_status, tier: r.tier || "Creator" } : null,
    staff: r.staff_rank ? { rank: r.staff_rank, status: r.staff_status } : null,
  }));
  return { links, accounts };
}

// La persona abrió el enlace e inició sesión con su Discord NUEVO. Mueve todo y devuelve lo que falta por hacer en
// Discord. La cuenta nueva ya tiene que estar guardada en discord_users (login). Lanza Fail si no se puede.
export function completeRelink(db, tokenHash, newId, now = Date.now()) {
  return tx(db, () => {
    const link = peekRelinkHash(db, tokenHash, now);
    if (!link) throw new Fail("relink_invalid");
    const oldId = link.old_discord_id;
    const nid = String(newId);
    if (!isId(nid)) throw new Fail("bad_user");
    if (nid === oldId) throw new Fail("relink_same_account");
    const old = accountSummary(db, oldId);
    if (!old) throw new Fail("relink_invalid");
    if (old.user.is_admin) throw new Fail("cannot_relink_admin", 403);
    const nu = accountSummary(db, nid);
    if (!nu) throw new Fail("bad_user");
    if (nu.user.is_admin) throw new Fail("cannot_relink_admin", 403);
    if (nu.hasProgram) throw new Fail("relink_account_in_use");

    // 1) Todo lo que depende de discord_id pasa a la cuenta nueva (lo que la nueva tuviera suelto, p. ej. una
    //    solicitud pendiente o la bienvenida, se reemplaza por lo de la vieja).
    const moved = {};
    for (const t of ownedTables(db)) {
      const n = db.prepare(`UPDATE OR REPLACE "${t}" SET discord_id = ? WHERE discord_id = ?`).run(nid, oldId).changes;
      if (n) moved[t] = n;
    }
    // 2) Cuenta de Roblox: la de la vieja pasa a la nueva (el índice es único, así que primero se libera).
    const robloxId = old.user.roblox_user_id;
    db.prepare("UPDATE discord_users SET roblox_user_id = NULL, roblox_linked_at = NULL, is_creator = 0, is_mod = 0, staff_discord = NULL WHERE id = ?").run(oldId);
    if (robloxId) db.prepare("UPDATE discord_users SET roblox_user_id = ?, roblox_linked_at = ? WHERE id = ?").run(robloxId, now, nid);
    // 3) La cuenta vieja ya no entra: se cierran sus sesiones.
    db.prepare("DELETE FROM sessions WHERE discord_id = ?").run(oldId);
    db.prepare("UPDATE discord_relinks SET used_at = ?, new_discord_id = ? WHERE id = ?").run(now, nid, link.id);

    const newName = nameOf(nu.user);
    audit(db, { id: nid, name: newName, role: "user" }, "relink.complete", `#${oldId}`, {
      vieja: nameOf(old.user), nueva: newName, roblox: robloxId || null, creador: old.creatorOn ? old.creator.tier || "Creator" : null,
      staff: old.staffOn ? old.staff.rank : null, moderador: old.moderator, movido: Object.entries(moved).map(([t, n]) => `${t}:${n}`).join(" ") || null,
    });
    return { oldId, newId: nid, oldName: nameOf(old.user), newName, creator: old.creatorOn, staffRank: old.staffOn ? old.staff.rank : null, moderator: old.moderator, moved };
  });
}
