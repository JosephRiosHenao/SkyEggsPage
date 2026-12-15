// Dance Zone: show en vivo de TikTok con 3 bailarines de Roblox.
// La API manda: fila, bailarines, rondas, puntos, DJ y premio. El juego (place Dance Zone)
// y las pantallas del live (site/dance/) solo muestran lo que dice esta máquina de estados.
// Ver docs/sistemas/dance-zone.md del proyecto.
import { randomBytes } from "node:crypto";

const USERNAME_RE = /^@?([A-Za-z0-9_]{3,20})$/;
const ANIM_RE = /^\d{1,20}$/;
const SLOTS = 3;
const FEED_MAX = 60;
const LOAD_TIMEOUT_MS = 25_000;      // el juego tiene este tiempo para cargar un avatar
const GAME_ALIVE_MS = 20_000;        // sin poll en este tiempo = juego desconectado

export const DEFAULTS = Object.freeze({
  tiktokUser: "",
  autoConnect: true,
  roundSeconds: 120,
  resultSeconds: 10,
  breakSeconds: 5,        // pausa entre el anuncio y la siguiente ronda ("siguiente ronda en…")
  fadeSeconds: 0.15,      // fundido entre un emote y otro (coreografías)
  autoNext: true,
  keepLosersIfNoQueue: true,
  queueMax: 100,
  // Un regalo de 1 moneda por bailarín (Dancer1, Dancer2, Dancer3). Se comparan por nombre (sin mayúsculas) o id.
  slotGifts: [{ name: "Rose", id: "" }, { name: "GG", id: "" }, { name: "Ice Cream Cone", id: "" }],
  bumpGift: { name: "Finger Heart", id: "" },   // sube 1 puesto en la fila (por unidad)
  frontGift: { name: "Hand Heart", id: "" },    // pasa al inicio de la fila (100 monedas)
  pointsMode: "coins",                          // coins = monedas × cantidad · count = cantidad
  prizeRolls: 5,                                // tiradas de huevo para el ganador (Sky Eggs)
  djDefault: "Electro2306",
  dances: {
    dance: "507771019",   // todos bailan (empate, espera)
    leader: "507777268",  // el que va ganando, adelante
    back: "507776043",    // los que van perdiendo, atrás (pon aquí un emote triste)
    winner: "507770677",  // celebración del ganador
    loser: "507776043",   // perdedores al final de la ronda
    dj: "507771019",
  },
  // Música: suena SOLO durante la ronda. "music" cuando alguien va ganando (con el baile del líder)
  // y "tieMusic" cuando van empatados (con el baile de empate). Sin ronda o sin canción: silencio.
  music: { url: "", title: "", durationMs: 10_000 },
  tieMusic: { url: "", title: "", durationMs: 10_000 },
  // Trends: canciones con su propio emote. Si hay alguno, cada ronda elige uno al azar (distinto
  // del anterior si hay más de uno) y TODA la ronda suena esa canción con ese baile, sincronizados
  // (líder y empatados bailan el trend; los que van perdiendo, el emote triste). Sin trends: music/tieMusic.
  trends: [],
  promptSeconds: 60,      // sin nadie nuevo en la fila este tiempo → aviso "escribe tu usuario" (0 = nunca)
  volume: 0.8,
  sfxVolume: 0.7,         // efectos de sonido de las pantallas (regalos, anuncios…)
  syncOffsetMs: 0,       // ajuste fino de la música respecto al juego (+ = música más tarde)
  overlayKey: "",
});

const clampInt = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const cleanText = (v, max) => (typeof v === "string" ? v.normalize("NFKC").replace(/[\u0000-\u001f]/g, "").trim().slice(0, max) : "");
const cleanGift = (g, def) => ({ name: cleanText(g?.name ?? def.name, 40), id: cleanText(String(g?.id ?? def.id ?? ""), 20).replace(/\D/g, "") });
const cleanUrl = (v) => {
  const s = cleanText(v, 300);
  if (!s) return "";
  if (s.startsWith("/api/dance/music/")) return s;
  try { const u = new URL(s); return u.protocol === "https:" ? u.href : ""; } catch { return ""; }
};

// Coreografía de una canción: tramos [desde, hasta) en segundos de la vuelta, cada uno con su emote,
// desfase (segundo del emote en el que empieza) y velocidad. Fuera de los tramos se usa el baile normal.
const MAX_SEGMENTS = 24;
const num = (v, lo, hi, def, step = 0.01) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n)) / step) * step : def; };
export function cleanChoreo(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_SEGMENTS).map((g) => ({
    from: num(g?.from, 0, 600, 0), to: num(g?.to, 0, 600, 0),
    anim: String(g?.anim ?? "").replace(/\D/g, "").slice(0, 20),
    offset: num(g?.offset, 0, 120, 0), speed: num(g?.speed, 0.25, 3, 1),
    label: cleanText(g?.label, 30),
  })).filter((g) => g.anim && g.to > g.from).sort((a, b) => a.from - b.from);
}
const cleanTrack = (t, base) => ({
  url: cleanUrl(t?.url ?? base.url),
  title: cleanText(t?.title ?? base.title, 80),
  durationMs: clampInt(t?.durationMs ?? base.durationMs, 1000, 600_000, DEFAULTS.music.durationMs),
  choreo: cleanChoreo(t?.choreo ?? base.choreo ?? []),
});

// Trend: canción + emote (o coreografía por tramos si quieres cambiar de emote dentro de la canción).
const MAX_TRENDS = 30;
function cleanTrend(t, i) {
  const base = cleanTrack(t, DEFAULTS.music);
  const id = cleanText(String(t?.id ?? ""), 16).replace(/[^A-Za-z0-9]/g, "") || randomBytes(4).toString("hex") + i;
  return {
    id, ...base,
    anim: String(t?.anim ?? "").replace(/\D/g, "").slice(0, 20),
    offset: num(t?.offset, 0, 120, 0), speed: num(t?.speed, 0.25, 3, 1),
    enabled: t?.enabled === undefined ? true : Boolean(t.enabled),
  };
}
// Se puede usar en una ronda: tiene canción y emote (o coreografía), y está activado.
export const trendReady = (t) => Boolean(t && t.enabled && t.url && (t.anim || t.choreo.length));
// Tramos que baila el juego: la coreografía si la tiene; si no, el emote en toda la canción.
export const trendChoreo = (t) => (t.choreo.length ? t.choreo
  : [{ from: 0, to: Math.round(t.durationMs / 10) / 100, anim: t.anim, offset: t.offset, speed: t.speed, label: t.title }]);

export function cleanSettings(input, base = DEFAULTS) {
  const s = input || {};
  const out = {
    tiktokUser: cleanText(s.tiktokUser ?? base.tiktokUser, 40).replace(/^@/, "").replace(/[^A-Za-z0-9_.]/g, ""),
    autoConnect: s.autoConnect === undefined ? base.autoConnect : Boolean(s.autoConnect),
    roundSeconds: clampInt(s.roundSeconds ?? base.roundSeconds, 20, 900, DEFAULTS.roundSeconds),
    resultSeconds: clampInt(s.resultSeconds ?? base.resultSeconds, 3, 60, DEFAULTS.resultSeconds),
    breakSeconds: clampInt(s.breakSeconds ?? base.breakSeconds ?? DEFAULTS.breakSeconds, 0, 60, DEFAULTS.breakSeconds),
    fadeSeconds: Math.min(1, Math.max(0, Number(s.fadeSeconds ?? base.fadeSeconds ?? DEFAULTS.fadeSeconds) || 0)),
    autoNext: s.autoNext === undefined ? base.autoNext : Boolean(s.autoNext),
    keepLosersIfNoQueue: s.keepLosersIfNoQueue === undefined ? base.keepLosersIfNoQueue : Boolean(s.keepLosersIfNoQueue),
    queueMax: clampInt(s.queueMax ?? base.queueMax, 5, 500, DEFAULTS.queueMax),
    slotGifts: [0, 1, 2].map((i) => cleanGift((s.slotGifts || [])[i] ?? base.slotGifts[i], base.slotGifts[i] || DEFAULTS.slotGifts[i])),
    bumpGift: cleanGift(s.bumpGift ?? base.bumpGift, base.bumpGift),
    frontGift: cleanGift(s.frontGift ?? base.frontGift, base.frontGift),
    pointsMode: (s.pointsMode ?? base.pointsMode) === "count" ? "count" : "coins",
    prizeRolls: clampInt(s.prizeRolls ?? base.prizeRolls, 0, 10, DEFAULTS.prizeRolls),
    djDefault: (USERNAME_RE.exec(cleanText(s.djDefault ?? base.djDefault, 21)) || [])[1] || DEFAULTS.djDefault,
    dances: {},
    music: cleanTrack(s.music, base.music),
    tieMusic: cleanTrack(s.tieMusic, base.tieMusic || DEFAULTS.tieMusic),
    trends: (Array.isArray(s.trends) ? s.trends : base.trends || []).slice(0, MAX_TRENDS).map(cleanTrend)
      .filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i),
    promptSeconds: clampInt(s.promptSeconds ?? base.promptSeconds ?? DEFAULTS.promptSeconds, 0, 3600, DEFAULTS.promptSeconds),
    volume: Math.min(1, Math.max(0, Number(s.volume ?? base.volume) || 0)),
    sfxVolume: Math.min(1, Math.max(0, Number(s.sfxVolume ?? base.sfxVolume ?? DEFAULTS.sfxVolume) || 0)),
    syncOffsetMs: clampInt(s.syncOffsetMs ?? base.syncOffsetMs, -2000, 2000, 0),
    overlayKey: /^[a-f0-9]{32}$/.test(s.overlayKey ?? base.overlayKey) ? (s.overlayKey ?? base.overlayKey) : (base.overlayKey || randomBytes(16).toString("hex")),
  };
  for (const k of Object.keys(DEFAULTS.dances)) {
    const v = cleanText(String(s.dances?.[k] ?? base.dances?.[k] ?? DEFAULTS.dances[k]), 20);
    out.dances[k] = ANIM_RE.test(v) ? v : DEFAULTS.dances[k];
  }
  return out;
}

// Palabras que la gente escribe sola en el chat y casi seguro no son su usuario (aunque exista una
// cuenta de Roblox con ese nombre). Español, inglés y portugués; todo en minúsculas.
const COMMON_WORDS = new Set(`
si sii siii sip sipi no noo nop nel ok oki okey okay vale va dale ya yaa bueno buena buenas bien mal
hola holaa holi holis hey hi hello hii heyy bye adios chao chau ciao bai byee
gracias grax thanks thx ty tysm please plis pls porfa porfavor xfa
jaja jajaja jeje jiji haha hahaha hehe lol lmao lmfao xd xdd xddd omg wow wtf uwu owo
que qué como donde cuando quien porque pq xq yes yeah yep nope nah what why how who when where
amo love te quiero amor linda lindo hermoso hermosa genial super top god goat
gg ggs gz rip f ez pro noob nub lag bot fake real
yo tu el ella ellos nosotros ustedes mi mio tuyo
mira miren ven vamos vamo dale vamoo hello bro bruh bro brother hermano hermana amigo amiga sis
uno dos tres cuatro cinco one two three four five
roblox tiktok live dance baile bailar skyeggs sky eggs huevos huevo hacker hack admin mod owner
first primero segundo tercero sigueme follow seguidme like likes share comparte
`.trim().split(/\s+/));
const LAUGH_RE = /^(?:[jh][aeiou]){2,}[jh]?$|^(?:x+d+)+$|^(?:l+o+l+)+$|^(?:a+h+)+$|^k{3,}$|^(.)\1{2,}$/i;

// Comentario → usuario de Roblox. Solo cuenta si el comentario es SOLO el usuario (con o sin @):
// no se buscan palabras dentro de frases, y se descartan palabras comunes ("si", "no", "hola"),
// risas ("jajaja", "xd") y números sueltos, que la gente escribe charlando.
export function parseUsername(text) {
  const m = USERNAME_RE.exec(cleanText(text, 40));
  if (!m) return null;
  const name = m[1];
  if (/^_|_$/.test(name) || (name.match(/_/g) || []).length > 1) return null; // reglas de Roblox
  const low = name.toLowerCase();
  if (COMMON_WORDS.has(low) || LAUGH_RE.test(low) || /^\d+$/.test(low)) return null;
  return name;
}

const giftMatches = (rule, gift) => Boolean(rule && ((rule.id && String(gift.giftId) === rule.id) || (rule.name && gift.giftName && rule.name.toLowerCase() === gift.giftName.toLowerCase())));
const newId = () => randomBytes(12).toString("hex");

export class DanceShow {
  constructor({ db, now = () => Date.now(), lookupUser, log = console, onPrize, gifts = null } = {}) {
    this.db = db;
    this.gifts = gifts;   // GiftCatalog (íconos reales de TikTok); opcional en las pruebas
    this.now = now;
    this.lookupUser = lookupUser || (async () => null);
    this.log = log;
    this.onPrize = onPrize || ((w) => this.grantPrize(w));
    this.listeners = new Set();
    this.pending = new Set();           // usuarios de Roblox (minúsculas) o tiktok buscándose
    this.gameSeenAt = 0;
    this.gameJob = null;
    this.tiktok = { state: "off", detail: "", viewers: 0, since: 0 };
    this.feed = [];
    this.version = 1;
    this.saveTimer = null;
    this.waiters = new Set();
    db.exec(`
      CREATE TABLE IF NOT EXISTS dance_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS dance_donors (
        tiktok_id TEXT PRIMARY KEY, nick TEXT, avatar TEXT, coins INTEGER NOT NULL DEFAULT 0,
        roblox_id INTEGER, roblox_name TEXT, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS dance_rounds (
        id TEXT PRIMARY KEY, n INTEGER, ended_at INTEGER NOT NULL, winner_id INTEGER, winner_name TEXT,
        scores TEXT NOT NULL, reward_id TEXT
      );
    `);
    const row = (k) => { try { return JSON.parse(db.prepare("SELECT v FROM dance_kv WHERE k = ?").get(k)?.v || "null"); } catch { return null; } };
    this.settings = cleanSettings(row("settings") || {}, DEFAULTS);
    const st = row("state") || {};
    this.state = {
      running: Boolean(st.running),
      phase: st.phase || "off",
      paused: st.paused || null,          // { at, remainingMs } mientras está en pausa
      dancers: Array.isArray(st.dancers) && st.dancers.length === SLOTS ? st.dancers : [null, null, null],
      queue: Array.isArray(st.queue) ? st.queue : [],
      round: st.round || { n: 0, id: null, startedAt: 0, endsAt: 0 },
      result: st.result || null,          // { winnerSlot, endsAt, prize }
      loopEpoch: st.loopEpoch || this.now(),
      links: st.links || {},              // tiktokId → { rid, name } (quién es quién en Roblox)
      dj: st.dj || null,
      // Campeón: quien ganó la última ronda y sigue defendiendo. La ronda cuenta su racha:
      // sube mientras siga ganando y vuelve a 1 cuando lo derrocan.
      champion: st.champion || null,      // { rid, name, wins }
      nextRound: st.nextRound || 1,
      trend: st.trend || null,            // id del trend de la ronda (null = canciones normales)
    };
    this.lastJoinAt = this.now();         // para el aviso "escribe tu usuario"
    this.lastPromptAt = 0;
    if (!this.settings.overlayKey) this.settings.overlayKey = randomBytes(16).toString("hex");
    this.recomputeDj();   // desde el arranque hay DJ (el dueño, con su foto de Roblox)
    this.save(true);
  }

  // ---------- persistencia y avisos ----------
  save(now = false) {
    const write = () => {
      this.saveTimer = null;
      const st = { ...this.state };
      const up = this.db.prepare("INSERT INTO dance_kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v");
      up.run("settings", JSON.stringify(this.settings));
      up.run("state", JSON.stringify(st));
    };
    if (now) return write();
    if (!this.saveTimer) this.saveTimer = setTimeout(write, 800);
  }
  flush() { if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; } this.save(true); }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  // Cambió el estado: sube la versión, guarda y despierta a quien espera (juego y pantallas).
  // Qué música toca ahora: "lead:<rid>" (alguien va ganando), "tie" (empate en la ronda) o null.
  musicKey() {
    const st = this.state;
    const inRound = st.phase === "round" || st.phase === "result" || (st.phase === "paused" && st.paused?.from !== "waiting");
    if (!inRound) return null;
    // Trend: una sola canción toda la ronda (no vuelve a empezar cuando cambia el líder).
    if (this.currentTrend()) return `trend:${st.trend}`;
    const poses = this.poses();
    const lead = poses.findIndex((p) => p === "lead" || p === "win");
    if (lead >= 0) return `lead:${st.dancers[lead].rid}`;
    return st.phase === "result" ? null : "tie";
  }

  changed(event = null) {
    // Cambió quién va ganando (o pasó a empate): la canción y el baile vuelven a empezar juntos.
    const key = this.musicKey();
    if (key !== this.state.musicKey) {
      this.state.musicKey = key;
      if (key) this.state.loopEpoch = this.now();
    }
    this.version++;
    this.save();
    if (event) this.pushFeed(event);
    for (const fn of this.listeners) { try { fn("state", event); } catch (e) { this.log.warn("[dance] listener", e.message); } }
    for (const w of this.waiters) w();
    this.waiters.clear();
  }
  pushFeed(event) {
    const e = { at: this.now(), ...event };
    this.feed.push(e);
    if (this.feed.length > FEED_MAX) this.feed.shift();
  }
  // Solo para el panel y las alertas (comentarios y regalos que no cambian el estado).
  notify(event) {
    this.pushFeed(event);
    for (const fn of this.listeners) { try { fn("event", event); } catch {} }
  }
  // Espera hasta que cambie la versión (o se agote el tiempo). Para el long-poll del juego.
  waitChange(sinceVersion, timeoutMs) {
    if (this.version !== sinceVersion) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => { clearTimeout(t); this.waiters.delete(done); resolve(); };
      const t = setTimeout(done, timeoutMs);
      this.waiters.add(done);
    });
  }

  // ---------- lectura ----------
  everyone() { return [...this.state.dancers.filter(Boolean), ...this.state.queue]; }
  findByTiktok(id) { return this.everyone().find((e) => e.tt?.id === id) || null; }
  findByRoblox(rid) { return this.everyone().find((e) => e.rid === rid) || null; }
  currentTrend() { const id = this.state.trend; return id ? this.settings.trends.find((t) => t.id === id && trendReady(t)) || null : null; }
  pickTrend() {
    const ready = this.settings.trends.filter(trendReady);
    if (!ready.length) return null;
    const pool = ready.length > 1 ? ready.filter((t) => t.id !== this.state.trend) : ready;
    return pool[Math.floor(Math.random() * pool.length)].id;
  }
  gameAlive() { return this.now() - this.gameSeenAt < GAME_ALIVE_MS; }

  poses() {
    const { phase, dancers, result } = this.state;
    // Final: ganador celebra y los demás pierden; en empate los empatados bailan y el resto, triste.
    if (phase === "result" && result) {
      if (result.winnerSlot != null) return dancers.map((d, i) => (d ? (i === result.winnerSlot ? "win" : "lose") : null));
      const tied = new Set(result.tied || []);
      return dancers.map((d, i) => (d ? (tied.has(i) ? "dance" : "lose") : null));
    }
    if (phase !== "round" && !(phase === "paused" && this.state.paused?.from === "round")) return dancers.map((d) => (d ? "dance" : null));
    const scores = dancers.map((d) => d?.score || 0);
    const max = Math.max(...scores);
    const leaders = scores.filter((s) => s === max).length;
    if (max <= 0) return dancers.map((d) => (d ? "dance" : null));
    // 1 adelante → lead/back. 2 empatados arriba → ellos bailan el empate y el tercero, triste. 3 iguales → todos empate.
    if (leaders === 1) return dancers.map((d) => (d ? (d.score === max ? "lead" : "back") : null));
    return dancers.map((d) => (d ? (d.score === max ? "dance" : "back") : null));
  }

  // Los 3 que más le han donado a este bailarín (se conservan mientras siga en el escenario).
  topDonorsOf(e) {
    return Object.entries(e?.donors || {}).map(([id, d]) => ({ id, nick: d.nick, avatar: this.photoOf(id, d.avatar), coins: d.coins, at: d.at }))
      .sort((a, b) => b.coins - a.coins || a.at - b.at).slice(0, 3).map(({ at, ...d }) => d);
  }

  publicEntry(e, i = null) {
    if (!e) return null;
    return {
      slot: i, rid: e.rid, name: e.name, display: e.display, avatar: e.avatar || null,
      tt: e.tt ? { id: e.tt.id, nick: e.tt.nick, avatar: e.tt.avatar || null } : null,
      score: e.score || 0, state: e.state || "ready", top: this.topDonorsOf(e),
      champion: this.state.champion?.rid === e.rid ? this.state.champion.wins : 0,
    };
  }
  giftView(rule) { return this.gifts ? this.gifts.describe(rule) : { name: rule.name, id: rule.id, diamonds: null, icon: null }; }

  snapshot() {
    const s = this.settings;
    const st = this.state;
    const poses = this.poses();
    const now = this.now();
    let remainingMs = 0;
    if (st.phase === "round") remainingMs = Math.max(0, st.round.endsAt - now);
    else if (st.phase === "paused") remainingMs = st.paused?.remainingMs || 0;
    else if (st.phase === "result") remainingMs = Math.max(0, (st.result?.endsAt || now) - now);
    return {
      v: this.version,
      now,
      running: st.running,
      phase: st.phase,
      round: { n: st.round.n, endsAt: st.round.endsAt, remainingMs, totalMs: s.roundSeconds * 1000, startsAt: st.phase === "waiting" && st.running ? st.nextStartAt || 0 : 0 },
      music: (() => {
        const mode = st.musicKey ? st.musicKey.split(":")[0] : null;
        const trend = mode === "trend" ? this.currentTrend() : null;
        const track = trend || (mode === "lead" ? s.music : mode === "tie" ? s.tieMusic : null);
        return {
          mode, trend: trend ? { id: trend.id, title: trend.title } : null, url: track?.url || "", title: track?.title || "", loopMs: (track || s.music).durationMs, epoch: st.loopEpoch,
          playing: Boolean(track?.url) && st.running && st.phase !== "paused", volume: s.volume, offsetMs: s.syncOffsetMs, sfxVolume: s.sfxVolume,
        };
      })(),
      champion: st.champion,
      dances: s.dances,
      // Coreografías (tramos de emotes) de la canción del líder y la de empate; el juego las baila.
      choreo: { lead: s.music.choreo || [], tie: s.tieMusic.choreo || [], trend: this.currentTrend() ? trendChoreo(this.currentTrend()) : [], fade: s.fadeSeconds,
        preload: [...new Set(s.trends.filter(trendReady).flatMap((t) => trendChoreo(t).map((g) => g.anim)))] },
      dancers: st.dancers.map((d, i) => (d ? { ...this.publicEntry(d, i), pose: poses[i] } : null)),
      queue: st.queue.map((e) => this.publicEntry(e)),
      dj: st.dj,
      result: st.result ? { winnerSlot: st.result.winnerSlot, winner: st.result.winner || null, prize: st.result.prize || 0, endsAt: st.result.endsAt, dethroned: st.result.dethroned || null } : null,
      gifts: { slots: s.slotGifts.map((g) => this.giftView(g)), bump: this.giftView(s.bumpGift), front: this.giftView(s.frontGift) },
      game: { alive: this.gameAlive() },
      tiktok: { state: this.tiktok.state, viewers: this.tiktok.viewers, user: s.tiktokUser },
    };
  }

  // ---------- comentarios: registro de jugadores ----------
  async onChat({ tiktokId, nick, avatar, text }) {
    const tt = { id: cleanText(String(tiktokId || ""), 40), nick: cleanText(nick, 40), avatar: cleanUrl(avatar) || null };
    if (!tt.id) return { ok: false, reason: "no_user" };
    const name = parseUsername(text);
    this.notify({ type: "chat", tt, text: cleanText(text, 150), username: name });
    if (!name) return { ok: false, reason: "not_username" };
    return this.register(name, tt);
  }

  // Entra a la fila (o al escenario si hay hueco). Si esa cuenta de TikTok ya está EN LA FILA con
  // otro usuario, se corrige (se equivocó al escribirlo) y conserva su puesto; si ya está bailando, no.
  async register(name, tt, { manual = false } = {}) {
    const mine = this.findByTiktok(tt.id);
    const onStage = mine && this.state.dancers.includes(mine);
    if (onStage) return { ok: false, reason: "already_in" };
    if (mine && mine.name.toLowerCase() === name.toLowerCase()) return { ok: false, reason: "already_in" };
    // Otra persona ya usa esa cuenta de Roblox: se ignora.
    if (this.everyone().some((e) => e !== mine && e.name.toLowerCase() === name.toLowerCase())) return { ok: false, reason: "taken" };
    const key = name.toLowerCase();
    if (this.pending.has(key) || this.pending.has(`tt:${tt.id}`)) return { ok: false, reason: "pending" };
    if (!mine && this.state.queue.length >= this.settings.queueMax) return { ok: false, reason: "queue_full" };
    this.pending.add(key); this.pending.add(`tt:${tt.id}`);
    let user = null;
    try { user = await this.lookupUser(name); } catch (e) { this.log.warn("[dance] lookup", e.message); }
    finally { this.pending.delete(key); this.pending.delete(`tt:${tt.id}`); }
    if (!user) { this.notify({ type: "invalid", tt, username: name }); return { ok: false, reason: "invalid" }; }
    // Segunda comprobación después de esperar a Roblox (pudo cambiar mientras tanto).
    const now = this.findByTiktok(tt.id);
    if (now && this.state.dancers.includes(now)) return { ok: false, reason: "already_in" };
    const other = this.findByRoblox(user.userId);
    if (other && other !== now) return { ok: false, reason: "taken" };
    if (now && now.rid === user.userId) return { ok: false, reason: "already_in" };
    const entry = { rid: user.userId, name: user.name, display: user.displayName || user.name, avatar: user.avatar || null, tt, joinedAt: this.now(), score: 0, ...(manual ? { manual: true } : {}) };
    if (now) {
      const pos = this.state.queue.indexOf(now);
      this.state.queue[pos] = { ...entry, joinedAt: now.joinedAt };
      this.state.links[tt.id] = { rid: user.userId, name: user.name, avatar: user.avatar || null };
      this.db.prepare("UPDATE dance_donors SET roblox_id = ?, roblox_name = ? WHERE tiktok_id = ?").run(user.userId, user.name, tt.id);
      this.recomputeDj();
      this.changed({ type: "rename", from: this.publicEntry(now), entry: this.publicEntry(this.state.queue[pos]), position: pos + 1 });
      return { ok: true, where: "queue", renamed: true };
    }
    this.state.links[tt.id] = { rid: user.userId, name: user.name, avatar: user.avatar || null };
    this.db.prepare("UPDATE dance_donors SET roblox_id = ?, roblox_name = ? WHERE tiktok_id = ?").run(user.userId, user.name, tt.id);
    this.state.queue.push(entry);
    this.lastJoinAt = this.now();
    this.fillSlots();
    const slot = this.state.dancers.findIndex((d) => d?.rid === entry.rid);
    this.recomputeDj();
    this.changed({ type: "join", entry: this.publicEntry(entry, slot >= 0 ? slot : null), where: slot >= 0 ? "dancer" : "queue", position: slot >= 0 ? null : this.state.queue.length });
    return { ok: true, where: slot >= 0 ? "dancer" : "queue" };
  }

  // Huecos libres en el escenario → los primeros de la fila (quedan "cargando" hasta que el juego confirme).
  fillSlots() {
    if (this.state.phase === "round" || this.state.phase === "result" || (this.state.phase === "paused" && this.state.paused?.from !== "waiting")) return false;
    let moved = false;
    for (let i = 0; i < SLOTS; i++) {
      if (this.state.dancers[i] || !this.state.queue.length) continue;
      const e = this.state.queue.shift();
      this.state.dancers[i] = { ...e, score: 0, scoreAt: 0, state: "loading", loadingSince: this.now() };
      moved = true;
    }
    return moved;
  }

  // ---------- regalos ----------
  // count = unidades nuevas de este evento (las rachas ya llegan como diferencia).
  // fake = donación del dueño desde el control: mueve la barra y sale en pantalla, pero no cuenta para el DJ.
  onGift({ tiktokId, nick, avatar, giftId, giftName, diamonds, count, image, fake = false }) {
    const n = clampInt(count, 1, 10_000, 1);
    const coins = Math.max(0, Math.round(Number(diamonds) || 0)) * n;
    const tt = { id: cleanText(String(tiktokId || ""), 40), nick: cleanText(nick, 40), avatar: cleanUrl(avatar) || null };
    const gift = { giftId: cleanText(String(giftId ?? ""), 20), giftName: cleanText(giftName, 40), diamonds: Math.max(0, Number(diamonds) || 0), image: cleanUrl(image) || null };
    if (!tt.id) return { ok: false };
    if (this.gifts) {
      this.gifts.learn(gift);
      gift.icon = this.gifts.iconFor(gift.giftId) || this.gifts.describe({ name: gift.giftName }).icon;
    }
    const now = this.now();
    // Total de donaciones (para el DJ): cualquier regalo cuenta.
    const link = this.state.links[tt.id] || null;
    if (!fake) this.db.prepare(`INSERT INTO dance_donors (tiktok_id, nick, avatar, coins, roblox_id, roblox_name, first_at, last_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(tiktok_id) DO UPDATE SET coins = coins + excluded.coins, nick = excluded.nick, avatar = COALESCE(excluded.avatar, avatar), last_at = excluded.last_at,
      roblox_id = COALESCE(excluded.roblox_id, roblox_id), roblox_name = COALESCE(excluded.roblox_name, roblox_name)`)
      .run(tt.id, tt.nick, tt.avatar, coins, link?.rid ?? null, link?.name ?? null, now, now);
    let effect = null;
    const s = this.settings;
    const st = this.state;
    const slot = s.slotGifts.findIndex((g) => giftMatches(g, gift));
    if (slot >= 0 && st.phase === "round" && st.dancers[slot]) {
      const d = st.dancers[slot];
      const points = s.pointsMode === "count" ? n : coins;
      d.score = (d.score || 0) + points;
      d.scoreAt = now;
      // Donadores de este bailarín: se suman mientras siga en el escenario (el campeón los conserva).
      d.donors = d.donors || {};
      const prev = d.donors[tt.id];
      d.donors[tt.id] = { nick: tt.nick || prev?.nick || tt.id, avatar: tt.avatar || prev?.avatar || null, coins: (prev?.coins || 0) + points, at: prev?.at || now };
      const top = this.topDonorsOf(d);
      effect = { type: "vote", slot, points, top, topRank: top.findIndex((x) => x.id === tt.id) };
    } else if (giftMatches(s.frontGift, gift) || giftMatches(s.bumpGift, gift)) {
      const idx = st.queue.findIndex((e) => e.tt?.id === tt.id);
      if (idx > 0) {
        const to = giftMatches(s.frontGift, gift) ? 0 : Math.max(0, idx - n);
        const [e] = st.queue.splice(idx, 1);
        st.queue.splice(to, 0, e);
        effect = { type: "move", rid: e.rid, from: idx, to, front: to === 0 && giftMatches(s.frontGift, gift) };
      }
    }
    const djChanged = this.recomputeDj();
    const event = { type: "gift", tt, gift, count: n, coins, effect };
    if (effect || djChanged) this.changed(event);
    else this.notify(event);
    return { ok: true, effect };
  }

  // DJ = quien más donó en total y tiene usuario de Roblox; si no hay nadie, el dueño.
  // Foto: la de TikTok; si no tiene, la de su avatar de Roblox (si escribió su usuario).
  photoOf(tiktokId, tiktokAvatar) { return tiktokAvatar || this.state.links[tiktokId]?.avatar || null; }

  recomputeDj() {
    const top = this.db.prepare("SELECT tiktok_id, nick, avatar, coins, roblox_id, roblox_name FROM dance_donors WHERE roblox_id IS NOT NULL AND coins > 0 ORDER BY coins DESC, first_at ASC LIMIT 1").get();
    const next = top
      ? { rid: Number(top.roblox_id), name: top.roblox_name, nick: top.nick, coins: Number(top.coins), isDefault: false, avatar: this.photoOf(top.tiktok_id, top.avatar) }
      : { rid: null, name: this.settings.djDefault, nick: null, coins: 0, isDefault: true, avatar: this.defaultDjPhoto(this.settings.djDefault) };
    const prev = this.state.dj;
    if (prev && prev.rid === next.rid && prev.name === next.name && prev.coins === next.coins && prev.avatar === next.avatar) return false;
    this.state.dj = next;
    return !prev || prev.rid !== next.rid || prev.name !== next.name || prev.avatar !== next.avatar;
  }

  // Foto de Roblox del DJ por defecto (el dueño): se busca una vez y se guarda.
  defaultDjPhoto(name) {
    this.djPhotos = this.djPhotos || new Map();
    if (this.djPhotos.has(name)) return this.djPhotos.get(name);
    this.djPhotos.set(name, null);
    Promise.resolve(this.lookupUser(name)).then((u) => {
      if (!u?.avatar) return;
      this.djPhotos.set(name, u.avatar);
      if (this.recomputeDj()) this.changed({ type: "dj" });
    }).catch(() => {});
    return null;
  }

  // ---------- juego ----------
  gamePoll({ jobId, idleSec, rejoinAt }) {
    const first = !this.gameAlive();
    this.gameSeenAt = this.now();
    this.gameJob = typeof jobId === "string" ? jobId.slice(0, 64) : null;
    // Inactividad del dueño en Roblox (anti-AFK): el control avisa antes de la reconexión.
    if (idleSec !== undefined) {
      const sec = clampInt(idleSec, 0, 7200, 0);
      const prevBucket = Math.floor((this.gameIdle?.sec || 0) / 60);
      this.gameIdle = { sec, at: this.now(), rejoinAt: clampInt(rejoinAt, 60, 7200, 840) };
      if (!first && Math.floor(sec / 60) !== prevBucket) this.changed();
    }
    if (first) this.changed({ type: "game", alive: true });
  }
  // Segundos de inactividad estimados ahora (0 si está activo o el juego no está conectado).
  idleNow() {
    const g = this.gameIdle;
    if (!g || !g.sec || !this.gameAlive()) return { sec: 0, rejoinAt: g?.rejoinAt || 840 };
    return { sec: Math.round(g.sec + (this.now() - g.at) / 1000), rejoinAt: g.rejoinAt };
  }
  gameLoaded({ rid, ok, reason }) {
    const i = this.state.dancers.findIndex((d) => d && d.rid === Number(rid));
    if (i < 0) return { ok: false };
    const d = this.state.dancers[i];
    if (ok) {
      if (d.state === "ready") return { ok: true };
      d.state = "ready";
      delete d.loadingSince;
      this.changed({ type: "ready", slot: i, entry: this.publicEntry(d, i) });
      this.maybeStartRound();
      return { ok: true };
    }
    // El avatar no cargó en el juego: se descarta ese comentario y entra el siguiente.
    this.state.dancers[i] = null;
    this.fillSlots();
    this.changed({ type: "reject", entry: this.publicEntry(d, i), reason: cleanText(reason, 80) || "load_failed" });
    return { ok: true };
  }

  // ---------- controles del dueño ----------
  updateSettings(patch) {
    const prevTracks = JSON.stringify([this.settings.music, this.settings.tieMusic, this.currentTrend()]);
    this.settings = cleanSettings({ ...this.settings, ...patch, overlayKey: this.settings.overlayKey }, this.settings);
    if (prevTracks !== JSON.stringify([this.settings.music, this.settings.tieMusic, this.currentTrend()])) this.state.loopEpoch = this.now();
    this.recomputeDj();
    this.changed({ type: "settings" });
    return this.settings;
  }

  action(name, args = {}) {
    const st = this.state;
    const now = this.now();
    switch (name) {
      case "start":
        st.running = true;
        st.nextStartAt = 0;   // el dueño dio Iniciar: sin pausa
        this.lastJoinAt = now;
        if (st.phase === "off") { st.phase = "waiting"; st.loopEpoch = now; }
        this.fillSlots();
        this.changed({ type: "start" });
        this.maybeStartRound();
        return { ok: true };
      case "pause": {
        if (!st.running || st.phase === "paused" || st.phase === "off") return { ok: false, error: "not_running" };
        const remainingMs = st.phase === "round" ? Math.max(0, st.round.endsAt - now) : st.phase === "result" ? Math.max(0, st.result.endsAt - now) : 0;
        st.paused = { at: now, from: st.phase, remainingMs };
        st.phase = "paused";
        this.changed({ type: "pause" });
        return { ok: true };
      }
      case "resume": {
        if (st.phase !== "paused" || !st.paused) return { ok: false, error: "not_paused" };
        const { from, remainingMs, at } = st.paused;
        st.loopEpoch += now - at;    // la música sigue donde iba
        st.phase = from;
        if (from === "round") st.round.endsAt = now + remainingMs;
        if (from === "result") st.result.endsAt = now + remainingMs;
        st.paused = null;
        this.changed({ type: "resume" });
        this.maybeStartRound();
        return { ok: true };
      }
      case "stop":
        st.running = false;
        st.champion = null;
        st.nextRound = 1;
        st.phase = "off";
        st.paused = null;
        st.result = null;
        for (const d of st.dancers) if (d) { d.score = 0; d.scoreAt = 0; }
        this.changed({ type: "stop" });
        return { ok: true };
      case "endRound":    // termina la ronda ya (cuenta los puntos)
        if (st.phase !== "round") return { ok: false, error: "no_round" };
        this.finishRound();
        return { ok: true };
      case "skipResult":
        if (st.phase !== "result") return { ok: false, error: "no_result" };
        this.rotate();
        return { ok: true };
      // El dueño pide ya el aviso "escribe tu usuario de Roblox".
      case "prompt":
        this.lastPromptAt = now;
        this.notify({ type: "prompt", queue: st.queue.length });
        return { ok: true };
      // Cambiar el trend de la ronda en curso (o el de la próxima si no hay ronda). id vacío = al azar.
      case "setTrend": {
        const id = cleanText(String(args.id ?? ""), 16);
        const t = id ? this.settings.trends.find((x) => x.id === id && trendReady(x)) : null;
        if (id && !t) return { ok: false, error: "not_found" };
        st.trend = t ? t.id : this.pickTrend();
        st.loopEpoch = now;
        this.changed({ type: "trend", trend: this.currentTrend()?.title || null });
        return { ok: true };
      }
      case "restartMusic":
        st.loopEpoch = now;
        this.changed({ type: "music" });
        return { ok: true };
      case "remove": {
        const rid = Number(args.rid);
        const qi = st.queue.findIndex((e) => e.rid === rid);
        if (qi >= 0) { const [e] = st.queue.splice(qi, 1); this.changed({ type: "leave", entry: this.publicEntry(e) }); return { ok: true }; }
        const di = st.dancers.findIndex((d) => d?.rid === rid);
        if (di < 0) return { ok: false, error: "not_found" };
        if (st.phase === "round" || st.phase === "result") return { ok: false, error: "in_round" };
        const d = st.dancers[di];
        st.dancers[di] = null;
        this.fillSlots();
        this.changed({ type: "leave", entry: this.publicEntry(d, di) });
        return { ok: true };
      }
      case "move": {
        const rid = Number(args.rid);
        const from = st.queue.findIndex((e) => e.rid === rid);
        if (from < 0) return { ok: false, error: "not_found" };
        const to = clampInt(args.to, 0, st.queue.length - 1, from);
        const [e] = st.queue.splice(from, 1);
        st.queue.splice(to, 0, e);
        this.changed({ type: "move", rid, from, to, front: false });
        return { ok: true };
      }
      case "markReady": {
        const d = st.dancers.find((x) => x?.rid === Number(args.rid));
        if (!d) return { ok: false, error: "not_found" };
        return this.gameLoaded({ rid: d.rid, ok: true });
      }
      // Donación falsa del dueño a un bailarín (por puesto): usa el regalo de ese bailarín.
      case "fakeGift": {
        const slot = clampInt(args.slot, 0, 2, 0);
        if (st.phase !== "round") return { ok: false, error: "no_round" };
        const g = this.settings.slotGifts[slot];
        const info = this.giftView(g);
        const nick = cleanText(args.nick, 30) || "Admin";
        return this.onGift({ tiktokId: `admin:${nick.toLowerCase()}`, nick, giftId: info.id, giftName: g.name || info.name, diamonds: info.diamonds || 1, count: clampInt(args.count, 1, 10_000, 1), fake: true });
      }
      // Agregar a alguien a la fila a mano (por si no lo detectó el chat).
      case "addUser": {
        const name = (USERNAME_RE.exec(cleanText(args.name, 21)) || [])[1];
        if (!name) return { ok: false, error: "bad_username" };
        const nick = cleanText(args.nick, 40);
        return this.register(name, { id: `manual:${name.toLowerCase()}`, nick: nick || name, avatar: null }, { manual: true });
      }
      case "clearQueue":
        st.queue = [];
        this.changed({ type: "clear" });
        return { ok: true };
      case "resetDj":
        this.db.exec("DELETE FROM dance_donors");
        this.recomputeDj();
        this.changed({ type: "dj" });
        return { ok: true };
      case "newOverlayKey":
        this.settings.overlayKey = randomBytes(16).toString("hex");
        this.changed({ type: "settings" });
        return { ok: true, overlayKey: this.settings.overlayKey };
      default:
        return { ok: false, error: "unknown_action" };
    }
  }

  // ---------- rondas ----------
  maybeStartRound() {
    const st = this.state;
    if (!st.running || st.phase !== "waiting") return false;
    if (st.nextStartAt && this.now() < st.nextStartAt) return false;   // pausa entre rondas
    if (!st.dancers.every((d) => d && d.state === "ready")) return false;
    const now = this.now();
    // Si el campeón ya no está en el escenario (lo quitaron o se fue), la cuenta vuelve a 1.
    if (st.champion && !st.dancers.some((d) => d?.rid === st.champion.rid)) { st.champion = null; st.nextRound = 1; }
    st.round = { n: st.nextRound || 1, id: newId(), startedAt: now, endsAt: now + this.settings.roundSeconds * 1000 };
    for (const d of st.dancers) { d.score = 0; d.scoreAt = 0; }
    st.result = null;
    st.phase = "round";
    st.trend = this.pickTrend();   // trend al azar de esta ronda (null si no hay)
    st.loopEpoch = now;   // la canción arranca con la ronda
    this.changed({ type: "round_start", n: st.round.n, trend: this.currentTrend()?.title || null });
    return true;
  }

  finishRound() {
    const st = this.state;
    const now = this.now();
    // Ganador: el único con más puntos. Si dos o tres terminan iguales (o nadie donó) es EMPATE:
    // no hay ganador ni premio, y los empatados solo siguen si no hay nadie en la fila (ver rotate).
    const present = [0, 1, 2].filter((i) => st.dancers[i]);
    const max = Math.max(0, ...present.map((i) => st.dancers[i].score || 0));
    const top = present.filter((i) => (st.dancers[i].score || 0) === max);
    const winnerSlot = max > 0 && top.length === 1 ? top[0] : null;
    const tied = winnerSlot == null ? top : [];
    const winner = winnerSlot == null ? null : st.dancers[winnerSlot];
    let rewardId = null;
    if (winner && this.settings.prizeRolls > 0) {
      try { rewardId = this.onPrize({ rid: winner.rid, name: winner.name, rolls: this.settings.prizeRolls, roundId: st.round.id }); } catch (e) { this.log.error("[dance] premio", e); }
    }
    this.db.prepare("INSERT OR IGNORE INTO dance_rounds (id, n, ended_at, winner_id, winner_name, scores, reward_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(st.round.id || newId(), st.round.n, now, winner?.rid ?? null, winner?.name ?? null, JSON.stringify(st.dancers.map((d) => (d ? { rid: d.rid, name: d.name, score: d.score } : null))), rewardId);
    // Ronda = racha del campeón: sigue subiendo mientras defienda; si lo derrocan (o nadie gana) vuelve a 1.
    const prevChamp = st.champion;
    let dethroned = null;
    if (winner && prevChamp && prevChamp.rid === winner.rid) {
      st.champion = { ...prevChamp, wins: prevChamp.wins + 1 };
      st.nextRound = st.round.n + 1;
    } else if (winner) {
      if (prevChamp) dethroned = { rid: prevChamp.rid, name: prevChamp.name, wins: prevChamp.wins };
      st.champion = { rid: winner.rid, name: winner.name, wins: 1 };
      st.nextRound = prevChamp ? 1 : st.round.n + 1;
    } else {
      st.champion = null;
      st.nextRound = 1;
    }
    st.result = { winnerSlot, tied, winner: winner ? this.publicEntry(winner, winnerSlot) : null, prize: winner ? this.settings.prizeRolls : 0, endsAt: now + this.settings.resultSeconds * 1000, dethroned };
    st.phase = "result";
    this.changed({ type: "winner", slot: winnerSlot, entry: st.result.winner, prize: st.result.prize, n: st.round.n, wins: st.champion?.wins || 0, dethroned,
      tied: tied.map((i) => this.publicEntry(st.dancers[i], i)), points: max });
  }

  // Después del anuncio: salen los perdedores (o los tres si nadie donó) y entran los siguientes.
  // Siempre salen los 2 últimos (los que no ganaron). En empate, los empatados también salen,
  // pero solo si hay gente en la fila para reemplazarlos; si no, siguen a la siguiente ronda.
  rotate() {
    const st = this.state;
    const ws = st.result?.winnerSlot;
    const tied = new Set(ws == null ? st.result?.tied || [] : []);
    const byScore = (a, b) => (st.dancers[a].score || 0) - (st.dancers[b].score || 0) || (st.dancers[a].joinedAt || 0) - (st.dancers[b].joinedAt || 0);
    const losers = [0, 1, 2].filter((i) => st.dancers[i] && i !== ws && !tied.has(i)).sort(byScore);
    const tiedOut = [...tied].filter((i) => st.dancers[i]).sort((a, b) => (st.dancers[a].joinedAt || 0) - (st.dancers[b].joinedAt || 0));
    let queueLeft = st.queue.length;
    // Perdedores: salen; si no hay a quién meter y está activado "keepLosersIfNoQueue", siguen.
    const losersOut = this.settings.keepLosersIfNoQueue ? losers.slice(0, Math.min(losers.length, queueLeft)) : losers;
    queueLeft = Math.max(0, queueLeft - losersOut.length);
    const leaving = [...losersOut, ...tiedOut.slice(0, queueLeft)];
    const gone = [];
    for (const i of leaving) { gone.push(this.publicEntry(st.dancers[i], i)); st.dancers[i] = null; }
    for (const d of st.dancers) if (d) { d.score = 0; d.scoreAt = 0; }
    st.result = null;
    st.phase = "waiting";
    // Pausa antes de la siguiente ronda (nunca arranca de golpe); la cuenta sale en pantalla.
    st.nextStartAt = this.settings.autoNext ? this.now() + this.settings.breakSeconds * 1000 : 0;
    this.fillSlots();
    this.changed({ type: "rotate", gone, nextStartAt: st.nextStartAt });
  }

  // Reloj: fin de ronda, fin del anuncio y avatares que nunca cargaron.
  tick() {
    const st = this.state;
    const now = this.now();
    if (st.phase === "round" && now >= st.round.endsAt) this.finishRound();
    else if (st.phase === "waiting" && st.nextStartAt && now >= st.nextStartAt) { st.nextStartAt = 0; this.maybeStartRound(); }
    else if (st.phase === "result" && st.result && now >= st.result.endsAt) this.rotate();
    // Sin juego conectado no hay quien cargue avatares: pasan como listos (sirve para probar las pantallas).
    for (const d of st.dancers) {
      if (!d || d.state !== "loading") continue;
      if (!this.gameAlive() && now - (d.loadingSince || 0) > 3000) this.gameLoaded({ rid: d.rid, ok: true });
      else if (this.gameAlive() && now - (d.loadingSince || 0) > LOAD_TIMEOUT_MS) this.gameLoaded({ rid: d.rid, ok: false, reason: "timeout" });
    }
    // Hace rato que nadie nuevo escribe su usuario: las pantallas lo piden (cada promptSeconds).
    const every = this.settings.promptSeconds * 1000;
    if (st.running && every > 0 && now - this.lastJoinAt >= every && now - this.lastPromptAt >= every) {
      this.lastPromptAt = now;
      this.notify({ type: "prompt", queue: st.queue.length });
    }
    if (!this.gameAlive() && this.gameSeenAt && !this.wasDead) { this.wasDead = true; this.changed({ type: "game", alive: false }); }
    if (this.gameAlive()) this.wasDead = false;
  }

  // Premio al ganador: queda pendiente en la API y el juego lo entrega cuando entre a Sky Eggs
  // (aunque nunca haya jugado). kind 'dance', pack 'win<N>' = N tiradas de huevo con RngReveal.
  grantPrize({ rid, rolls, roundId }) {
    const id = newId();
    const day = new Date(this.now()).toISOString().slice(0, 10);
    this.db.prepare("INSERT INTO rewards (id, user_id, tier, source, day, created_at, kind, pack, period) VALUES (?, ?, 'dance', 'admin', ?, ?, 'dance', ?, ?)")
      .run(id, rid, day, this.now(), `win${rolls}`, String(roundId || "").slice(0, 24) || null);
    return id;
  }

  setTiktok(patch) {
    const prev = this.tiktok.state;
    this.tiktok = { ...this.tiktok, ...patch };
    if (patch.state && patch.state !== prev) this.changed({ type: "tiktok", state: this.tiktok.state, detail: this.tiktok.detail });
    else for (const fn of this.listeners) { try { fn("state", null); } catch {} }
  }

  recentRounds(limit = 10) {
    return this.db.prepare("SELECT n, ended_at AS endedAt, winner_id AS winnerId, winner_name AS winnerName, scores, reward_id AS rewardId FROM dance_rounds ORDER BY ended_at DESC LIMIT ?")
      .all(limit).map((r) => ({ ...r, scores: JSON.parse(r.scores || "[]") }));
  }
  topDonors(limit = 10) {
    return this.db.prepare("SELECT tiktok_id AS id, nick, coins, roblox_name AS roblox FROM dance_donors ORDER BY coins DESC LIMIT ?").all(limit);
  }
}
