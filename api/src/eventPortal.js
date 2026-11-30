// Avisos del portal del evento de Krampus (Navidad 2026) en el canal de huevos de Discord.
// El juego (KrampusEventService del place principal) manda POST /api/game/event-portal una sola vez por
// hora y tipo (lo decide un DataStore entre servidores), con:
//   { key: "<kind>_<hour>", kind: "soon" | "open" | "closing", hour, text, opensIn, closesIn, placeId, eventPlaceId }
// - Se deduplica por `key` (tabla event_portal_posts): reintentos del juego no repiten el mensaje.
// - Texto público en inglés (igual que las alertas de huevos). Hora con <t:...:R> para que cada uno la vea
//   en su zona horaria.
// - Solo "open" hace ping a @Egg Ping (3 pings por hora serían spam).
// - Al publicar, se borran los avisos de horas anteriores: en el canal queda solo el de la hora actual.
import { sendMessage, deleteMessage, linkButton, row, safe, isSnowflake } from "./bot.js";
import { botEnabled } from "./discord.js";

const KINDS = new Set(["soon", "open", "closing"]);
const MAIN_PLACE_ID = 77372347150746;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v, max = 200) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");

export function buildPortalMessage(cfg, p, now = Date.now()) {
  const opensAt = Math.floor(now / 1000) + Math.max(0, num(p.opensIn) || 0);
  const closesAt = Math.floor(now / 1000) + Math.max(0, num(p.closesIn) || 0);
  const placeId = num(p.placeId) || MAIN_PLACE_ID;
  const ping = p.kind === "open" && isSnowflake(cfg.discord.eggPingRole) ? cfg.discord.eggPingRole : null;
  const embed = { footer: { text: "Sky Eggs · Krampus event" }, timestamp: new Date(now).toISOString() };
  if (p.kind === "soon") {
    embed.color = 0xf59e0b;
    embed.title = "🎄 The Krampus portal opens soon!";
    embed.description = `The portal in the **Lobby** opens <t:${opensAt}:R> (<t:${opensAt}:t>) for 15 minutes.\nDefeat Krampus to win **Christmas Limited** eggs!`;
  } else if (p.kind === "open") {
    embed.color = 0xdc2626;
    embed.title = "🎅 The Krampus portal is OPEN!";
    embed.description = `Go to the **Lobby** now: the portal closes <t:${closesAt}:R>.\nYou can enter **once per hour**. Defeat Krampus to win **Christmas Limited** eggs!`;
  } else {
    embed.color = 0x7c3aed;
    embed.title = "⏳ The Krampus portal closes soon!";
    embed.description = `Last chance: the portal in the **Lobby** closes <t:${closesAt}:R>. Hurry!`;
  }
  const text = str(p.text);
  if (text) embed.fields = [{ name: "In game", value: safe(text, 200) }];
  return {
    content: ping ? `<@&${ping}> 🎅 **Krampus event** is open!` : undefined,
    allowed_mentions: { parse: [], roles: ping ? [ping] : [] },
    embeds: [embed],
    components: [row(linkButton("Play Sky Eggs", `https://www.roblox.com/games/${placeId}`, "🎮"))],
  };
}

// Devuelve { ok, sent?, duplicate?, reason? }.
export async function receivePortalNotice(db, cfg, body, fetchImpl = fetch, log = console, now = Date.now()) {
  const kind = str(body?.kind, 20);
  const hour = num(body?.hour);
  if (!KINDS.has(kind) || hour === null) return { ok: false, error: "bad_notice" };
  const key = str(body?.key, 60) || `${kind}_${hour}`;
  const inserted = db.prepare("INSERT OR IGNORE INTO event_portal_posts (notice_key, kind, hour, created_at) VALUES (?, ?, ?, ?)")
    .run(key, kind, hour, now).changes;
  if (!inserted) return { ok: true, duplicate: true };
  if (!botEnabled(cfg) || !isSnowflake(cfg.discord.eggChannel)) return { ok: true, sent: false, reason: "off" };

  // Limpieza: avisos de horas anteriores. "soon" ya llega con el número de la hora que va a abrir, así que
  // el "soon" de la hora 11 (mandado durante la hora 10) borra soon/open/closing de la hora 10.
  for (const old of db.prepare("SELECT notice_key, channel_id, message_id FROM event_portal_posts WHERE hour < ? AND message_id IS NOT NULL").all(hour)) {
    await deleteMessage(cfg, old.channel_id, old.message_id, { fetchImpl }).catch(() => null);
    db.prepare("UPDATE event_portal_posts SET message_id = NULL WHERE notice_key = ?").run(old.notice_key);
  }

  const r = await sendMessage(cfg, cfg.discord.eggChannel, buildPortalMessage(cfg, { ...body, kind }, now), { fetchImpl });
  if (!r.ok) {
    db.prepare("UPDATE event_portal_posts SET post_error = ? WHERE notice_key = ?").run(`${r.status} ${r.body?.message || ""}`.slice(0, 200), key);
    log.warn(`[portal] no se pudo publicar ${key}: ${r.status} ${r.body?.message || ""}`);
    return { ok: true, sent: false, reason: `http_${r.status}` };
  }
  db.prepare("UPDATE event_portal_posts SET channel_id = ?, message_id = ? WHERE notice_key = ?").run(cfg.discord.eggChannel, r.body.id, key);
  return { ok: true, sent: true };
}
