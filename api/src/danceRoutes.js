// Rutas de Dance Zone: panel del dueño (/api/mod/dance*), pantallas del live (/api/dance/*)
// y el place Dance Zone (/api/game/dance/*). La lógica vive en dance.js.
import { createHash, timingSafeEqual } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DanceShow } from "./dance.js";
import { createTiktokLink } from "./danceTiktok.js";
import { lookupUsername } from "./roblox.js";
import { GiftCatalog, imageType } from "./danceGifts.js";
import { createVoice, lineFor, moodFor, safeNick } from "./danceVoice.js";

const AUDIO_TYPES = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-wav": "wav", "audio/webm": "webm", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "m4a" };
const MIME = { mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", webm: "audio/webm", m4a: "audio/mp4" };
const MAX_AUDIO = 12 * 1024 * 1024;
const POLL_HOLD_MS = 12_000;   // long-poll del juego (HttpService corta a los 30 s)

const sameKey = (a, b) => typeof a === "string" && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function createDance({ db, cfg, fetchImpl, log, HttpError, readJson, requireAdmin, requireGame, checkOrigin }) {
  const gifts = new GiftCatalog({ dir: join(cfg.mediaDir || "/data/media", "dance"), fetchImpl, log });
  const show = new DanceShow({ db, log, gifts, lookupUser: (name) => lookupUsername(name, { fetchImpl, timeoutMs: cfg.robloxTimeoutMs || 4000 }) });
  const link = createTiktokLink({ show, cfg, log });
  const clock = setInterval(() => { try { show.tick(); } catch (e) { log.error("[dance] tick", e); } }, 250);
  clock.unref?.();
  const audioDir = join(cfg.mediaDir || "/data/media", "dance");
  const screens = {};
  const voice = cfg.dance?.voice === false ? null : createVoice({ dir: join(audioDir, "voice"), log });

  // ---------- Narrador ----------
  // Escucha los eventos del show y manda a la pantalla de audio "say" {url, text}. Los regalos de una
  // misma persona se juntan 3.5 s en un solo "gracias". Máximo ~4 frases cada 12 s (salvo ganador y pruebas).
  const recentSays = [];
  const giftBuf = new Map();
  let lastDj = show.state.dj?.isDefault ? null : show.state.dj?.name || null;
  async function narrate(e, { priority = false } = {}) {
    const n = show.settings.narrator;
    if (!voice || (!n.enabled && !e.force)) return;
    const now = Date.now();
    while (recentSays.length && now - recentSays[0] > 12_000) recentSays.shift();
    if (!priority && !e.force && recentSays.length >= 4) return;
    const text = lineFor(e);
    if (!text) return;
    recentSays.push(now);
    const url = await voice.say(text, moodFor(e.type));
    // external: hay una pantalla «voz» abierta (Chrome con salida propia): la de audio no la repite.
    if (url) show.notify({ type: "say", url, text, volume: n.volume, external: (screens.voice || 0) > 0 });
  }
  // Saludos: a cada persona UNA vez cada 6 h (aunque entre y salga del live), como mucho un saludo cada
  // welcomeSeconds y con 1 o 2 nombres (los más recientes que esperan). Nombres con groserías o ilegibles: no.
  const replyBuf = new Map();     // respuestas de puesto esperando a juntarse
  let replyTimer = null;
  const repeats = new Map();      // tiktokId → { count, last } (comentarios repetidos de quien ya está)
  const greeted = new Map();      // tiktokId → hora del saludo
  const waiting = new Map();      // tiktokId → nombre listo para decir
  let lastWelcome = 0;
  const welcomeTimer = setInterval(() => {
    const n = show.settings.narrator;
    const now = Date.now();
    if (!n.enabled || !n.welcome || !waiting.size || now - lastWelcome < n.welcomeSeconds * 1000) return;
    const names = [...waiting.entries()].slice(-2);
    waiting.clear();
    for (const [id] of names) greeted.set(id, now);
    lastWelcome = now;
    narrate({ type: "welcome", names: names.map(([, name]) => name) });
  }, 5000);
  welcomeTimer.unref?.();
  show.on((kind, e) => {
    const n = show.settings.narrator;
    // Repite su usuario o pregunta su puesto: se le contesta de vez en cuando, no a cada mensaje.
    // Pregunta: como mucho una vez por minuto. Repite su usuario: desde la 3.ª vez y como mucho cada 2 min.
    if (kind === "repeat") {
      if (!n.join) return;
      const id = e.tt.id;
      const r = repeats.get(id) || { count: 0, last: 0 };
      r.count++;
      const now = Date.now();
      const due = e.ask ? now - r.last > 60_000 : r.count >= 3 && now - r.last > 120_000;
      if (due) {
        r.last = now; r.count = 0;
        // Se juntan las respuestas de 3 s: si preguntan varios, una sola frase con todos.
        replyBuf.set(id, { name: e.entry?.name || e.entry?.display, where: e.where, position: e.position, e });
        if (!replyTimer) replyTimer = setTimeout(() => {
          const items = [...replyBuf.values()];
          replyBuf.clear(); replyTimer = null;
          if (items.length === 1) narrate(items[0].e);
          else narrate({ type: "repeat_many", items }, { priority: true });
        }, 3000);
        replyTimer.unref?.();
      }
      repeats.set(id, r);
      if (repeats.size > 2000) repeats.delete(repeats.keys().next().value);
      return;
    }
    if (kind === "member") {
      const id = e.tt.id;
      const at = greeted.get(id);
      if (at && Date.now() - at < 6 * 3_600_000) return;
      const name = safeNick(e.tt.nick);
      if (!name) { greeted.set(id, Date.now()); return; }   // no se dice: tampoco se reintenta
      waiting.delete(id);
      waiting.set(id, name);
      while (waiting.size > 20) waiting.delete(waiting.keys().next().value);
      if (greeted.size > 20_000) greeted.clear();
      return;
    }
    // DJ nuevo (no el dueño por defecto).
    const dj = show.state.dj?.isDefault ? null : show.state.dj?.name || null;
    if (dj && dj !== lastDj && n.dj) narrate({ type: "dj", name: dj });
    lastDj = dj;
    if (!e || e.type === "say") return;
    if (e.type === "join" && n.join) narrate(e);
    else if (e.type === "prompt" && n.prompt) narrate(e);
    else if (e.type === "round_start" && n.round) narrate(e);
    else if (e.type === "spot" && n.spot) narrate(e);
    else if (e.type === "winner" && n.winner) narrate(e, { priority: true });
    else if (e.type === "narrate") narrate(e, { priority: true });
    else if (e.type === "gift" && e.hype && n.round) narrate({ type: "hype" }, { priority: true });
    else if (e.type === "gift" && e.effect?.type === "clear") narrate({ type: "clear", nick: e.tt?.nick, removed: e.effect.removed }, { priority: true });
    else if (e.type === "gift" && n.gifts && e.tt?.id) {
      const key = e.tt.id;
      const prev = giftBuf.get(key);
      if (prev) { prev.count += e.count || 1; return; }
      giftBuf.set(key, { nick: e.tt.nick || "amigo", gift: e.gift?.giftName || "el regalo", count: e.count || 1 });
      setTimeout(() => { const g = giftBuf.get(key); giftBuf.delete(key); if (g) narrate({ type: "gifts", ...g }); }, 3500).unref?.();
    }
  });   // pantallas del live abiertas ahora (por vista), para la lista de comprobación del panel

  // Las pantallas del live no tienen sesión: entran con la clave del overlay (?k=). El panel del dueño también vale.
  function viewer(req, url) {
    if (sameKey(url.searchParams.get("k") || "", show.settings.overlayKey)) return "overlay";
    try { requireAdmin(req); return "owner"; } catch { throw new HttpError(401, "bad_key"); }
  }

  function ownerView() {
    return {
      ...show.snapshot(),
      settings: show.settings,
      feed: show.feed.slice(-40),
      rounds: show.recentRounds(10),
      donors: show.topDonors(10),
      tiktokStatus: show.tiktok,
      gameJob: show.gameJob,
      gameIdle: show.idleNow(),
      screens: { ...screens },
      eulerKey: Boolean(cfg.dance?.eulerApiKey),
      voice: voice ? { ...voice.status } : { off: true },
    };
  }

  // Servidor → pantallas: Server-Sent Events. Estado completo al cambiar (como mucho 12 por segundo) + eventos sueltos.
  function stream(req, res, url) {
    const who = viewer(req, url);
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no",
      connection: "keep-alive", "x-content-type-options": "nosniff",
    });
    res.socket?.setTimeout?.(0);
    const kind = who === "owner" ? "panel" : (/^[a-z]{2,12}$/.exec(url.searchParams.get("view") || "") || ["all"])[0];
    screens[kind] = (screens[kind] || 0) + 1;
    let last = 0;
    let pending = null;
    const write = (type, data) => { try { res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`); } catch {} };
    const sendState = () => { pending = null; last = Date.now(); write("state", who === "owner" ? ownerView() : show.snapshot()); };
    const off = show.on((kind, event) => {
      if (event) {
        // Los comentarios del chat solo los ve el panel del dueño.
        if (who === "owner" || event.type !== "chat") write("event", event);
      }
      if (kind === "state") {
        const wait = Math.max(0, 80 - (Date.now() - last));
        if (!pending) pending = setTimeout(sendState, wait);
      }
    });
    const ping = setInterval(() => res.write(`: ping ${Date.now()}\n\n`), 15_000);
    sendState();
    req.on("close", () => { off(); clearInterval(ping); clearTimeout(pending); screens[kind] = Math.max(0, (screens[kind] || 1) - 1); show.changed(); });
    if (kind !== "panel") show.changed();
  }

  function serveMusic(res, name) {
    const m = /^([a-f0-9]{24})\.(mp3|ogg|wav|webm|m4a)$/.exec(name);
    if (!m) throw new HttpError(404, "not_found");
    const path = join(audioDir, name);
    if (!existsSync(path)) throw new HttpError(404, "not_found");
    const buf = readFileSync(path);
    res.writeHead(200, { "content-type": MIME[m[2]], "content-length": buf.length, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", "accept-ranges": "none" });
    res.end(buf);
  }

  // Ícono real de un regalo de TikTok (guardado en disco tras la primera vez).
  async function serveGift(res, id) {
    if (!/^\d{1,20}$/.test(id)) throw new HttpError(404, "not_found");
    let buf = null;
    try { buf = await gifts.icon(id); } catch (e) { log.warn("[dance] ícono", id, e.message); }
    if (!buf) throw new HttpError(404, "not_found");
    res.writeHead(200, { "content-type": imageType(buf), "content-length": buf.length, "cache-control": "public, max-age=604800", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" });
    res.end(buf);
  }

  async function uploadMusic(req) {
    checkOrigin(req); requireAdmin(req);
    const type = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    const ext = AUDIO_TYPES[type];
    if (!ext) throw new HttpError(415, "audio_required");
    let size = 0;
    const chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > MAX_AUDIO) throw new HttpError(413, "too_large");
      chunks.push(c);
    }
    const buf = Buffer.concat(chunks);
    if (buf.length < 1000) throw new HttpError(400, "empty");
    const name = `${createHash("sha256").update(buf).digest("hex").slice(0, 24)}.${ext}`;
    mkdirSync(audioDir, { recursive: true });
    if (!existsSync(join(audioDir, name))) writeFileSync(join(audioDir, name), buf);
    return { ok: true, url: `/api/dance/music/${name}` };
  }

  const routes = {
    "GET /api/dance/state": (req, url) => { const who = viewer(req, url); return who === "owner" ? ownerView() : show.snapshot(); },
    "GET /api/mod/dance": (req) => { requireAdmin(req); return ownerView(); },
    // Métricas guardadas (ganadores, donadores, regalos, trends, lives). ?days=0 = desde siempre.
    "GET /api/mod/dance/stats": (req, url) => {
      requireAdmin(req);
      const days = Math.min(3650, Math.max(0, Math.round(Number(url.searchParams.get("days") ?? 30)) || 0));
      return show.stats({ days });
    },
    // Mapa día × hora (zona horaria del navegador del control) para elegir cuándo hacer live.
    "GET /api/mod/dance/times": (req, url) => {
      requireAdmin(req);
      const days = Math.max(0, Math.min(3650, Number(url.searchParams.get("days")) || 90));
      const tz = String(url.searchParams.get("tz") || "UTC").slice(0, 64);
      return show.timeStats({ days, tz });
    },
    "POST /api/mod/dance/settings": async (req) => {
      checkOrigin(req); requireAdmin(req);
      const body = await readJson(req, 200_000);
      const prevUser = show.settings.tiktokUser;
      const settings = show.updateSettings(body || {});
      if (settings.tiktokUser !== prevUser && settings.autoConnect && settings.tiktokUser) link.connect(settings.tiktokUser);
      return { ok: true, settings };
    },
    "POST /api/mod/dance/action": async (req) => {
      checkOrigin(req); requireAdmin(req);
      const b = await readJson(req, 2048);
      // Probar voz: espera a la síntesis y devuelve el error real (para ver por qué no suena).
      if (b?.action === "say") {
        if (!voice) return { ok: false, error: "narrador apagado en el servidor (DANCE_VOICE=off)" };
        const text = String(b.text || "").trim().slice(0, 160) || "Probando, probando. ¡Bienvenidos a la pista de baile!";
        const url = await voice.say(text);
        if (!url) return { ok: false, error: `no se pudo generar la voz: ${voice.status.lastError || "servicio en pausa, reintenta en 2 min"}` };
        show.notify({ type: "say", url, text, volume: show.settings.narrator.volume, external: (screens.voice || 0) > 0 });
        return { ok: true, url, screens: { ...screens } };
      }
      return await show.action(String(b?.action || ""), b || {});
    },
    "POST /api/mod/dance/connect": async (req) => {
      checkOrigin(req); requireAdmin(req);
      const b = await readJson(req, 512);
      const u = String(b?.user || show.settings.tiktokUser || "").replace(/^@/, "");
      if (u !== show.settings.tiktokUser) show.updateSettings({ tiktokUser: u });
      return link.connect(show.settings.tiktokUser);
    },
    "POST /api/mod/dance/disconnect": async (req) => { checkOrigin(req); requireAdmin(req); await link.disconnect(true); return { ok: true }; },
    // Prueba sin estar en vivo: comentario o regalo falso (mismo camino que los reales).
    "POST /api/mod/dance/simulate": async (req) => {
      checkOrigin(req); requireAdmin(req);
      const b = await readJson(req, 2048);
      const who = { tiktokId: String(b?.tiktokId || "tester").slice(0, 40), nick: String(b?.nick || b?.tiktokId || "Tester").slice(0, 40), avatar: null };
      if (b?.type === "chat") return show.onChat({ ...who, text: String(b.text || "") });
      if (b?.type === "member") { show.onMember(who); return { ok: true }; }
      if (b?.type === "gift") return show.onGift({ ...who, giftId: b.giftId || "", giftName: String(b.giftName || ""), diamonds: Number(b.diamonds) || 1, count: Number(b.count) || 1 });
      throw new HttpError(400, "bad_type");
    },
    "POST /api/mod/dance/music": uploadMusic,
    // Lista de regalos de TikTok con su ícono (para elegirlos en el control).
    "GET /api/mod/dance/gifts": (req) => { requireAdmin(req); return { gifts: gifts.list(), at: gifts.loadedAt }; },
    "POST /api/mod/dance/gifts/refresh": async (req) => {
      checkOrigin(req); requireAdmin(req);
      const out = await gifts.refresh(true);
      show.changed({ type: "settings" });
      return out;
    },
    // Juego: long-poll del estado (vuelve al cambiar o a los 12 s) y aviso de avatar cargado / fallido.
    "POST /api/game/dance/poll": async (req) => {
      requireGame(req);
      const b = await readJson(req, 1024);
      show.gamePoll({ jobId: b?.jobId, idleSec: b?.idleSec, rejoinAt: b?.rejoinAt });
      const since = Number(b?.v) || 0;
      if (since === show.version) await show.waitChange(since, POLL_HOLD_MS);
      show.gamePoll({ jobId: b?.jobId });
      return show.snapshot();
    },
    "POST /api/game/dance/loaded": async (req) => {
      requireGame(req);
      const b = await readJson(req, 1024);
      return show.gameLoaded({ rid: Number(b?.rid), ok: b?.ok === true, reason: b?.reason });
    },
  };

  // Rutas que escriben directo en la respuesta (stream y audio).
  function raw(req, res, url) {
    if (req.method !== "GET") return false;
    if (url.pathname === "/api/dance/stream") { stream(req, res, url); return true; }
    if (url.pathname.startsWith("/api/dance/music/")) { serveMusic(res, url.pathname.slice(17)); return true; }
    if (url.pathname.startsWith("/api/dance/voice/")) {
      const buf = voice?.file(url.pathname.slice(17));
      if (!buf) throw new HttpError(404, "not_found");
      res.writeHead(200, { "content-type": "audio/mpeg", "content-length": buf.length, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" });
      res.end(buf);
      return true;
    }
    if (url.pathname.startsWith("/api/dance/gift/")) return serveGift(res, url.pathname.slice(16)).then(() => true);
    return false;
  }

  return { show, link, gifts, routes, raw, stop: () => { clearInterval(clock); show.flush(); link.disconnect(false); } };
}
