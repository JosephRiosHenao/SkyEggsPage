// Conexión con el LIVE de TikTok para Dance Zone (comentarios y regalos).
// TikTok no tiene API oficial de LIVE: se usa tiktok-live-connector (firma con Euler Stream;
// EULER_API_KEY opcional sube los límites). Se carga solo si se usa, así el resto de la API
// sigue sin dependencias y las pruebas no la necesitan.

const RETRY_MS = 30_000;

const avatarOf = (u) => u?.avatarThumb?.urlList?.[0] || u?.avatarMedium?.urlList?.[0] || null;
const userOf = (u) => ({ tiktokId: u?.displayId || u?.uniqueId || String(u?.id || u?.userId || ""), nick: u?.nickname || "", avatar: avatarOf(u) });

export function createTiktokLink({ show, cfg, log = console, load = () => import("tiktok-live-connector") }) {
  let conn = null;
  let user = "";
  let timer = null;
  let stopped = false;
  const streaks = new Map(); // racha de un regalo → último repeatCount contado

  const set = (state, detail = "") => show.setTiktok({ state, detail, since: Date.now(), ...(state !== "live" ? { viewers: 0 } : {}) });

  // Regalos con racha (type 1): TikTok manda un evento por cada actualización con el total acumulado.
  // Se cuenta solo la diferencia, así la barra sube en vivo sin contar dos veces.
  function giftUnits(ev) {
    const repeat = Math.max(1, Number(ev.repeatCount) || 1);
    if (Number(ev.gift?.type) !== 1) return repeat;
    const key = `${ev.user?.id || ev.user?.displayId}:${ev.giftId}:${ev.groupId || ""}`;
    const prev = streaks.get(key) || 0;
    if (Number(ev.repeatEnd) === 1) streaks.delete(key); else streaks.set(key, repeat);
    if (streaks.size > 5000) streaks.delete(streaks.keys().next().value);
    return Math.max(0, repeat - prev);
  }

  async function connect(username) {
    user = String(username || "").replace(/^@/, "");
    if (!user) { set("off", "Falta el usuario de TikTok"); return { ok: false, error: "no_user" }; }
    await disconnect(false);
    stopped = false;
    set("connecting", `@${user}`);
    let mod;
    try { mod = await load(); } catch (e) {
      set("error", "Falta instalar tiktok-live-connector en la API");
      log.error("[dance] tiktok-live-connector", e.message);
      return { ok: false, error: "missing_dependency" };
    }
    const { TikTokLiveConnection, WebcastEvent, ControlEvent } = mod;
    const c = new TikTokLiveConnection(user, {
      processInitialData: false,          // no repetir comentarios viejos al conectar
      enableExtendedGiftInfo: false,
      ...(cfg.dance?.eulerApiKey ? { apiKey: cfg.dance.eulerApiKey } : {}),
    });
    conn = c;
    c.on(WebcastEvent.CHAT, (ev) => {
      const u = userOf(ev.user);
      show.onChat({ ...u, text: ev.content ?? ev.comment ?? "" }).catch((e) => log.warn("[dance] chat", e.message));
    });
    c.on(WebcastEvent.GIFT, (ev) => {
      const n = giftUnits(ev);
      if (n <= 0) return;
      const g = ev.gift || {};
      show.onGift({ ...userOf(ev.user), giftId: ev.giftId || g.id, giftName: g.name || ev.giftDetails?.giftName || "", diamonds: g.diamondCount ?? 0, count: n, image: g.image?.urlList?.[0] || null });
    });
    // Entró alguien al live: el narrador lo saluda (con calma: ver danceRoutes).
    c.on(WebcastEvent.MEMBER, (ev) => show.onMember(userOf(ev.user)));
    c.on(WebcastEvent.ROOM_USER, (ev) => show.setTiktok({ viewers: Number(ev.total || ev.totalUser) || 0 }));
    c.on(WebcastEvent.STREAM_END, () => { set("offline", "El live terminó"); schedule(); });
    c.on(ControlEvent.DISCONNECTED, () => { if (conn === c && !stopped) { set("offline", "Desconectado"); schedule(); } });
    c.on(ControlEvent.ERROR, (e) => log.warn("[dance] tiktok", e?.message || e?.info || String(e)));
    try {
      await c.connect();
      set("live", `@${user}`);
      return { ok: true };
    } catch (e) {
      const msg = String(e?.message || e);
      const offline = /offline|not.*live|UserOffline/i.test(`${e?.name} ${msg}`);
      set(offline ? "offline" : "error", offline ? `@${user} no está en vivo` : msg.slice(0, 160));
      schedule();
      return { ok: false, error: offline ? "offline" : "connect_failed" };
    }
  }

  // Reintento automático mientras el dueño tenga "conectar solo" activado.
  function schedule() {
    clearTimeout(timer);
    if (stopped || !show.settings.autoConnect || !user) return;
    timer = setTimeout(() => { if (!stopped) connect(user); }, RETRY_MS);
  }

  async function disconnect(manual = true) {
    clearTimeout(timer);
    if (manual) stopped = true;
    const c = conn;
    conn = null;
    streaks.clear();
    if (c) { try { await c.disconnect(); } catch {} }
    if (manual) set("off", "");
  }

  // Al arrancar la API: si estaba configurado, se intenta solo.
  function boot() {
    if (show.settings.autoConnect && show.settings.tiktokUser) connect(show.settings.tiktokUser);
  }

  return { connect, disconnect, boot, giftUnits, status: () => show.tiktok };
}
