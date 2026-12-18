// Dance Zone: show en vivo de TikTok con 3 bailarines de Roblox.
// La API manda: fila, bailarines, rondas, puntos, DJ y premio. El juego (place Dance Zone)
// y las pantallas del live (site/dance/) solo muestran lo que dice esta máquina de estados.
// Ver docs/sistemas/dance-zone.md del proyecto.
import { randomBytes } from "node:crypto";

const USERNAME_RE = /^@?([A-Za-z0-9_]{3,20})$/;
const ANIM_RE = /^\d{1,20}$/;
const SLOTS = 5;              // puestos que existen (Dancer1..Dancer5); se usan 3 o 5 (state.slots)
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
  // Qué pasa con los que pierden si la fila está vacía: "keep" = siguen bailando (como antes);
  // "mannequin" = salen igual y su puesto queda con un maniquí ("¡Escribe tu usuario!") hasta que
  // alguien escriba; el ganador (o los empatados) siguen. La ronda solo empieza con los 3 puestos llenos.
  vacateMode: "keep",
  queueMax: 100,
  // Un regalo de 1 moneda por bailarín (Dancer1, Dancer2, Dancer3). Se comparan por nombre (sin mayúsculas) o id.
  slotGifts: [{ name: "Rose", id: "" }, { name: "GG", id: "" }, { name: "Ice Cream Cone", id: "" }, { name: "TikTok", id: "" }, { name: "Thumbs Up", id: "" }],
  // Cuántos bailan: "3", "5" o "auto" (5 cuando la fila pasa de autoFiveAt; vuelve a 3 cuando baja del 60 %).
  // El cambio se aplica entre rondas.
  dancerMode: "auto",
  autoFiveAt: 100,
  bumpGift: { name: "Finger Heart", id: "" },   // prioridad: pasa delante de todos los que no donaron (detrás de otros con prioridad)
  frontGift: { name: "Hand Heart", id: "" },
  clearGift: { name: "Capybara", id: "" },
  djGift: { name: "Hand Heart", id: "" },                 // quien lo dona pasa a ser el DJ (necesita su usuario de Roblox escrito)
  hypeAt: 50,                                   // regalos en una ronda para el modo noche: foco al que va ganando y rayos con cada regalo      // vacía la fila (30 monedas); quien lo dona, si estaba en la fila, queda primero    // pasa al primer puesto de la fila (el dueño elige el regalo, p. ej. uno de 10 monedas)
  pointsMode: "coins",                          // coins = monedas × cantidad · count = cantidad
  prizeRolls: 5,                                // tiradas de huevo para el ganador (Sky Eggs)
  streakSpinFrom: 6,                            // desde esta victoria seguida, +1 tirada de Spin Rewards por victoria (0 = nunca)
  showPrize: false,                             // el anuncio del ganador dice que su premio lo espera en el juego (apagado: lives sin referencias al juego)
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
  // del anterior si hay más de uno). El trend suena SOLO mientras alguien va ganando (lo baila el líder,
  // vuelve a empezar desde el principio cuando cambia el líder); en empate suenan tieMusic y el baile de empate. Sin trends: music/tieMusic.
  trends: [],
  // Recordatorio "cómo entrar a bailar" si nadie nuevo entra en este tiempo (0 = nunca; mínimo 120 s). Sin
  // sonido y espaciado: TikTok sanciona pedir interacción de forma mecánica y repetida. Lo principal es el
  // letrero fijo "Cómo jugar" de la barra.
  promptSeconds: 300,
  // Pista incompleta: si hay 1 o 2 bailarines esperando y nadie más escribe en `seconds`, se completa con
  // jugadores que ya bailaron antes (al azar; los de `favorites` primero). Ceden su puesto en cuanto alguien
  // de la fila puede entrar y no reciben premio (no están en el live).
  autoFill: { enabled: true, seconds: 30, favorites: [] },
  // Empate largo (nadie ha donado o van iguales): cada `every` segundos UN bailarín (por turnos) se tira el
  // paso del trend durante `seconds` y vuelve con los demás; el narrador lo comenta. No cambia los puntos.
  spotlight: { enabled: true, every: 25, seconds: 8 },
  // Narrador (voz de Edge-TTS en la pantalla de audio): anuncia a los que entran, agradece regalos, etc.
  narrator: { enabled: true, volume: 1, join: true, gifts: true, prompt: true, dj: true, winner: true, round: true, welcome: true, spot: true, welcomeSeconds: 60 },
  volume: 0.8,
  sfxVolume: 0.7,         // efectos de sonido de las pantallas (regalos, anuncios…)
  syncOffsetMs: 0,       // ajuste fino de la música respecto al juego (+ = música más tarde)
  overlayKey: "",
});

// Íconos de los regalos subidos a Roblox (el juego los pone encima del nombre de cada bailarín).
// Clave: nombre del regalo en minúsculas. Regalo nuevo = subir su ícono y añadirlo aquí.
const GIFT_RBX = { "rose": 79750293731441, "gg": 110908302490330, "ice cream cone": 94043535191321, "tiktok": 116993791035210, "thumbs up": 99021779245891 };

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
// Golpes de la música (picos de graves): el juego los usa para mover la cámara y los efectos a ritmo.
const MAX_BEATS = 1200;
export function cleanBeats(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const b of list.slice(0, MAX_BEATS)) {
    const t = Number(Array.isArray(b) ? b[0] : b?.t);
    const k = Number(Array.isArray(b) ? b[1] : b?.s);
    if (Number.isFinite(t) && t >= 0 && t <= 600) out.push([Math.round(t * 100) / 100, Number.isFinite(k) ? Math.round(Math.min(1, Math.max(0, k)) * 100) / 100 : 0.5]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
const cleanTrack = (t, base) => ({
  url: cleanUrl(t?.url ?? base.url),
  title: cleanText(t?.title ?? base.title, 80),
  durationMs: clampInt(t?.durationMs ?? base.durationMs, 1000, 600_000, DEFAULTS.music.durationMs),
  choreo: cleanChoreo(t?.choreo ?? base.choreo ?? []),
  gain: num(t?.gain ?? base.gain ?? 1, 0.1, 3, 1),   // volumen propio (encima de la normalización automática)
  beats: cleanBeats(t?.beats ?? base.beats ?? []),   // golpes de la canción [[segundo, fuerza 0-1], …] (los mide el control)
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
    // delay: segundos de la canción antes de que empiece el emote (baila normal mientras tanto).
    // fade: fundido propio al entrar y salir del emote (vacío = el general, fadeSeconds).
    delay: num(t?.delay, 0, 30, 0), fade: t?.fade === "" || t?.fade == null ? null : num(t.fade, 0, 1.5, 0.15),
    enabled: t?.enabled === undefined ? true : Boolean(t.enabled),
  };
}
// Se puede usar en una ronda: tiene canción y emote (o coreografía), y está activado.
export const trendReady = (t) => Boolean(t && t.enabled && t.url && (t.anim || t.choreo.length));
// Tramos que baila el juego: la coreografía si la tiene; si no, el emote en toda la canción.
export const trendChoreo = (t) => (t.choreo.length ? t.choreo
  : [{ from: Math.min(t.delay || 0, t.durationMs / 1000 - 0.5), to: Math.round(t.durationMs / 10) / 100, anim: t.anim, offset: t.offset, speed: t.speed, label: t.title }]);

// Cámara del juego (la mueve el cliente de Roblox). calm = director suave (casi siempre planos abiertos y
// enfoques medidos: empate, DJ a mitad de ronda, bailarín que entra); auto = director dinámico (cambia de plano solo);
// manual = el plano que elige el dueño. reactive = planos automáticos al cambiar el DJ, el líder o al ganar.
export const SHOTS = ["wide", "dj", "leader", "d1", "d2", "d3", "d4", "d5", "orbit", "low", "dolly", "sweep", "custom"];
export const CAM_TARGETS = ["stage", "dj", "leader", "d1", "d2", "d3", "d4", "d5"];
export const CAM_CUES = ["dj", "leader", "winner", "round", "shake", "punch", "spin", "d1", "d2", "d3", "d4", "d5"];
export const CAMERA_DEFAULTS = Object.freeze({ mode: "calm", shot: "wide", target: "stage", yaw: 0, pitch: 12, dist: 12, height: 0, fov: 60, zoom: 1, smooth: 0.6, every: 8, reactive: true });
export function cleanCamera(c, base = CAMERA_DEFAULTS) {
  const v = { ...base, ...(c || {}) };
  return {
    mode: ["auto", "calm", "cine", "manual"].includes(v.mode) ? v.mode : base.mode,
    shot: SHOTS.includes(v.shot) ? v.shot : base.shot,
    target: CAM_TARGETS.includes(v.target) ? v.target : base.target,
    yaw: num(v.yaw, -180, 180, 0, 1), pitch: num(v.pitch, -30, 80, 12, 1), dist: num(v.dist, 3, 60, 12, 0.5),
    height: num(v.height, -5, 20, 0, 0.5), fov: num(v.fov, 20, 100, 60, 1), zoom: num(v.zoom, 0.5, 2, 1, 0.05),
    smooth: num(v.smooth, 0, 3, 0.6, 0.05), every: num(v.every, 3, 60, 8, 1), reactive: v.reactive === undefined ? true : Boolean(v.reactive),
  };
}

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
    vacateMode: (s.vacateMode ?? base.vacateMode) === "mannequin" ? "mannequin" : "keep",
    narrator: (() => {
      const n = { ...DEFAULTS.narrator, ...(base.narrator || {}), ...(s.narrator || {}) };
      const out = { volume: Math.min(1.5, Math.max(0, Number(n.volume) || 0)) };
      for (const k of ["enabled", "join", "gifts", "prompt", "dj", "winner", "round", "welcome", "spot"]) out[k] = n[k] !== false;
      out.welcomeSeconds = clampInt(n.welcomeSeconds, 20, 600, 60);
      return out;
    })(),
    queueMax: clampInt(s.queueMax ?? base.queueMax, 5, 500, DEFAULTS.queueMax),
    slotGifts: [0, 1, 2, 3, 4].map((i) => cleanGift((s.slotGifts || [])[i] ?? (base.slotGifts || [])[i] ?? DEFAULTS.slotGifts[i], (base.slotGifts || [])[i] || DEFAULTS.slotGifts[i])),
    dancerMode: ["3", "5", "auto"].includes(String(s.dancerMode ?? base.dancerMode)) ? String(s.dancerMode ?? base.dancerMode) : "auto",
    autoFiveAt: clampInt(s.autoFiveAt ?? base.autoFiveAt ?? DEFAULTS.autoFiveAt, 5, 1000, DEFAULTS.autoFiveAt),
    bumpGift: cleanGift(s.bumpGift ?? base.bumpGift, base.bumpGift),
    frontGift: cleanGift(s.frontGift ?? base.frontGift, base.frontGift),
    djGift: cleanGift(s.djGift ?? base.djGift ?? DEFAULTS.djGift, base.djGift || DEFAULTS.djGift),
    hypeAt: clampInt(s.hypeAt ?? base.hypeAt ?? DEFAULTS.hypeAt, 0, 10_000, DEFAULTS.hypeAt),
    clearGift: cleanGift(s.clearGift ?? base.clearGift ?? DEFAULTS.clearGift, base.clearGift || DEFAULTS.clearGift),
    pointsMode: (s.pointsMode ?? base.pointsMode) === "count" ? "count" : "coins",
    prizeRolls: clampInt(s.prizeRolls ?? base.prizeRolls, 0, 10, DEFAULTS.prizeRolls),
    streakSpinFrom: clampInt(s.streakSpinFrom ?? base.streakSpinFrom ?? DEFAULTS.streakSpinFrom, 0, 100, DEFAULTS.streakSpinFrom),
    showPrize: (s.showPrize ?? base.showPrize ?? DEFAULTS.showPrize) !== false,
    djDefault: (USERNAME_RE.exec(cleanText(s.djDefault ?? base.djDefault, 21)) || [])[1] || DEFAULTS.djDefault,
    dances: {},
    music: cleanTrack(s.music, base.music),
    tieMusic: cleanTrack(s.tieMusic, base.tieMusic || DEFAULTS.tieMusic),
    trends: (Array.isArray(s.trends) ? s.trends : base.trends || []).slice(0, MAX_TRENDS).map(cleanTrend)
      .filter((t, i, all) => all.findIndex((x) => x.id === t.id) === i),
    autoFill: (() => {
      const a = { ...DEFAULTS.autoFill, ...(base.autoFill || {}), ...(s.autoFill || {}) };
      const fav = (Array.isArray(a.favorites) ? a.favorites : String(a.favorites || "").split(/[\s,;]+/))
        .map((n) => (USERNAME_RE.exec(cleanText(String(n), 21)) || [])[1]).filter(Boolean);
      return { enabled: a.enabled !== false, seconds: clampInt(a.seconds, 10, 600, 30), favorites: [...new Set(fav)].slice(0, 100) };
    })(),
    spotlight: (() => {
      const a = { ...DEFAULTS.spotlight, ...(base.spotlight || {}), ...(s.spotlight || {}) };
      return { enabled: a.enabled !== false, every: clampInt(a.every, 10, 300, 25), seconds: clampInt(a.seconds, 3, 30, 8) };
    })(),
    promptSeconds: (() => { const v = clampInt(s.promptSeconds ?? base.promptSeconds ?? DEFAULTS.promptSeconds, 0, 3600, DEFAULTS.promptSeconds); return v > 0 ? Math.max(120, v) : 0; })(),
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

// Preguntas por el turno: "¿en qué puesto voy?", "¿cuándo me toca?", "¿ya estoy en la fila?".
const ASK_RE = new RegExp([
  "puesto", "posici[oó]n", "(^|[^a-zñ])yo([^a-zñ]|$)", "lugar", "turno", "fila", "lista", "cola", "n[uú]mero", "#\s*\d",
  "me toca", "toca a m[ií]", "me tocar[aá]", "mi turno", "cu[aá]ndo (entro|bailo|salgo|me toca|paso|voy)", "cu[aá]nto falta", "falta mucho", "falta poco",
  "en (qu[eé]|q) (voy|puesto|lugar|n[uú]mero)", "q puesto", "que puesto", "ya estoy", "estoy (en|dentro|anotad|apuntad|inscrit)", "sigo (en|esperando)",
  "me (anotaste|agregaste|pusiste|apuntaste|metiste|registraste)", "qued[eé]", "y yo", "yo cu[aá]ndo", "a qu[eé] hora", "cu[aá]ntos faltan", "cu[aá]ntos hay",
  "position", "my spot", "my turn", "queue", "am i in", "in line", "when (do|will|is) i", "how long",
].join("|"), "i");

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
    this.pending = new Set();
    this.prioWaiting = new Map();       // tiktokId → "prio" | "front" (donó antes de escribir su usuario)           // usuarios de Roblox (minúsculas) o tiktok buscándose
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
      -- Métricas para siempre (no se borran con «Reiniciar DJ»): quién gana, quién dona, qué regalos, cada live.
      CREATE TABLE IF NOT EXISTS dance_player_stats (
        rid INTEGER PRIMARY KEY, name TEXT, rounds INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0,
        ties INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, points INTEGER NOT NULL DEFAULT 0,
        best_streak INTEGER NOT NULL DEFAULT 0, joins INTEGER NOT NULL DEFAULT 0, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS dance_donor_stats (
        tiktok_id TEXT PRIMARY KEY, nick TEXT, avatar TEXT, roblox_id INTEGER, roblox_name TEXT,
        coins INTEGER NOT NULL DEFAULT 0, gifts INTEGER NOT NULL DEFAULT 0, events INTEGER NOT NULL DEFAULT 0,
        comments INTEGER NOT NULL DEFAULT 0, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS dance_gift_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, tiktok_id TEXT, nick TEXT, gift_id TEXT, gift_name TEXT,
        count INTEGER NOT NULL, coins INTEGER NOT NULL, effect TEXT, slot INTEGER, target_rid INTEGER, round_id TEXT, session_id TEXT, fake INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS dance_gift_log_at ON dance_gift_log (at);
      -- Un minuto del show: audiencia y actividad (para saber qué días y horas conviene hacer live).
      CREATE TABLE IF NOT EXISTS dance_minutes (
        minute INTEGER PRIMARY KEY, session_id TEXT, live INTEGER NOT NULL DEFAULT 0, viewers_max INTEGER NOT NULL DEFAULT 0,
        viewers_sum INTEGER NOT NULL DEFAULT 0, samples INTEGER NOT NULL DEFAULT 0, members INTEGER NOT NULL DEFAULT 0,
        comments INTEGER NOT NULL DEFAULT 0, gifts INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0,
        joins INTEGER NOT NULL DEFAULT 0, rounds INTEGER NOT NULL DEFAULT 0, queue_max INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS dance_sessions (
        id TEXT PRIMARY KEY, started_at INTEGER NOT NULL, ended_at INTEGER, tiktok_user TEXT,
        rounds INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0, gifts INTEGER NOT NULL DEFAULT 0,
        joins INTEGER NOT NULL DEFAULT 0, comments INTEGER NOT NULL DEFAULT 0, peak_viewers INTEGER NOT NULL DEFAULT 0
      );
    `);
    // Columnas nuevas de dance_rounds (bases creadas antes).
    for (const col of ["started_at INTEGER", "trend TEXT", "total_points INTEGER", "tied INTEGER", "session_id TEXT"]) {
      try { db.exec(`ALTER TABLE dance_rounds ADD COLUMN ${col}`); } catch {}
    }
    const row = (k) => { try { return JSON.parse(db.prepare("SELECT v FROM dance_kv WHERE k = ?").get(k)?.v || "null"); } catch { return null; } };
    this.settings = cleanSettings(row("settings") || {}, DEFAULTS);
    // Una vez (2026-12-18): el regalo de DJ pasa a ser Hand Heart si estaba vacío (el dueño lo pidió).
    if (!row("mig_dj_hand_heart")) {
      if (!this.settings.djGift.name && !this.settings.djGift.id) this.settings.djGift = { name: "Hand Heart", id: "" };
      db.prepare("INSERT OR REPLACE INTO dance_kv (k, v) VALUES ('mig_dj_hand_heart', 'true')").run();
    }
    const st = row("state") || {};
    this.state = {
      running: Boolean(st.running),
      phase: st.phase || "off",
      paused: st.paused || null,          // { at, remainingMs } mientras está en pausa
      // Un puesto por bailarín en uso: 3 o 5 (slots).
      dancers: Array.from({ length: st.slots === 5 ? 5 : 3 }, (_, i) => (Array.isArray(st.dancers) ? st.dancers[i] || null : null)),
      slots: st.slots === 5 ? 5 : 3,
      queue: Array.isArray(st.queue) ? st.queue : [],
      round: st.round || { n: 0, id: null, startedAt: 0, endsAt: 0 },
      result: st.result || null,          // { winnerSlot, endsAt, prize }
      loopEpoch: st.loopEpoch || this.now(),
      links: st.links || {},              // tiktokId → { rid, name } (quién es quién en Roblox)
      dj: st.dj || null,
      djClaim: st.djClaim || null,
      djFx: st.djFx || 0,
      // Campeón: quien ganó la última ronda y sigue defendiendo. La ronda cuenta su racha:
      // sube mientras siga ganando y vuelve a 1 cuando lo derrocan.
      champion: st.champion || null,      // { rid, name, wins }
      nextRound: st.nextRound || 1,
      trend: st.trend || null,            // id del trend de la ronda (null = canciones normales)
      camera: cleanCamera(st.camera),
      camCue: st.camCue || null,          // plano especial momentáneo { id, type, slot, ms }
      session: st.session || null,        // id del live en curso (métricas)
      dayMode: ["day", "night"].includes(st.dayMode) ? st.dayMode : "auto",   // ciclo de día y noche del escenario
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
  // Con el show encendido nunca hay silencio: entre rondas (y en el empate del final) suena la de empate.
  musicKey() {
    const st = this.state;
    if (!st.running) return null;
    const inRound = st.phase === "round" || st.phase === "result" || (st.phase === "paused" && st.paused?.from !== "waiting");
    if (!inRound) return st.phase === "waiting" ? "tie" : null;
    const poses = this.poses();
    const lead = poses.findIndex((p) => p === "lead" || p === "win");
    // Momento del trend en el empate: suena el trend mientras ese bailarín se tira el paso.
    if (lead < 0 && st.spot && this.now() < st.spot.until && this.currentTrend()) return `trend:${st.trend}:spot${st.spot.slot}`;
    // Trend: solo cuando alguien va ganando; vuelve a empezar si cambia el líder.
    // El trend vuelve a empezar desde el principio cuando cambia quién lo baila (nadie lo empieza por la mitad).
    if (lead >= 0) return this.currentTrend() ? `trend:${st.trend}:${st.dancers[lead].rid}` : `lead:${st.dancers[lead].rid}`;
    return "tie";
  }

  changed(event = null) {
    // Cambió quién va ganando (o pasó a empate): la canción y el baile vuelven a empezar juntos.
    const key = this.musicKey();
    if (key !== this.state.musicKey) {
      this.state.musicKey = key;
      if (key) this.state.loopEpoch = this.now();
    }
    // Planos automáticos de cámara: DJ nuevo y nuevo líder.
    const djName = this.state.dj?.isDefault ? null : this.state.dj?.name || null;
    if (this.lastDj !== undefined && djName && djName !== this.lastDj) this.cue("dj", { ms: 5000, auto: true });
    this.lastDj = djName;
    const leadSlot = this.state.phase === "round" ? this.poses().indexOf("lead") : -1;
    const leadRid = leadSlot >= 0 ? this.state.dancers[leadSlot].rid : null;
    if (leadRid && leadRid !== this.lastLead) this.cue("leader", { slot: leadSlot, ms: 3500, auto: true });
    this.lastLead = leadRid;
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

  // ---------- puestos (3 o 5) ----------
  idx() { return Array.from({ length: this.state.slots }, (_, i) => i); }
  targetSlots() {
    const m = this.settings.dancerMode;
    if (m === "3" || m === "5") return Number(m);
    const q = this.state.queue.length;
    const at = this.settings.autoFiveAt;
    return this.state.slots === 5 ? (q >= Math.floor(at * 0.6) ? 5 : 3) : (q > at ? 5 : 3);
  }
  // Cambia entre 3 y 5 bailarines (solo fuera de la ronda). Al bajar a 3, el 4 y el 5 vuelven al inicio de la fila.
  applyMode() {
    const st = this.state;
    if (st.phase === "round" || st.phase === "result" || (st.phase === "paused" && st.paused?.from !== "waiting")) return false;
    const want = this.targetSlots();
    if (want === st.slots) return false;
    if (want < st.slots) {
      const back = st.dancers.slice(want).filter(Boolean).map((d) => ({ ...d, score: 0, scoreAt: 0, state: undefined, loadingSince: undefined }));
      st.dancers.length = want;
      st.queue.unshift(...back.filter((d) => !d.auto));
    } else {
      while (st.dancers.length < want) st.dancers.push(null);
    }
    st.slots = want;
    this.fillSlots();
    this.recomputeDj();
    this.changed({ type: "mode", slots: want });
    return true;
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
    const { phase, result } = this.state;
    const dancers = this.state.dancers.slice(0, this.state.slots);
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
    // Momento del trend en el empate: ese bailarín se tira el paso; los demás siguen igual.
    const spot = this.state.spot && this.now() < this.state.spot.until ? this.state.spot.slot : -1;
    if (max <= 0) return dancers.map((d, i) => (d ? (i === spot ? "spot" : "dance") : null));
    // 1 adelante → lead/back. 2 empatados arriba → ellos bailan el empate y el tercero, triste. 3 iguales → todos empate.
    if (leaders === 1) return dancers.map((d) => (d ? (d.score === max ? "lead" : "back") : null));
    return dancers.map((d, i) => (d ? (d.score === max ? (i === spot ? "spot" : "dance") : "back") : null));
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
      ...(e.auto ? { auto: true } : {}),
      ...(e.prio ? { prio: true } : {}),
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
        // preload: canciones que pueden sonar en esta ronda (la pantalla de audio las deja listas antes).
        const upcoming = st.nextTrend ? s.trends.find((t) => t.id === st.nextTrend && trendReady(t)) : null;
        const next = [this.currentTrend(), s.tieMusic, s.music, upcoming].filter((t) => t?.url).map((t) => t.url);
        return {
          mode, trend: trend ? { id: trend.id, title: trend.title } : null, url: track?.url || "", title: track?.title || "", loopMs: (track || s.music).durationMs, epoch: st.loopEpoch,
          gain: track?.gain ?? 1, preload: [...new Set(next)], beats: track?.beats || [],
          playing: Boolean(track?.url) && st.running && st.phase !== "paused", volume: s.volume, offsetMs: s.syncOffsetMs, sfxVolume: s.sfxVolume,
        };
      })(),
      champion: st.champion,
      showPrize: s.showPrize,
      dayMode: st.dayMode,
      // Modo noche de la ronda (muchos regalos): foco al que va ganando; strike = rayo sobre un puesto.
      hype: Boolean(st.hype), strike: st.strike || null, djFx: st.djFx || 0,
      vacateMode: s.vacateMode,
      narrator: { enabled: s.narrator.enabled, volume: s.narrator.volume },
      camera: st.camera,
      camCue: st.camCue,
      dances: s.dances,
      // Coreografías (tramos de emotes) de la canción del líder y la de empate; el juego las baila.
      choreo: { lead: s.music.choreo || [], tie: s.tieMusic.choreo || [], trend: this.currentTrend() ? trendChoreo(this.currentTrend()) : [], fade: (st.musicKey || "").startsWith("trend:") ? this.currentTrend()?.fade ?? s.fadeSeconds : s.fadeSeconds,
        preload: [...new Set(s.trends.filter(trendReady).flatMap((t) => trendChoreo(t).map((g) => g.anim)))] },
      slots: st.slots,
      dancers: st.dancers.slice(0, st.slots).map((d, i) => (d ? { ...this.publicEntry(d, i), pose: poses[i] } : null)),
      queue: st.queue.map((e) => this.publicEntry(e)),
      dj: st.dj,
      result: st.result ? { winnerSlot: st.result.winnerSlot, winner: st.result.winner || null, prize: st.result.prize || 0, endsAt: st.result.endsAt, dethroned: st.result.dethroned || null } : null,
      gifts: { slots: s.slotGifts.slice(0, st.slots).map((g) => ({ ...this.giftView(g), rbx: GIFT_RBX[String(g.name || "").toLowerCase()] || null })), bump: this.giftView(s.bumpGift), front: this.giftView(s.frontGift), clear: this.giftView(s.clearGift), dj: s.djGift.name || s.djGift.id ? this.giftView(s.djGift) : null },
      game: { alive: this.gameAlive() },
      tiktok: { state: this.tiktok.state, viewers: this.tiktok.viewers, user: s.tiktokUser },
    };
  }

  // ---------- cámara ----------
  // Plano especial momentáneo (el cliente lo reconoce por el id nuevo). Los automáticos respetan «reactive».
  cue(type, { slot = null, ms = 4000, auto = false } = {}) {
    if (!CAM_CUES.includes(type)) return false;
    if (auto && !this.state.camera.reactive) return false;
    this.state.camCue = { id: newId().slice(0, 8), type, slot: slot ?? null, ms: clampInt(ms, 500, 20_000, 4000), auto };
    return true;
  }

  // ---------- métricas (para siempre) ----------
  metric(fn) { try { fn(); } catch (e) { this.log.warn("[dance] métrica", e.message); } }
  // Contador del minuto actual (comments, gifts, coins, joins, rounds, members).
  bumpMinute(field, n = 1) {
    const m = Math.floor(this.now() / 60_000);
    this.metric(() => this.db.prepare(`INSERT INTO dance_minutes (minute, session_id, ${field}) VALUES (?, ?, ?)
      ON CONFLICT(minute) DO UPDATE SET ${field} = ${field} + excluded.${field}, session_id = COALESCE(session_id, excluded.session_id)`).run(m, this.state.session || null, n));
  }
  // Una muestra por minuto mientras el show o el live están encendidos: espectadores y fila.
  sampleMinute() {
    const m = Math.floor(this.now() / 60_000);
    if (this.lastSample === m) return;
    this.lastSample = m;
    const live = this.tiktok.state === "live" ? 1 : 0;
    if (!live && !this.state.running) return;
    const v = live ? this.tiktok.viewers || 0 : 0;
    this.metric(() => this.db.prepare(`INSERT INTO dance_minutes (minute, session_id, live, viewers_max, viewers_sum, samples, queue_max) VALUES (?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(minute) DO UPDATE SET live = MAX(live, excluded.live), viewers_max = MAX(viewers_max, excluded.viewers_max),
      viewers_sum = viewers_sum + excluded.viewers_sum, samples = samples + 1, queue_max = MAX(queue_max, excluded.queue_max)`)
      .run(m, this.state.session || null, live, v, v, this.state.queue.length));
  }
  // Mapa día × hora en la zona horaria de quien mira (tz, p. ej. "America/Bogota"): monedas, regalos,
  // donadores, espectadores, comentarios… y cuándo suelen estar los mejores donadores.
  timeStats({ days = 90, tz = "UTC" } = {}) {
    let fmt;
    try { fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", hourCycle: "h23" }); } catch { tz = "UTC"; fmt = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", hour: "numeric", hourCycle: "h23" }); }
    const WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
    const cache = new Map();
    const slotOf = (ms) => {
      const h = Math.floor(ms / 3_600_000);
      if (cache.has(h)) return cache.get(h);
      const parts = Object.fromEntries(fmt.formatToParts(new Date(h * 3_600_000)).map((p) => [p.type, p.value]));
      const v = [WD[parts.weekday] ?? 0, Number(parts.hour) % 24];
      cache.set(h, v);
      return v;
    };
    const since = days > 0 ? this.now() - days * 86_400_000 : 0;
    const cells = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ liveMin: 0, viewersSum: 0, samples: 0, viewersMax: 0, coins: 0, gifts: 0, donors: new Set(), comments: 0, members: 0, joins: 0, rounds: 0 })));
    for (const r of this.db.prepare("SELECT minute, live, viewers_max, viewers_sum, samples, members, comments, joins, rounds FROM dance_minutes WHERE minute >= ?").iterate(Math.floor(since / 60_000))) {
      const [d, h] = slotOf(r.minute * 60_000);
      const c = cells[d][h];
      c.liveMin += r.live; c.viewersSum += r.viewers_sum; c.samples += r.live ? r.samples : 0; c.viewersMax = Math.max(c.viewersMax, r.viewers_max);
      c.comments += r.comments; c.members += r.members; c.joins += r.joins; c.rounds += r.rounds;
    }
    const donorSlots = new Map();   // tiktok_id → { coins, slots: Map("d-h" → coins) }
    for (const g of this.db.prepare("SELECT at, tiktok_id, nick, coins, count FROM dance_gift_log WHERE fake = 0 AND at >= ?").iterate(since)) {
      const [d, h] = slotOf(g.at);
      const c = cells[d][h];
      c.coins += g.coins; c.gifts += g.count; c.donors.add(g.tiktok_id);
      const ds = donorSlots.get(g.tiktok_id) || { id: g.tiktok_id, nick: g.nick, coins: 0, slots: new Map() };
      ds.coins += g.coins; ds.nick = g.nick || ds.nick;
      ds.slots.set(`${d}-${h}`, (ds.slots.get(`${d}-${h}`) || 0) + g.coins);
      donorSlots.set(g.tiktok_id, ds);
    }
    const grid = cells.map((row) => row.map((c) => ({
      liveMin: c.liveMin, viewersAvg: c.samples ? Math.round(c.viewersSum / c.samples) : 0, viewersMax: c.viewersMax, coins: c.coins, gifts: c.gifts,
      donors: c.donors.size, comments: c.comments, members: c.members, joins: c.joins, rounds: c.rounds,
      coinsPerHour: c.liveMin ? Math.round(c.coins / (c.liveMin / 60)) : 0,
    })));
    const topDonors = [...donorSlots.values()].sort((a, b) => b.coins - a.coins).slice(0, 15).map((d) => ({
      id: d.id, nick: d.nick, coins: d.coins,
      best: [...d.slots.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, coins]) => { const [day, hour] = k.split("-").map(Number); return { day, hour, coins }; }),
    }));
    return { tz, days, grid, topDonors };
  }
  bumpSession(field, n = 1) {
    if (["comments", "gifts", "coins", "joins", "rounds"].includes(field)) this.bumpMinute(field, n);
    if (!this.state.session) return;
    this.metric(() => this.db.prepare(`UPDATE dance_sessions SET ${field} = ${field} + ? WHERE id = ?`).run(n, this.state.session));
  }
  donorStat(tt, { coins = 0, gifts = 0, events = 0, comments = 0 } = {}) {
    const link = this.state.links[tt.id] || null;
    const now = this.now();
    this.metric(() => this.db.prepare(`INSERT INTO dance_donor_stats (tiktok_id, nick, avatar, roblox_id, roblox_name, coins, gifts, events, comments, first_at, last_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(tiktok_id) DO UPDATE SET nick = COALESCE(excluded.nick, nick), avatar = COALESCE(excluded.avatar, avatar),
      roblox_id = COALESCE(excluded.roblox_id, roblox_id), roblox_name = COALESCE(excluded.roblox_name, roblox_name), coins = coins + excluded.coins,
      gifts = gifts + excluded.gifts, events = events + excluded.events, comments = comments + excluded.comments, last_at = excluded.last_at`)
      .run(tt.id, tt.nick || null, tt.avatar || null, link?.rid ?? null, link?.name ?? null, coins, gifts, events, comments, now, now));
  }
  playerStat(e, patch) {
    const now = this.now();
    const f = { rounds: 0, wins: 0, ties: 0, losses: 0, points: 0, joins: 0, streak: 0, ...patch };
    this.metric(() => this.db.prepare(`INSERT INTO dance_player_stats (rid, name, rounds, wins, ties, losses, points, best_streak, joins, first_at, last_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(rid) DO UPDATE SET name = excluded.name, rounds = rounds + excluded.rounds, wins = wins + excluded.wins,
      ties = ties + excluded.ties, losses = losses + excluded.losses, points = points + excluded.points, joins = joins + excluded.joins,
      best_streak = MAX(best_streak, excluded.best_streak), last_at = excluded.last_at`)
      .run(e.rid, e.name, f.rounds, f.wins, f.ties, f.losses, f.points, f.streak, f.joins, now, now));
  }
  openSession() {
    if (this.state.session) return;
    this.state.session = newId();
    this.metric(() => this.db.prepare("INSERT INTO dance_sessions (id, started_at, tiktok_user, peak_viewers) VALUES (?, ?, ?, ?)")
      .run(this.state.session, this.now(), this.settings.tiktokUser || null, this.tiktok.viewers || 0));
  }
  closeSession() {
    if (!this.state.session) return;
    this.metric(() => this.db.prepare("UPDATE dance_sessions SET ended_at = ? WHERE id = ?").run(this.now(), this.state.session));
    this.state.session = null;
  }

  // Resumen para el control (pestaña Métricas). days = 0 → desde siempre.
  stats({ days = 30 } = {}) {
    const since = days > 0 ? this.now() - days * 86_400_000 : 0;
    const q = (sql, ...a) => this.db.prepare(sql).all(...a);
    const one = (sql, ...a) => this.db.prepare(sql).get(...a);
    const totals = {
      ...one("SELECT COUNT(*) AS sessions, COALESCE(MAX(peak_viewers), 0) AS peakViewers, COALESCE(SUM(COALESCE(ended_at, ?) - started_at), 0) AS liveMs FROM dance_sessions WHERE started_at >= ?", this.now(), since),
      ...one("SELECT COUNT(*) AS rounds, COALESCE(SUM(winner_id IS NULL), 0) AS draws FROM dance_rounds WHERE ended_at >= ?", since),
      ...one("SELECT COALESCE(SUM(coins), 0) AS coins, COALESCE(SUM(count), 0) AS gifts, COUNT(DISTINCT tiktok_id) AS donors FROM dance_gift_log WHERE fake = 0 AND at >= ?", since),
      ...one("SELECT COUNT(*) AS dancers FROM dance_player_stats WHERE last_at >= ?", since),
    };
    return {
      days, totals,
      winners: q("SELECT rid, name, wins, rounds, ties, losses, points, best_streak AS bestStreak, last_at AS lastAt FROM dance_player_stats WHERE rounds > 0 AND last_at >= ? ORDER BY wins DESC, points DESC LIMIT 15", since),
      dancers: q("SELECT rid, name, points, rounds, joins FROM dance_player_stats WHERE last_at >= ? ORDER BY points DESC LIMIT 15", since),
      donors: q(`SELECT g.tiktok_id AS id, MAX(g.nick) AS nick, SUM(g.coins) AS coins, SUM(g.count) AS gifts, d.roblox_name AS roblox, d.comments AS comments
        FROM dance_gift_log g LEFT JOIN dance_donor_stats d ON d.tiktok_id = g.tiktok_id WHERE g.fake = 0 AND g.at >= ? GROUP BY g.tiktok_id ORDER BY coins DESC LIMIT 15`, since),
      chatters: q("SELECT tiktok_id AS id, nick, comments, coins FROM dance_donor_stats WHERE comments > 0 AND last_at >= ? ORDER BY comments DESC LIMIT 10", since),
      gifts: q("SELECT gift_name AS name, MAX(gift_id) AS id, SUM(count) AS count, SUM(coins) AS coins, COUNT(DISTINCT tiktok_id) AS donors FROM dance_gift_log WHERE fake = 0 AND at >= ? GROUP BY gift_name ORDER BY coins DESC LIMIT 15", since),
      trends: q("SELECT trend, COUNT(*) AS rounds, ROUND(AVG(total_points), 1) AS avgPoints, SUM(winner_id IS NULL) AS draws FROM dance_rounds WHERE trend IS NOT NULL AND ended_at >= ? GROUP BY trend ORDER BY avgPoints DESC", since)
        .map((r) => ({ ...r, title: this.settings.trends.find((t) => t.id === r.trend)?.title || r.trend })),
      // Monedas por hora (UTC; el control la pasa a la hora de la PC).
      byHour: q("SELECT CAST((at / 3600000) % 24 AS INTEGER) AS hourUtc, SUM(coins) AS coins, SUM(count) AS gifts FROM dance_gift_log WHERE fake = 0 AND at >= ? GROUP BY hourUtc ORDER BY hourUtc", since),
      sessions: q("SELECT id, started_at AS startedAt, ended_at AS endedAt, rounds, coins, gifts, joins, comments, peak_viewers AS peakViewers FROM dance_sessions WHERE started_at >= ? ORDER BY started_at DESC LIMIT 15", since),
    };
  }

  // Alguien entró al live (TikTok "member"): solo lo oye el narrador (no va al feed ni cambia el estado).
  onMember({ tiktokId, nick }) {
    const tt = { id: cleanText(String(tiktokId || ""), 40), nick: cleanText(nick, 40) };
    if (!tt.id) return;
    this.bumpMinute("members");
    for (const fn of this.listeners) { try { fn("member", { type: "member", tt }); } catch {} }
  }

  // ---------- comentarios: registro de jugadores ----------
  async onChat({ tiktokId, nick, avatar, text }) {
    const tt = { id: cleanText(String(tiktokId || ""), 40), nick: cleanText(nick, 40), avatar: cleanUrl(avatar) || null };
    if (!tt.id) return { ok: false, reason: "no_user" };
    const name = parseUsername(text);
    this.donorStat(tt, { comments: 1 });
    this.bumpSession("comments");
    this.notify({ type: "chat", tt, text: cleanText(text, 150), username: name });
    if (!name) {
      // Pregunta por su puesto ("¿en qué puesto voy?", "¿cuándo me toca?"): el narrador se lo recuerda.
      if (ASK_RE.test(String(text || ""))) this.emitRepeat(tt, true);
      return { ok: false, reason: "not_username" };
    }
    const r = await this.register(name, tt);
    if (r.reason === "already_in") this.emitRepeat(tt, false);
    return r;
  }
  // Ya estaba (lo volvió a escribir o preguntó): solo para el narrador, que decide si contesta (sin spam).
  emitRepeat(tt, ask) {
    const e = this.findByTiktok(tt.id);
    if (!e) return;
    const slot = this.state.dancers.indexOf(e);
    const ev = { type: "repeat", tt, ask, where: slot >= 0 ? "dancer" : "queue", position: slot >= 0 ? null : this.state.queue.indexOf(e) + 1, entry: this.publicEntry(e, slot >= 0 ? slot : null) };
    for (const fn of this.listeners) { try { fn("repeat", ev); } catch {} }
  }

  // Entra a la fila (o al escenario si hay hueco). Si esa cuenta de TikTok ya está EN LA FILA con
  // otro usuario, se corrige (se equivocó al escribirlo) y conserva su puesto; si ya está bailando, no.
  async register(name, tt, { manual = false } = {}) {
    const mine = this.findByTiktok(tt.id);
    const onStage = mine && this.state.dancers.includes(mine);
    if (onStage) return { ok: false, reason: "already_in" };
    if (mine && mine.name.toLowerCase() === name.toLowerCase()) return { ok: false, reason: "already_in" };
    // Su cuenta está bailando de relleno: pasa a ser suya (sin moverse del puesto).
    const filler = this.state.dancers.find((d) => d?.auto && d.name.toLowerCase() === name.toLowerCase());
    if (filler && !mine) {
      delete filler.auto;
      filler.tt = tt;
      this.state.links[tt.id] = { rid: filler.rid, name: filler.name, avatar: filler.avatar || null };
      this.lastJoinAt = this.now();
      this.recomputeDj();
      this.changed({ type: "claim", entry: this.publicEntry(filler, this.state.dancers.indexOf(filler)) });
      return { ok: true, where: "dancer" };
    }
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
    // Donó Finger Heart (o el regalo de primer puesto) antes de escribir su usuario: entra con prioridad.
    const early = this.prioWaiting.get(tt.id);
    this.prioWaiting.delete(tt.id);
    if (early) entry.prio = true;
    this.state.queue.splice(early === "front" ? 0 : early ? this.prioEnd() : this.state.queue.length, 0, entry);
    this.lastJoinAt = this.now();
    this.playerStat(entry, { joins: 1 });
    this.bumpSession("joins");
    this.fillSlots();
    const slot = this.state.dancers.findIndex((d) => d?.rid === entry.rid);
    this.recomputeDj();
    this.changed({ type: "join", entry: this.publicEntry(entry, slot >= 0 ? slot : null), where: slot >= 0 ? "dancer" : "queue", position: slot >= 0 ? null : this.state.queue.indexOf(entry) + 1 });
    return { ok: true, where: slot >= 0 ? "dancer" : "queue" };
  }

  // Huecos libres en el escenario → los primeros de la fila (quedan "cargando" hasta que el juego confirme).
  // Puesto donde entra alguien con prioridad: detrás de los que ya la tienen, delante del resto.
  prioEnd() {
    const i = this.state.queue.findIndex((e) => !e.prio);
    return i < 0 ? this.state.queue.length : i;
  }

  fillSlots() {
    if (this.state.phase === "round" || this.state.phase === "result" || (this.state.phase === "paused" && this.state.paused?.from !== "waiting")) return false;
    let moved = false;
    // Los de relleno ceden su puesto a la gente de la fila.
    const n = this.state.slots;
    for (let i = 0; i < n && this.state.queue.length > this.state.dancers.slice(0, n).filter((d) => !d).length; i++) {
      if (this.state.dancers[i]?.auto) { this.state.dancers[i] = null; moved = true; }
    }
    for (let i = 0; i < n; i++) {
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
    let slot = s.slotGifts.slice(0, st.slots).findIndex((g) => giftMatches(g, gift));
    // Quien está bailando y manda otro regalo (que no es de otro bailarín ni de la fila/DJ): se le suma a él.
    const isSpecial = giftMatches(s.clearGift, gift) || giftMatches(s.djGift, gift);
    if (slot < 0 && !isSpecial && st.phase === "round") {
      const mine = st.dancers.slice(0, st.slots).findIndex((d) => d?.tt?.id === tt.id);
      if (mine >= 0) slot = mine;
    }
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
    } else if (giftMatches(s.djGift, gift)) {
      // Regalo de DJ: quien lo manda se sube a la cabina (si aún no escribió su usuario, al escribirlo).
      st.djClaim = { ttId: tt.id, at: now };
      effect = { type: "dj_claim", pending: !link };
    } else if (giftMatches(s.clearGift, gift)) {
      // Vaciar la fila: salen todos los que esperan menos quien lo donó (si estaba en la fila).
      const mine = st.queue.find((e) => e.tt?.id === tt.id) || null;
      const removed = st.queue.length - (mine ? 1 : 0);
      st.queue = mine ? [mine] : [];
      effect = { type: "clear", removed, keep: mine ? mine.rid : null };
    } else if (giftMatches(s.frontGift, gift) || giftMatches(s.bumpGift, gift)) {
      const front = giftMatches(s.frontGift, gift);
      const idx = st.queue.findIndex((e) => e.tt?.id === tt.id);
      if (idx >= 0) {
        const [e] = st.queue.splice(idx, 1);
        e.prio = true;
        const to = front ? 0 : this.prioEnd();
        st.queue.splice(to, 0, e);
        effect = { type: "move", rid: e.rid, from: idx, to, front, prio: !front };
      } else if (!this.findByTiktok(tt.id)) {
        // Todavía no escribió su usuario: la prioridad le espera para cuando lo escriba.
        this.prioWaiting.set(tt.id, front ? "front" : "prio");
        if (this.prioWaiting.size > 500) this.prioWaiting.delete(this.prioWaiting.keys().next().value);
      }
    }
    // Muchos regalos en la ronda: modo noche (foco al que va ganando) y, desde ahí, un rayo por cada voto.
    let hypeNow = false;
    const strikeBefore = st.strike?.id;
    if (st.phase === "round" && !fake) {
      st.round.gifts = (st.round.gifts || 0) + n;
      if (s.hypeAt > 0 && !st.hype && st.round.gifts >= s.hypeAt) { st.hype = true; hypeNow = true; this.cue("shake", { ms: 1500, auto: true }); }
      else if (st.hype && effect?.type === "vote") st.strike = { id: (st.strike?.id || 0) + 1, slot: effect.slot };
    }
    const target = effect?.type === "vote" ? st.dancers[effect.slot] : null;
    this.metric(() => this.db.prepare("INSERT INTO dance_gift_log (at, tiktok_id, nick, gift_id, gift_name, count, coins, effect, slot, target_rid, round_id, session_id, fake) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(now, tt.id, tt.nick || null, gift.giftId || null, gift.giftName || null, n, coins, effect?.type || null, effect?.slot ?? null, target?.rid ?? null, st.phase === "round" ? st.round.id : null, st.session, fake ? 1 : 0));
    if (!fake) { this.donorStat(tt, { coins, gifts: n, events: 1 }); this.bumpSession("coins", coins); this.bumpSession("gifts", n); }
    const djChanged = this.recomputeDj();
    const event = { type: "gift", tt, gift, count: n, coins, effect, ...(hypeNow ? { hype: true } : {}) };
    if (effect || djChanged || hypeNow || st.strike?.id !== strikeBefore) this.changed(event);
    else this.notify(event);
    return { ok: true, effect };
  }

  // DJ = quien más donó en total y tiene usuario de Roblox; si no hay nadie, el dueño.
  // Foto: la de TikTok; si no tiene, la de su avatar de Roblox (si escribió su usuario).
  photoOf(tiktokId, tiktokAvatar) { return tiktokAvatar || this.state.links[tiktokId]?.avatar || null; }

  recomputeDj() {
    // Regalo de DJ: quien lo mandó (con su usuario de Roblox) manda en la cabina hasta el siguiente.
    const claim = this.state.djClaim ? this.db.prepare("SELECT tiktok_id, nick, avatar, coins, roblox_id, roblox_name FROM dance_donors WHERE tiktok_id = ? AND roblox_id IS NOT NULL").get(this.state.djClaim.ttId) : null;
    const top = claim || this.db.prepare("SELECT tiktok_id, nick, avatar, coins, roblox_id, roblox_name FROM dance_donors WHERE roblox_id IS NOT NULL AND coins > 0 ORDER BY coins DESC, first_at ASC LIMIT 1").get();
    const next = top
      ? { rid: Number(top.roblox_id), name: top.roblox_name, nick: top.nick, coins: Number(top.coins), isDefault: false, avatar: this.photoOf(top.tiktok_id, top.avatar) }
      : { rid: null, name: this.settings.djDefault, nick: null, coins: 0, isDefault: true, avatar: this.defaultDjPhoto(this.settings.djDefault) };
    const prev = this.state.dj;
    if (prev && prev.rid === next.rid && prev.name === next.name && prev.coins === next.coins && prev.avatar === next.avatar) return false;
    this.state.dj = next;
    const changedDj = !prev || prev.rid !== next.rid || prev.name !== next.name || prev.avatar !== next.avatar;
    // DJ nuevo: entrada especial en el juego (efectos en la cabina).
    if (changedDj && prev && prev.name !== next.name) this.state.djFx = (this.state.djFx || 0) + 1;
    return changedDj;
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
        this.openSession();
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
        this.closeSession();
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
      // Cámara: ajustes (plano, modo, ángulos…) y planos especiales momentáneos (DJ, sacudida, giro…).
      case "camera":
        st.camera = cleanCamera(args.camera || {}, st.camera);
        this.changed();
        return { ok: true, camera: st.camera };
      case "camCue": {
        const type = String(args.type || "");
        if (!this.cue(type, { slot: args.slot == null ? null : clampInt(args.slot, 0, SLOTS - 1, 0), ms: args.ms })) return { ok: false, error: "bad_cue" };
        this.changed();
        return { ok: true };
      }
      // Recarga las pantallas del live (LIVE Studio) para que tomen la versión nueva.
      case "reloadScreens":
        this.notify({ type: "reload", at: now });
        return { ok: true };
      // Frase de prueba del narrador.
      case "say":
        this.notify({ type: "narrate", text: cleanText(args.text, 160) || "Probando, probando. ¡Bienvenidos a la pista de baile!", force: true });
        return { ok: true };
      // Día y noche del escenario: auto (cambia con las rondas) o fijo en día / noche.
      case "dayMode": {
        const mode = String(args.mode || "");
        if (!["auto", "day", "night"].includes(mode)) return { ok: false, error: "bad_mode" };
        st.dayMode = mode;
        this.changed();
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
        // En un live real no: saldría en pantalla como un regalo que nadie mandó (interacción falsa para TikTok).
        if (this.tiktok.state === "live") return { ok: false, error: "live_on" };
        const slot = clampInt(args.slot, 0, this.state.slots - 1, 0);
        if (st.phase !== "round") return { ok: false, error: "no_round" };
        const g = this.settings.slotGifts[slot];
        const info = this.giftView(g);
        const nick = cleanText(args.nick, 30) || "Admin";
        return this.onGift({ tiktokId: `admin:${nick.toLowerCase()}`, nick, giftId: info.id, giftName: g.name || info.name, diamonds: info.diamonds || 1, count: clampInt(args.count, 1, 10_000, 1), fake: true });
      }
      // Puntos del dueño a un bailarín (también en live): solo mueve la barra. No sale como regalo ni
      // como donador (no aparenta una donación que nadie hizo).
      // Llenar ya los puestos libres (antes de la ronda) con bailarines de antes, al azar con prioridad
      // a la lista de favoritos. Para probar con la sala llena; son de relleno (ceden su puesto y sin premio).
      case "fillRandom": return this.fillRandom();
      case "addPoints": {
        const slot = clampInt(args.slot, 0, this.state.slots - 1, 0);
        const d = st.dancers[slot];
        if (st.phase !== "round" || !d) return { ok: false, error: "no_round" };
        const n = clampInt(args.points, -100_000, 100_000, 1);
        d.score = Math.max(0, (d.score || 0) + n);
        d.scoreAt = this.now();
        this.changed({ type: "points", slot, points: n, entry: this.publicEntry(d, slot) });
        return { ok: true, score: d.score };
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
    if (!st.dancers.slice(0, st.slots).every((d) => d && d.state === "ready")) return false;
    const now = this.now();
    // Si el campeón ya no está en el escenario (lo quitaron o se fue), la cuenta vuelve a 1.
    if (st.champion && !st.dancers.some((d) => d?.rid === st.champion.rid)) { st.champion = null; st.nextRound = 1; }
    st.round = { n: st.nextRound || 1, id: newId(), startedAt: now, endsAt: now + this.settings.roundSeconds * 1000 };
    for (const d of st.dancers) { d.score = 0; d.scoreAt = 0; }
    st.result = null;
    st.phase = "round";
    st.spot = null;
    st.hype = false;
    st.strike = null;
    this.tieSince = now;
    this.spotDone = new Set();
    // Trend de esta ronda: el que ya se eligió (y precargó) en la ronda anterior, o uno al azar.
    const ready = st.nextTrend && this.settings.trends.some((t) => t.id === st.nextTrend && trendReady(t));
    st.trend = ready ? st.nextTrend : this.pickTrend();   // suena cuando alguien va ganando
    // El de la próxima ronda se elige ya: la pantalla de audio lo descarga antes y no hay espera al empezar.
    st.nextTrend = this.pickTrend();
    this.cue("round", { ms: 3000, auto: true });
    const champ = st.champion ? st.dancers.find((d) => d?.rid === st.champion.rid) : null;
    this.changed({ type: "round_start", n: st.round.n, trend: this.currentTrend()?.title || null, champion: champ ? champ.display || champ.name : null, slots: st.slots });
    return true;
  }

  finishRound() {
    const st = this.state;
    const now = this.now();
    // Ganador: el único con más puntos. Si dos o tres terminan iguales (o nadie donó) es EMPATE:
    // no hay ganador ni premio, y los empatados solo siguen si no hay nadie en la fila (ver rotate).
    const present = this.idx().filter((i) => st.dancers[i]);
    const max = Math.max(0, ...present.map((i) => st.dancers[i].score || 0));
    const top = present.filter((i) => (st.dancers[i].score || 0) === max);
    const winnerSlot = max > 0 && top.length === 1 ? top[0] : null;
    const tied = winnerSlot == null ? top : [];
    const winner = winnerSlot == null ? null : st.dancers[winnerSlot];
    let rewardId = null;
    // Racha de esta victoria (el campeón que defiende suma 1). Desde streakSpinFrom: +1 tirada de Spin Rewards.
    const streak = winner ? (st.champion?.rid === winner.rid ? st.champion.wins + 1 : 1) : 0;
    const spins = winner && this.settings.streakSpinFrom > 0 && streak >= this.settings.streakSpinFrom ? 1 : 0;
    if (winner && !winner.auto && (this.settings.prizeRolls > 0 || spins)) {
      try { rewardId = this.onPrize({ rid: winner.rid, name: winner.name, rolls: this.settings.prizeRolls, spins, streak, roundId: st.round.id }); } catch (e) { this.log.error("[dance] premio", e); }
    }
    const total = present.reduce((a, i) => a + (st.dancers[i].score || 0), 0);
    this.db.prepare("INSERT OR IGNORE INTO dance_rounds (id, n, ended_at, winner_id, winner_name, scores, reward_id, started_at, trend, total_points, tied, session_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(st.round.id || newId(), st.round.n, now, winner?.rid ?? null, winner?.name ?? null, JSON.stringify(st.dancers.map((d) => (d ? { rid: d.rid, name: d.name, score: d.score } : null))), rewardId,
        st.round.startedAt || null, this.currentTrend()?.id || null, total, max > 0 && tied.length > 1 ? 1 : 0, st.session);
    this.bumpSession("rounds");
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
    for (const i of present) {
      const d = st.dancers[i];
      const won = i === winnerSlot;
      this.playerStat(d, { rounds: 1, wins: won ? 1 : 0, ties: max > 0 && tied.includes(i) && tied.length > 1 ? 1 : 0, losses: !won && !tied.includes(i) ? 1 : 0, points: d.score || 0, streak: won ? st.champion.wins : 0 });
    }
    if (winner) this.cue("winner", { slot: winnerSlot, ms: 6000, auto: true });
    st.spot = null;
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
    const losers = this.idx().filter((i) => st.dancers[i] && i !== ws && !tied.has(i)).sort(byScore);
    const tiedOut = [...tied].filter((i) => st.dancers[i]).sort((a, b) => (st.dancers[a].joinedAt || 0) - (st.dancers[b].joinedAt || 0));
    let queueLeft = st.queue.length;
    // Perdedores: salen; si no hay a quién meter y está activado "keepLosersIfNoQueue", siguen.
    // Modo maniquí: los que perdieron salen aunque no haya fila (su puesto queda con el maniquí).
    const losersOut = this.settings.vacateMode === "mannequin" || !this.settings.keepLosersIfNoQueue ? losers : losers.slice(0, Math.min(losers.length, queueLeft));
    queueLeft = Math.max(0, queueLeft - losersOut.length);
    // Modo maniquí y nadie donó (sin ganador ni puntos): salen los 3 y quedan 3 maniquíes.
    const nobodyScored = this.idx().every((i) => !st.dancers[i] || !(st.dancers[i].score > 0));
    const leaving = this.settings.vacateMode === "mannequin" && ws == null && nobodyScored
      ? this.idx().filter((i) => st.dancers[i])
      : [...losersOut, ...tiedOut.slice(0, queueLeft)];
    const gone = [];
    for (const i of leaving) { gone.push(this.publicEntry(st.dancers[i], i)); st.dancers[i] = null; }
    // El ganador pasa al puesto 2 (el del centro, el que más se ve).
    if (ws != null && ws !== 1 && st.dancers[ws]) [st.dancers[1], st.dancers[ws]] = [st.dancers[ws], st.dancers[1]];
    for (const d of st.dancers) if (d) { d.score = 0; d.scoreAt = 0; }
    st.result = null;
    st.hype = false;
    st.strike = null;
    st.phase = "waiting";
    // Pausa antes de la siguiente ronda (nunca arranca de golpe); la cuenta sale en pantalla.
    st.nextStartAt = this.settings.autoNext ? this.now() + this.settings.breakSeconds * 1000 : 0;
    this.applyMode() || this.fillSlots();
    this.changed({ type: "rotate", gone, nextStartAt: st.nextStartAt });
  }

  // Reloj: fin de ronda, fin del anuncio y avatares que nunca cargaron.
  tick() {
    const st = this.state;
    const now = this.now();
    this.sampleMinute();
    if (st.phase === "round" && now >= st.round.endsAt) this.finishRound();
    else if (st.phase === "waiting" && st.nextStartAt && now >= st.nextStartAt) { st.nextStartAt = 0; this.maybeStartRound(); }
    else if (st.phase === "result" && st.result && now >= st.result.endsAt) this.rotate();
    // Sin juego conectado no hay quien cargue avatares: pasan como listos (sirve para probar las pantallas).
    for (const d of st.dancers) {
      if (!d || d.state !== "loading") continue;
      if (!this.gameAlive() && now - (d.loadingSince || 0) > 3000) this.gameLoaded({ rid: d.rid, ok: true });
      else if (this.gameAlive() && now - (d.loadingSince || 0) > LOAD_TIMEOUT_MS) this.gameLoaded({ rid: d.rid, ok: false, reason: "timeout" });
    }
    if (st.running && st.phase === "waiting") this.applyMode();
    this.autoFillTick(now);
    this.spotlightTick(now);
    // Hace rato que nadie nuevo escribe su usuario: las pantallas lo piden (cada promptSeconds).
    const every = this.settings.promptSeconds * 1000;
    if (st.running && every > 0 && now - this.lastJoinAt >= every && now - this.lastPromptAt >= every) {
      this.lastPromptAt = now;
      this.notify({ type: "prompt", queue: st.queue.length });
    }
    if (!this.gameAlive() && this.gameSeenAt && !this.wasDead) { this.wasDead = true; this.changed({ type: "game", alive: false }); }
    if (this.gameAlive()) this.wasDead = false;
  }

  // ---------- relleno de la pista ----------
  // 1 o 2 bailarines esperando, nadie en la fila y nadie nuevo en autoFill.seconds → entra uno de antes.
  autoFillTick(now) {
    const st = this.state;
    const a = this.settings.autoFill;
    const present = st.dancers.slice(0, st.slots).filter(Boolean).length;
    const waiting = a.enabled && st.running && st.phase === "waiting" && !st.queue.length && present > 0 && present < st.slots;
    if (!waiting) { this.fillSince = 0; return; }
    if (!this.fillSince) this.fillSince = now;
    if (now - this.fillSince < a.seconds * 1000 || now - this.lastJoinAt < a.seconds * 1000 || this.filling) return;
    this.fillSince = now;   // un intento por periodo
    this.filling = true;
    this.autoFillOne().catch((e) => this.log.warn("[dance] relleno", e.message)).finally(() => { this.filling = false; });
  }
  // Alguien que ya bailó y no está: primero los favoritos (75 %), si no al azar entre los 200 más recientes.
  pickFiller(tried = new Set()) {
    const used = new Set([...tried, ...this.everyone().map((e) => e.name.toLowerCase())]);
    const fav = this.settings.autoFill.favorites.filter((n) => !used.has(n.toLowerCase()));
    if (fav.length && Math.random() < 0.75) return fav[Math.floor(Math.random() * fav.length)];
    let rows = [];
    try { rows = this.db.prepare("SELECT name FROM dance_player_stats WHERE name IS NOT NULL ORDER BY last_at DESC LIMIT 200").all(); } catch {}
    const pool = rows.map((r) => r.name).filter((n) => !used.has(n.toLowerCase()));
    if (!pool.length) return fav[0] || null;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  // Hasta 3 intentos (un favorito mal escrito o una cuenta borrada no deja la pista sin completar).
  async fillRandom() {
    const st = this.state;
    if (st.phase !== "waiting" && st.phase !== "off") return { ok: false, error: "round_running" };
    this.fillSlots();
    let added = 0;
    for (let i = 0; i < 12 && st.dancers.some((d) => !d); i++) {
      if (await this.autoFillOne({ force: true })) added++;
    }
    return { ok: true, added, free: st.dancers.filter((d) => !d).length };
  }
  async autoFillOne({ force = false } = {}) {
    let user = null;
    const tried = new Set();
    for (let i = 0; i < 3 && !user; i++) {
      const name = this.pickFiller(tried);
      if (!name) return false;
      tried.add(name.toLowerCase());
      user = await this.lookupUser(name).catch(() => null);
    }
    const st = this.state;
    const slot = st.dancers.slice(0, st.slots).findIndex((d) => !d);
    if (!user || slot < 0 || (st.phase !== "waiting" && !(force && st.phase === "off")) || (st.queue.length && !force) || this.findByRoblox(user.userId)) return false;
    st.dancers[slot] = { rid: user.userId, name: user.name, display: user.displayName || user.name, avatar: user.avatar || null, tt: { id: `auto:${user.userId}`, nick: "", avatar: null },
      joinedAt: this.now(), score: 0, scoreAt: 0, auto: true, state: "loading", loadingSince: this.now() };
    this.changed({ type: "join", entry: this.publicEntry(st.dancers[slot], slot), where: "dancer", auto: true });
    return true;
  }

  // ---------- momento del trend en el empate ----------
  spotlightTick(now) {
    const st = this.state;
    const sp = this.settings.spotlight;
    if (st.spot && now >= st.spot.until) { st.spot = null; this.tieSince = now; this.changed(); }
    if (st.phase !== "round") return;
    if (st.spot) return;
    if (st.musicKey !== "tie") { this.tieSince = now; return; }
    if (!sp.enabled) return;
    if (now - (this.tieSince || now) < sp.every * 1000 || st.round.endsAt - now < (sp.seconds + 3) * 1000) return;
    // Por turnos entre los que bailan el empate (los que van atrás, no).
    const poses = this.poses();
    // Una sola vez por bailarín en cada ronda, por turnos.
    this.spotDone = this.spotDone || new Set();
    const can = this.idx().filter((i) => st.dancers[i] && poses[i] === "dance" && !this.spotDone.has(st.dancers[i].rid));
    if (!can.length) return;
    const slot = can[0];
    this.spotDone.add(st.dancers[slot].rid);
    // Dura una vuelta del trend (tope 20 s); sin trend, `seconds`.
    const trend = this.currentTrend();
    const ms = trend ? Math.min(20_000, Math.max(3000, trend.durationMs || sp.seconds * 1000)) : sp.seconds * 1000;
    st.spot = { slot, until: now + ms };
    this.cue("leader", { slot, ms, auto: true });
    this.changed({ type: "spot", slot, entry: this.publicEntry(st.dancers[slot], slot), trend: this.currentTrend()?.title || null });
  }

  // Premio al ganador: queda pendiente en la API y el juego lo entrega cuando entre a Sky Eggs
  // (aunque nunca haya jugado). kind 'dance', pack 'win<N>' = N tiradas de huevo con RngReveal.
  // pack "win<N>" o "win<N>s<S>t<T>": N tiradas de huevo, S tiradas de Spin Rewards (racha T).
  grantPrize({ rid, rolls, spins = 0, streak = 0, roundId }) {
    const id = newId();
    const day = new Date(this.now()).toISOString().slice(0, 10);
    this.db.prepare("INSERT INTO rewards (id, user_id, tier, source, day, created_at, kind, pack, period) VALUES (?, ?, 'dance', 'admin', ?, ?, 'dance', ?, ?)")
      .run(id, rid, day, this.now(), spins > 0 ? `win${rolls}s${spins}t${streak}` : `win${rolls}`, String(roundId || "").slice(0, 24) || null);
    return id;
  }

  setTiktok(patch) {
    const prev = this.tiktok.state;
    this.tiktok = { ...this.tiktok, ...patch };
    if (this.state.session && this.tiktok.viewers > (this.peakViewers || 0)) {
      this.peakViewers = this.tiktok.viewers;
      this.metric(() => this.db.prepare("UPDATE dance_sessions SET peak_viewers = MAX(peak_viewers, ?) WHERE id = ?").run(this.tiktok.viewers, this.state.session));
    }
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
