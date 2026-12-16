// Configuración de la API (todo sale de variables de entorno).
const int = (name, def) => {
  const v = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(v) ? v : def;
};

export const config = {
  port: int("PORT", 8080),
  dbPath: process.env.DB_PATH || "/data/skyeggs.db",
  // Secreto compartido con el juego (Roblox Secrets → cabecera X-Game-Key). Mínimo 32 caracteres.
  gameKey: process.env.GAME_KEY || "",
  adminUser: process.env.ADMIN_USER || "admin",
  // Formato scrypt:<salt hex>:<hash hex>; se genera con `node src/hash-password.js`.
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH || "",
  cookieSecure: process.env.COOKIE_SECURE !== "false",
  // Máximo de premios que una cuenta puede cobrar por día (hora de Colombia).
  maxPerDay: {
    mythic: int("MAX_MYTHIC_PER_DAY", 5),
    legendary: int("MAX_LEGENDARY_PER_DAY", 5),
    // Ancestral (2026-12-08): la rareza de mascota más alta del juego. Tope bajo porque valen muchísimo.
    ancestral: int("MAX_ANCESTRAL_PER_DAY", 2),
  },
  // Nivel mínimo en el juego para recibir los premios (0 = sin mínimo). Mientras no lo tenga, quedan guardados.
  minLevel: int("MIN_LEVEL", 10),
  codeTtlHours: int("CODE_TTL_HOURS", 72),
  // Desfase horario para el "día" de los límites, en minutos (Colombia = -300, sin horario de verano).
  tzOffsetMin: int("TZ_OFFSET_MIN", -300),
  // Tiradas por minuto por IP.
  rollsPerMinute: int("ROLLS_PER_MINUTE", 40),
  // Cabecera con la IP real del visitante (Traefik pone X-Real-Ip).
  ipHeader: (process.env.IP_HEADER || "x-real-ip").toLowerCase(),
  robloxTimeoutMs: int("ROBLOX_TIMEOUT_MS", 4000),
  siteUrl: (process.env.SITE_URL || `https://${process.env.DOMAIN || "skyeggs.pro"}`).replace(/\/$/, ""),
  uploadsDir: process.env.UPLOADS_DIR || "/data/uploads",
  // Login con Discord y roles del servidor de Discord del juego.
  discord: {
    clientId: process.env.DISCORD_CLIENT_ID || "",
    clientSecret: process.env.DISCORD_CLIENT_SECRET || "",
    guildId: process.env.DISCORD_GUILD_ID || "",
    redirectUri: process.env.DISCORD_REDIRECT_URI || "",
    webhookUrl: process.env.DISCORD_WEBHOOK_URL || "",
    // Opcional: token del bot de la app de Discord (Bot → Reset Token). Con él la página pone y quita
    // los roles de creador sola. Sin él, los moderadores siguen dándolos a mano.
    botToken: process.env.DISCORD_BOT_TOKEN || "",
    // Roles de cada rango (opcionales). El rango base usa DISCORD_ROLE_CREATOR.
    levelRoles: {
      Active: process.env.DISCORD_ROLE_CREATOR_ACTIVE || "",
      Viral: process.env.DISCORD_ROLE_CREATOR_VIRAL || "",
      Star: process.env.DISCORD_ROLE_CREATOR_STAR || "",
      Elite: process.env.DISCORD_ROLE_CREATOR_ELITE || "",
    },
    roles: {
      admin: process.env.DISCORD_ROLE_ADMIN || "1560889139375898775",
      moderator: process.env.DISCORD_ROLE_MODERATOR || "1563742282392543312",
      creator: process.env.DISCORD_ROLE_CREATOR || "1561051688125730897",
    },
    // Programa de staff (2026-11-23): roles de Discord de cada rango.
    // Canal de anuncios del staff (el bot escribe y menciona al rango que corresponde).
    announceChannel: process.env.DISCORD_ANNOUNCE_CHANNEL || "1565510042851999834",
    // Bot más completo (2026-11-24): clave pública para los botones (Interactions Endpoint URL =
    // <sitio>/api/discord/interactions), canal de videos aprobados y canal de alertas de huevos.
    publicKey: process.env.DISCORD_PUBLIC_KEY || "",
    videoChannel: process.env.DISCORD_VIDEO_CHANNEL || "1560771030228799510",
    videoPingRole: process.env.DISCORD_ROLE_VIDEO_PING || "",
    eggChannel: process.env.DISCORD_EGG_CHANNEL || "1567675436681662604",
    eggPingRole: process.env.DISCORD_ROLE_EGG_PING || "1567693893963612250",
    // Portal de Krampus: un solo mensaje que se edita. true = al abrir se vuelve a publicar con ping a @Egg Ping
    // (y se borra el anterior); false = solo edición, sin ping.
    eventPortalPing: process.env.EVENT_PORTAL_PING !== "false",
    // Idioma del mensaje público (los botones "En mi idioma" responden en el de cada persona).
    eggLang: process.env.DISCORD_EGG_LANG || "es",
    // Changelog del juego y de la página (changelog.js): anuncio en inglés con botones 🇪🇸 / 🇺🇸.
    changelogChannel: process.env.DISCORD_CHANGELOG_CHANNEL || "1560770243155202080",
    staffRoles: {
      Helper: process.env.DISCORD_ROLE_HELPER || "1563735797444771961",
      ModeratorJr: process.env.DISCORD_ROLE_MODERATORJR || "1563736116300087337",
      Moderator: process.env.DISCORD_ROLE_STAFF_MODERATOR || "1563736465522036736",
    },
  },
  // Roblox: juego (para enlaces) y API key de Open Cloud OPCIONAL (permiso legacy-asset:manage) para
  // descargar las imágenes originales de los assets del juego (íconos de huevos y mascotas). Sin clave se
  // usa la API pública de miniaturas. Las imágenes se guardan en MEDIA_DIR y se sirven en /api/media/.
  roblox: {
    apiKey: process.env.ROBLOX_API_KEY || "",
    universeId: process.env.ROBLOX_UNIVERSE_ID || "10768674210",
    placeId: process.env.ROBLOX_PLACE_ID || "77372347150746",
  },
  mediaDir: process.env.MEDIA_DIR || "/data/media",
  // Dance Zone: clave opcional de Euler Stream (firma del live de TikTok con más límite). Sin clave usa el plan gratis.
  // DANCE_VOICE=off apaga el narrador (Edge-TTS).
  dance: { eulerApiKey: process.env.EULER_API_KEY || "", voice: process.env.DANCE_VOICE !== "off" },
  // País por IP (idioma de la página y métricas). Servicio sin clave; "off" lo apaga (queda el idioma del navegador).
  geo: { url: process.env.GEO_LOOKUP_URL ?? "https://api.country.is/", fallback: process.env.GEO_FALLBACK_URL ?? "https://ipwho.is/", timeoutMs: int("GEO_TIMEOUT_MS", 1500) },
  // Lectura automática de vistas (YouTube: páginas públicas + Return YouTube Dislike; resto: yt-dlp). YOUTUBE_API_KEY es opcional.
  views: {
    enabled: process.env.VIEWS_AUTO !== "false",
    ytdlpPath: process.env.YTDLP_PATH || "/opt/ytdlp/bin/yt-dlp",
    pipPath: process.env.YTDLP_PIP || "/opt/ytdlp/bin/pip",
    youtubeApiKey: process.env.YOUTUBE_API_KEY || "",
    refreshHours: int("VIEWS_REFRESH_HOURS", 6),
    maxFails: int("VIEWS_MAX_FAILS", 4),
    timeoutMs: int("VIEWS_TIMEOUT_MS", 45_000),
  },
  creators: {
    // Días después de cerrar la semana / el mes para reclamar su pack.
    claimGraceDaysWeek: int("CLAIM_GRACE_DAYS_WEEK", 3),
    claimGraceDaysMonth: int("CLAIM_GRACE_DAYS_MONTH", 5),
    // Rangos automáticos: si en una semana no sube ningún video baja a Creator. El aviso llega
    // WARN_DAYS_BEFORE días antes del fin de la semana y la bajada se aplica DEMOTION_GRACE_HOURS
    // después de que termina (margen para subir la evidencia de un video del domingo).
    autoTiers: process.env.CREATOR_AUTO_TIERS !== "false",
    warnDaysBefore: int("CREATOR_WARN_DAYS_BEFORE", 3),
    demotionGraceHours: int("CREATOR_DEMOTION_GRACE_HOURS", 24),
    // Creadores antiguos (ya tenían el tag en el juego sin pasar por la página): días para aplicar
    // desde el aviso, y fecha límite final (hora de Colombia) tras la cual se les quita el rol.
    legacyNoticeDays: int("LEGACY_NOTICE_DAYS", 3),
    legacyDeadline: Date.parse(`${process.env.LEGACY_DEADLINE || "2027-01-01"}T00:00:00-05:00`),
  },
  // Programa de staff: Helper → Moderator Jr → Moderator.
  staff: {
    // El staff que ya existía tiene hasta esta fecha (hora de Colombia) para vincular Discord + Roblox.
    linkDeadline: Date.parse(`${process.env.STAFF_LINK_DEADLINE || "2026-12-01"}T00:00:00-05:00`),
    // Tareas mensuales: meses seguidos sin cumplir antes de salir del staff (0 = nunca automático).
    failMonthsToRemove: int("STAFF_FAIL_MONTHS_TO_REMOVE", 2),
    // Día del mes en que llega el aviso si van por debajo de la mitad.
    warnDay: int("STAFF_WARN_DAY", 20),
    // Días después de fin de mes para revisar evidencias antes de cerrar el mes.
    graceDays: int("STAFF_GRACE_DAYS", 3),
  },
};
if (!config.discord.redirectUri) config.discord.redirectUri = `${config.siteUrl}/api/auth/discord/callback`;

// Probabilidades en millonésimas (suman 1.000.000). Iguales a las de la página (site/js/main.js).
// 2026-12-08 (pedido del dueño): mucho más fácil sacar Legendaria, Mítica y Ancestral (Ancestral 5 %).
// Antes: 80 / 15 / 4 / 0,75 / 0,2 / 0,05 % y sin Ancestral.
export const TIERS = [
  { key: "common", weight: 400_000 },
  { key: "uncommon", weight: 200_000 },
  { key: "rare", weight: 130_000 },
  { key: "epic", weight: 80_000 },
  { key: "legendary", weight: 80_000 },
  { key: "mythic", weight: 60_000 },
  { key: "ancestral", weight: 50_000 },
];
// Rarezas que dan premio en el juego (tirada de mascota de esa rareza en el buzón).
export const PRIZE_TIERS = new Set(["legendary", "mythic", "ancestral"]);

export function validateConfig() {
  const problems = [];
  if (config.gameKey.length < 32) problems.push("GAME_KEY falta o tiene menos de 32 caracteres");
  if (!/^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/.test(config.adminPasswordHash))
    problems.push("ADMIN_PASSWORD_HASH falta o no tiene el formato de `node src/hash-password.js`");
  const total = TIERS.reduce((s, t) => s + t.weight, 0);
  if (total !== 1_000_000) problems.push(`Las probabilidades suman ${total}, deben sumar 1000000`);
  return problems;
}
