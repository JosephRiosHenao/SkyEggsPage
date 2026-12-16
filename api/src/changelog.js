// Changelog del juego y de la página (2026-12-11, pedido del dueño): cada cambio queda guardado en
// skyeggs.pro/changelog/ y se anuncia en Discord (canal DISCORD_CHANGELOG_CHANNEL) en inglés, con botones
// 🇪🇸 Español / 🇺🇸 English que responden en privado en el idioma que elija cada persona.
//
// Dos fuentes:
// - JUEGO: el script ChangelogReporter de cada place manda POST /api/game/version al arrancar un servidor
//   con { placeId, placeVersion, notes } (notes = módulo ChangelogNotes, bilingüe). La versión del servidor es
//   game.PlaceVersion. La primera vez que se ve un place solo se guarda como base (no se anuncia). Si varios
//   places se publican con las mismas notas (mismo Id), se juntan en una sola entrada. Sin notas nuevas
//   (republicar sin cambiar ChangelogNotes) queda una entrada genérica solo en la web, que el Admin puede
//   completar y anunciar desde el panel.
// - WEB: al desplegar un merge en main, el workflow manda los PR fusionados (`POST /api/game/web-release`, vía
//   src/changelog-post.js dentro del contenedor). Las notas salen del bloque <!-- changelog {...} --> del PR;
//   sin bloque, del título y las viñetas del cuerpo. Deduplica por número de PR.
//
// Versión de publicación: semver por pista (juego / web). La del juego la puede fijar ChangelogNotes.Version;
// si no, sube según `bump` (major | minor | patch). La web sube minor con ramas feat/ y patch con el resto.
import { sendMessage, editMessage, deleteMessage, actionButton, linkButton, row, ephemeral, langOf, safe } from "./bot.js";
import { botEnabled } from "./discord.js";

export const SECTIONS = [
  { key: "new", icon: "✨", en: "New", es: "Novedades" },
  { key: "improved", icon: "🚀", en: "Improvements", es: "Mejoras" },
  { key: "balance", icon: "⚖️", en: "Adjustments", es: "Ajustes" },
  { key: "fixed", icon: "🛠️", en: "Fixes", es: "Correcciones" },
  { key: "removed", icon: "🧹", en: "Removed", es: "Retirado" },
];
export const PLACES = {
  "77372347150746": { en: "Main game", es: "Juego principal" },
  "133190285552303": { en: "Trading Plaza", es: "Plaza de intercambio" },
  "76115974028314": { en: "Krampus", es: "Krampus" },
};
const TRACK = {
  game: { icon: "🎮", color: 0xffc21a, en: "Game update", es: "Actualización del juego" },
  web: { icon: "🌐", color: 0x4fb4ff, en: "Website update", es: "Actualización de la página" },
};
const UI = {
  en: { why: "Why this change", version: "Version", server: "Server version", date: "Date", web: "Website", play: "Play", other: "and {n} more on the website",
    footer: "Sky Eggs changelog · Tap 🇪🇸 Español to read it in Spanish" },
  es: { why: "Por qué este cambio", version: "Versión", server: "Versión del servidor", date: "Fecha", web: "Ver en la web", play: "Jugar", other: "y {n} más en la web",
    footer: "Changelog de Sky Eggs · Toca 🇺🇸 English para leerlo en inglés" },
};
const GAME_URL = "https://www.roblox.com/games/77372347150746";
const GENERIC = {
  title: { en: "Server update", es: "Actualización del servidor" },
  summary: { en: "A new version of the servers is live.", es: "Ya está activa una nueva versión de los servidores." },
  sections: [{ key: "improved", items: [{ en: "Performance improvements and minor fixes.", es: "Mejoras de rendimiento y correcciones menores." }] }],
};

const clean = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\r/g, "").trim().slice(0, max) : "");
const SEMVER = /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,5})$/;

// { en, es } a partir de un texto suelto o de un par; si falta un idioma se copia el otro.
function pair(v, max) {
  if (typeof v === "string") { const s = clean(v, max); return s ? { en: s, es: s } : null; }
  if (!v || typeof v !== "object") return null;
  const en = clean(v.en ?? v.En ?? v.EN, max), es = clean(v.es ?? v.Es ?? v.ES, max);
  if (!en && !es) return null;
  return { en: en || es, es: es || en };
}

// Notas del juego (Title, New, Fixed…) o de un PR (title, new, fixed…) → forma única.
export function normalizeNotes(raw) {
  if (!raw || typeof raw !== "object") return null;
  const get = (k) => raw[k] ?? raw[k[0].toUpperCase() + k.slice(1)];
  const title = pair(get("title"), 120);
  if (!title) return null;
  const sections = [];
  for (const s of SECTIONS) {
    const list = get(s.key);
    if (!Array.isArray(list)) continue;
    const items = list.map((x) => pair(x, 300)).filter(Boolean).slice(0, 25);
    if (items.length) sections.push({ key: s.key, items });
  }
  const bump = String(get("bump") || "").toLowerCase();
  return {
    id: clean(String(get("id") ?? ""), 80) || null,
    version: SEMVER.test(String(get("version") || "")) ? String(get("version")).replace(/^v/, "") : null,
    bump: ["major", "minor", "patch"].includes(bump) ? bump : null,
    title, summary: pair(get("summary"), 600), reason: pair(get("reason"), 600), sections,
  };
}

const parse = (v) => { const m = SEMVER.exec(String(v || "")); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
export function bumpVersion(prev, bump = "patch") {
  const [M, m, p] = parse(prev) || [1, 0, 0];
  return bump === "major" ? `${M + 1}.0.0` : bump === "minor" ? `${M}.${m + 1}.0` : `${M}.${m}.${p + 1}`;
}
function lastVersion(db, track) {
  let best = null;
  for (const r of db.prepare("SELECT version FROM changelog WHERE track = ?").all(track)) {
    const v = parse(r.version);
    if (v && (!best || cmp(v, best) > 0)) best = v;
  }
  return best ? best.join(".") : null;
}
// La versión pedida solo vale si es mayor que la última; si no, se sube desde la última.
export function nextVersion(db, track, wanted, bump) {
  const last = lastVersion(db, track);
  if (wanted && (!last || cmp(parse(wanted), parse(last)) > 0)) return wanted;
  return bumpVersion(last || "1.0.0", bump || "patch");
}

function rowToEntry(r) {
  if (!r) return null;
  return {
    id: r.id, track: r.track, version: r.version, notesId: r.notes_id, generic: Boolean(r.generic), hidden: Boolean(r.hidden),
    servers: JSON.parse(r.servers || "[]"), notes: JSON.parse(r.data), createdAt: r.created_at,
    discordMessage: r.discord_msg || null, discordError: r.discord_error || null,
  };
}
export const getEntry = (db, id) => rowToEntry(db.prepare("SELECT * FROM changelog WHERE id = ?").get(Number(id)));
export const anchorOf = (e) => `${e.track}-${e.version}`;

// Lista pública, más nueva primero por fecha de publicación (el historial importado tiene fechas
// anteriores a su id). offset para paginar.
export function listChangelog(db, { track = "all", offset = 0, limit = 20, includeHidden = false } = {}) {
  const where = [], args = [];
  if (track === "game" || track === "web") { where.push("track = ?"); args.push(track); }
  if (!includeHidden) where.push("hidden = 0");
  const n = Math.max(1, Math.min(50, Number(limit) || 20));
  const skip = Math.max(0, Math.min(10_000, Number(offset) || 0));
  const rows = db.prepare(`SELECT * FROM changelog ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`).all(...args, n + 1, skip);
  const entries = rows.slice(0, n).map(rowToEntry).map((e) => {
    if (includeHidden) return e;
    const { discordMessage, discordError, ...pub } = e;
    return pub;
  });
  return { entries, more: rows.length > n };
}

function insertEntry(db, { track, version, notesId, servers, notes, generic, now }) {
  const r = db.prepare(`INSERT INTO changelog (track, version, notes_id, servers, data, generic, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(track, version, notesId, JSON.stringify(servers), JSON.stringify(notes), generic ? 1 : 0, now);
  return Number(r.lastInsertRowid);
}
const stripMeta = (n) => ({ title: n.title, summary: n.summary, reason: n.reason, sections: n.sections });

// ---------- Mensaje de Discord ----------
function bullets(items, lang, ui) {
  const out = [];
  let len = 0;
  for (let i = 0; i < items.length; i++) {
    const line = `• ${safe(items[i][lang], 300)}`;
    // Deja sitio para la línea "y N más" (Discord corta los campos en 1024 caracteres).
    if (len + line.length + 1 > 960) { out.push(`_${ui.other.replace("{n}", items.length - i)}_`); break; }
    out.push(line); len += line.length + 1;
  }
  return out.join("\n");
}

export function buildChangelogMessage(cfg, e, lang = "en") {
  const ui = UI[lang] || UI.en, t = TRACK[e.track] || TRACK.game, n = e.notes;
  const url = `${cfg.siteUrl}/changelog/#${anchorOf(e)}`;
  let description = n.summary ? safe(n.summary[lang], 600) : "";
  if (n.reason) description += `${description ? "\n\n" : ""}**💡 ${ui.why}**\n${safe(n.reason[lang], 600)}`;
  const fields = [];
  for (const s of n.sections || []) {
    const meta = SECTIONS.find((x) => x.key === s.key);
    if (meta && s.items?.length) fields.push({ name: `${meta.icon} ${meta[lang]}`, value: bullets(s.items, lang, ui) });
  }
  const servers = (e.servers || []).map((s) => `${safe(s[lang] || s.en, 40)} · \`${safe(s.version, 40)}\``).join("\n") || "—";
  fields.push(
    { name: `📦 ${ui.version}`, value: `**v${e.version}**`, inline: true },
    { name: `🖥️ ${ui.server}`, value: servers, inline: true },
    { name: `📅 ${ui.date}`, value: `<t:${Math.floor(e.createdAt / 1000)}:D>`, inline: true },
  );
  const embed = {
    color: t.color,
    author: { name: `Sky Eggs · ${t[lang]}`, icon_url: `${cfg.siteUrl}/apple-touch-icon.png` },
    title: safe(`${t.icon} v${e.version} — ${n.title[lang]}`, 250),
    url,
    ...(description ? { description: description.slice(0, 1800) } : {}),
    fields,
    footer: { text: ui.footer },
    timestamp: new Date(e.createdAt).toISOString(),
  };
  const links = [linkButton(ui.web, url, "📜"), e.track === "game" ? linkButton(ui.play, GAME_URL, "🎮") : null];
  return { embed, links };
}

// Mensaje público: en inglés, con los botones de idioma.
function publicPayload(cfg, e) {
  const { embed, links } = buildChangelogMessage(cfg, e, "en");
  return {
    content: "",
    embeds: [embed],
    allowed_mentions: { parse: [] },
    components: [row(actionButton("Español", `cl:es:${e.id}`, 2, "🇪🇸"), actionButton("English", `cl:en:${e.id}`, 2, "🇺🇸"), ...links)],
  };
}

const channelOf = (cfg) => cfg.discord.changelogChannel;
function saveDiscord(db, id, msg, error) {
  db.prepare("UPDATE changelog SET discord_msg = COALESCE(?, discord_msg), discord_error = ? WHERE id = ?").run(msg, error, id);
}

// Publica la entrada (o la edita si ya tiene mensaje). Nunca lanza.
export async function postChangelog(db, cfg, id, fetchImpl = fetch, log = console) {
  const e = getEntry(db, id);
  if (!e) return { sent: false, reason: "not_found" };
  if (!botEnabled(cfg) || !/^\d{5,25}$/.test(String(channelOf(cfg) || ""))) return { sent: false, reason: "no_bot" };
  const payload = publicPayload(cfg, e);
  if (e.discordMessage) {
    const r = await editMessage(cfg, channelOf(cfg), e.discordMessage, payload, { fetchImpl });
    if (r.ok) { saveDiscord(db, id, null, null); return { sent: true, edited: true }; }
    if (r.status !== 404) { saveDiscord(db, id, null, `http_${r.status}`); return { sent: false, reason: `http_${r.status}` }; }
  }
  const r = await sendMessage(cfg, channelOf(cfg), payload, { fetchImpl });
  if (!r.ok) {
    saveDiscord(db, id, null, `http_${r.status}`);
    log.warn(`[changelog] Discord ${r.status}: ${r.body?.message || ""}`);
    return { sent: false, reason: `http_${r.status}` };
  }
  saveDiscord(db, id, String(r.body?.id || ""), null);
  return { sent: true, messageId: r.body?.id || null };
}

// Cola de Discord: el historial importado y lo que llegue mientras haya cola se publican de a uno, del más
// viejo al más nuevo (drainChangelogQueue cada pocos segundos), para que el canal quede en orden.
export function queueLength(db) { return db.prepare("SELECT COUNT(*) AS n FROM changelog WHERE pending_post = 1 AND hidden = 0").get().n; }
export async function announceEntry(db, cfg, id, fetchImpl = fetch, log = console) {
  if (queueLength(db)) {
    db.prepare("UPDATE changelog SET pending_post = 1 WHERE id = ?").run(id);
    return { sent: false, reason: "queued" };
  }
  return postChangelog(db, cfg, id, fetchImpl, log);
}
export async function drainChangelogQueue(db, cfg, fetchImpl = fetch, log = console) {
  if (!botEnabled(cfg)) return { sent: false, reason: "no_bot" };
  const next = db.prepare("SELECT id FROM changelog WHERE pending_post = 1 AND hidden = 0 ORDER BY created_at ASC, id ASC LIMIT 1").get();
  if (!next) return { sent: false, reason: "empty" };
  const out = await postChangelog(db, cfg, next.id, fetchImpl, log);
  // Un error que no se arregla solo (sin permisos, canal borrado) no bloquea la cola para siempre.
  if (out.sent || /^http_(400|403|404)$/.test(out.reason || "")) db.prepare("UPDATE changelog SET pending_post = 0 WHERE id = ?").run(next.id);
  return { ...out, id: next.id };
}

// Historial anterior al changelog (changelog-history.json): entradas con su fecha y versiones de servidor
// (las estimadas llevan ≈). Se importa una vez por id al arrancar la API y queda en la cola de Discord.
// places: última versión conocida de cada place, para que la próxima publicación ya se anuncie.
export function importHistory(db, data, now = Date.now()) {
  let inserted = 0;
  const label = (key) => PLACES[key] || { en: "skyeggs.pro", es: "skyeggs.pro" };
  for (const track of ["game", "web"]) {
    for (const h of data?.[track] || []) {
      const notes = normalizeNotes(h);
      if (!notes?.id || !notes.version) continue;
      if (db.prepare("SELECT 1 FROM changelog WHERE track = ? AND notes_id = ?").get(track, notes.id)) continue;
      const servers = (h.servers || []).map((s) => ({ key: String(s.key), ...label(String(s.key)), version: clean(String(s.version), 40) }));
      const id = insertEntry(db, { track, version: notes.version, notesId: notes.id, servers, notes: stripMeta(notes), generic: false, now: Date.parse(h.date) || now });
      db.prepare("UPDATE changelog SET pending_post = 1 WHERE id = ?").run(id);
      inserted++;
    }
  }
  for (const [placeId, version] of Object.entries(data?.places || {})) {
    if (!PLACES[placeId] || !(Number(version) > 0)) continue;
    db.prepare(`INSERT INTO changelog_places (place_id, version, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(place_id) DO UPDATE SET version = MAX(version, excluded.version), updated_at = excluded.updated_at`).run(placeId, Number(version), now);
  }
  // El historial web ya cubre los PR anteriores: el primer despliegue solo anuncia los más nuevos que él.
  const lastWeb = Math.max(0, ...(data?.web || []).map((h) => Date.parse(h.date) || 0));
  if (lastWeb) db.prepare("INSERT OR IGNORE INTO settings (key, value, updated_by, updated_at) VALUES ('changelog_web_since', ?, 'sistema', ?)").run(String(lastWeb + 1), now);
  return { inserted };
}

// Borra el anuncio anterior y publica de nuevo con el formato actual.
export async function resendChangelog(db, cfg, id, fetchImpl = fetch, log = console) {
  const e = getEntry(db, id);
  if (!e) return { sent: false, reason: "not_found" };
  if (e.discordMessage && botEnabled(cfg)) await deleteMessage(cfg, channelOf(cfg), e.discordMessage, { fetchImpl });
  db.prepare("UPDATE changelog SET discord_msg = NULL WHERE id = ?").run(e.id);
  return postChangelog(db, cfg, e.id, fetchImpl, log);
}

// Botones 🇪🇸 / 🇺🇸: respuesta privada en el idioma elegido.
export async function handleChangelogButton(db, cfg, it) {
  const [, want, id] = String(it.data?.custom_id || "").split(":");
  const lang = want === "es" || want === "en" ? want : langOf(it.locale) === "es" ? "es" : "en";
  const e = getEntry(db, id);
  if (!e) return ephemeral(lang === "es" ? "Esta entrada ya no existe." : "This entry no longer exists.");
  const { embed, links } = buildChangelogMessage(cfg, e, lang);
  embed.footer = { text: lang === "es" ? "Changelog de Sky Eggs" : "Sky Eggs changelog" };
  const out = ephemeral("", [embed]);
  out.data.components = [row(...links)];
  return out;
}

// ---------- Juego: versión nueva de un place ----------
export async function receiveGameVersion(db, cfg, b, fetchImpl = fetch, log = console, now = Date.now()) {
  const placeId = String(b?.placeId ?? "");
  const version = Math.floor(Number(b?.placeVersion));
  if (b?.studio === true) return { ok: true, skipped: "studio" };
  if (!PLACES[placeId] || !(version > 0)) return { ok: false, error: "bad_place" };
  const known = db.prepare("SELECT version FROM changelog_places WHERE place_id = ?").get(placeId);
  if (known && version <= known.version) return { ok: true, known: true };
  db.prepare(`INSERT INTO changelog_places (place_id, version, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(place_id) DO UPDATE SET version = excluded.version, updated_at = excluded.updated_at`).run(placeId, version, now);
  if (!known) { log.info(`[changelog] base del place ${placeId}: v${version}`); return { ok: true, baseline: true }; }

  const server = { key: placeId, ...PLACES[placeId], version: `v${version}` };
  const notes = normalizeNotes(b.notes);
  // Mismas notas que otra publicación (otro place o republicación): se suma a esa entrada.
  // Sin notas: se junta con la genérica de la última media hora (varios places publicados a la vez).
  // 2026-12-16 (pedido del dueño): todo cambio sale SIEMPRE en la web y en Discord, aunque se junten varios
  // antes de publicar o se olvide cambiar el Id de ChangelogNotes.
  const existing = notes?.id
    ? db.prepare("SELECT id FROM changelog WHERE track = 'game' AND (notes_id = ? OR notes_id LIKE ?) ORDER BY id DESC LIMIT 1").get(notes.id, `${notes.id}#%`)
    : db.prepare("SELECT id FROM changelog WHERE track = 'game' AND generic = 1 AND created_at > ? ORDER BY id DESC LIMIT 1").get(now - 30 * 60_000);
  if (existing) {
    const e = getEntry(db, existing.id);
    // Lo ya publicado bajo este Id (la entrada original y sus ampliaciones) no se repite.
    const published = notes ? db.prepare("SELECT data FROM changelog WHERE track = 'game' AND (notes_id = ? OR notes_id LIKE ?)").all(notes.id, `${notes.id}#%`)
      .map((r) => JSON.parse(r.data)) : [];
    const fresh = notes ? newSections({ sections: published.flatMap((p) => p.sections || []) }, notes) : [];
    if (fresh.length && e.servers.some((s) => s.key === placeId)) {
      // El mismo place publica otra vez con el mismo Id pero con cambios nuevos: entrada nueva solo con lo nuevo.
      const id = insertEntry(db, {
        track: "game", version: nextVersion(db, "game", null, notes.bump || "minor"), notesId: `${notes.id}#v${version}`,
        servers: [server], notes: { ...stripMeta(notes), sections: fresh }, generic: false, now,
      });
      log.info(`[changelog] juego: entrada ${id} con lo nuevo de ${notes.id} (place ${placeId} v${version})`);
      const out = await announceEntry(db, cfg, id, fetchImpl, log);
      return { ok: true, id, extended: true, discord: out.sent };
    }
    // Otro place con el mismo Id (o republicación sin cambios): se suma a la entrada, con sus ítems nuevos.
    const servers = e.servers.filter((s) => s.key !== placeId).concat(server);
    const data = fresh.length ? { ...e.notes, sections: mergeSections(e.notes.sections, fresh) } : e.notes;
    db.prepare("UPDATE changelog SET servers = ?, data = ? WHERE id = ?").run(JSON.stringify(servers), JSON.stringify(data), e.id);
    // Edita el mensaje si existe; si la entrada nunca se anunció, se anuncia ahora.
    const out = e.discordMessage ? await postChangelog(db, cfg, e.id, fetchImpl, log) : await announceEntry(db, cfg, e.id, fetchImpl, log);
    return { ok: true, id: e.id, merged: true, added: fresh.reduce((n, s) => n + s.items.length, 0), discord: out.sent };
  }
  const generic = !notes?.id;
  const id = insertEntry(db, {
    track: "game", version: nextVersion(db, "game", notes?.version, notes?.bump || (generic ? "patch" : "minor")),
    notesId: generic ? null : notes.id, servers: [server], notes: generic ? GENERIC : stripMeta(notes), generic, now,
  });
  log.info(`[changelog] juego: entrada ${id} (place ${placeId} v${version}${generic ? ", sin notas" : ""})`);
  // También las genéricas: ninguna publicación queda sin anunciar (el Admin puede completarla después).
  const out = await announceEntry(db, cfg, id, fetchImpl, log);
  return { ok: true, id, generic, discord: out.sent };
}

// Ítems de `incoming` que no están en `stored` (por texto en inglés o en español).
const itemKeys = (it) => [(it.en || "").trim().toLowerCase(), (it.es || "").trim().toLowerCase()].filter(Boolean);
export function newSections(stored, incoming) {
  const have = new Set();
  for (const s of stored?.sections || []) for (const it of s.items) itemKeys(it).forEach((k) => have.add(k));
  const out = [];
  for (const s of incoming?.sections || []) {
    const items = s.items.filter((it) => !itemKeys(it).some((k) => have.has(k)));
    if (items.length) out.push({ key: s.key, items });
  }
  return out;
}
function mergeSections(a = [], b = []) {
  const out = a.map((s) => ({ key: s.key, items: [...s.items] }));
  for (const s of b) {
    const t = out.find((x) => x.key === s.key);
    if (t) t.items.push(...s.items); else out.push({ key: s.key, items: [...s.items] });
  }
  return SECTIONS.map((d) => out.find((s) => s.key === d.key)).filter(Boolean).map((s) => ({ key: s.key, items: s.items.slice(0, 25) }));
}

// ---------- Web: PR fusionados ----------
// Bloque opcional en el cuerpo del PR: <!-- changelog { "title": {"es": "...", "en": "..."}, ... } -->
export function notesFromPr(pr) {
  const body = String(pr.body || "");
  const m = /<!--\s*changelog\s*([\s\S]*?)-->/i.exec(body);
  if (m) {
    // Bloque de la plantilla sin rellenar o mal escrito: se usan el título y el texto del PR.
    try { const n = normalizeNotes(JSON.parse(m[1])); if (n && n.title.es !== "Título corto para jugadores") return n; } catch { /* JSON roto */ }
  }
  const text = body.replace(/<!--[\s\S]*?-->/g, "");
  let items = text.split("\n").map((l) => /^\s*[-*]\s+(.+)/.exec(l)?.[1]).filter(Boolean)
    .map((l) => l.replace(/\*\*|`/g, "").trim()).filter((l) => l.length > 3).slice(0, 12);
  const summary = text.split(/\n\s*\n/).map((p) => p.trim()).find((p) => p && !/^[#>|-]/.test(p) && !/^\s*[-*]\s/.test(p) && !p.startsWith("🤖"));
  // 2026-12-16: sin viñetas (o cuerpo vacío) se usan los commits del PR (los manda deploy.yml), para que la
  // entrada nunca quede vacía; un título que es el nombre de la rama ("Feat/dance zone v2") pasa a ser el
  // primer commit.
  const commits = [...new Set((Array.isArray(pr.commits) ? pr.commits : []).map((c) => clean(String(c).split("\n")[0], 300))
    .filter((c) => c.length > 3 && !/^merge\b/i.test(c)))];
  if (!items.length) items = commits.slice(0, 12);
  let title = String(pr.title || "").slice(0, 120);
  if (/^(feat|fix|chore|docs|refactor)\/\S/i.test(title.replace(/\s+/g, "-")) && commits.length) title = commits[0].slice(0, 120);
  return normalizeNotes({ title, summary: summary ? summary.replace(/\*\*|`/g, "") : "", improved: items });
}

export async function receiveWebRelease(db, cfg, b, fetchImpl = fetch, log = console, now = Date.now()) {
  const sha = String(b?.sha || "").slice(0, 40);
  const prs = (Array.isArray(b?.prs) ? b.prs : [])
    .filter((p) => Number(p?.number) > 0 && p.merged_at)
    .sort((x, y) => Date.parse(x.merged_at) - Date.parse(y.merged_at));
  // Primera vez: solo se anuncia el PR de este despliegue; los anteriores no.
  const sinceRow = db.prepare("SELECT value FROM settings WHERE key = 'changelog_web_since'").get();
  let since = Number(sinceRow?.value || 0);
  if (!sinceRow) {
    const current = prs.find((p) => p.merge_commit_sha === sha) || prs[prs.length - 1];
    since = current ? Date.parse(current.merged_at) : now;
    db.prepare("INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('changelog_web_since', ?, 'sistema', ?)").run(String(since), now);
  }
  const created = [];
  for (const pr of prs) {
    const notesId = `pr:${Number(pr.number)}`;
    if (Date.parse(pr.merged_at) < since) continue;
    if (db.prepare("SELECT 1 FROM changelog WHERE track = 'web' AND notes_id = ?").get(notesId)) continue;
    const notes = notesFromPr(pr);
    if (!notes) continue;
    const bump = notes.bump || (/^feat\//.test(String(pr.head_ref || "")) ? "minor" : "patch");
    const short = String(pr.merge_commit_sha || sha).slice(0, 7);
    const id = insertEntry(db, {
      track: "web", version: nextVersion(db, "web", notes.version, bump), notesId,
      servers: [{ key: "web", en: "skyeggs.pro", es: "skyeggs.pro", version: `#${Number(pr.number)} · ${short}` }],
      notes: stripMeta(notes), generic: false, now: Date.parse(pr.merged_at) || now,
    });
    const out = await announceEntry(db, cfg, id, fetchImpl, log);
    created.push({ id, pr: Number(pr.number), discord: out.sent });
  }
  if (created.length) log.info(`[changelog] web: ${created.length} entrada(s) nueva(s)`);
  return { ok: true, created };
}

// ---------- Admin: completar o corregir una entrada ----------
export async function editChangelog(db, cfg, b, fetchImpl = fetch, log = console) {
  const e = getEntry(db, b?.id);
  if (!e) return { ok: false, error: "not_found" };
  const sets = [], args = [];
  if (b.notes !== undefined) {
    const n = normalizeNotes(b.notes);
    if (!n) return { ok: false, error: "bad_notes" };
    sets.push("data = ?", "generic = 0"); args.push(JSON.stringify(stripMeta(n)));
  }
  if (b.version !== undefined) {
    if (!SEMVER.test(String(b.version))) return { ok: false, error: "bad_version" };
    sets.push("version = ?"); args.push(String(b.version).replace(/^v/, ""));
  }
  if (b.hidden !== undefined) { sets.push("hidden = ?"); args.push(b.hidden ? 1 : 0); }
  if (!sets.length) return { ok: false, error: "nothing" };
  db.prepare(`UPDATE changelog SET ${sets.join(", ")} WHERE id = ?`).run(...args, e.id);
  const after = getEntry(db, e.id);
  let discord = null;
  if (after.hidden && after.discordMessage) {
    await deleteMessage(cfg, channelOf(cfg), after.discordMessage, { fetchImpl });
    db.prepare("UPDATE changelog SET discord_msg = NULL, pending_post = 0 WHERE id = ?").run(e.id);
  } else if (!after.hidden && (b.announce === true || after.discordMessage)) {
    discord = after.discordMessage ? await postChangelog(db, cfg, e.id, fetchImpl, log) : await announceEntry(db, cfg, e.id, fetchImpl, log);
  }
  return { ok: true, entry: getEntry(db, e.id), discord };
}

// ---------- Correcciones de entradas ya publicadas (changelog-fixes.json, 2026-12-16) ----------
// Cada corrección se aplica UNA vez al arrancar la API (clave `changelog_fix:<key>` en settings):
//   { key, notesId, notes }                                  reemplaza las notas de esa entrada
//   { key, genericPlace, genericVersion, mergeInto }         pasa el servidor de una entrada genérica a la
//                                                            entrada con notes_id = mergeInto y oculta la genérica
// Las entradas corregidas entran en la cola de Discord: se edita su mensaje o, si nunca salió, se publica.
export function applyChangelogFixes(db, data, now = Date.now()) {
  let applied = 0;
  for (const f of data?.fixes || []) {
    const name = clean(String(f?.key || ""), 80);
    if (!name || db.prepare("SELECT 1 FROM settings WHERE key = ?").get(`changelog_fix:${name}`)) continue;
    let ok = false;
    if (f.notesId && f.notes) {
      const row = db.prepare("SELECT id FROM changelog WHERE notes_id = ? ORDER BY id DESC LIMIT 1").get(String(f.notesId));
      const n = normalizeNotes(f.notes);
      if (row && n) {
        db.prepare("UPDATE changelog SET data = ?, generic = 0, hidden = 0, pending_post = 1 WHERE id = ?").run(JSON.stringify(stripMeta(n)), row.id);
        ok = true;
      }
    } else if (f.genericPlace && f.mergeInto) {
      const place = String(f.genericPlace), ver = String(f.genericVersion || "");
      const target = db.prepare("SELECT id FROM changelog WHERE track = 'game' AND notes_id = ? ORDER BY id DESC LIMIT 1").get(String(f.mergeInto));
      const gen = db.prepare("SELECT * FROM changelog WHERE track = 'game' AND generic = 1").all().map(rowToEntry)
        .find((e) => e.servers.some((s) => s.key === place && (!ver || s.version === ver)));
      if (target && gen) {
        const t = getEntry(db, target.id);
        const moved = gen.servers.filter((s) => s.key === place);
        const servers = t.servers.filter((s) => s.key !== place).concat(moved);
        db.prepare("UPDATE changelog SET servers = ?, pending_post = 1 WHERE id = ?").run(JSON.stringify(servers), t.id);
        const rest = gen.servers.filter((s) => s.key !== place);
        if (rest.length) db.prepare("UPDATE changelog SET servers = ? WHERE id = ?").run(JSON.stringify(rest), gen.id);
        else db.prepare("UPDATE changelog SET hidden = 1, pending_post = 0 WHERE id = ?").run(gen.id);
        ok = true;
      }
    }
    if (ok) {
      db.prepare("INSERT INTO settings (key, value, updated_by, updated_at) VALUES (?, '1', 'sistema', ?)").run(`changelog_fix:${name}`, now);
      applied++;
    }
  }
  return { applied };
}
