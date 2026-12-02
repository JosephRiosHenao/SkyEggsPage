// Avisos del portal del evento de Krampus (Navidad 2026) en el canal de huevos de Discord.
// El juego (KrampusEventService del place principal) manda POST /api/game/event-portal una sola vez por
// hora y tipo (lo decide un DataStore entre servidores), con:
//   { key: "<kind>_<hour>", kind: "soon" | "open" | "closing", hour, text, opensIn, closesIn, placeId, eventPlaceId }
//
// UN SOLO MENSAJE (2026-12-02): antes cada tipo publicaba un mensaje nuevo (3 por hora). Ahora hay un único
// mensaje "vivo" en el canal que se EDITA con cada aviso (soon → open → closing → closed) y con cada hora nueva:
// - El estado del mensaje vivo se guarda en `settings` (clave event_portal_live).
// - Al pasar la hora de cierre, el temporizador de la página (`closePortalMessage`) lo edita a "cerrado" con la
//   próxima apertura. El juego no avisa del cierre; se calcula con la duración de la ventana.
// - Discord no notifica las ediciones. Para que @Egg Ping suene al abrir, el aviso `open` publica el mensaje de
//   nuevo (con ping) y borra el anterior; el canal sigue teniendo un único mensaje de Krampus.
//   `EVENT_PORTAL_PING=false` lo deja como edición pura (sin ping y sin mensajes nuevos).
// - Se deduplica por `key` (tabla event_portal_posts): reintentos del juego no repiten nada. Un aviso viejo que
//   llega tarde (por ejemplo un `soon` después del `open` de la misma hora) se ignora.
// - Texto público en inglés (igual que las alertas de huevos). Horas con <t:...:R> para que cada uno las vea
//   en su zona horaria y la cuenta atrás se mueva sola.
import { sendMessage, editMessage, deleteMessage, linkButton, row, safe, isSnowflake } from "./bot.js";
import { botEnabled } from "./discord.js";

const KINDS = new Set(["soon", "open", "closing"]);
const RANK = { soon: 1, open: 2, closing: 3 };
const MAIN_PLACE_ID = 77372347150746;
// Iguales a KrampusEventService (PeriodSeconds / OpenSeconds). El juego puede mandarlos si cambian.
const PERIOD_SECONDS = 3600;
const OPEN_SECONDS = 900;
const LIVE_KEY = "event_portal_live";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v, max = 200) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");

export function buildPortalMessage(cfg, p, now = Date.now()) {
  const nowS = Math.floor(now / 1000);
  const opensAt = num(p.opensAt) ?? nowS + Math.max(0, num(p.opensIn) || 0);
  const closesAt = num(p.closesAt) ?? nowS + Math.max(0, num(p.closesIn) || 0);
  const placeId = num(p.placeId) || MAIN_PLACE_ID;
  const ping = p.kind === "open" && p.ping !== false && isSnowflake(cfg.discord.eggPingRole) ? cfg.discord.eggPingRole : null;
  const embed = { footer: { text: "Sky Eggs · Krampus event" }, timestamp: new Date(now).toISOString() };
  if (p.kind === "soon") {
    embed.color = 0xf59e0b;
    embed.title = "🎄 The Krampus portal opens soon!";
    embed.description = `The portal in the **Lobby** opens <t:${opensAt}:R> (<t:${opensAt}:t>) for 15 minutes.\nDefeat Krampus to win **Christmas Limited** eggs!`;
  } else if (p.kind === "open") {
    embed.color = 0xdc2626;
    embed.title = "🎅 The Krampus portal is OPEN!";
    embed.description = `Go to the **Lobby** now: the portal closes <t:${closesAt}:R>.\nYou can enter **once per hour**. Defeat Krampus to win **Christmas Limited** eggs!`;
  } else if (p.kind === "closed") {
    const next = num(p.nextOpensAt) ?? opensAt;
    embed.color = 0x64748b;
    embed.title = "🔒 The Krampus portal is closed";
    embed.description = `The next window opens <t:${next}:R> (<t:${next}:t>).\nDefeat Krampus to win **Christmas Limited** eggs!`;
  } else {
    embed.color = 0x7c3aed;
    embed.title = "⏳ The Krampus portal closes soon!";
    embed.description = `Last chance: the portal in the **Lobby** closes <t:${closesAt}:R>. Hurry!`;
  }
  const text = p.kind === "closed" ? "" : str(p.text);
  if (text) embed.fields = [{ name: "In game", value: safe(text, 200) }];
  return {
    // "" al editar: quita el ping de la versión anterior (undefined lo dejaría como estaba).
    content: ping ? `<@&${ping}> 🎅 **Krampus event** is open!` : p.edit ? "" : undefined,
    allowed_mentions: { parse: [], roles: ping ? [ping] : [] },
    embeds: [embed],
    components: [row(linkButton("Play Sky Eggs", `https://www.roblox.com/games/${placeId}`, "🎮"))],
  };
}

// ---------- Mensaje vivo ----------
export function readLive(db) {
  try { return JSON.parse(db.prepare("SELECT value FROM settings WHERE key = ?").get(LIVE_KEY)?.value || "null"); } catch { return null; }
}
function writeLive(db, live, now) {
  if (!live) { db.prepare("DELETE FROM settings WHERE key = ?").run(LIVE_KEY); return; }
  db.prepare(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES (?, ?, 'sistema', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(LIVE_KEY, JSON.stringify(live), now);
}

// Publica o edita el mensaje vivo. Devuelve { ok, error? } y deja `live` actualizado si salió bien.
async function publish(cfg, live, payload, { fresh, fetchImpl }) {
  const channel = cfg.discord.eggChannel;
  let old = live && live.message && live.channel === channel ? live : null;
  if (old && !fresh) {
    const r = await editMessage(cfg, old.channel, old.message, { ...payload, content: payload.content ?? "" }, { fetchImpl });
    if (r.ok) return { ok: true, id: old.message };
    if (r.status !== 404) return { ok: false, status: r.status, message: r.body?.message || "" };
    old = null; // alguien lo borró a mano: se publica uno nuevo
  }
  const r = await sendMessage(cfg, channel, payload, { fetchImpl });
  if (!r.ok) return { ok: false, status: r.status, message: r.body?.message || "" };
  // Mensaje nuevo (con ping): el anterior sobra.
  if (live?.message && old) await deleteMessage(cfg, live.channel, live.message, { fetchImpl }).catch(() => null);
  return { ok: true, id: r.body.id };
}

// Devuelve { ok, sent?, edited?, duplicate?, reason? }.
export async function receivePortalNotice(db, cfg, body, fetchImpl = fetch, log = console, now = Date.now()) {
  const kind = str(body?.kind, 20);
  const hour = num(body?.hour);
  if (!KINDS.has(kind) || hour === null) return { ok: false, error: "bad_notice" };
  const key = str(body?.key, 60) || `${kind}_${hour}`;
  const inserted = db.prepare("INSERT OR IGNORE INTO event_portal_posts (notice_key, kind, hour, created_at) VALUES (?, ?, ?, ?)")
    .run(key, kind, hour, now).changes;
  if (!inserted) return { ok: true, duplicate: true };
  if (!botEnabled(cfg) || !isSnowflake(cfg.discord.eggChannel)) return { ok: true, sent: false, reason: "off" };

  let live = readLive(db);
  // Aviso viejo que llega tarde (hora anterior, o un tipo anterior de la misma hora): no se retrocede.
  if (live && (hour < live.hour || (hour === live.hour && RANK[kind] <= RANK[live.kind]))) return { ok: true, sent: false, reason: "stale" };

  // Mensajes sueltos de la versión anterior (uno por tipo y hora): se borran la primera vez.
  if (!live) {
    for (const old of db.prepare("SELECT notice_key, channel_id, message_id FROM event_portal_posts WHERE message_id IS NOT NULL").all()) {
      await deleteMessage(cfg, old.channel_id, old.message_id, { fetchImpl }).catch(() => null);
      db.prepare("UPDATE event_portal_posts SET message_id = NULL WHERE notice_key = ?").run(old.notice_key);
    }
  }

  // Ventana de la hora: `soon` trae cuándo abre; `open` y `closing`, cuándo cierra.
  const nowS = Math.floor(now / 1000);
  const openSeconds = Math.min(Math.max(num(body?.openSeconds) || OPEN_SECONDS, 60), 3600);
  const periodSeconds = Math.min(Math.max(num(body?.periodSeconds) || PERIOD_SECONDS, openSeconds), 86_400);
  const opensAt = kind === "soon" ? nowS + Math.max(0, num(body?.opensIn) || 0) : nowS + Math.max(0, num(body?.closesIn) || 0) - openSeconds;
  const closesAt = opensAt + openSeconds;

  // Solo `open` vuelve a publicar (para que suene @Egg Ping). Con EVENT_PORTAL_PING=false todo es edición.
  const wantPing = kind === "open" && cfg.discord.eventPortalPing !== false && isSnowflake(cfg.discord.eggPingRole);
  const fresh = wantPing || !live;
  const payload = buildPortalMessage(cfg, { ...body, kind, ping: wantPing, edit: !fresh, opensAt, closesAt }, now);
  const r = await publish(cfg, live, payload, { fresh, fetchImpl });
  if (!r.ok) {
    db.prepare("UPDATE event_portal_posts SET post_error = ? WHERE notice_key = ?").run(`${r.status} ${r.message}`.slice(0, 200), key);
    log.warn(`[portal] no se pudo publicar ${key}: ${r.status} ${r.message}`);
    return { ok: true, sent: false, reason: `http_${r.status}` };
  }
  const edited = Boolean(live?.message && r.id === live.message);
  writeLive(db, { channel: cfg.discord.eggChannel, message: r.id, hour, kind, opensAt, closesAt, periodSeconds, closed: false }, now);
  return { ok: true, sent: !edited, edited };
}

// Lo llama el temporizador de la página cada minuto: cuando la ventana ya cerró, el mensaje pasa a "cerrado"
// con la próxima apertura (el juego no avisa del cierre). Devuelve true si editó.
export async function closePortalMessage(db, cfg, fetchImpl = fetch, log = console, now = Date.now()) {
  const live = readLive(db);
  if (!live || live.closed || !live.message || now / 1000 < live.closesAt) return false;
  if (!botEnabled(cfg)) return false;
  const nextOpensAt = live.opensAt + (live.periodSeconds || PERIOD_SECONDS);
  const payload = buildPortalMessage(cfg, { kind: "closed", nextOpensAt, edit: true }, now);
  const r = await editMessage(cfg, live.channel, live.message, payload, { fetchImpl });
  if (!r.ok && r.status !== 404) {
    log.warn(`[portal] no se pudo cerrar el mensaje: ${r.status} ${r.body?.message || ""}`);
    // Se reintenta en el siguiente minuto (error temporal de Discord).
    return false;
  }
  // 404: lo borraron a mano; el próximo aviso publicará uno nuevo.
  writeLive(db, r.ok ? { ...live, kind: "closing", closed: true } : null, now);
  return r.ok;
}
