// Historial completo del panel (2026-12-11): todo lo que alguna vez se envió, no solo lo pendiente.
// Solicitudes de Helper y de creador, excusas, tareas del staff, ascensos, videos de creadores, bonos,
// reportes de jugadores e invitaciones. Con filtro por estado, búsqueda y páginas.
// Quién ve qué: Moderator Jr ve lo del staff que revisa (excusas, tareas, reportes); Moderator y Admin ven todo.
import { Fail, getDiscordUser } from "./creators.js";
import { actorRankIdx, excuseRange } from "./staff.js";

const clean = (v, max) => (typeof v === "string" ? v.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

// q: busca en el nombre de Discord, el usuario de Roblox y el texto. Cada tipo dice dónde.
const TYPES = {
  staff_applications: {
    label: "Solicitudes de Helper", min: 3, table: "staff_applications t",
    text: ["t.roblox_name", "t.answers", "t.review_note"],
    map: (r) => ({ roblox: { id: r.roblox_user_id, name: r.roblox_name }, answers: parse(r.answers, {}) }),
  },
  creator_applications: {
    label: "Solicitudes de creador", min: 3, table: "applications t",
    text: ["t.roblox_name", "t.about", "t.platforms", "t.email", "t.review_note"],
    map: (r) => ({ roblox: { id: r.roblox_user_id, name: r.roblox_name }, about: r.about, platforms: parse(r.platforms, []), sampleUrl: r.sample_url, email: r.email }),
  },
  excuses: {
    label: "Excusas del staff", min: 2, table: "staff_excuses t",
    text: ["t.reason", "t.review_note", "t.period"],
    map: (r) => ({ scope: r.scope, period: r.period, range: excuseRange(r.scope, r.period), awayFrom: r.away_from, awayTo: r.away_to, reason: r.reason, url: r.url }),
  },
  staff_evidence: {
    label: "Tareas del staff", min: 2, table: "staff_evidence t",
    text: ["t.task", "t.note", "t.review_note"],
    map: (r) => ({ task: r.task, month: r.month, amount: r.amount, approved: r.approved, url: r.url, file: r.file, note: r.note }),
  },
  promotions: {
    label: "Ascensos", min: 3, table: "staff_promotions t",
    text: ["t.reason", "t.review_note", "t.requested_by"],
    map: (r) => ({ from: r.from_rank, to: r.to_rank, requestedBy: r.requested_by, reason: r.reason }),
  },
  creator_evidence: {
    label: "Videos de creadores", min: 3, table: "evidences t",
    text: ["t.url", "t.title", "t.note", "t.review_note", "t.platform"],
    map: (r) => ({ platform: r.platform, url: r.url, title: r.title, views: r.views, autoViews: r.auto_views, note: r.note, publishedOn: r.published_on }),
  },
  bonuses: {
    label: "Bonos de Robux", min: 3, table: "bonuses t",
    text: ["t.note"], status: "t.status", created: "t.created_at",
    reviewed: (r) => ({ by: r.paid_by || r.admin_by || r.mod_by, at: r.paid_at || r.admin_at || r.mod_at, note: r.note }),
    map: (r) => ({ views: r.views, robux: r.robux, evidenceId: r.evidence_id }),
  },
  reports: {
    label: "Reportes de jugadores", min: 1, table: "reports t", owner: null,
    text: ["t.reporter_name", "t.target_name", "t.reason", "t.note"],
    reviewed: (r) => ({ by: r.resolved_by, at: r.resolved_at, note: r.note }),
    map: (r) => ({ caseId: r.case_id, reporter: { id: r.reporter_id, name: r.reporter_name }, target: { id: r.target_id, name: r.target_name }, reason: r.reason, category: r.category, verdict: r.verdict, rewarded: Boolean(r.reward_id) }),
  },
  invites: {
    label: "Invitaciones al staff", min: 3, table: "staff_invites t", owner: null,
    text: ["t.note", "t.created_by", "t.used_name"],
    reviewed: (r) => ({ by: r.used_name || r.revoked_by, at: r.used_at || r.revoked_at, note: null }),
    map: (r) => ({ rank: r.rank, note: r.note, createdBy: r.created_by, expiresAt: r.expires_at }),
  },
};

export const historyTypes = (actor) => Object.entries(TYPES).filter(([, t]) => actorRankIdx(actor) >= t.min).map(([key, t]) => ({ key, label: t.label }));

export function history(db, actor, { type, status = "all", q = "", page = 1 } = {}) {
  const T = TYPES[type];
  if (!T) throw new Fail("bad_action");
  if (actorRankIdx(actor) < T.min) throw new Fail("forbidden", 403);
  const where = [], args = [];
  if (status && status !== "all") { where.push(`${T.status || "t.status"} = ?`); args.push(String(status).slice(0, 20)); }
  const term = clean(q, 60).toLowerCase();
  if (term) {
    const ownerCol = T.owner === null ? null : "t.discord_id";
    const parts = T.text.map((c) => `LOWER(COALESCE(${c}, '')) LIKE ?`);
    T.text.forEach(() => args.push(`%${term}%`));
    if (ownerCol) {
      parts.push(`EXISTS (SELECT 1 FROM discord_users d WHERE d.id = ${ownerCol} AND (LOWER(d.username) LIKE ? OR LOWER(COALESCE(d.global_name, '')) LIKE ? OR d.id = ?))`);
      args.push(`%${term}%`, `%${term}%`, term);
    }
    if (/^\d+$/.test(term)) { parts.push("t.id = ?"); args.push(Number(term)); }
    where.push(`(${parts.join(" OR ")})`);
  }
  const W = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const per = 30;
  const p = Math.max(1, Math.min(500, Number(page) || 1));
  const total = db.prepare(`SELECT COUNT(*) AS n FROM ${T.table} ${W}`).get(...args).n;
  const rows = db.prepare(`SELECT t.* FROM ${T.table} ${W} ORDER BY t.id DESC LIMIT ? OFFSET ?`).all(...args, per, (p - 1) * per);
  const statuses = db.prepare(`SELECT ${T.status || "t.status"} AS s, COUNT(*) AS n FROM ${T.table} GROUP BY 1 ORDER BY 2 DESC`).all();
  const users = new Map();
  const who = (id) => {
    if (!id) return null;
    if (!users.has(id)) { const u = getDiscordUser(db, id); users.set(id, u ? { id, name: u.globalName || u.username, username: u.username, avatar: u.avatar || null } : { id, name: `#${id}` }); }
    return users.get(id);
  };
  const items = rows.map((r) => ({
    id: r.id, status: r.status, createdAt: r[T.created?.replace("t.", "") || "created_at"],
    owner: T.owner === null ? null : who(r.discord_id),
    review: T.reviewed ? T.reviewed(r) : { by: r.reviewed_by || null, at: r.reviewed_at || null, note: r.review_note || null },
    ...T.map(r),
  }));
  return { type, label: T.label, items, total, page: p, pages: Math.max(1, Math.ceil(total / per)), statuses };
}
