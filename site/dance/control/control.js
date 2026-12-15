// Control del live de Dance Zone (solo el dueño: sesión de Discord con rol de admin).
(() => {
  const { connect, musicPlayer, el, fmtTime } = window.Dance;
  const $ = (id) => document.getElementById(id);
  const app = $("app");
  const SLOT_NAMES = ["Dancer1 (rosa)", "Dancer2 (azul)", "Dancer3 (naranja)"];
  const PHASE = { off: "Apagado", waiting: "Esperando bailarines", round: "Ronda en curso", result: "Anunciando ganador", paused: "En pausa" };
  const TT_STATE = { off: ["Sin conectar", "bad"], connecting: ["Conectando…", "warn"], live: ["En vivo", "ok"], offline: ["No está en vivo", "warn"], error: ["Error", "bad"] };
  let S = null;            // último estado
  let built = false;
  const ui = {};
  const catalog = { byName: new Map(), byId: new Map(), list: [] };
  const giftSyncers = [];
  async function loadCatalog() {
    try {
      const { gifts } = await api("/api/mod/dance/gifts");
      catalog.list = gifts;
      catalog.byName = new Map(gifts.map((g) => [g.name.toLowerCase(), g]));
      catalog.byId = new Map(gifts.map((g) => [g.id, g]));
      if (ui.giftList) ui.giftList.replaceChildren(...gifts.map((g) => el("option", { value: g.name }, `${g.diamonds} monedas`)));
      if (ui.catalogInfo) ui.catalogInfo.textContent = `${gifts.length} regalos de TikTok`;
      giftSyncers.forEach((f) => f());
    } catch {}
  }

  async function api(path, body, raw) {
    // Archivo (raw) primero: la subida de la canción no lleva cuerpo JSON.
    const init = raw
      ? { method: "POST", headers: { "content-type": raw.type || "audio/mpeg" }, body: raw }
      : body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
    const res = await fetch(path, { credentials: "same-origin", ...init });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "error"), { status: res.status });
    return data;
  }
  function flash(text, kind = "ok") {
    const box = el("div", { class: `note note--${kind}` }, text);
    $("flash").replaceChildren(box);
    if (kind === "ok") setTimeout(() => box.remove(), 4000);
  }
  async function act(btn, fn, okText) {
    if (btn) btn.disabled = true;
    try {
      const out = await fn();
      if (out && out.ok === false) flash(`No se pudo: ${out.error || out.reason || "error"}`, "bad");
      else if (okText) flash(okText);
      return out;
    } catch (e) {
      flash(e.status === 401 || e.status === 403 ? "Solo el dueño puede usar este control. Entra al panel con tu Discord." : `Error: ${e.message}`, "bad");
    } finally { if (btn) btn.disabled = false; }
  }
  const action = (name, extra = {}, okText) => (b) => act(b, () => api("/api/mod/dance/action", { action: name, ...extra }), okText);
  const btn = (text, cls, onClick) => el("button", { type: "button", class: `btn ${cls || ""}`, onclick: (e) => onClick(e.currentTarget) }, text);
  const box = (title, ...kids) => el("section", { class: "box" }, el("h2", {}, title), ...kids);
  const field = (label, input, hint) => el("label", { class: "field" }, el("span", { class: "field__label" }, label), input, hint ? el("span", { class: "field__hint" }, hint) : null);
  const input = (attrs) => el("input", { class: "input", ...attrs });
  const check = (attrs) => el("input", { type: "checkbox", ...attrs });

  // ---------- construcción ----------
  function build(s) {
    built = true;
    const st = s.settings;
    // Comprobación
    ui.checks = el("ul", { class: "checks" });
    // Controles del show
    ui.phase = el("strong", {}, "");
    ui.timer = el("span", { class: "timer" }, "");
    ui.pauseBtn = btn("⏸ Pausar", "", (b) => (S.phase === "paused" ? action("resume", {}, "Reanudado")(b) : action("pause", {}, "En pausa")(b)));
    const controls = box("🎬 Show",
      el("p", { class: "status" }, "Estado: ", ui.phase, " ", ui.timer),
      el("div", { class: "row" },
        btn("▶ Iniciar", "btn--go", action("start", {}, "Show iniciado: la ronda arranca cuando haya 3 bailarines listos")),
        ui.pauseBtn,
        btn("⏹ Detener", "btn--red", (b) => confirm("¿Detener el show? Los puntos de la ronda se pierden.") && action("stop", {}, "Show detenido")(b)),
        btn("⏭ Terminar ronda ya", "", action("endRound", {}, "Ronda terminada")),
        btn("⏩ Saltar anuncio", "", action("skipResult")),
        btn("🔁 Reiniciar música", "", action("restartMusic")),
        btn("📣 Pedir usuarios ahora", "", action("prompt", {}, "Aviso enviado al live")),
      ));
    // Escenario y fila
    ui.stage = el("div", { class: "stage" });
    ui.dj = el("p", { class: "muted" });
    ui.queue = el("ol", { class: "queue" });
    // Intervenir: nombre del donador falso y agregar a alguien a la fila a mano.
    ui.fakeNick = input({ value: "Admin", placeholder: "Nombre que sale en pantalla" });
    ui.addName = input({ placeholder: "Usuario de Roblox", autocomplete: "off" });
    ui.addNick = input({ placeholder: "Nombre de TikTok (opcional)", autocomplete: "off" });
    const intervene = box("🛠 Intervenir",
      field("Nombre de las donaciones falsas", ui.fakeNick, "Las donaciones falsas mueven la barra y salen en pantalla como un regalo normal, pero no cuentan para el DJ. Los botones 🎁 están en cada bailarín (solo durante la ronda)."),
      el("div", { class: "row" }, ui.addName, ui.addNick, btn("➕ Agregar a la fila", "btn--go", (b) => act(b, async () => {
        const r = await api("/api/mod/dance/action", { action: "addUser", name: ui.addName.value.trim(), nick: ui.addNick.value.trim() });
        if (r.ok) { ui.addName.value = ""; ui.addNick.value = ""; }
        return r.ok ? r : { ok: false, error: ({ invalid: "ese usuario no existe en Roblox", taken: "ya está en la fila o bailando", already_in: "ya está", bad_username: "usuario no válido", queue_full: "la fila está llena" })[r.reason || r.error] || r.reason || r.error };
      }, "Agregado"))),
      // Varios a la vez (para llenar la fila y probar): uno por línea, o separados por comas o espacios.
      ui.bulk = el("textarea", { class: "input", rows: "3", placeholder: "Varios usuarios de Roblox: uno por línea, o separados por comas" }),
      el("div", { class: "row" }, btn("➕ Agregar todos a la fila", "btn--go", (b) => act(b, async () => {
        const names = [...new Set(ui.bulk.value.split(/[\s,;]+/).map((x) => x.trim().replace(/^@/, "")).filter(Boolean))].slice(0, 50);
        if (!names.length) return { ok: false, error: "escribe al menos un usuario" };
        const res = { ok: 0, bad: [] };
        for (const name of names) {
          const r = await api("/api/mod/dance/action", { action: "addUser", name }).catch((e) => ({ ok: false, reason: e.message }));
          if (r.ok) res.ok++; else res.bad.push(`${name} (${({ invalid: "no existe", taken: "ya está", already_in: "ya está", bad_username: "no válido", queue_full: "fila llena" })[r.reason || r.error] || r.reason || r.error})`);
        }
        ui.bulk.value = res.bad.map((x) => x.split(" (")[0]).join("\n");
        flash(`Agregados: ${res.ok}${res.bad.length ? ` · No se pudo: ${res.bad.join(", ")}` : ""}`, res.bad.length ? "warn" : "ok");
        return { ok: true };
      }))),
      el("p", { class: "muted" }, "En la fila: ↑ sube 1 puesto, ⤒ lo pasa al inicio, ✕ lo quita."));
    const stage = box("💃 Escenario", ui.stage, ui.dj, el("div", { class: "row" }, btn("🎧 Reiniciar DJ (borra donaciones)", "btn--small", (b) => confirm("¿Borrar el total de donaciones? El DJ vuelve a ser el dueño.") && action("resetDj", {}, "DJ reiniciado")(b))));
    const queue = box("📋 Fila", ui.queue, el("div", { class: "row" }, btn("Vaciar fila", "btn--small btn--red", (b) => confirm("¿Vaciar toda la fila?") && action("clearQueue", {}, "Fila vacía")(b))));

    // TikTok
    ui.ttState = el("span", { class: "pill" });
    ui.ttDetail = el("span", { class: "muted" });
    ui.ttUser = input({ value: st.tiktokUser, placeholder: "tu_usuario_tiktok", autocomplete: "off" });
    ui.ttAuto = check({ checked: st.autoConnect });
    const tiktok = box("📡 TikTok LIVE",
      el("p", {}, ui.ttState, " ", ui.ttDetail),
      field("Usuario de TikTok (sin @)", ui.ttUser),
      el("label", { class: "check" }, ui.ttAuto, " Conectar solo cuando empiece el live (reintenta cada 30 s)"),
      el("div", { class: "row" },
        btn("🔌 Sincronizar mi live", "btn--go", (b) => act(b, async () => { await saveSettings({ autoConnect: ui.ttAuto.checked }); return api("/api/mod/dance/connect", { user: ui.ttUser.value.trim() }); }, "Conectado al live")),
        btn("Desconectar", "", (b) => act(b, () => api("/api/mod/dance/disconnect", {}), "Desconectado"))),
      el("p", { class: "muted" }, s.eulerKey ? "Firma con tu clave de Euler Stream." : "Usa la firma gratis de Euler Stream (si se corta seguido, agrega EULER_API_KEY en el servidor)."));

    // Regalos
    // Nombre con autocompletado de la lista real de TikTok; el ícono y las monedas se ven al lado.
    ui.giftList = el("datalist", { id: "tt-gifts" });
    const giftInput = (g) => {
      const name = input({ value: g.name, placeholder: "Nombre (ej. Rose)", list: "tt-gifts", autocomplete: "off" });
      const id = input({ value: g.id, placeholder: "id (opcional)", inputmode: "numeric" });
      const preview = el("span", { class: "gift__prev" });
      const sync = () => {
        const hit = catalog.byName.get(name.value.trim().toLowerCase()) || catalog.byId.get(id.value.trim());
        preview.replaceChildren(hit?.icon ? el("img", { src: hit.icon, alt: "" }) : el("span", {}, "❔"), el("small", {}, hit ? `${hit.diamonds} 🪙` : "no está en la lista"));
        if (hit && document.activeElement === name) id.value = hit.id;
      };
      name.addEventListener("input", sync);
      id.addEventListener("input", sync);
      giftSyncers.push(sync);
      return { name, id, preview };
    };
    ui.slotGifts = st.slotGifts.map(giftInput);
    ui.bump = giftInput(st.bumpGift);
    ui.front = giftInput(st.frontGift);
    ui.points = el("select", { class: "input" }, el("option", { value: "coins" }, "Monedas del regalo × cantidad"), el("option", { value: "count" }, "Solo cantidad de regalos"));
    ui.points.value = st.pointsMode;
    const giftRow = (label, g) => el("div", { class: "gift" }, el("span", { class: "gift__label" }, label), g.preview, g.name, g.id);
    ui.recentGifts = el("ul", { class: "recent" });
    ui.catalogInfo = el("span", { class: "muted" });
    const gifts = box("🎁 Regalos",
      ui.giftList,
      el("p", { class: "muted" }, "Un regalo barato (1 moneda) por bailarín. Escribe el nombre y elige de la lista: el ícono real de TikTok aparece solo en las pantallas."),
      el("div", { class: "row" }, ui.catalogInfo, btn("🔄 Actualizar lista de TikTok", "btn--small", (b) => act(b, () => api("/api/mod/dance/gifts/refresh", {}).then(async (r) => { await loadCatalog(); return r; }), "Lista de regalos actualizada"))),
      ...ui.slotGifts.map((g, i) => giftRow(SLOT_NAMES[i], g)),
      giftRow("⬆️ Subir 1 puesto", ui.bump),
      giftRow("⏩ Pasar al inicio", ui.front),
      field("Puntos de la barra", ui.points),
      el("h3", {}, "Regalos que llegaron (toca para asignar)"), ui.recentGifts);

    // Bailes
    const DANCE_LABELS = { dance: "Empate (va con la música de empate)", leader: "El que va ganando (adelante, va con la música del líder)", back: "Los que van perdiendo (atrás, emote triste)", winner: "Ganador al final", loser: "Perdedores al final", dj: "DJ" };
    ui.dances = {};
    const dances = box("🕺 Bailes (ID de animación o de emote del catálogo)",
      ...Object.entries(DANCE_LABELS).map(([k, label]) => { ui.dances[k] = input({ value: st.dances[k], inputmode: "numeric" }); return field(label, ui.dances[k]); }),
      field("Fundido entre emotes (s)", ui.fade = input({ type: "number", min: "0", max: "1", step: "0.05", value: String(st.fadeSeconds ?? 0.15) }), "Suaviza el cambio de un emote a otro en las coreografías (0 = corte seco)."),
      el("p", { class: "muted" }, "Sirven IDs de animación o de emotes de Roblox: el juego saca la animación del emote solo. El baile del líder y el de empate se cortan y vuelven a empezar con cada vuelta de su canción; los demás bailan seguido."));

    // Música: dos canciones. La del líder suena cuando alguien va ganando (con su baile) y la de
    // empate cuando van iguales (con el baile de empate). Fuera de la ronda no suena nada.
    const trackUi = (key, t) => {
      const tr = {
        file: el("input", { type: "file", accept: "audio/*", class: "input" }),
        url: input({ value: t.url, placeholder: "/api/dance/music/…" }),
        title: input({ value: t.title, placeholder: "Nombre de la canción" }),
        dur: input({ value: (t.durationMs / 1000).toFixed(2), type: "number", step: "0.01", min: "1" }),
      };
      tr.file.addEventListener("change", () => uploadMusic(tr));
      tr.choreo = choreoEditor(tr, t.choreo || []);
      return tr;
    };
    ui.tracks = { music: trackUi("music", st.music), tieMusic: trackUi("tieMusic", st.tieMusic || { url: "", title: "", durationMs: 10000 }) };
    const trackFields = (tr, label, hint) => [el("h3", {}, label), field("Subir canción (mp3/ogg/wav, máx. 12 MB)", tr.file, hint), field("Título", tr.title), field("Duración de cada vuelta (s)", tr.dur, "Se mide sola al subirla. Pon la duración del emote si quieres que la vuelta dure lo que el baile."), field("Enlace (se llena solo)", tr.url), tr.choreo.root];
    ui.volume = input({ type: "range", min: "0", max: "1", step: "0.05", value: String(st.volume) });
    ui.offset = input({ type: "number", step: "10", value: String(st.syncOffsetMs), min: "-2000", max: "2000" });
    ui.previewOn = check({});
    const music = box("🎵 Música (suena en la pantalla de audio del live, solo durante la ronda)",
      ...trackFields(ui.tracks.music, "👑 Cuando alguien va ganando", "Suena con el baile del que va adelante y vuelve a empezar cuando cambia el líder."),
      ...trackFields(ui.tracks.tieMusic, "🤝 Cuando van empatados", "Suena con el baile de empate (todos bailan igual)."),
      field("Volumen de la música", ui.volume),
      field("Volumen de los efectos (regalos, anuncios, cuenta atrás)", ui.sfxVolume = input({ type: "range", min: "0", max: "1", step: "0.05", value: String(st.sfxVolume ?? 0.7) }), "Los efectos suenan en la pantalla de audio, a la vez que cada animación."),
      field("Ajuste fino de sincronía (ms)", ui.offset, "Si la música va antes que el baile, súbelo; si va después, bájalo. Normalmente 0."),
      el("label", { class: "check check--big" }, ui.previewOn, " 🔊 Sonar música y efectos desde esta página"),
      el("p", { class: "muted" }, "Úsalo si TikTok LIVE Studio captura el audio de tu PC (o si la pantalla de audio no suena): deja esta pestaña abierta y marcada. No la uses a la vez que la pantalla de audio del live, o sonará doble."),
      ui.soundBox = el("div", { class: "soundbox" }));
    // Trends: varias canciones, cada una con su emote. Cada ronda toca una al azar (toda la ronda).
    ui.trendList = el("div", { class: "trends" });
    ui.trends = [];
    const trends = box("🔥 Trends (una canción con su emote por ronda)",
      el("p", { class: "muted" }, "Sube varias canciones y ponle a cada una su emote. Cada ronda elige una al azar (distinta de la anterior) y suena TODA la ronda con ese baile sincronizado: el que va ganando y los empatados lo bailan, los demás hacen el emote triste. Con una sola, se queda esa. Sin trends se usan las dos canciones de abajo."),
      ui.trendList,
      el("div", { class: "row" }, btn("+ Agregar trend", "btn--go", () => { trendCard({ enabled: true, durationMs: 10000 }).fields.file.click(); }),
        btn("🎲 Trend al azar ahora", "btn--small", action("setTrend", { id: "" }, "Trend cambiado"))));
    for (const t of st.trends || []) trendCard(t);
    // Carga la misma pantalla de audio del live dentro del control (música + efectos sincronizados).
    ui.previewOn.addEventListener("change", () => {
      if (ui.previewOn.checked) {
        const frame = el("iframe", { src: `/dance/?k=${S.settings.overlayKey}&view=audio`, allow: "autoplay", title: "Audio del live", class: "soundframe" });
        ui.soundBox.replaceChildren(frame);
      } else ui.soundBox.replaceChildren();
    });

    // Ronda
    ui.roundSec = input({ type: "number", min: "20", max: "900", value: String(st.roundSeconds) });
    ui.resultSec = input({ type: "number", min: "3", max: "60", value: String(st.resultSeconds) });
    ui.breakSec = input({ type: "number", min: "0", max: "60", value: String(st.breakSeconds ?? 5) });
    ui.autoNext = check({ checked: st.autoNext });
    ui.keepLosers = check({ checked: st.keepLosersIfNoQueue });
    ui.prize = input({ type: "number", min: "0", max: "10", value: String(st.prizeRolls) });
    ui.djDefault = input({ value: st.djDefault });
    ui.queueMax = input({ type: "number", min: "5", max: "500", value: String(st.queueMax) });
    const round = box("⏱ Rondas y premio",
      field("Duración de la ronda (s)", ui.roundSec),
      field("Tiempo del anuncio del ganador o del empate (s)", ui.resultSec),
      field("Pausa antes de la siguiente ronda (s)", ui.breakSec, "Sale «Siguiente ronda en…» en el live. 0 = empieza en cuanto estén listos."),
      field("Premio del ganador: tiradas de huevo en Sky Eggs", ui.prize, "0 = sin premio. Llega con animación al entrar a Sky Eggs, aunque nunca haya jugado."),
      field("DJ cuando nadie ha donado", ui.djDefault),
      field("Máximo de personas en la fila", ui.queueMax),
      field("Pedir usuarios si nadie nuevo entra en (s)", ui.promptSec = input({ type: "number", min: "0", max: "3600", value: String(st.promptSeconds ?? 60) }), "Sale en el live «¡Escribe tu usuario de Roblox en el chat!» con sonido, y se repite cada ese tiempo mientras nadie nuevo entre. 0 = nunca."),
      el("label", { class: "check" }, ui.autoNext, " Empezar la siguiente ronda sola"),
      el("label", { class: "check" }, ui.keepLosers, " Si la fila está vacía, los perdedores siguen bailando"));

    const saveBtn = btn("💾 Guardar ajustes", "btn--go btn--big", (b) => act(b, () => saveSettings(), "Ajustes guardados"));

    // Enlaces del live
    ui.links = el("div", { class: "links" });
    const links = box("🔗 Pantallas para TikTok LIVE Studio", ui.links,
      el("p", { class: "muted" }, "En LIVE Studio: Agregar fuente → Enlace (Link) → pega cada URL. Cada pantalla es independiente y tiene el fondo transparente: muévelas y cámbiales el tamaño como quieras encima del juego (todo se adapta al tamaño). La de audio es invisible: déjala en cualquier sitio y actívale el sonido en LIVE Studio (ahí suenan la música y todos los efectos)."),
      el("div", { class: "row" }, btn("🔑 Cambiar la clave (invalida los enlaces viejos)", "btn--small", (b) => confirm("¿Cambiar la clave? Tendrás que volver a pegar los enlaces en LIVE Studio.") && action("newOverlayKey", {}, "Clave nueva: vuelve a copiar los enlaces")(b))));

    // Simulador
    ui.simUser = input({ value: "tester1", placeholder: "usuario de TikTok falso" });
    ui.simText = input({ placeholder: "Comentario (ej. tu usuario de Roblox)" });
    ui.simGift = input({ placeholder: "Regalo (ej. Rose)" });
    ui.simCount = input({ type: "number", value: "1", min: "1" });
    ui.simDiamonds = input({ type: "number", value: "1", min: "0" });
    const sim = box("🧪 Probar sin estar en vivo",
      field("Usuario de TikTok (falso)", ui.simUser),
      el("div", { class: "row" }, ui.simText, btn("Enviar comentario", "", (b) => act(b, () => api("/api/mod/dance/simulate", { type: "chat", tiktokId: ui.simUser.value, text: ui.simText.value }).then((r) => { flash(r.ok ? `Entró a ${r.where === "dancer" ? "bailar" : "la fila"}` : `Ignorado: ${r.reason}`, r.ok ? "ok" : "warn"); return { ok: true }; })))),
      el("div", { class: "row" }, ui.simGift, ui.simCount, ui.simDiamonds, btn("Enviar regalo", "", (b) => act(b, () => api("/api/mod/dance/simulate", { type: "gift", tiktokId: ui.simUser.value, giftName: ui.simGift.value, count: Number(ui.simCount.value), diamonds: Number(ui.simDiamonds.value) }), "Regalo enviado"))),
      el("p", { class: "muted" }, "Cantidad y monedas por regalo. Pasa por el mismo camino que los regalos reales."));

    ui.feed = el("ul", { class: "feed" });
    ui.rounds = el("ul", { class: "list" });
    ui.donors = el("ol", { class: "list" });

    loadCatalog();
    app.replaceChildren(
      el("div", { class: "grid" },
        el("div", { class: "col" }, box("✅ ¿Todo listo?", ui.checks), controls, stage, intervene, queue, box("💬 Chat y regalos en vivo", ui.feed)),
        el("div", { class: "col" }, tiktok, links, gifts, trends, dances, music, round, saveBtn, sim, box("🏆 Últimas rondas", ui.rounds), box("💸 Quién más donó (DJ)", ui.donors))));
  }

  function readSettings() {
    const gift = (g) => ({ name: g.name.value.trim(), id: g.id.value.trim() });
    return {
      tiktokUser: ui.ttUser.value.trim(),
      autoConnect: ui.ttAuto.checked,
      slotGifts: ui.slotGifts.map(gift), bumpGift: gift(ui.bump), frontGift: gift(ui.front),
      pointsMode: ui.points.value,
      dances: Object.fromEntries(Object.entries(ui.dances).map(([k, i]) => [k, i.value.trim()])),
      ...Object.fromEntries(Object.entries(ui.tracks).map(([k, tr]) => [k, { url: tr.url.value.trim(), title: tr.title.value.trim(), durationMs: Math.round(Number(tr.dur.value) * 1000), choreo: tr.choreo.value() }])),
      trends: ui.trends.map((c) => c.value()),
      promptSeconds: Number(ui.promptSec.value),
      fadeSeconds: Number(ui.fade.value), breakSeconds: Number(ui.breakSec.value),
      volume: Number(ui.volume.value), sfxVolume: Number(ui.sfxVolume.value), syncOffsetMs: Number(ui.offset.value),
      roundSeconds: Number(ui.roundSec.value), resultSeconds: Number(ui.resultSec.value),
      autoNext: ui.autoNext.checked, keepLosersIfNoQueue: ui.keepLosers.checked,
      prizeRolls: Number(ui.prize.value), djDefault: ui.djDefault.value.trim(), queueMax: Number(ui.queueMax.value),
    };
  }
  const saveSettings = (extra = {}) => api("/api/mod/dance/settings", { ...readSettings(), ...extra });

  // ---------- Editor de coreografía ----------
  // Tramos de la canción con su emote: [desde, hasta) en segundos, emote, desfase (segundo del emote
  // donde empieza) y velocidad. Línea de tiempo con los tramos y vista previa: suena la canción aquí,
  // una raya marca el segundo actual y «Inicio aquí» / «Fin aquí» copian ese segundo al tramo elegido.
  const SEG_COLORS = ["#FF4FA0", "#2FA8FF", "#FFA31A", "#7CFF9B", "#B36BFF", "#FFD23F"];
  function choreoEditor(tr, initial) {
    const rows = el("div", { class: "segs" });
    const line = el("div", { class: "tl" });
    const head = el("div", { class: "tl__head" });
    const clock = el("span", { class: "tl__clock" }, "0.00 s");
    let audio = null;
    let raf = 0;
    let selected = null;
    const durS = () => Math.max(1, Number(tr.dur.value) || 10);
    const n = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

    function row(g = {}) {
      const f = {
        label: input({ value: g.label || "", placeholder: "Nombre (opcional)" }),
        from: input({ type: "number", step: "0.05", min: "0", value: String(g.from ?? 0) }),
        to: input({ type: "number", step: "0.05", min: "0", value: String(g.to ?? 2) }),
        anim: input({ value: g.anim || "", placeholder: "ID emote/animación", inputmode: "numeric" }),
        offset: input({ type: "number", step: "0.05", min: "0", value: String(g.offset ?? 0) }),
        speed: input({ type: "number", step: "0.05", min: "0.25", max: "3", value: String(g.speed ?? 1) }),
      };
      const r = el("div", { class: "seg" },
        el("span", { class: "seg__dot" }),
        f.label,
        el("label", {}, "Desde", f.from), el("label", {}, "Hasta", f.to),
        el("label", { class: "seg__anim" }, "Emote", f.anim),
        el("label", {}, "Desfase", f.offset), el("label", {}, "Vel.", f.speed),
        btn("Inicio aquí", "btn--small", () => { if (audio) { f.from.value = audio.currentTime.toFixed(2); draw(); } else flash("Primero toca ▶ Escuchar", "warn"); }),
        btn("Fin aquí", "btn--small", () => { if (audio) { f.to.value = audio.currentTime.toFixed(2); draw(); } else flash("Primero toca ▶ Escuchar", "warn"); }),
        btn("✕", "btn--small btn--red", () => { r.remove(); draw(); }));
      r.fields = f;
      r.addEventListener("focusin", () => { selected = r; draw(); });
      Object.values(f).forEach((i) => i.addEventListener("input", draw));
      rows.append(r);
      return r;
    }
    const list = () => [...rows.children].map((r) => ({
      label: r.fields.label.value.trim(), from: n(r.fields.from.value), to: n(r.fields.to.value), anim: r.fields.anim.value.replace(/\D/g, ""),
      offset: n(r.fields.offset.value), speed: n(r.fields.speed.value, 1), r,
    }));
    function draw() {
      const D = durS();
      const segs = list();
      line.replaceChildren(head, ...segs.map((g, i) => {
        const bad = !g.anim || g.to <= g.from || segs.some((o) => o !== g && o.from < g.to && g.from < o.to);
        g.r.classList.toggle("seg--bad", bad);
        g.r.classList.toggle("seg--sel", g.r === selected);
        g.r.querySelector(".seg__dot").style.background = SEG_COLORS[i % SEG_COLORS.length];
        const b = el("div", { class: `tl__seg${bad ? " tl__seg--bad" : ""}`, title: `${g.from}–${g.to} s · ${g.anim || "sin emote"}` }, g.label || g.anim || "?");
        b.style.left = `${Math.min(100, (g.from / D) * 100)}%`;
        b.style.width = `${Math.max(0.5, ((Math.min(g.to, D) - g.from) / D) * 100)}%`;
        b.style.background = SEG_COLORS[i % SEG_COLORS.length];
        b.addEventListener("click", () => { selected = g.r; g.r.fields.anim.focus(); draw(); });
        return b;
      }));
    }
    function tick() {
      if (!audio) return;
      const D = durS();
      // La vista previa repite la vuelta igual que en el live (duración de la vuelta).
      if (audio.currentTime >= D) audio.currentTime = 0;
      head.style.left = `${(audio.currentTime / D) * 100}%`;
      clock.textContent = `${audio.currentTime.toFixed(2)} s`;
      const now = list().find((g) => audio.currentTime >= g.from && audio.currentTime < g.to);
      [...rows.children].forEach((r) => r.classList.toggle("seg--now", now?.r === r));
      raf = requestAnimationFrame(tick);
    }
    const playBtn = btn("▶ Escuchar", "btn--small", (b) => {
      if (audio) { audio.pause(); audio = null; cancelAnimationFrame(raf); b.textContent = "▶ Escuchar"; return; }
      const url = tr.url.value.trim();
      if (!url) return flash("Primero sube la canción", "warn");
      audio = new Audio(url);
      audio.loop = true;
      audio.play().catch(() => flash("No se pudo reproducir", "bad"));
      b.textContent = "⏹ Parar";
      tick();
    });
    for (const g of initial) row(g);
    const root = el("div", { class: "choreo" },
      el("h4", {}, "💃 Coreografía (emotes por partes de la canción)"),
      el("p", { class: "muted" }, "Cada tramo dice qué emote hace el bailarín sincronizado en esa parte de la canción. «Desfase» = en qué segundo del emote empieza; «Vel.» = velocidad (1 = normal). Fuera de los tramos hace su baile normal. Toca ▶ Escuchar y usa «Inicio aquí» / «Fin aquí» para marcar los tiempos al ritmo."),
      line,
      el("div", { class: "row" }, playBtn, clock,
        btn("+ Agregar tramo", "btn--small btn--go", () => {
          const segs = list();
          const from = segs.length ? Math.max(...segs.map((g) => g.to)) : 0;
          const r = row({ from: +from.toFixed(2), to: +Math.min(durS(), from + 2).toFixed(2), anim: "" });
          selected = r; r.fields.anim.focus(); draw();
        }),
        btn("Dividir en partes iguales", "btn--small", () => {
          const segs = list();
          if (!segs.length) return flash("Agrega primero los tramos (con su emote)", "warn");
          const step = durS() / segs.length;
          segs.forEach((g, i) => { g.r.fields.from.value = (i * step).toFixed(2); g.r.fields.to.value = ((i + 1) * step).toFixed(2); });
          draw();
        })),
      rows);
    tr.dur.addEventListener("input", draw);
    setTimeout(draw, 0);
    return { root, value: () => list().filter((g) => g.anim && g.to > g.from).map(({ r, ...g }) => g) };
  }

  // Tarjeta de un trend: canción + emote (con desfase y velocidad) y, opcional, coreografía por tramos.
  function trendCard(t) {
    const tr = {
      id: t.id || Math.random().toString(36).slice(2, 10),   // id fijo desde que se crea (el juego lo usa)
      file: el("input", { type: "file", accept: "audio/*", class: "input" }),
      url: input({ value: t.url || "", placeholder: "/api/dance/music/…" }),
      title: input({ value: t.title || "", placeholder: "Nombre del trend" }),
      dur: input({ value: ((t.durationMs || 10000) / 1000).toFixed(2), type: "number", step: "0.01", min: "1" }),
      anim: input({ value: t.anim || "", placeholder: "ID emote/animación", inputmode: "numeric" }),
      offset: input({ type: "number", step: "0.05", min: "0", value: String(t.offset ?? 0) }),
      speed: input({ type: "number", step: "0.05", min: "0.25", max: "3", value: String(t.speed ?? 1) }),
      on: check({ checked: t.enabled !== false }),
    };
    tr.fields = tr;
    tr.file.addEventListener("change", () => uploadMusic(tr));
    tr.choreo = choreoEditor(tr, t.choreo || []);
    const more = el("details", { class: "trend__more" }, el("summary", {}, "Cambiar de emote dentro de la canción (opcional)"), tr.choreo.root);
    const card = el("div", { class: "trend" },
      el("div", { class: "row" }, el("label", { class: "check" }, tr.on, " Activo"), tr.title,
        btn("▶ Usar en esta ronda", "btn--small", (b) => act(b, async () => {
          await saveSettings();
          return api("/api/mod/dance/action", { action: "setTrend", id: tr.id });
        }, "Trend puesto")),
        btn("✕", "btn--small btn--red", () => { if (!confirm("¿Quitar este trend?")) return; card.remove(); ui.trends.splice(ui.trends.indexOf(tr), 1); })),
      el("div", { class: "row" },
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Canción"), tr.file),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Duración (s)"), tr.dur)),
      el("div", { class: "row" },
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Emote"), tr.anim),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Desfase del emote (s)"), tr.offset),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Velocidad"), tr.speed)),
      el("p", { class: "field__hint" }, "El emote empieza con la canción y se repite con cada vuelta. «Desfase» = segundo del emote donde empieza (para cuadrar el primer paso con el primer golpe de la música)."),
      more);
    if (t.choreo?.length) more.open = true;
    tr.value = () => ({ id: tr.id, enabled: tr.on.checked, url: tr.url.value.trim(), title: tr.title.value.trim(), durationMs: Math.round(Number(tr.dur.value) * 1000),
      anim: tr.anim.value.replace(/\D/g, ""), offset: Number(tr.offset.value) || 0, speed: Number(tr.speed.value) || 1, choreo: tr.choreo.value() });
    ui.trends.push(tr);
    ui.trendList.append(card);
    return tr;
  }

  // Sube la canción y mide su duración con el navegador.
  async function uploadMusic(tr) {
    const f = tr.file.files[0];
    if (!f) return;
    flash("Subiendo canción…", "warn");
    // Duración con Web Audio (decodifica el archivo en memoria): un <audio> con blob: lo bloquea la CSP.
    const dur = await (async () => {
      try {
        const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
        const buf = await ctx.decodeAudioData(await f.arrayBuffer());
        return buf.duration;
      } catch { return 0; }
    })();
    const out = await act(null, () => api("/api/mod/dance/music", undefined, f.type ? f : new Blob([f], { type: "audio/mpeg" })));
    if (!out?.url) return;
    tr.url.value = out.url;
    tr.title.value = f.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 80);
    if (dur > 0) tr.dur.value = dur.toFixed(2);
    await act(null, () => saveSettings(), `Canción guardada (${dur > 0 ? `${dur.toFixed(2)} s` : "duración desconocida"})`);
  }

  // ---------- pintado ----------
  function render(s) {
    S = s;
    if (!built) build(s);
    ui.phase.textContent = PHASE[s.phase] || s.phase;
    ui.pauseBtn.textContent = s.phase === "paused" ? "▶ Reanudar" : "⏸ Pausar";

    const tt = TT_STATE[s.tiktokStatus?.state] || [s.tiktokStatus?.state || "?", "warn"];
    ui.ttState.textContent = tt[0]; ui.ttState.className = `pill pill--${tt[1]}`;
    ui.ttDetail.textContent = [s.tiktokStatus?.detail, s.tiktok.viewers ? `👀 ${s.tiktok.viewers}` : ""].filter(Boolean).join(" · ");

    // Anti-AFK: Roblox saca a los 20 min sin tocar su ventana; el juego te reconecta solo a los 14.
    const idle = s.gameIdle || { sec: 0, rejoinAt: 840 };
    const idleMin = Math.floor(idle.sec / 60);
    const leftMin = Math.max(0, Math.ceil((idle.rejoinAt - idle.sec) / 60));
    if (!ui.idleWarn) { ui.idleWarn = el("div", { class: "note note--warn idle" }); document.querySelector(".bar").after(ui.idleWarn); }
    ui.idleWarn.hidden = idle.sec < 300;
    ui.idleWarn.textContent = `⚠️ Llevas ${idleMin} min sin tocar la ventana de Roblox. Haz un clic en ella para que no te reconecte (lo hará solo en ~${leftMin} min, con unos segundos de carga en el live).`;
    const ready = s.dancers.filter((d) => d?.state === "ready").length;
    const sc = s.screens || {};
    const item = (ok, text, warn) => el("li", { class: ok ? "is-ok" : warn ? "is-warn" : "is-bad" }, ok ? "✅ " : warn ? "⚠️ " : "❌ ", text);
    ui.checks.replaceChildren(
      item(true, "Página y API conectadas"),
      item(s.tiktokStatus?.state === "live", s.tiktokStatus?.state === "live" ? "TikTok LIVE conectado" : "TikTok LIVE sin conectar (empieza el live y toca «Sincronizar mi live»)", true),
      item(s.game.alive, s.game.alive ? `Juego conectado (Dance Zone, servidor ${String(s.gameJob || "").slice(0, 8)})` : "El juego no está conectado: entra a Sky Eggs y usa ;GoDance"),
      item(Boolean(s.settings.music.url), s.settings.music.url ? `Música del líder: ${s.settings.music.title || "sin título"} (${(s.settings.music.durationMs / 1000).toFixed(2)} s)` : "Falta subir la música del líder", true),
      (() => {
        const all = s.settings.trends || [];
        const ok = all.filter((t) => t.enabled && t.url && (t.anim || t.choreo?.length));
        const now = s.music?.trend ? ` · Sonando: ${s.music.trend.title || "sin título"}` : "";
        return item(ok.length > 0, all.length ? `Trends listos: ${ok.length} de ${all.length}${all.length > ok.length ? " (a los demás les falta canción o emote)" : ""}${now}` : "Sin trends: se usan la canción del líder y la de empate", true);
      })(),
      item(Boolean(s.settings.tieMusic?.url), s.settings.tieMusic?.url ? `Música de empate: ${s.settings.tieMusic.title || "sin título"} (${(s.settings.tieMusic.durationMs / 1000).toFixed(2)} s)` : "Falta subir la música de empate", true),
      item(true, `Suena ahora: ${({ lead: "👑 música del líder", tie: "🤝 música de empate" })[s.music.mode] || "nada (fuera de la ronda)"}`),
      item((sc.audio || 0) + (sc.all || 0) > 0, `Pantalla de audio abierta (${sc.audio || 0})`, true),
      item((sc.top || 0) + (sc.all || 0) > 0, `Barra de arriba abierta (${sc.top || 0})`, true),
      item((sc.queue || 0) + (sc.all || 0) > 0, `Fila abierta (${sc.queue || 0})`, true),
      item((sc.alerts || 0) + (sc.all || 0) > 0, `Anuncios abiertos (${sc.alerts || 0})`, true),
      item(ready === 3, `${ready}/3 bailarines listos`, true),
    );

    ui.stage.replaceChildren(...s.dancers.map((d, i) => el("div", { class: `dancer dancer--${i}` },
      el("p", { class: "dancer__slot" }, SLOT_NAMES[i]),
      d ? [
        d.avatar ? el("img", { src: d.avatar, alt: "", class: "dancer__img" }) : null,
        el("p", { class: "dancer__name" }, d.display, el("br"), el("small", {}, `@${d.name}${d.tt?.nick ? ` · TikTok ${d.tt.nick}` : ""}`)),
        el("p", { class: "dancer__score" }, `${d.score} pts · ${({ lead: "👑 adelante", back: "atrás", win: "🏆 ganó", lose: "perdió", dance: "bailando" })[d.pose] || ""}`),
        d.state === "loading" ? el("p", { class: "pill pill--warn" }, "Cargando en el juego…") : null,
        d.top?.length ? el("p", { class: "dancer__donors" }, ...d.top.map((t, k) => el("span", {}, `${k === 0 ? "👑" : ""}${t.nick} ${t.coins}`))) : null,
        s.phase === "round" ? el("div", { class: "row row--center" }, ...[1, 10, 100].map((n) => btn(`🎁 +${n}`, "btn--small btn--gift", (b) => action("fakeGift", { slot: i, count: n, nick: ui.fakeNick.value.trim() || "Admin" })(b)))) : null,
        el("div", { class: "row row--center" },
          d.state === "loading" ? btn("Marcar listo", "btn--small", action("markReady", { rid: d.rid })) : null,
          btn("Quitar", "btn--small btn--red", action("remove", { rid: d.rid }, "Quitado"))),
      ] : el("p", { class: "muted" }, "Libre"))));
    ui.dj.replaceChildren(...(s.dj ? [s.dj.avatar ? el("img", { src: s.dj.avatar, alt: "", class: "ico ico--round" }) : null,
      `🎧 DJ: ${s.dj.name}${s.dj.isDefault ? " (nadie ha donado aún)" : ` · ${s.dj.coins} monedas${s.dj.nick ? ` · TikTok ${s.dj.nick}` : ""}`}`] : []));

    ui.queue.replaceChildren(...(s.queue.length ? s.queue.map((e, i) => el("li", { class: "qrow" },
      el("span", { class: "qrow__pos" }, i + 1),
      e.avatar ? el("img", { src: e.avatar, alt: "", class: "qrow__img" }) : null,
      el("span", { class: "qrow__name" }, `${e.display} (@${e.name})`, el("small", {}, e.tt?.nick ? ` · ${e.tt.nick}` : "")),
      btn("↑", "btn--small", action("move", { rid: e.rid, to: Math.max(0, i - 1) })),
      btn("↓", "btn--small", action("move", { rid: e.rid, to: i + 1 })),
      btn("⤒", "btn--small", action("move", { rid: e.rid, to: 0 })),
      btn("✕", "btn--small btn--red", action("remove", { rid: e.rid })))) : [el("li", { class: "muted" }, "Nadie en la fila. Los usuarios escriben su usuario de Roblox en el chat.")]));

    // Enlaces con la clave actual
    const base = `${location.origin}/dance/?k=${s.settings.overlayKey}`;
    const LINKS = [
      ["top", "Barra de bailarines + regalos + top 3 donadores (arriba, de lado a lado)", "1080 × 560"],
      ["queue", "Fila (a un lado; se oculta sola si está vacía)", "380 × 1000"],
      ["alerts", "Anuncios grandes + confeti (pantalla completa)", "1080 × 1920"],
      ["feed", "Regalos y entradas en vivo (abajo)", "1080 × 600"],
      ["audio", "Música + efectos de sonido (invisible, actívale el audio)", "300 × 100"],
    ];
    if (ui.links.dataset.key !== s.settings.overlayKey) {
      ui.links.dataset.key = s.settings.overlayKey;
      ui.links.replaceChildren(...LINKS.map(([v, label, size]) => {
        const url = `${base}&view=${v}`;
        return el("div", { class: "link" }, el("p", {}, el("strong", {}, label), ` · tamaño sugerido ${size}`),
          el("div", { class: "row" }, input({ value: url, readonly: true }), btn("Copiar", "btn--small", (b) => navigator.clipboard.writeText(url).then(() => { b.textContent = "¡Copiado!"; setTimeout(() => { b.textContent = "Copiar"; }, 1500); })),
            el("a", { class: "btn btn--small", href: `${url}&bg=1`, target: "_blank", rel: "noopener" }, "Ver")));
      }), el("p", {}, el("a", { href: `${base}&view=all&bg=1`, target: "_blank", rel: "noopener" }, "👀 Vista previa de todo junto")));
    }

    // Regalos vistos (para asignarlos sin adivinar el nombre exacto)
    const seen = new Map();
    for (const e of (s.feed || [])) if (e.type === "gift" && e.gift?.giftName) seen.set(e.gift.giftName, e.gift);
    ui.recentGifts.replaceChildren(...[...seen.values()].reverse().slice(0, 12).map((g) => el("li", {},
      el("span", { class: "recent__name" }, g.icon ? el("img", { src: g.icon, alt: "", class: "ico" }) : null, `${g.giftName} · ${g.diamonds} 🪙 · id ${g.giftId || "?"}`),
      ...[0, 1, 2].map((i) => btn(`→ D${i + 1}`, "btn--small", () => { ui.slotGifts[i].name.value = g.giftName; ui.slotGifts[i].id.value = g.giftId || ""; giftSyncers.forEach((f) => f()); flash("Asignado: toca Guardar ajustes", "warn"); })),
      btn("→ ⬆️", "btn--small", () => { ui.bump.name.value = g.giftName; ui.bump.id.value = g.giftId || ""; giftSyncers.forEach((f) => f()); flash("Asignado: toca Guardar ajustes", "warn"); }),
      btn("→ ⏩", "btn--small", () => { ui.front.name.value = g.giftName; ui.front.id.value = g.giftId || ""; giftSyncers.forEach((f) => f()); flash("Asignado: toca Guardar ajustes", "warn"); }))));

    renderFeed(s.feed || []);
    ui.rounds.replaceChildren(...(s.rounds || []).map((r) => el("li", {}, `Ronda ${r.n} · ${new Date(r.endedAt).toLocaleTimeString()} · ${r.winnerName ? `🏆 ${r.winnerName}` : "sin ganador"} · ${r.scores.filter(Boolean).map((x) => `${x.name} ${x.score}`).join(" / ")}${r.rewardId ? " · premio enviado" : ""}`)));
    ui.donors.replaceChildren(...(s.donors || []).map((d) => el("li", {}, `${d.nick || d.id} · ${d.coins} 🪙${d.roblox ? ` · Roblox ${d.roblox}` : " · sin usuario de Roblox"}`)));
    syncPreview(s);
  }

  function renderFeed(feed) {
    ui.feed.replaceChildren(...feed.slice(-30).reverse().map((e) => {
      const t = new Date(e.at).toLocaleTimeString();
      const who = e.tt?.nick || e.tt?.id || "";
      const text = {
        chat: () => `💬 ${who}: ${e.text}${e.username ? " (usuario)" : ""}`,
        invalid: () => `🚫 ${who}: «${e.username}» no existe en Roblox`,
        gift: () => `🎁 ${who}: ${e.count}× ${e.gift?.giftName} (${e.coins} 🪙)${e.effect?.type === "vote" ? ` → Dancer${e.effect.slot + 1}` : e.effect?.type === "move" ? " → sube en la fila" : ""}`,
        rename: () => `✏️ ${e.from?.name} → ${e.entry?.name} (se corrigió, fila #${e.position})`,
        join: () => `✅ ${e.entry?.name} → ${e.where === "dancer" ? "escenario" : `fila #${e.position}`}`,
        reject: () => `⚠️ ${e.entry?.name}: no cargó en el juego (${e.reason})`,
        round_start: () => `▶ Ronda ${e.n}`,
        winner: () => (e.entry ? `🏆 Ganó ${e.entry.name} (+${e.prize} huevos)` : e.points > 0 ? `🤝 Empate a ${e.points}: ${(e.tied || []).map((d) => d.name).join(" y ")} (sin premio)` : "Ronda sin donaciones (sin ganador)"),
        tiktok: () => `📡 TikTok: ${e.state} ${e.detail || ""}`,
        game: () => (e.alive ? "🎮 Juego conectado" : "🎮 Juego desconectado"),
      }[e.type];
      return text ? el("li", {}, el("small", {}, t), " ", e.gift?.icon ? el("img", { src: e.gift.icon, alt: "", class: "ico" }) : null, text()) : null;
    }).filter(Boolean));
  }

  function syncPreview() {
    // El audio del control vive en un iframe con la pantalla de audio (se sincroniza sola).
  }

  setInterval(() => {
    if (!S || !ui.timer) return;
    const ms = S.phase === "round" ? S.round.endsAt - (Date.now() + (S.now - Date.now())) : S.round.remainingMs;
    ui.timer.textContent = S.phase === "round" || S.phase === "paused" ? `· ${fmtTime(ms)} · ronda ${S.round.n}` : S.round.n ? `· ronda ${S.round.n}` : "";
  }, 250);

  // Primero se comprueba la sesión (para dar un mensaje claro), luego el stream en vivo.
  api("/api/mod/dance").then((s) => {
    render(s);
    connect({
      view: "panel",
      onState: (st) => { if (st.settings) render(st); },
      onEvent: (e) => { if (S) { S.feed = [...(S.feed || []), { at: Date.now(), ...e }].slice(-60); renderFeed(S.feed); } },
      onStatus: (st) => { $("conn").textContent = st === "ok" ? "En línea" : "Reconectando…"; $("conn").className = `pill pill--${st === "ok" ? "ok" : "warn"}`; },
    });
  }).catch((e) => {
    app.replaceChildren(el("section", { class: "box" }, el("h2", {}, "Solo para el dueño"),
      el("p", {}, e.status === 401 ? "Entra al panel con tu Discord y vuelve aquí." : "Tu cuenta no tiene permiso para controlar Dance Zone."),
      el("a", { class: "btn btn--go", href: "/creadores/panel/" }, "Ir al panel")));
  });
})();
