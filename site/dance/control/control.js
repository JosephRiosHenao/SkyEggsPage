// Control del live de Dance Zone (solo el dueño: sesión de Discord con rol de admin).
(() => {
  const { connect, musicPlayer, el, fmtTime } = window.Dance;
  const $ = (id) => document.getElementById(id);
  const app = $("app");
  const SLOT_NAMES = ["Dancer1 (rosa)", "Dancer2 (azul, centro)", "Dancer3 (naranja)", "Dancer4 (verde, modo 5)", "Dancer5 (morado, modo 5)"];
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
      el("p", { class: "status" }, "Estado: ", ui.phase, " ", ui.timer, " ", ui.nowPlaying = el("span", { class: "pill pill--soft" })),
      el("div", { class: "row" },
        btn("▶ Iniciar", "btn--go", action("start", {}, "Show iniciado: la ronda arranca cuando haya 3 bailarines listos")),
        ui.pauseBtn,
        btn("⏹ Detener", "btn--red", (b) => confirm("¿Detener el show? Los puntos de la ronda se pierden.") && action("stop", {}, "Show detenido")(b)),
        btn("⏭ Terminar ronda ya", "", action("endRound", {}, "Ronda terminada")),
        btn("⏩ Saltar anuncio", "", action("skipResult")),
        btn("🔁 Reiniciar música", "", action("restartMusic")),
        btn("📣 Recordar cómo jugar", "", action("prompt", {}, "Recordatorio en el live (sin sonido)")),
        btn("🎲 Llenar puestos libres", "", action("fillRandom", {}, "Entran bailarines de antes al azar (primero los de «Bailarines con prioridad»). Solo antes de la ronda")),
        btn("🔄 Recargar pantallas", "", action("reloadScreens", {}, "Las pantallas del live se recargan (también lo hacen solas con cada versión nueva)")),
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
      field("Nombre de las donaciones falsas", ui.fakeNick, "Solo para probar SIN estar en vivo: mueven la barra y salen en pantalla como un regalo normal (no cuentan para el DJ ni las métricas). Con TikTok conectado se bloquean: en un live real serían interacción falsa."),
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
    ui.clear = giftInput(st.clearGift || { name: "Capybara", id: "" });
    ui.djGiftIn = giftInput(st.djGift || { name: "", id: "" });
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
      giftRow("⭐ Fila con prioridad (delante de los que no donaron)", ui.bump),
      giftRow("⏩ Primero en fila", ui.front),
      giftRow("🧹 Vaciar fila (quien lo dona, si estaba en la fila, se queda)", ui.clear),
      giftRow("🎧 Ser el DJ (p. ej. un regalo de 50 monedas; necesita su usuario de Roblox escrito)", ui.djGiftIn),
      field("Modo noche: regalos en una ronda", ui.hypeAt = input({ type: "number", min: "0", max: "10000", value: String(st.hypeAt ?? 50) }), "Al llegar a este número de regalos en la ronda se hace de noche, el que va ganando tiene un foco de luz y cada regalo después lanza un rayo. 0 = nunca."),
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
        gain: input({ value: String(t.gain ?? 1), type: "number", step: "0.05", min: "0.1", max: "3" }),
      };
      tr.beats = t.beats || [];
      tr.beatInfo = el("span", { class: "muted" }, beatLabel(tr.beats));
      tr.file.addEventListener("change", () => uploadMusic(tr));
      tr.choreo = choreoEditor(tr, t.choreo || []);
      return tr;
    };
    ui.tracks = { music: trackUi("music", st.music), tieMusic: trackUi("tieMusic", st.tieMusic || { url: "", title: "", durationMs: 10000 }) };
    const trackFields = (tr, label, hint) => [el("details", { class: "fold" }, el("summary", {}, label, " · ", el("span", { class: "muted" }, tr.title.value || "sin canción")),
      el("p", { class: "field__hint" }, hint),
      el("div", { class: "row" }, el("label", { class: "field" }, el("span", { class: "field__hint" }, "Subir canción (mp3/ogg/wav, máx. 12 MB)"), tr.file),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Título"), tr.title)),
      el("div", { class: "row" }, el("label", { class: "field" }, el("span", { class: "field__hint" }, "Duración de la vuelta (s)"), tr.dur),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Volumen propio (1 = igualado)"), tr.gain),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Enlace (se llena solo)"), tr.url)),
      el("div", { class: "row" }, btn("🥁 Analizar golpes", "btn--small", (b) => analyzeTrack(tr, b)), tr.beatInfo),
      tr.choreo.root)];
    ui.volume = input({ type: "range", min: "0", max: "1", step: "0.05", value: String(st.volume) });
    ui.offset = input({ type: "number", step: "10", value: String(st.syncOffsetMs), min: "-2000", max: "2000" });
    ui.previewOn = check({});
    const music = box("🎵 Canciones sin trend y volumen",
      el("p", { class: "muted" }, "Todas las canciones se igualan de volumen solas al cargarlas. «Volumen propio» sube o baja una en especial."),
      ...trackFields(ui.tracks.music, "🔥 Cuando alguien va ganando (si no hay trends)", "Suena con el baile del que va adelante y vuelve a empezar cuando cambia el líder."),
      ...trackFields(ui.tracks.tieMusic, "🤝 Empate y entre rondas", "Suena en los empates, al empezar la ronda (nadie ha donado) y en la pausa entre rondas: con el show encendido nunca hay silencio."),
      field("Volumen de la música", ui.volume),
      field("Volumen de los efectos (regalos, anuncios, cuenta atrás)", ui.sfxVolume = input({ type: "range", min: "0", max: "1", step: "0.05", value: String(st.sfxVolume ?? 0.7) }), "Los efectos suenan en la pantalla de audio, a la vez que cada animación."),
      field("Ajuste fino de sincronía (ms)", ui.offset, "Si la música va antes que el baile, súbelo; si va después, bájalo. Normalmente 0."),
      el("label", { class: "check check--big" }, ui.previewOn, " 🔊 Sonar música y efectos desde esta página"),
      el("p", { class: "muted" }, "Recomendado: deja la pantalla de audio («Pantallas») como fuente Enlace en LIVE Studio con su audio activado. Si la capturas desde aquí, deja esta pestaña abierta y marcada, y no uses las dos a la vez (sonaría doble)."),
      ui.soundBox = el("div", { class: "soundbox" }));
    // Trends: varias canciones, cada una con su emote. Cada ronda toca una al azar (toda la ronda).
    ui.trendList = el("div", { class: "trends" });
    ui.trends = [];
    const trends = box("🔥 Trends (una canción con su emote por ronda)",
      el("p", { class: "muted" }, "Cada ronda elige uno al azar (distinto del anterior). Suena solo cuando alguien va ganando: el líder lo baila sincronizado y no se reinicia si cambia el líder. En empate suenan la música y el baile de empate."),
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
      field("Recordar cómo jugar si nadie nuevo entra en (s)", ui.promptSec = input({ type: "number", min: "0", max: "3600", value: String(st.promptSeconds ?? 300) }), "Cartel «Cómo entrar a bailar», sin sonido. Mínimo 120 s, 0 = nunca. La barra siempre muestra el letrero fijo «Cómo jugar». No lo pongas muy seguido: TikTok sanciona pedir interacción de forma repetida."),
      field("Tirada extra de Spin Rewards desde la victoria seguida nº", ui.streakSpin = input({ type: "number", min: "0", max: "100", value: String(st.streakSpinFrom ?? 6) }), "Desde esa victoria seguida, cada victoria da además 1 tirada de la ruleta (le llega con un correo). 6 = más de 5 seguidas. 0 = nunca."),
      el("label", { class: "check" }, ui.showPrize = check({ checked: st.showPrize !== false }), " El anuncio del ganador dice que su premio lo espera en Huevos del Cielo (nunca se liga a donar)"),
      el("label", { class: "check" }, ui.autoNext, " Empezar la siguiente ronda sola"),
      el("label", { class: "check" }, ui.keepLosers, " Si la fila está vacía, los perdedores siguen bailando"),
      field("Bailarines en la pista", ui.dancerMode = el("select", { class: "input" },
        el("option", { value: "auto" }, "Automático: 5 si la fila es muy larga, si no 3"),
        el("option", { value: "3" }, "Siempre 3"),
        el("option", { value: "5" }, "Siempre 5")), "El cambio se aplica entre rondas (nunca a mitad de una). Al volver a 3, el 4 y el 5 pasan al inicio de la fila."),
      field("Modo automático: 5 bailarines desde (personas en la fila)", ui.autoFiveAt = input({ type: "number", min: "5", max: "1000", value: String(st.autoFiveAt ?? 100) }), "Vuelve a 3 cuando la fila baja del 60 % de este número."),
      field("Al terminar la ronda sin nadie en la fila", ui.vacate = el("select", { class: "input" },
        el("option", { value: "keep" }, "Se quedan los 3 bailando (como antes)"),
        el("option", { value: "mannequin" }, "Se queda el ganador; los otros 2 salen y queda un maniquí «¡Escribe tu usuario!»")),
        "Con maniquí, la ronda siguiente empieza cuando alguien escriba su usuario y ocupe el puesto. Todos siguen bailando mientras tanto."),
      el("label", { class: "check" }, ui.afOn = check({ checked: st.autoFill?.enabled !== false }), " Completar la pista con bailarines de antes si nadie más escribe"),
      field("…después de (s) esperando", ui.afSec = input({ type: "number", min: "10", max: "600", value: String(st.autoFill?.seconds ?? 30) }), "Si hay 1 o 2 esperando, entra al azar alguien que ya bailó. Cede su puesto en cuanto alguien escribe y no recibe premio."),
      field("Bailarines con prioridad (usuarios de Roblox)", ui.afFav = el("textarea", { class: "input", rows: "2", placeholder: "usuario1, usuario2…" }, (st.autoFill?.favorites || []).join(", ")), "Se eligen primero (3 de cada 4 veces). Pon aquí los avatares más llamativos."),
      el("label", { class: "check" }, ui.spOn = check({ checked: st.spotlight?.enabled !== false }), " En empates largos, un bailarín a la vez se tira el paso del trend"),
      el("div", { class: "row" }, field("Cada (s) de empate", ui.spEvery = input({ type: "number", min: "10", max: "300", value: String(st.spotlight?.every ?? 25) })),
        field("Dura (s)", ui.spSec = input({ type: "number", min: "3", max: "30", value: String(st.spotlight?.seconds ?? 8) }))));
    ui.vacate.value = st.vacateMode || "keep";
    ui.dancerMode.value = st.dancerMode || "auto";
    // Narrador (voz Edge-TTS, Gonzalo): suena en la pantalla de audio y baja un poco la música mientras habla.
    const nCheck = (key, label) => { const c = check({ checked: (st.narrator || {})[key] !== false }); ui[`n${key[0].toUpperCase()}${key.slice(1)}`] = c; return el("label", { class: "check" }, c, ` ${label}`); };
    ui.nOn = check({ checked: st.narrator?.enabled !== false });
    ui.nVol = input({ type: "range", min: "0", max: "1.5", step: "0.05", value: String(st.narrator?.volume ?? 1) });
    ui.nTest = input({ placeholder: "Frase de prueba (opcional)" });
    const narrator = box("🎙️ Narrador (voz Gonzalo)",
      el("label", { class: "check check--big" }, ui.nOn, " Narrador encendido"),
      field("Volumen de la voz", ui.nVol),
      nCheck("join", "Anuncia a quien entra a la pista o a la fila"), nCheck("gifts", "Agradece los regalos (por persona, sin pedir más)"),
      nCheck("dj", "Anuncia al DJ nuevo"), nCheck("round", "Anuncia cada ronda"), nCheck("winner", "Anuncia al ganador"),
      nCheck("prompt", "Dice cómo jugar cuando toca el recordatorio"),
      nCheck("spot", "Comenta el paso del trend en los empates largos"),
      nCheck("welcome", "Saluda a quien entra al live (una vez por persona; nombres con groserías no se dicen)"),
      field("Como mucho un saludo cada (s)", ui.nWelcomeSec = input({ type: "number", min: "20", max: "600", value: String(st.narrator?.welcomeSeconds ?? 60) }), "Junta hasta 2 nombres por saludo. Aunque alguien entre y salga, se le saluda una sola vez (cada 6 h)."),
      el("div", { class: "row" }, ui.nTest, btn("🔊 Probar voz", "btn--small", (b) => act(b, async () => {
        const r = await api("/api/mod/dance/action", { action: "say", text: ui.nTest.value.trim() });
        if (r.ok) flash((r.screens?.audio || 0) + (r.screens?.all || 0) > 0 ? "Voz generada: suena en la pantalla de audio" : "Voz generada, pero NO hay pantalla de audio abierta: ábrela en LIVE Studio (o marca «Sonar desde esta página»)", (r.screens?.audio || 0) + (r.screens?.all || 0) > 0 ? "ok" : "warn");
        return r;
      }))),
      el("p", { class: "muted" }, "Nunca pide regalos ni likes: anuncia, celebra y agradece (así lo pide TikTok). Cambia los interruptores y toca Guardar."));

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
    // Pestañas: cada cosa en su sitio y casi sin bajar. La pestaña abierta se recuerda.
    ui.checksSum = el("span", { class: "pill" });
    const checks = el("details", { class: "box fold checksbox" }, el("summary", {}, el("strong", {}, "✅ ¿Todo listo? "), ui.checksSum), ui.checks);
    const panels = {
      live: el("div", { class: "grid3" },
        el("div", { class: "col" }, controls, checks, cameraPanel(true)),
        el("div", { class: "col" }, stage, queue),
        el("div", { class: "col" }, box("💬 Chat y regalos en vivo", ui.feed), intervene)),
      cam: el("div", { class: "grid2" }, cameraPanel(false)),
      music: el("div", { class: "grid2" }, el("div", { class: "col" }, trends), el("div", { class: "col" }, music, dances)),
      rules: el("div", { class: "grid2" }, el("div", { class: "col" }, round, narrator), el("div", { class: "col" }, gifts, tiktok)),
      stats: el("div", {}, statsPanel()),
      screens: el("div", { class: "grid2" }, el("div", { class: "col" }, links), el("div", { class: "col" }, sim)),
    };
    const TABS = [["live", "🎬 En vivo"], ["cam", "🎥 Cámara"], ["music", "🎵 Música y trends"], ["rules", "⚙️ Reglas y regalos"], ["stats", "📊 Métricas"], ["screens", "🔗 Pantallas y pruebas"]];
    const tabBtns = TABS.map(([k, label]) => el("button", { type: "button", class: "tab", "data-tab": k, onclick: () => show(k) }, label));
    const saveBar = el("div", { class: "savebar" }, el("span", { class: "savebar__dirty" }, "● Cambios sin guardar"), saveBtn);
    function show(k) {
      if (!panels[k]) k = "live";
      for (const [name, node] of Object.entries(panels)) node.hidden = name !== k;
      tabBtns.forEach((b) => b.classList.toggle("is-on", b.dataset.tab === k));
      saveBar.hidden = !["music", "rules"].includes(k);
      try { localStorage.setItem("dance-tab", k); } catch {}
      if (history.replaceState) history.replaceState(null, "", `#${k}`);
      if (k === "stats") loadStats();
    }
    for (const k of ["music", "rules"]) panels[k].addEventListener("input", () => markDirty());
    window.addEventListener("hashchange", () => show(location.hash.slice(1)));
    app.replaceChildren(el("nav", { class: "tabs" }, ...tabBtns), ...Object.values(panels), saveBar);
    let first = location.hash.slice(1);
    try { first = first || localStorage.getItem("dance-tab") || "live"; } catch {}
    show(first);
  }

  // ---------- Cámara ----------
  // Planos y efectos del juego. Clic en un plano = modo manual con ese plano. Teclas: 1-9/0 planos,
  // C director suave, A director dinámico, S sacudida, Z golpe de zoom, X giro (si no estás escribiendo).
  const SHOT_LIST = [["wide", "🌄", "General"], ["leader", "🔥", "El que gana"], ["dj", "🎧", "DJ"], ["d1", "💗", "Bailarín 1"], ["d2", "💙", "Bailarín 2"], ["d3", "🧡", "Bailarín 3"],
    ["orbit", "🌀", "Órbita"], ["sweep", "↔️", "Barrido"], ["dolly", "🎞️", "Acercamiento"], ["low", "🦶", "Contrapicado"], ["custom", "🕹️", "Libre"],
    ["d4", "💚", "Bailarín 4"], ["d5", "💜", "Bailarín 5"]];
  const camButtons = [];
  const dayButtons = [];
  const camInputs = {};
  let camTimer = 0;
  let camPatch = {};
  function sendCamera(patch, now = false) {
    Object.assign(camPatch, patch);
    if (S?.camera) Object.assign(S.camera, patch);
    paintCamera();
    clearTimeout(camTimer);
    camTimer = setTimeout(() => { const p = camPatch; camPatch = {}; act(null, () => api("/api/mod/dance/action", { action: "camera", camera: p })); }, now ? 0 : 120);
  }
  const camCue = (type, extra = {}) => () => act(null, () => api("/api/mod/dance/action", { action: "camCue", type, ...extra }));
  function paintCamera() {
    const c = S?.camera;
    if (!c) return;
    for (const b of dayButtons) b.classList.toggle("btn--go", (S.dayMode || "auto") === b.dataset.day);
    for (const b of camButtons) b.classList.toggle("is-on", c.mode === "manual" ? b.dataset.shot === c.shot : b.dataset.shot === c.mode);
    for (const [k, i] of Object.entries(camInputs)) {
      if (document.activeElement === i) continue;
      if (i.type === "checkbox") i.checked = Boolean(c[k]); else if (String(i.value) !== String(c[k])) i.value = c[k];
      i.dispatchEvent(new Event("paint"));
    }
  }
  function slider(k, label, min, max, step, unit = "") {
    const i = input({ type: "range", min: String(min), max: String(max), step: String(step), value: String(S?.camera?.[k] ?? min) });
    const out = el("output", {}, "");
    const show = () => { out.textContent = `${i.value}${unit}`; };
    i.addEventListener("input", () => { show(); sendCamera({ [k]: Number(i.value) }); });
    i.addEventListener("paint", show);
    camInputs[k] = i; show();
    return el("label", { class: "slider" }, el("span", {}, label), i, out);
  }
  function cameraPanel(compact) {
    // Dos directores: suave (planos abiertos, enfoques medidos) y dinámico (cambia de plano seguido).
    const calmBtn = el("button", { type: "button", class: "shot shot--auto", "data-shot": "calm", title: "Tecla C", onclick: () => sendCamera({ mode: "calm" }, true) }, el("b", {}, "🌿"), "Director suave");
    const autoBtn = el("button", { type: "button", class: "shot shot--auto", "data-shot": "auto", title: "Tecla A", onclick: () => sendCamera({ mode: "auto" }, true) }, el("b", {}, "🤖"), "Director dinámico");
    const cineBtn = el("button", { type: "button", class: "shot shot--auto", "data-shot": "cine", title: "Tecla V", onclick: () => sendCamera({ mode: "cine" }, true) }, el("b", {}, "🎬"), "Director cine");
    camButtons.push(calmBtn, autoBtn, cineBtn);
    const shots = el("div", { class: "shots" }, calmBtn, cineBtn, autoBtn, ...SHOT_LIST.map(([k, ico, label], n) => {
      const b = el("button", { type: "button", class: "shot", "data-shot": k, title: n < 10 ? `Tecla ${(n + 1) % 10}` : "", onclick: () => sendCamera({ mode: "manual", shot: k }, true) }, el("b", {}, ico), label);
      camButtons.push(b);
      return b;
    }));
    const fx = el("div", { class: "row fx" },
      btn("💥 Sacudida", "btn--small", camCue("shake")), btn("🔍 Golpe de zoom", "btn--small", camCue("punch")),
      btn("🔄 Giro 360°", "btn--small", camCue("spin", { ms: 5000 })), btn("🎧 Flash al DJ", "btn--small", camCue("dj", { ms: 4000 })),
      btn("🔥 Flash al líder", "btn--small", camCue("leader", { ms: 4000 })));
    // Día y noche del escenario (auto = cambia solo al empezar las rondas: día, día, noche).
    const dayRow = el("div", { class: "row daymode" }, el("strong", {}, "🌗 Escenario:"),
      ...[["auto", "🔄 Automático"], ["day", "☀️ Día"], ["night", "🌙 Noche"]].map(([m, label]) => {
        const b = btn(label, "btn--small", () => act(null, () => api("/api/mod/dance/action", { action: "dayMode", mode: m })));
        b.dataset.day = m;
        dayButtons.push(b);
        return b;
      }));
    if (compact) return box("🎥 Cámara rápida", shots, fx, dayRow, el("p", { class: "muted" }, "Todo el control de la cámara está en la pestaña «Cámara»."));
    const reactive = check({});
    reactive.addEventListener("change", () => sendCamera({ reactive: reactive.checked }, true));
    camInputs.reactive = reactive;
    const target = el("select", { class: "input" }, ...[["stage", "Escenario"], ["leader", "El que gana"], ["dj", "DJ"], ["d1", "Bailarín 1"], ["d2", "Bailarín 2"], ["d3", "Bailarín 3"], ["d4", "Bailarín 4"], ["d5", "Bailarín 5"]].map(([v, l]) => el("option", { value: v }, l)));
    target.addEventListener("change", () => sendCamera({ target: target.value, mode: "manual", shot: "custom" }, true));
    camInputs.target = target;
    const free = (k, label, min, max, step, unit) => {
      const s = slider(k, label, min, max, step, unit);
      s.querySelector("input").addEventListener("input", () => { if (S.camera.shot !== "custom" || S.camera.mode !== "manual") sendCamera({ mode: "manual", shot: "custom" }); });
      return s;
    };
    return [
      el("div", { class: "col" },
        box("🎬 Planos", el("p", { class: "muted" }, "Toca un plano y la cámara del juego va ahí (modo manual). «Director suave» casi siempre usa planos abiertos (general, acercamiento, órbita, barrido) y enfoca de vez en cuando: al bailarín que sube, a cada uno de dos empatados, al DJ a mitad de la ronda o cuando cambia. «Director cine» corta y golpea la cámara al ritmo de la música (usa los golpes analizados de cada canción). «Director dinámico» cambia de plano seguido. Teclas: 1–9 y 0 planos, C suave, A dinámico, S sacudida, Z zoom, X giro."), shots),
        box("✨ Efectos al momento", fx, dayRow,
          el("label", { class: "check" }, reactive, " Reacciones automáticas: plano del DJ cuando cambia, del nuevo líder, del ganador y al empezar la ronda"))),
      el("div", { class: "col" },
        box("🕹️ Cámara libre (plano «Libre»)",
          field("Mirar a", target),
          free("yaw", "Giro", -180, 180, 1, "°"), free("pitch", "Altura del ángulo", -30, 80, 1, "°"), free("dist", "Distancia", 3, 60, 0.5, ""),
          free("height", "Subir/bajar", -5, 20, 0.5, ""), free("fov", "Lente (campo de visión)", 20, 100, 1, "°")),
        box("⚙️ Movimiento",
          slider("zoom", "Zoom (todos los planos)", 0.5, 2, 0.05, "×"), slider("smooth", "Transición (0 = corte seco)", 0, 3, 0.05, " s"),
          slider("every", "Director: cambiar de plano cada", 3, 60, 1, " s"))),
    ];
  }
  document.addEventListener("keydown", (e) => {
    if (!S || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    const k = e.key.toLowerCase();
    const n = "1234567890".indexOf(k);
    if (n >= 0) sendCamera({ mode: "manual", shot: SHOT_LIST[n][0] }, true);
    else if (k === "a") sendCamera({ mode: "auto" }, true);
    else if (k === "c") sendCamera({ mode: "calm" }, true);
    else if (k === "v") sendCamera({ mode: "cine" }, true);
    else if (k === "s") camCue("shake")();
    else if (k === "z") camCue("punch")();
    else if (k === "x") camCue("spin", { ms: 5000 })();
    else return;
    e.preventDefault();
  });

  // ---------- Métricas ----------
  let statsDays = 30;
  function statsPanel() {
    ui.stats = el("div", { class: "stats" }, el("p", { class: "muted" }, "Cargando…"));
    const range = el("select", { class: "input input--auto" }, ...[[1, "Últimas 24 h"], [7, "7 días"], [30, "30 días"], [0, "Desde siempre"]].map(([v, l]) => el("option", { value: String(v), selected: v === statsDays }, l)));
    range.addEventListener("change", () => { statsDays = Number(range.value); loadStats(); });
    return box("📊 Métricas del show (se guardan siempre, aunque reinicies el DJ)",
      el("div", { class: "row" }, range, btn("🔄 Actualizar", "btn--small", () => loadStats()),
        el("a", { class: "btn btn--small", href: "#", onclick: (e) => { e.preventDefault(); window.open(`/api/mod/dance/stats?days=${statsDays}`, "_blank", "noopener"); } }, "⬇ Datos (JSON)")),
      ui.stats, el("h3", {}, "🏆 Últimas rondas"), ui.rounds, el("h3", {}, "💸 Quién más donó (cuenta para el DJ)"), ui.donors);
  }
  async function loadStats() {
    if (!ui.stats) return;
    let d;
    let times = null;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    try {
      [d, times] = await Promise.all([api(`/api/mod/dance/stats?days=${statsDays}`), api(`/api/mod/dance/times?days=${statsDays || 3650}&tz=${encodeURIComponent(tz)}`).catch(() => null)]);
    } catch (e) { ui.stats.replaceChildren(el("p", { class: "note note--bad" }, `No se pudieron cargar: ${e.message}`)); return; }
    const t = d.totals;
    const tile = (n, label) => el("div", { class: "tile" }, el("b", {}, String(n)), el("span", {}, label));
    const hrs = Math.round((t.liveMs || 0) / 360000) / 10;
    const table = (title, cols, rows) => el("div", { class: "tbl" }, el("h3", {}, title), rows.length ? el("table", {},
      el("thead", {}, el("tr", {}, ...cols.map(([l]) => el("th", {}, l)))),
      el("tbody", {}, ...rows.map((r, i) => el("tr", {}, ...cols.map(([, f]) => el("td", {}, f(r, i))))))) : el("p", { class: "muted" }, "Sin datos todavía."));
    // Monedas por hora (hora de esta PC).
    const off = -new Date().getTimezoneOffset() / 60;
    const hours = Array.from({ length: 24 }, (_, h) => d.byHour.find((x) => ((x.hourUtc + off + 24) % 24) === h)?.coins || 0);
    const maxH = Math.max(1, ...hours);
    const chart = el("div", { class: "hours", title: "Monedas por hora del día" }, ...hours.map((c, h) => {
      const bar = el("span", { class: "hours__bar", title: `${h}:00 · ${c} monedas` });
      bar.style.height = `${Math.round((c / maxH) * 100)}%`;
      return el("div", { class: "hours__col" }, bar, el("small", {}, h % 3 === 0 ? String(h) : ""));
    }));
    ui.stats.replaceChildren(
      el("div", { class: "tiles" }, tile(t.coins, "monedas"), tile(t.gifts, "regalos"), tile(t.donors, "donadores"), tile(t.rounds, "rondas"), tile(t.draws, "empates/sin ganador"),
        tile(t.dancers, "bailarines"), tile(t.sessions, "lives"), tile(`${hrs} h`, "en vivo"), tile(t.peakViewers, "pico de espectadores")),
      el("div", { class: "grid3" },
        table("🏆 Quién más gana", [["#", (r, i) => i + 1], ["Roblox", (r) => r.name], ["Victorias", (r) => r.wins], ["Rondas", (r) => r.rounds], ["Racha", (r) => r.bestStreak], ["Puntos", (r) => r.points]], d.winners),
        table("💸 Quién más dona", [["#", (r, i) => i + 1], ["TikTok", (r) => r.nick || r.id], ["Monedas", (r) => r.coins], ["Regalos", (r) => r.gifts], ["Roblox", (r) => r.roblox || "—"]], d.donors),
        table("🎁 Regalos que más se usan", [["Regalo", (r) => r.name], ["Cantidad", (r) => r.count], ["Monedas", (r) => r.coins], ["Personas", (r) => r.donors]], d.gifts),
        table("💃 Bailarines con más puntos", [["Roblox", (r) => r.name], ["Puntos", (r) => r.points], ["Rondas", (r) => r.rounds], ["Entradas", (r) => r.joins]], d.dancers),
        table("🔥 Trends que más mueven", [["Trend", (r) => r.title], ["Rondas", (r) => r.rounds], ["Puntos/ronda", (r) => r.avgPoints], ["Empates", (r) => r.draws]], d.trends),
        table("💬 Más activos en el chat", [["TikTok", (r) => r.nick || r.id], ["Comentarios", (r) => r.comments], ["Monedas", (r) => r.coins]], d.chatters)),
      el("h3", {}, "🕐 Monedas por hora del día"), chart,
      times ? heatPanel(times) : null,
      table("📅 Lives", [["Inicio", (r) => new Date(r.startedAt).toLocaleString()], ["Duración", (r) => `${Math.round(((r.endedAt || Date.now()) - r.startedAt) / 60000)} min`], ["Rondas", (r) => r.rounds], ["Monedas", (r) => r.coins], ["Entradas", (r) => r.joins], ["Comentarios", (r) => r.comments], ["Pico 👀", (r) => r.peakViewers]], d.sessions));
  }

  // Mapa día × hora: qué días y a qué horas conviene hacer live (hora de esta PC).
  const DAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const HEAT = [
    ["coinsPerHour", "Monedas por hora en vivo", "Cuánto se dona por cada hora de live a esa hora: la mejor medida para elegir horario."],
    ["coins", "Monedas (total)", "Monedas donadas a esa hora (suma de todos los lives)."],
    ["viewersAvg", "Espectadores (promedio)", "Personas viendo en promedio mientras estabas en vivo."],
    ["viewersMax", "Espectadores (pico)", "El máximo de personas viendo a esa hora."],
    ["donors", "Donadores distintos", "Cuántas personas distintas donaron a esa hora."],
    ["members", "Entradas al live", "Personas que entraron al live a esa hora."],
    ["comments", "Comentarios", "Mensajes en el chat a esa hora."],
    ["joins", "Usuarios escritos", "Personas que escribieron su usuario para bailar."],
    ["liveMin", "Minutos en vivo", "Cuánto has transmitido a esa hora (para saber cuánto confiar en el resto)."],
  ];
  let heatKey = "coinsPerHour";
  function heatPanel(t) {
    const wrap = el("div", { class: "heatwrap" });
    const pick = el("select", { class: "input input--auto" }, ...HEAT.map(([k, l]) => el("option", { value: k, selected: k === heatKey }, l)));
    const hint = el("p", { class: "muted" });
    const draw = () => {
      const [, , help] = HEAT.find(([k]) => k === heatKey);
      hint.textContent = `${help} Zona horaria: ${t.tz}.`;
      const max = Math.max(1, ...t.grid.flat().map((c) => c[heatKey] || 0));
      const table = el("table", { class: "heat" },
        el("thead", {}, el("tr", {}, el("th", {}, ""), ...Array.from({ length: 24 }, (_, h) => el("th", {}, String(h))))),
        el("tbody", {}, ...t.grid.map((row, d) => el("tr", {}, el("th", {}, DAYS[d]), ...row.map((c, h) => {
          const v = c[heatKey] || 0;
          const td = el("td", { title: `${DAYS[d]} ${h}:00 · ${v} · ${c.liveMin} min en vivo · ${c.coins} monedas · ${c.viewersAvg} 👀 · ${c.donors} donadores` }, v ? String(v) : "");
          td.style.setProperty("--a", (v / max).toFixed(3));
          return td;
        })))));
      // Mejores horas: con al menos 20 min de live (si no, no hay suficientes datos).
      const best = t.grid.flatMap((row, d) => row.map((c, h) => ({ d, h, ...c }))).filter((c) => c.liveMin >= 20).sort((a, b) => b.coinsPerHour - a.coinsPerHour).slice(0, 5);
      wrap.replaceChildren(table,
        el("h3", {}, "⭐ Mejores horas para hacer live (monedas por hora, con 20 min o más de datos)"),
        best.length ? el("ol", {}, ...best.map((c) => el("li", {}, `${DAYS[c.d]} ${c.h}:00 – ${c.h + 1}:00 · ${c.coinsPerHour} monedas/h · ${c.viewersAvg} 👀 de promedio · ${c.donors} donadores`))) : el("p", { class: "muted" }, "Aún no hay suficientes horas en vivo."),
        el("h3", {}, "💎 Cuándo donan tus mejores donadores"),
        t.topDonors.length ? el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "TikTok"), el("th", {}, "Monedas"), el("th", {}, "Sus mejores horas"))),
          el("tbody", {}, ...t.topDonors.map((dn) => el("tr", {}, el("td", {}, dn.nick || dn.id), el("td", {}, String(dn.coins)), el("td", {}, dn.best.map((b) => `${DAYS[b.day]} ${b.hour}:00 (${b.coins})`).join(" · ")))))) : el("p", { class: "muted" }, "Sin donaciones todavía."));
    };
    pick.addEventListener("change", () => { heatKey = pick.value; draw(); });
    draw();
    return el("div", {}, el("h3", {}, "📅 Día y hora: ¿cuándo conviene hacer live?"), el("div", { class: "row" }, pick), hint, wrap);
  }

  function readSettings() {
    const gift = (g) => ({ name: g.name.value.trim(), id: g.id.value.trim() });
    return {
      tiktokUser: ui.ttUser.value.trim(),
      autoConnect: ui.ttAuto.checked,
      slotGifts: ui.slotGifts.map(gift), bumpGift: gift(ui.bump), frontGift: gift(ui.front), clearGift: gift(ui.clear), djGift: gift(ui.djGiftIn), hypeAt: Number(ui.hypeAt.value),
      pointsMode: ui.points.value,
      dances: Object.fromEntries(Object.entries(ui.dances).map(([k, i]) => [k, i.value.trim()])),
      ...Object.fromEntries(Object.entries(ui.tracks).map(([k, tr]) => [k, { url: tr.url.value.trim(), title: tr.title.value.trim(), durationMs: Math.round(Number(tr.dur.value) * 1000), gain: Number(tr.gain.value) || 1, beats: tr.beats, choreo: tr.choreo.value() }])),
      vacateMode: ui.vacate.value,
      dancerMode: ui.dancerMode.value, autoFiveAt: Number(ui.autoFiveAt.value),
      autoFill: { enabled: ui.afOn.checked, seconds: Number(ui.afSec.value), favorites: ui.afFav.value },
      spotlight: { enabled: ui.spOn.checked, every: Number(ui.spEvery.value), seconds: Number(ui.spSec.value) },
      narrator: { enabled: ui.nOn.checked, volume: Number(ui.nVol.value), join: ui.nJoin.checked, gifts: ui.nGifts.checked, prompt: ui.nPrompt.checked, dj: ui.nDj.checked, winner: ui.nWinner.checked, round: ui.nRound.checked, welcome: ui.nWelcome.checked, spot: ui.nSpot.checked, welcomeSeconds: Number(ui.nWelcomeSec.value) },
      trends: ui.trends.map((c) => c.value()),
      promptSeconds: Number(ui.promptSec.value), streakSpinFrom: Number(ui.streakSpin.value), showPrize: ui.showPrize.checked,
      fadeSeconds: Number(ui.fade.value), breakSeconds: Number(ui.breakSec.value),
      volume: Number(ui.volume.value), sfxVolume: Number(ui.sfxVolume.value), syncOffsetMs: Number(ui.offset.value),
      roundSeconds: Number(ui.roundSec.value), resultSeconds: Number(ui.resultSec.value),
      autoNext: ui.autoNext.checked, keepLosersIfNoQueue: ui.keepLosers.checked,
      prizeRolls: Number(ui.prize.value), djDefault: ui.djDefault.value.trim(), queueMax: Number(ui.queueMax.value),
    };
  }
  const saveSettings = (extra = {}) => api("/api/mod/dance/settings", { ...readSettings(), ...extra }).then((r) => { markDirty(false); return r; });
  // Cambios sin guardar: la barra de abajo lo avisa.
  function markDirty(on = true) { document.body.classList.toggle("is-dirty", on); }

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
      delay: input({ type: "number", step: "0.1", min: "0", max: "30", value: String(t.delay ?? 0) }),
      fade: input({ type: "number", step: "0.05", min: "0", max: "1.5", placeholder: "general", value: t.fade == null ? "" : String(t.fade) }),
      on: check({ checked: t.enabled !== false }),
      gain: input({ type: "number", step: "0.05", min: "0.1", max: "3", value: String(t.gain ?? 1), title: "Volumen propio (1 = igualado)" }),
    };
    tr.beats = t.beats || [];
    tr.beatInfo = el("span", { class: "muted" }, beatLabel(tr.beats));
    tr.fields = tr;
    tr.file.addEventListener("change", () => uploadMusic(tr));
    tr.choreo = choreoEditor(tr, t.choreo || []);
    // Una línea por trend; lo demás (archivo, desfase, velocidad, coreografía) en «Más».
    const more = el("details", { class: "trend__more" }, el("summary", {}, "Más (canción, desfase, velocidad, coreografía)"),
      el("div", { class: "row" },
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Cambiar canción"), tr.file),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Desfase del emote (s)"), tr.offset),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Velocidad"), tr.speed),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Espera antes del emote (s)"), tr.delay),
        el("label", { class: "field" }, el("span", { class: "field__hint" }, "Fundido (s)"), tr.fade)),
      el("div", { class: "row" }, btn("🥁 Analizar golpes", "btn--small", (b) => analyzeTrack(tr, b)), tr.beatInfo),
      el("p", { class: "field__hint" }, "«Desfase» = segundo del emote donde empieza (para cuadrar el primer paso con el primer golpe de la música). Abajo, opcional: cambiar de emote dentro de la canción."),
      tr.choreo.root);
    const card = el("div", { class: "trend", "data-id": tr.id },
      el("div", { class: "trend__line" },
        el("label", { class: "check", title: "Activo" }, tr.on), tr.title,
        el("label", { class: "mini" }, "Emote", tr.anim),
        el("label", { class: "mini mini--s" }, "Seg.", tr.dur),
        el("label", { class: "mini mini--s" }, "Vol.", tr.gain),
        btn("▶ Usar", "btn--small", (b) => act(b, async () => {
          await saveSettings();
          return api("/api/mod/dance/action", { action: "setTrend", id: tr.id });
        }, "Trend puesto: suena cuando alguien vaya ganando")),
        btn("✕", "btn--small btn--red", () => { if (!confirm("¿Quitar este trend?")) return; card.remove(); ui.trends.splice(ui.trends.indexOf(tr), 1); markDirty(); })),
      more);
    tr.value = () => ({ id: tr.id, enabled: tr.on.checked, url: tr.url.value.trim(), title: tr.title.value.trim(), durationMs: Math.round(Number(tr.dur.value) * 1000),
      anim: tr.anim.value.replace(/\D/g, ""), offset: Number(tr.offset.value) || 0, speed: Number(tr.speed.value) || 1, delay: Number(tr.delay.value) || 0, fade: tr.fade.value === "" ? null : Number(tr.fade.value), gain: Number(tr.gain.value) || 1, beats: tr.beats, choreo: tr.choreo.value() });
    ui.trends.push(tr);
    ui.trendList.append(card);
    return tr;
  }

  // ---------- Golpes de la música ----------
  // Se miden en el navegador: energía de los graves (filtro paso bajo 150 Hz) cada 10 ms, subidas
  // bruscas («onset») y picos sobre un umbral que se adapta a la canción. Fuerza 0–1 (1 = los golpes más
  // fuertes, p. ej. el bajo del phonk). El juego los usa para cortes, golpes de cámara y destellos.
  const beatLabel = (b) => (b?.length ? `🥁 ${b.length} golpes (${b.filter((x) => x[1] >= 0.75).length} fuertes)` : "sin analizar");
  async function decodeFile(f) {
    const ctx = new OfflineAudioContext(1, 1, 44100);
    return ctx.decodeAudioData(await f.arrayBuffer());
  }
  function detectBeats(buf) {
    const sr = 11025;
    const len = Math.ceil(buf.duration * sr);
    const off = new OfflineAudioContext(1, len, sr);
    const src = off.createBufferSource();
    src.buffer = buf;
    const lp = off.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 150; lp.Q.value = 0.7;
    src.connect(lp).connect(off.destination);
    src.start();
    return off.startRendering().then((r) => {
      const d = r.getChannelData(0);
      const hop = Math.round(sr * 0.01);
      const win = hop * 2;
      const env = [];
      const lin = [];
      for (let i = 0; i + win < d.length; i += hop) { let s = 0; for (let j = i; j < i + win; j++) s += d[j] * d[j]; const rms = Math.sqrt(s / win); lin.push(rms); env.push(Math.log10(1e-9 + rms)); }
      const flux = env.map((v, i) => Math.max(0, v - (env[i - 1] ?? v)));
      const beats = [];
      let last = -1;
      for (let i = 1; i < flux.length - 1; i++) {
        // Umbral: media + 1.6 desviaciones de la ventana de ±0.5 s.
        const a = Math.max(0, i - 50), b = Math.min(flux.length, i + 50);
        let m = 0; for (let j = a; j < b; j++) m += flux[j]; m /= b - a;
        let v = 0; for (let j = a; j < b; j++) v += (flux[j] - m) ** 2; v = Math.sqrt(v / (b - a));
        if (flux[i] > m + 1.6 * v && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && flux[i] > 0.02 && i - last >= 18) { beats.push([i * 0.01, Math.max(...lin.slice(i, i + 6))]); last = i; }
      }
      // Fuerza = volumen de los graves en el golpe, relativa a la canción (percentil 90 = 1).
      const sorted = beats.map((x) => x[1]).sort((x, y) => x - y);
      const top = sorted[Math.floor(sorted.length * 0.9)] || 1;
      return beats.map(([t, k]) => [Math.round(t * 100) / 100, Math.round(Math.min(1, k / top) * 100) / 100]).slice(0, 1200);
    });
  }
  async function analyzeTrack(tr, b) {
    const url = tr.url.value.trim();
    if (!url) return flash("Primero sube la canción", "warn");
    if (b) b.disabled = true;
    try {
      const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await (await fetch(url)).arrayBuffer());
      tr.beats = await detectBeats(buf);
      tr.beatInfo.textContent = beatLabel(tr.beats);
      await saveSettings();
      flash(`Golpes guardados: ${tr.beats.length}`);
    } catch (e) { flash(`No se pudo analizar: ${e.message}`, "bad"); }
    finally { if (b) b.disabled = false; }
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
    try { tr.beats = await detectBeats(await decodeFile(f)); tr.beatInfo.textContent = beatLabel(tr.beats); } catch {}
    await act(null, () => saveSettings(), `Canción guardada (${dur > 0 ? `${dur.toFixed(2)} s` : "duración desconocida"} · ${tr.beats.length} golpes)`);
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
    paintCamera();
    ui.nowPlaying.textContent = s.music.mode ? `🎵 ${({ lead: "líder", tie: "empate", trend: `trend: ${s.music.trend?.title || ""}` })[s.music.mode]}` : "🔇";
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
      item(true, `Suena ahora: ${({ lead: "🔥 música del líder", tie: "🤝 música de empate", trend: `🔥 trend «${s.music.trend?.title || ""}»` })[s.music.mode] || "nada (show apagado)"}`),
      item((sc.audio || 0) + (sc.all || 0) > 0, `Pantalla de audio abierta (${sc.audio || 0})`, true),
      item((sc.top || 0) + (sc.all || 0) > 0, `Barra de arriba abierta (${sc.top || 0})`, true),
      item((sc.queue || 0) + (sc.all || 0) > 0, `Fila abierta (${sc.queue || 0})`, true),
      item((sc.alerts || 0) + (sc.all || 0) > 0, `Anuncios abiertos (${sc.alerts || 0})`, true),
      item(ready === 3, `${ready}/3 bailarines listos`, true),
      (() => {
        const v = s.voice || {};
        if (v.off) return item(false, "Narrador apagado en el servidor (DANCE_VOICE=off)", true);
        if (!s.settings.narrator?.enabled) return item(false, "Narrador apagado (Reglas → Narrador)", true);
        if (v.lastErrorAt > (v.lastOkAt || 0)) return item(false, `Narrador con error: ${v.lastError} (${v.fail} fallos, ${v.ok} frases bien)`);
        return item(true, `Narrador listo${v.ok ? ` · ${v.ok} frases generadas` : " (aún no ha hablado)"}`);
      })(),
    );
    const bad = ui.checks.querySelectorAll(".is-bad").length;
    const warn = ui.checks.querySelectorAll(".is-warn").length;
    ui.checksSum.textContent = bad ? `${bad} por arreglar` : warn ? `${warn} avisos` : "todo bien";
    ui.checksSum.className = `pill pill--${bad ? "bad" : warn ? "warn" : "ok"}`;
    if (bad && !ui.checksOpened) { ui.checksOpened = true; ui.checks.closest("details").open = true; }

    ui.stage.replaceChildren(...s.dancers.map((d, i) => el("div", { class: `dancer dancer--${i}` },
      el("p", { class: "dancer__slot" }, SLOT_NAMES[i]),
      d ? [
        d.avatar ? el("img", { src: d.avatar, alt: "", class: "dancer__img" }) : null,
        el("p", { class: "dancer__name" }, d.display, el("br"), el("small", {}, `@${d.name}${d.tt?.nick ? ` · TikTok ${d.tt.nick}` : ""}`)),
        el("p", { class: "dancer__score" }, `${d.score} pts · ${({ lead: "🔥 adelante", back: "atrás", win: "🏆 ganó", lose: "perdió", dance: "bailando" })[d.pose] || ""}`),
        d.state === "loading" ? el("p", { class: "pill pill--warn" }, "Cargando en el juego…") : null,
        d.top?.length ? el("p", { class: "dancer__donors" }, ...d.top.map((t, k) => el("span", {}, `${k === 0 ? "⭐" : ""}${t.nick} ${t.coins}`))) : null,
        s.phase === "round" && s.tiktokStatus?.state !== "live" ? el("div", { class: "row row--center" }, ...[1, 10, 100].map((n) => btn(`🎁 +${n}`, "btn--small btn--gift", (b) => action("fakeGift", { slot: i, count: n, nick: ui.fakeNick.value.trim() || "Admin" })(b)))) : null,
        // Puntos directos (también en live): solo mueven la barra, sin alerta de regalo.
        s.phase === "round" ? el("div", { class: "row row--center" }, ...[1, 10, 100, -10].map((n) => btn(`${n > 0 ? "+" : ""}${n} pts`, "btn--small", (b) => action("addPoints", { slot: i, points: n })(b)))) : null,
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
      ["voice", "🎙️ Voz del narrador por otra salida (ábrela en Chrome, NO en LIVE Studio; elige «CABLE Input»)", "pestaña de Chrome"],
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
      ...[0, 1, 2, 3, 4].map((i) => btn(`→ D${i + 1}`, "btn--small", () => { ui.slotGifts[i].name.value = g.giftName; ui.slotGifts[i].id.value = g.giftId || ""; giftSyncers.forEach((f) => f()); flash("Asignado: toca Guardar ajustes", "warn"); })),
      btn("→ ⬆️", "btn--small", () => { ui.bump.name.value = g.giftName; ui.bump.id.value = g.giftId || ""; giftSyncers.forEach((f) => f()); flash("Asignado: toca Guardar ajustes", "warn"); }),
      btn("→ ⏩", "btn--small", () => { ui.front.name.value = g.giftName; ui.front.id.value = g.giftId || ""; giftSyncers.forEach((f) => f()); flash("Asignado: toca Guardar ajustes", "warn"); }),
      btn("→ 🧹", "btn--small", () => { ui.clear.name.value = g.giftName; ui.clear.id.value = g.giftId || ""; giftSyncers.forEach((f) => f()); flash("Asignado: toca Guardar ajustes", "warn"); }),
      btn("→ 🎧", "btn--small", () => { ui.djGiftIn.name.value = g.giftName; ui.djGiftIn.id.value = g.giftId || ""; giftSyncers.forEach((f) => f()); flash("Asignado: toca Guardar ajustes", "warn"); }))));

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
    // Sin sesión (401) o sin permiso (403): avisar. Cualquier otro error es un fallo del panel: se muestra tal cual.
    if (e.status === 401 || e.status === 403) {
      app.replaceChildren(el("section", { class: "box" }, el("h2", {}, "Solo para el dueño"),
        el("p", {}, e.status === 401 ? "Entra al panel con tu Discord y vuelve aquí." : "Tu cuenta no tiene permiso para controlar Dance Zone."),
        el("a", { class: "btn btn--go", href: "/creadores/panel/" }, "Ir al panel")));
      return;
    }
    console.error(e);
    app.replaceChildren(el("section", { class: "box" }, el("h2", {}, "El control no pudo abrirse"),
      el("p", {}, `Error: ${e.message || e}. Recarga la página; si sigue, mándale este mensaje a soporte.`)));
  });
})();
