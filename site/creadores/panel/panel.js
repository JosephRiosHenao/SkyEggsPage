// Panel del Programa de Creadores: aspirantes, creadores, moderadores y admin.
// Todo el texto que viene del servidor se pinta con textContent (nunca innerHTML).
(() => {
  const $ = (id) => document.getElementById(id);
  const fmt = new Intl.NumberFormat("es-CO");
  const n = (v) => fmt.format(v || 0);
  const when = (t) => (t ? new Date(t).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" }) : "—");
  const day = (t) => new Date(t).toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });

  const ERRORS = {
    login_required: "Tu sesión terminó. Entra de nuevo con Discord.",
    join_guild: "Tienes que estar en el servidor de Discord de Sky Eggs para usar el panel.",
    link_roblox: "Vincula tu cuenta de Roblox para seguir usando el panel.",
    creator_only: "Esta sección es para creadores con el rol de Content Creator en Discord.",
    forbidden: "No tienes permiso para esto.",
    slow_down: "Vas muy rápido. Tu texto sigue guardado: espera un momento y vuelve a enviar.",
    network: "Sin conexión con la página. Tu texto sigue guardado en este navegador: revisa tu internet y vuelve a enviar.",
    server_error: "La página tuvo un problema. Tu texto sigue guardado: inténtalo de nuevo en un momento.",
    invite_invalid: "Esa invitación ya no sirve: se usó, venció o la cancelaron. Pide una nueva.",
    already_claimed: "Otra persona ya está siguiendo este caso.",
    reason_short: "Escribe un motivo un poco más largo.",
    already_pending: "Ya tienes una solicitud en revisión.",
    already_approved: "Tu solicitud ya fue aprobada.",
    wait_after_reject: "Tu última solicitud fue rechazada. Puedes volver a aplicar 7 días después.",
    age_required: "Tienes que confirmar que tienes 13 años o más.",
    pick_account: "Busca tu cuenta de Roblox y elígela de la lista.",
    must_play: "Esa cuenta todavía no ha jugado Sky Eggs. Entra al juego, juega un rato y vuelve a intentarlo.",
    bad_email: "Ese correo no parece válido.",
    need_platform: "Agrega al menos una red con su enlace (https://…).",
    about_short: "Cuéntanos un poco más sobre ti (mínimo 20 letras).",
    unknown_player: "No encontramos esa cuenta de Roblox. Búscala otra vez.",
    already_linked: "Tu cuenta de Roblox ya está vinculada. Para cambiarla, habla con un moderador.",
    roblox_taken: "Esa cuenta de Roblox ya está vinculada a otro creador.",
    too_many: "Ya subiste muchas evidencias hoy. Sigue mañana.",
    bad_url: "El enlace tiene que empezar por https://",
    bad_date: "Revisa la fecha de publicación.",
    future_date: "La fecha de publicación no puede ser futura.",
    too_old: "Solo se aceptan videos de los últimos 45 días.",
    duplicate_url: "Ese enlace ya se subió antes.",
    image_required: "La captura tiene que ser PNG, JPG o WEBP.",
    bad_image: "Ese archivo no es una imagen válida.",
    too_large: "La captura pesa más de 10 MB. Recórtala o haz una captura de pantalla de la imagen.",
    image_unreadable: "No se pudo abrir esa imagen en este navegador. Sube una captura en PNG o JPG.",
    bad_month: "Elige un mes de la lista.",
    not_approved: "Primero un moderador tiene que aprobar esa evidencia.",
    link_required: "Primero vincula tu cuenta de Roblox (pestaña Mi Roblox) y espera a que la aprueben.",
    period_closed: "Se acabó el plazo para reclamar ese periodo.",
    already_claimed: "Ya reclamaste ese periodo.",
    no_pack: "Todavía no llegas a ninguna meta en ese periodo.",
    not_enough_views: "El bono empieza en 10.000 vistas.",
    already_requested: "Ya pediste el bono de ese video.",
    not_eligible: "Necesitas 100.000 vistas aprobadas en el mes (y un pedido por mes).",
    request_short: "Describe tu pedido con un poco más de detalle.",
    own_item: "No puedes revisar tus propias cosas.",
    bad_views: "Escribe las vistas con números.",
    already_reviewed: "Eso ya lo revisó otra persona. Actualiza la página.",
    admin_only: "Solo el admin puede hacer esto.",
    needs_other_reviewer: "La aprobación final tiene que hacerla una persona distinta a la que aprobó primero.",
    bad_action: "Esa acción no se puede hacer en este estado.",
    not_found: "No se encontró. Actualiza la página.",
    not_trackable: "Esta red no deja leer las vistas solas. Escribe las vistas fijas.",
    no_auto_views: "Todavía no se pudieron leer las vistas. Toca “Volver a leer” o escribe las vistas fijas.",
    views_off: "La lectura automática de vistas está apagada en el servidor.",
    already_staff: "Ya eres parte del staff.",
    missing_answer: "Responde todas las preguntas obligatorias (*).",
    answer_short: "Desarrolla un poco más tus respuestas largas (mínimo 10 letras).",
    not_staff: "Esta sección es para el staff.",
    link_deadline: "Ya pasó la fecha límite para vincular: envía una solicitud de Helper.",
    bad_task: "Elige una tarea válida.",
    bad_amount: "Escribe una cantidad entre 1 y 500.",
    need_proof: "Pon un enlace o sube una captura como prueba.",
    note_short: "Explica qué hiciste.",
    note_required: "Escribe una nota.",
    max_rank: "Ya estás en el rango más alto.",
    bad_rank: "Ese rango no existe.",
    same_rank: "Ya tiene ese rango.",
    members_intent: "No se pudo leer la lista de Discord: activa «Server Members Intent» en el bot.",
    not_eligible: "Todavía no cumples los requisitos para pedir el ascenso. Te falta:",
    request_short: "Explica un poco más (mínimo 10 letras).",
    bad_scope: "Elige si la excusa es de una semana o de un mes.",
    excuse_late: "Ya pasó el plazo para excusar el mes pasado.",
    reason_short: "Cuenta el motivo con un poco más de detalle (mínimo 15 letras).",
    excuse_limit: "Ya usaste todas las excusas aprobadas de este año.",
    bad_dates: "Revisa los días de ausencia: pon las dos fechas y que «hasta» no vaya antes de «desde».",
    dates_outside: "Los días de ausencia tienen que estar dentro de la semana o el mes de la excusa.",
    bad_period: "Esa semana o ese mes no es válido.",
    approved_locked: "Una excusa aprobada no puede volver a revisión ni rechazarse.",
    bad_settings: "Hay un valor fuera de rango en:",
    no_bot: "Falta configurar el bot de Discord (DISCORD_BOT_TOKEN).",
    bad_tier: "Ese rango no existe.",
    same_tier: "Ya tiene ese rango.",
    must_reapply: "Saliste del programa: envía una solicitud nueva en la pestaña Aplicar.",
    no_changes: "No cambiaste nada.",
    unknown_user: "Esa cuenta de Discord no ha entrado nunca a la página.",
    nothing_to_move: "Esa cuenta no tiene nada en el programa que mover.",
    cannot_relink_admin: "Una cuenta de admin no se re-vincula desde aquí.",
    not_active: "Ese enlace ya no estaba activo.",
  };
  const LOGIN_ERRORS = {
    discord_off: "El login con Discord todavía no está configurado. Avísale al admin.",
    login_expired: "El inicio de sesión tardó demasiado. Inténtalo otra vez.",
    login_cancelled: "Cancelaste el inicio de sesión.",
    discord_error: "Discord no respondió. Inténtalo otra vez.",
    slow_down: "Demasiados intentos. Espera unos minutos.",
    relink_invalid: "Ese enlace ya no sirve: se usó, venció o el admin lo canceló. Pide uno nuevo.",
    relink_same_account: "Entraste con el mismo Discord de antes. Elige tu Discord NUEVO (en Discord toca «¿No eres tú?») y vuelve a abrir el enlace.",
    relink_account_in_use: "Ese Discord nuevo ya tiene su propio progreso en el programa, así que no se puede mezclar. Usa otro Discord o habla con el admin.",
    cannot_relink_admin: "Una cuenta de admin no se re-vincula con enlace.",
    bad_user: "No pudimos leer tu cuenta de Discord. Inténtalo otra vez.",
  };
  // Si Discord se queda en su propia pantalla de error (p. ej. «Debes verificar tu cuenta»: sesión de Discord sin
  // verificar en ese navegador) nunca vuelve al callback. Marcamos el intento y, si la persona regresa sin sesión,
  // le abrimos la ayuda en vez de pedirle que borre caché y cookies.
  const LOGIN_TRY = "se-login-try";
  const markLoginTry = () => { try { sessionStorage.setItem(LOGIN_TRY, String(Date.now())); } catch {} };
  const takeLoginTry = () => {
    try {
      const at = Number(sessionStorage.getItem(LOGIN_TRY)) || 0;
      sessionStorage.removeItem(LOGIN_TRY);
      return at > 0 && Date.now() - at < 10 * 60_000;
    } catch { return false; }
  };
  const showLoginHelp = () => {
    document.getElementById("login-help").open = true;
    flash("¿Discord no te dejó entrar? Abajo tienes cómo arreglarlo sin borrar nada.", "bad");
  };
  // Volver con «atrás» desde Discord puede restaurar la página de la caché sin pasar por init().
  addEventListener("pageshow", (e) => {
    if (e.persisted && !document.getElementById("view-login").hidden && takeLoginTry()) showLoginHelp();
  });

  const el = (tag, attrs = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return node;
  };
  const link = (href, text) => el("a", { href, target: "_blank", rel: "noopener noreferrer nofollow" }, text);
  const pill = (status, text) => el("span", { class: `pill pill--${status}` }, text);
  const ago = (t) => {
    if (!t) return "nunca";
    const m = Math.round((Date.now() - t) / 60_000);
    return m < 60 ? `hace ${Math.max(1, m)} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`;
  };
  // Estado de la lectura automática de vistas de una evidencia.
  function trackLine(e) {
    const track = e.track, autoViews = e.autoViews ?? e.auto_views, checked = e.autoCheckedAt ?? e.auto_checked_at;
    const err = e.autoError ?? e.auto_error, until = e.trackUntil ?? e.track_until;
    if (track === "auto") {
      if (autoViews != null) return `🔄 Vistas automáticas: ${n(autoViews)} (leídas ${ago(checked)}). Se actualizan solas hasta el ${new Date(until).toLocaleDateString("es-CO", { day: "numeric", month: "long" })}.`;
      return err ? `🔄 Aún no se pudieron leer las vistas (${err}). Se vuelve a intentar.` : "🔄 Leyendo las vistas…";
    }
    return err ? `📌 Vistas fijas: no se pudieron leer solas (${err}).` : "📌 Vistas fijas: las escribe un moderador.";
  }

  async function api(path, body, raw) {
    const init = body === undefined ? {} : raw
      ? { method: "POST", headers: { "content-type": raw.type }, body: raw }
      : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
    let res;
    try { res = await fetch(path, { credentials: "same-origin", ...init }); }
    catch { throw Object.assign(new Error("network"), { status: 0 }); }
    const data = await res.json().catch(() => ({}));
    // Sin código en la respuesta (la cortó un proxy o el navegador): se deduce del estado HTTP.
    const noCode = res.status === 413 ? "too_large" : res.status === 408 ? "network" : res.status >= 500 ? "server_error" : "error";
    if (!res.ok) throw Object.assign(new Error(data.error || noCode), { path, status: res.status, field: data.field || null, retryAfter: Number(data.retryAfter || res.headers.get("retry-after")) || 0 });
    return data;
  }
  // Captura de evidencia: se redimensiona (lado mayor ≤ 2000 px) y se manda como JPEG liviano.
  // Así entran fotos grandes del celular, HEIC/AVIF/GIF que el navegador sepa abrir y archivos sin tipo.
  // Si el navegador no puede leerla, se manda el original solo si ya es PNG/JPG/WEBP pequeño.
  const UPLOAD_OK = ["image/png", "image/jpeg", "image/webp"];
  const UPLOAD_MAX = 10 * 1024 * 1024;
  async function decodeImage(file) {
    if (typeof createImageBitmap === "function") {
      try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* probar con <img> */ }
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return img;
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  async function prepImage(file) {
    let pic = null;
    try { pic = await decodeImage(file); } catch { pic = null; }
    const w = pic?.width || pic?.naturalWidth || 0, h = pic?.height || pic?.naturalHeight || 0;
    if (pic && w && h) {
      const k = Math.min(1, 2000 / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * k));
      canvas.height = Math.max(1, Math.round(h * k));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; // las PNG transparentes no quedan negras en JPEG
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(pic, 0, 0, canvas.width, canvas.height);
      if (typeof pic.close === "function") pic.close();
      for (const q of [0.85, 0.7, 0.55]) {
        const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", q));
        if (blob && blob.size && blob.size <= UPLOAD_MAX) return blob;
      }
    }
    if (UPLOAD_OK.includes(file.type) && file.size <= UPLOAD_MAX) return file;
    throw Object.assign(new Error(UPLOAD_OK.includes(file.type) ? "too_large" : "image_unreadable"), { status: 0 });
  }
  async function uploadImage(file) {
    const blob = await prepImage(file);
    return (await api("/api/creators/upload", {}, blob)).file;
  }
  function flash(text, kind = "ok") {
    const box = el("div", { class: `notice notice--${kind}` }, text);
    $("flash").replaceChildren(box);
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (kind === "ok") setTimeout(() => box.remove(), 6000);
  }
  const errText = (e) => {
    if (e.message === "slow_down" && e.retryAfter) return `Vas muy rápido. Tu texto sigue guardado: espera ${e.retryAfter > 90 ? `${Math.ceil(e.retryAfter / 60)} min` : `${e.retryAfter} s`} y vuelve a enviar.`;
    // Si no hay texto para el error, se muestra un código corto para poder reportarlo (captura al staff).
    const code = [e.status || "", e.path ? e.path.replace(/^\/api\//, "") : "", e.message].filter(Boolean).join(" · ");
    const base = ERRORS[e.message] || `Algo salió mal. Tu texto sigue guardado: inténtalo de nuevo. (Código: ${code.slice(0, 80)})`;
    if (!e.field) return base;
    const q = staffProgram?.questions?.find((x) => x.key === e.field);
    return `${base} (${q ? q.label : e.field})`;
  };
  // Botón que llama a la API, se desactiva mientras tanto y avisa del resultado.
  // Nunca se borra lo escrito si algo falla: el borrador se guarda solo y se limpia cuando el envío sale bien.
  async function act(btn, fn, okText, after) {
    if (btn.disabled) return; // doble clic: no se envía dos veces
    btn.disabled = true;
    let wait = 0;
    try {
      const out = await fn();
      clearDraftOf(btn);
      if (okText) flash(typeof okText === "function" ? okText(out) : okText, "ok");
      if (after) await after(out);
    } catch (e) {
      saveDraftOf(btn);
      if (e.status === 401 || e.message === "join_guild" || e.message === "link_roblox") {
        flash("Tu sesión terminó. Tu texto quedó guardado: entra de nuevo y lo verás donde lo dejaste.", "bad");
        return start();
      }
      flash(errText(e), "bad");
      if (e.message === "slow_down") wait = Math.min(120, e.retryAfter || 10);
    } finally {
      if (!wait) btn.disabled = false;
      else {
        // Cuenta atrás en el botón: vuelve a activarse solo.
        const label = btn.textContent;
        const tickDown = () => {
          if (wait <= 0 || !btn.isConnected) { btn.textContent = label; btn.disabled = false; return; }
          btn.textContent = `Espera ${wait} s…`; wait--; setTimeout(tickDown, 1000);
        };
        tickDown();
      }
    }
  }

  // ---------- Borradores (localStorage) ----------
  // Todo formulario del panel guarda lo que escribes mientras escribes: si recargas, se cierra la pestaña,
  // se cae el internet o la sesión vence, al volver está todo. Se borra cuando el envío sale bien.
  const DRAFT_PREFIX = "se-draft:";
  const DRAFT_DAYS = 30;
  const draftStore = {
    get(k) { try { const v = JSON.parse(localStorage.getItem(DRAFT_PREFIX + k) || "null"); return v && Date.now() - (v._t || 0) < DRAFT_DAYS * 86_400_000 ? v : null; } catch { return null; } },
    set(k, v) { try { localStorage.setItem(DRAFT_PREFIX + k, JSON.stringify({ ...v, _t: Date.now() })); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem(DRAFT_PREFIX + k); } catch { /* sin almacenamiento */ } },
  };
  // Limpia borradores viejos al abrir el panel.
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(DRAFT_PREFIX)) draftStore.get(k.slice(DRAFT_PREFIX.length)) || localStorage.removeItem(k); } catch { /* sin almacenamiento */ }
  const draftFields = (root) => [...root.querySelectorAll("input[name], textarea[name], select[name], [data-draft-field]")]
    .filter((f) => !["file", "password", "hidden", "submit", "button"].includes(f.type) && !f.readOnly);
  const fieldKey = (f) => f.name || f.dataset.draftField;
  function readDraft(root) {
    const out = {};
    for (const f of draftFields(root)) {
      const k = fieldKey(f);
      if (f.type === "radio") { if (f.checked) out[k] = f.value; else if (!(k in out)) out[k] = null; }
      else if (f.type === "checkbox") out[k] = f.checked;
      else out[k] = f.value;
    }
    return out;
  }
  const hasText = (d) => Object.entries(d).some(([k, v]) => !k.startsWith("_") && ((typeof v === "string" && v.trim()) || v === true));
  // root: <form> o cualquier contenedor. key: única por página/caso. extra: { get(), set(v) } para estado propio (cuenta elegida…).
  function keepDraft(root, key, extra = null) {
    if (!root || root._draftKey) return;
    root._draftKey = key;
    root._draftExtra = extra;
    root.dataset.draftScope = "1";
    const status = el("p", { class: "draft-status small muted", "aria-live": "polite" });
    const saved = draftStore.get(key);
    if (saved) {
      for (const f of draftFields(root)) {
        const k = fieldKey(f);
        if (!(k in saved) || saved[k] == null) continue;
        if (f.type === "radio") f.checked = f.value === saved[k];
        else if (f.type === "checkbox") f.checked = saved[k] === true;
        else if (f.tagName === "SELECT") { f.value = saved[k]; f.dispatchEvent(new Event("change")); }
        else if (!f.value) f.value = saved[k];
      }
      if (extra && saved._extra !== undefined) { try { extra.set(saved._extra); } catch { /* estado viejo */ } }
      if (hasText(saved)) status.replaceChildren("💾 Recuperamos lo que habías escrito. ", el("button", { type: "button", class: "linkish", onclick: () => { draftStore.del(key); for (const f of draftFields(root)) { if (f.type === "radio" || f.type === "checkbox") f.checked = false; else if (f.tagName !== "SELECT") f.value = ""; } status.textContent = "Borrador borrado."; } }, "Empezar de cero"));
    }
    let timer = null;
    const save = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const d = readDraft(root);
        if (extra) { try { d._extra = extra.get(); } catch { /* nada */ } }
        if (!hasText(d) && d._extra == null) { draftStore.del(key); return; }
        if (draftStore.set(key, d)) status.textContent = `💾 Borrador guardado en este navegador (${new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}).`;
      }, 350);
    };
    root._draftSave = save;
    root.addEventListener("input", save);
    root.addEventListener("change", save);
    const actions = root.querySelector(".form-actions");
    if (actions) actions.after(status); else root.append(status);
  }
  const scopeOf = (node) => node?.closest?.("[data-draft-scope]") || null;
  function clearDraftOf(btn) { const r = scopeOf(btn); if (r?._draftKey) { draftStore.del(r._draftKey); const st = r.querySelector(".draft-status"); if (st) st.textContent = ""; } }
  function saveDraftOf(btn) { scopeOf(btn)?._draftSave?.(); }
  // Tras pintar una página: todo <form> sin borrador propio guarda el suyo (clave = página + posición).
  function autoDrafts(root, key) {
    if (key.startsWith("admin-")) return; // ajustes: siempre los valores del servidor
    for (const f of root.querySelectorAll("[data-draft-key]")) keepDraft(f, f.dataset.draftKey);
    [...root.querySelectorAll("form:not([data-no-draft])")].forEach((f, i) => keepDraft(f, `${key}#${i}`));
  }

  // ---------- Estado ----------
  let me = null;          // { user, application, staffApplication }
  let program = null;     // niveles y packs de creadores
  let staffProgram = null;// rangos, tareas y formulario del staff
  let creator = null;     // estado del creador
  let queue = null;       // cola de moderación (con conteos del staff)
  let current = null;

  const roles = () => me?.user?.roles || {};
  const isCreator = () => roles().creator || roles().admin;
  const isMod = () => roles().moderator || roles().admin;
  const isModJr = () => roles().modjr || isMod();
  const isHelper = () => roles().helper || isModJr();
  const isAdmin = () => !!roles().admin;
  const staffRank = () => roles().staffRank || null;

  // Barra lateral: grupos según el rol. [clave, título, icono, conteo]
  function navGroups() {
    const q = queue || {};
    const st = q.staff || {};
    const len = (a) => (Array.isArray(a) ? a.length : 0);
    const canApplyCreator = (!isCreator() && !isMod()) || me?.application?.status === "removed";
    const canApplyStaff = !staffRank() && !isAdmin();
    return [
      { title: "General", items: [["inicio", "Inicio", "🏠"], ["guia", "Guía", "📘"]] },
      { title: "Creador", show: isCreator(), items: [["metas", "Mis metas", "🎯"], ["evidencias", "Evidencias", "🎬"], ["roblox", "Mi Roblox", "🔗"], ["bonos", "Bonos", "💰"], ["comandos", "Comandos de creador", "⌨️"]] },
      { title: "Únete", show: canApplyCreator || canApplyStaff, items: [canApplyCreator && ["aplicar", "Ser creador", "🎥"], canApplyStaff && ["staff-aplicar", "Ser Helper (staff)", "🛟"]] },
      { title: "Mi staff", show: Boolean(staffRank()), items: [
        !roles().staffLinked && ["staff-vincular", "Vincular mi cuenta", "🔗"],
        roles().staffLinked && ["staff-tareas", "Mis tareas del mes", "✅"],
        roles().staffLinked && ["staff-excusas", "Excusas", "📝"],
        !isModJr() && ["staff-reportes", "Reportes de jugadores", "🚨", st.reports],
        ["staff-guia", "Comandos y funciones", "🛡️"]] },
      { title: "Moderación de creadores", show: isMod(), items: [
        ["mod-solicitudes", "Solicitudes", "📝", len(q.applications)], ["mod-vinculos", "Vinculaciones", "🔗", len(q.links)],
        ["mod-evidencias", "Evidencias", "🎬", len(q.evidences)], ["mod-bonos", "Bonos Robux", "💰", len(q.bonuses)],
        isAdmin() && ["mod-especiales", "Pedidos especiales", "👑", len(q.specials)],
        ["mod-creadores", "Creadores y métricas", "📊"], ["mod-avisos", "Avisos al buzón", "📬"], ["mod-antiguos", "Creadores antiguos", "⏳"]] },
      { title: "Staff", show: isModJr(), items: [
        ["staff-reportes", "Reportes de jugadores", "🚨", st.reports], ["staff-revision", "Tareas por revisar", "🧾", st.evidence],
        ["staff-excusas-revision", "Excusas por revisar", "📝", st.excuses], ["staff-excusas-todas", "Todas las excusas", "📅"],
        ["staff-equipo", "Equipo y métricas", "📈"],
        isAdmin() && ["admin-staff-puntos", "Sumar puntos (Admin)", "➕"],
        isMod() && ["staff-solicitudes", "Solicitudes de Helper", "🛟", (st.applications || 0) + (st.links || 0)],
        isMod() && ["staff-ascensos", "Ascensos", "⬆️", st.promotions], isMod() && ["staff-invitar", "Invitar al staff", "✉️"], isMod() && ["staff-antiguos", "Staff antiguo", "⏳"],
        ["historial", "Historial", "🗂️"],
        !staffRank() && ["staff-guia", "Guía del staff", "🛡️"]] },
      { title: "Administración", show: isModJr(), items: [isAdmin() && ["admin-staff-ajustes", "Ajustes del staff", "⚙️"], !isAdmin() && ["admin-staff-ajustes", "Reglas del staff", "⚙️"],
        isAdmin() && ["admin-web", "Métricas de la página", "📈"], isAdmin() && ["admin-suerte", "Prueba tu suerte", "🥚"], isAdmin() && ["admin-relink", "Re-vincular Discord", "🔁"], isAdmin() && ["admin-dance", "Dance Zone (live)", "🕺"], isMod() && ["admin-discord", "Bot de Discord", "🤖"], isMod() && ["mod-registro", "Registro", "🗂️"]] },
    ].filter((g) => g.show !== false).map((g) => ({ ...g, items: g.items.filter(Boolean) })).filter((g) => g.items.length);
  }
  const allowedKeys = () => navGroups().flatMap((g) => g.items.map((i) => i[0]));
  const titleOf = (key) => navGroups().flatMap((g) => g.items).find((i) => i[0] === key)?.[1] || "Panel";

  function renderNav() {
    $("nav").replaceChildren(...navGroups().map((g) => el("div", { class: "nav-group" },
      el("p", { class: "nav-group__title" }, g.title),
      ...g.items.map(([key, label, icon, count]) => el("a", {
        class: `nav-item${key === current ? " is-active" : ""}`, href: `#${key}`, "aria-current": key === current ? "page" : null,
        onclick: () => document.body.classList.remove("nav-open"),
      }, el("span", { class: "nav-item__icon", "aria-hidden": "true" }, icon), el("span", { class: "nav-item__label" }, label),
        count ? el("span", { class: "count" }, String(count)) : null)))));
  }
  const loadQueue = async () => { if (isHelper()) { queue = await api("/api/mod/queue"); renderNav(); } return queue; };

  let routeParams = new URLSearchParams();
  let pageTimer = null;
  async function show(key) {
    const allowed = allowedKeys();
    // #pagina?param=valor (p. ej. #staff-reportes?caso=12): la parte después de «?» va en routeParams.
    const [base, qs] = String(key || "").split("?");
    key = base;
    routeParams = new URLSearchParams(qs || "");
    clearInterval(pageTimer);
    // Enlaces viejos (#moderacion) → primera página de moderación.
    if (key === "moderacion") key = "mod-solicitudes";
    if (!allowed.includes(key)) key = "inicio";
    current = key;
    renderNav();
    $("page-title").textContent = titleOf(key);
    const section = $("view");
    section.replaceChildren(el("div", { class: "skeleton" }));
    try {
      if (RENDER[key]) await RENDER[key](section);
      autoDrafts(section, key);
    } catch (e) {
      if (e.status === 401 || e.message === "join_guild" || e.message === "link_roblox") return start();
      section.replaceChildren(el("div", { class: "notice notice--bad" }, errText(e)));
    }
    window.scrollTo({ top: 0 });
  }
  // Página de moderación: tarjeta con título y la vista dentro.
  // Con bare = true la vista arma sus propias tarjetas (p. ej. Creadores y métricas).
  const modPage = (fn, desc, bare) => async (s) => {
    await loadQueue();
    if (bare) return fn(s);
    const body = el("div");
    s.replaceChildren(el("div", { class: "box" }, desc ? el("p", { class: "small muted" }, desc) : null, body));
    await fn(body);
  };

  // ---------- Secciones ----------
  const RENDER = {
    async inicio(s) {
      const u = me.user;
      const dash = await homeDashboard(u);
      const box = el("div", { class: "box" }, el("h2", {}, isCreator() || !staffRank() ? "Tus primeros pasos" : "Tu cuenta"));
      if (!u.roles.inGuild) {
        box.append(el("div", { class: "notice" }, "No estás en el Discord de Sky Eggs. Únete y vuelve a entrar para que podamos ver tus roles."),
          el("p", {}, el("a", { class: "btn btn--discord", href: "https://discord.gg/sTgtR7KdGQ", target: "_blank", rel: "noopener" }, "Unirme al Discord")));
      }
      const steps = el("ul", { class: "list" });
      const add = (done, title, text, tab) => steps.append(el("li", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `${done ? "✅" : "⬜"} ${title}`), tab ? el("button", { class: "btn btn--mini btn--yolk", type: "button", onclick: () => { location.hash = tab; } }, "Ir") : null),
        el("p", { class: "item__meta" }, text)));
      if (isCreator()) {
        if (!creator) creator = await api("/api/creators/me");
        const linked = creator.link.status === "approved";
        if (creator.link.status === "removed") {
          box.append(el("div", { class: "notice notice--bad" }, "Saliste del programa de creadores (2 semanas seguidas sin videos o lo decidió un moderador). Perdiste el rango del juego y el rol de Discord. Vuelve a aplicar en la pestaña Aplicar."));
        }
        add(true, "Eres Content Creator", "Tienes el rol en Discord. ¡Bienvenido al programa!");
        add(linked, "Vincula tu cuenta de Roblox", linked ? `Vinculada: @${creator.link.roblox.name}` : creator.link.status === "pending" ? "En revisión: pon el código en tu perfil de Roblox." : "Necesaria para recibir premios en el juego.", linked ? null : "roblox");
        add(creator.evidences.length > 0, "Sube tu primer video o directo", "Un moderador anota las vistas.", "evidencias");
        add(creator.claims.length > 0, "Reclama tu primer premio", "Una vez por semana y una por mes.", "metas");
      } else {
        const a = me.application;
        const st = a ? { pending: "En revisión", contacted: "Un moderador te contactó: revisa tus mensajes de Discord", approved: "Aprobada: espera tu rol en Discord y vuelve a entrar", rejected: "Rechazada" }[a.status] : null;
        add(Boolean(a), "Envía tu solicitud", a ? `Estado: ${st}` : "Cuéntanos dónde publicas y deja tus redes.", a ? null : "aplicar");
        add(a?.status === "approved", "Recibe el rol de Content Creator", "Te lo da un moderador por Discord. Después sal y vuelve a entrar aquí.");
      }
      box.append(steps);
      const extra = [];
      if (isCreator() && creator?.link?.status === "approved") {
        const toggle = el("input", { type: "checkbox", checked: creator.publicProfile });
        toggle.addEventListener("change", () => act(toggle, () => api("/api/creators/public-profile", { on: toggle.checked }),
          (o) => (o.publicProfile ? "Tu perfil se muestra en la página de inicio." : "Tu perfil ya no se muestra en la página."), async () => { creator = null; }));
        extra.push(el("div", { class: "box" }, el("h2", {}, "Tu perfil en la página"),
          el("p", { class: "muted" }, "En la portada de skyeggs.pro hay un carrusel con los creadores del programa: tu nombre de Roblox, tu foto, tu nivel y las redes que pusiste al aplicar."),
          el("label", { class: "check" }, toggle, "Mostrar mi perfil en el carrusel")));
        if (creator.notices?.length) extra.push(el("div", { class: "box" }, el("h2", {}, "Avisos que te enviamos al buzón"),
          el("ul", { class: "list" }, ...creator.notices.map((x) => el("li", { class: "item" },
            el("div", { class: "item__head" }, el("span", { class: "item__title" }, noticeText(x.kind, x.param)), el("span", { class: "small muted" }, when(x.createdAt))))))));
      }
      const showSteps = isCreator() || (!staffRank() && !isMod());
      s.replaceChildren(...dash, ...(showSteps ? [box] : []), ...extra);
    },

    async aplicar(s) {
      const a = me.application;
      const box = el("div", { class: "box", id: "aplicar" }, el("h2", {}, "Aplica al programa"));
      if (a && a.status !== "rejected" && a.status !== "removed") {
        const map = { pending: ["pending", "En revisión", "Un moderador la revisará pronto y te escribirá por Discord."], contacted: ["contacted", "Contactado", "Un moderador te escribió por Discord. Revisa tus mensajes."], approved: ["approved", "Aprobada", "Espera a que te den el rol de Content Creator en Discord y vuelve a entrar en esta página."] };
        const [cls, label, text] = map[a.status];
        box.append(el("p", {}, "Estado de tu solicitud: ", pill(cls, label)), el("p", { class: "muted" }, text));
        if (a.review_note) box.append(el("p", {}, el("strong", {}, "Nota del moderador: "), a.review_note));
        return s.replaceChildren(box);
      }
      if (a?.status === "removed") box.append(el("div", { class: "notice notice--bad" }, `Saliste del programa${a.review_note ? `: ${a.review_note}` : "."} Puedes volver a aplicar cuando quieras.`));
      if (a?.status === "rejected") box.append(el("div", { class: "notice notice--bad" }, `Tu última solicitud fue rechazada${a.review_note ? `: ${a.review_note}` : "."} Puedes volver a aplicar 7 días después.`));
      const platformRow = (i) => el("div", { class: "row" },
        el("label", {}, "Red", el("select", { name: `ptype${i}` }, ...["YouTube", "TikTok", "Twitch", "Kick", "Instagram", "Facebook", "Otra"].map((p) => el("option", {}, p)))),
        el("label", {}, "Enlace a tu perfil o canal", el("input", { name: `purl${i}`, type: "url", placeholder: "https://…", maxlength: "400", required: i === 0 })),
        el("label", {}, "Seguidores", el("input", { name: `pfol${i}`, type: "number", min: "0", placeholder: "0" })));
      // La cuenta de Roblox es la vinculada al panel (obligatoria).
      const linked = me.user.roblox;
      let account = linked ? { userId: linked.userId, name: linked.name, displayName: linked.displayName || linked.name } : null;
      const accountBox = el("div");
      const paintAccount = () => accountBox.replaceChildren(account
        ? el("div", { class: "form" }, el("label", {}, "Tu cuenta de Roblox"), accountChip(account, linked ? null : () => { account = null; paintAccount(); }), el("p", { class: "hint" }, "Es la cuenta vinculada a tu panel. Un moderador confirmará que es tuya."))
        : accountPicker((p) => { account = p; paintAccount(); }));
      paintAccount();
      const form = el("form", { class: "form" },
        accountBox,
        el("p", { class: "hint" }, "Tu Discord ya lo tenemos: es la cuenta con la que entraste. Tienes que haber jugado Sky Eggs al menos una vez."),
        platformRow(0), platformRow(1), platformRow(2),
        el("label", {}, "Correo (opcional)", el("input", { name: "email", type: "email", maxlength: "120" })),
        el("label", {}, "Un video tuyo de ejemplo (opcional)", el("input", { name: "sampleUrl", type: "url", placeholder: "https://…" })),
        el("label", {}, "Cuéntanos sobre ti y qué contenido harías de Sky Eggs", el("textarea", { name: "about", required: true, maxlength: "1000" })),
        el("label", { class: "check" }, el("input", { name: "age13", type: "checkbox", required: true }), "Tengo 13 años o más"),
        el("div", { class: "form-actions" }, el("button", { class: "btn btn--yolk", type: "submit" }, "Enviar solicitud")));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const f = new FormData(form);
        const platforms = [0, 1, 2].map((i) => ({ type: f.get(`ptype${i}`), url: f.get(`purl${i}`), followers: Number(f.get(`pfol${i}`)) || 0 })).filter((p) => p.url);
        if (!account) return flash(ERRORS.pick_account, "bad");
        act(e.submitter, () => api("/api/creators/apply", { robloxUserId: account.userId, email: f.get("email"), sampleUrl: f.get("sampleUrl"), about: f.get("about"), age13: f.get("age13") === "on", platforms }),
          "¡Solicitud enviada! Un moderador te escribirá por Discord.", async () => { me = await api("/api/me"); show("aplicar"); });
      });
      box.append(el("p", { class: "muted" }, "Un moderador revisa tu solicitud y te escribe por Discord para explicarte todo."), form);
      s.replaceChildren(box);
    },

    async metas(s) {
      creator = await api("/api/creators/me");
      const weekly = program.packs.filter((p) => p.period === "week");
      const monthly = program.packs.filter((p) => p.period === "month");
      const box = (title, period, packs, info, which) => {
        const max = packs[packs.length - 1].minViews;
        const pct = Math.min(100, (info.views / max) * 100);
        const track = el("div", { class: "track", role: "img", "aria-label": `${n(info.views)} de ${n(max)} vistas` },
          el("div", { class: "track__fill", "data-w": pct }),
          ...packs.map((p) => el("div", { class: `track__mark${info.views >= p.minViews ? " is-reached" : ""}`, "data-l": (p.minViews / max) * 100 }, el("span", {}, n(p.minViews)))));
        const next = packs.find((p) => info.views < p.minViews);
        const minVideos = packs[0].minVideos;
        const pack = info.best ? program.packs.find((p) => p.key === info.best) : null;
        const claim = el("div", { class: "claimbox" });
        if (info.claim) claim.append(el("span", {}, `✅ Reclamado: ${describe(program.packs.find((p) => p.key === info.claim.pack))}`));
        else if (!info.open) claim.append(el("span", { class: "muted" }, "Plazo cerrado."));
        else {
          const missingVideos = Math.max(0, minVideos - info.videos);
          const why = info.views >= packs[0].minViews && missingVideos
            ? `Ya tienes las vistas: te ${missingVideos === 1 ? "falta 1 video aprobado" : `faltan ${missingVideos} videos aprobados`}.`
            : `Aún sin meta. Necesitas ${minVideos} ${minVideos > 1 ? "videos aprobados" : "video aprobado"} y ${n(packs[0].minViews)} vistas.`;
          claim.append(el("span", {}, pack ? `Puedes reclamar: ${describe(pack)}` : why));
          const b = el("button", { class: "btn btn--yolk btn--sm", type: "button", disabled: !pack }, "Reclamar");
          b.addEventListener("click", () => {
            if (!confirm(`¿Reclamar ahora ${describe(pack)}? Solo se puede una vez por ${period === "week" ? "semana" : "mes"}.`)) return;
            act(b, () => api("/api/creators/claim", { period, which }), (o) => `¡Reclamado! Llega al buzón del juego de @${o.roblox}.`, () => show("metas"));
          });
          claim.append(b);
        }
        return el("div", { class: "goal" },
          el("div", { class: "goal__head" }, el("h3", {}, title), el("span", { class: "goal__views" }, `${n(info.views)} vistas`)),
          el("p", { class: "small muted" }, `${info.videos} ${info.videos === 1 ? "video aprobado" : "videos aprobados"}${info.pending ? ` · ${info.pending} en revisión` : ""} · ${info.current ? "termina" : "terminó"} el ${day(info.endsAt - 1)} · reclamar hasta el ${day(info.claimUntil - 1)}`),
          track,
          next && !info.claim ? el("p", { class: "small" }, `Siguiente meta: ${n(next.minViews)} vistas (te faltan ${n(next.minViews - info.views)}).`) : null,
          claim);
      };
      const wk = el("div", { class: "box" }, el("h2", {}, "Metas de la semana"),
        el("p", { class: "muted" }, "Cuentan las vistas de los videos aprobados publicados esa semana (lunes a domingo)."),
        box(`Esta semana (${creator.week.current.label})`, "week", weekly, creator.week.current, "current"));
      if (creator.week.previous.open && !creator.week.previous.claim && creator.week.previous.views > 0) wk.append(box(`Semana pasada (${creator.week.previous.label})`, "week", weekly, creator.week.previous, "previous"));
      const mo = el("div", { class: "box" }, el("h2", {}, "Meta del mes"),
        el("p", { class: "muted" }, "3 videos aprobados y 5.000 vistas en el mes."),
        box(`Este mes (${creator.month.current.label})`, "month", monthly, creator.month.current, "current"));
      if (creator.month.previous.open && !creator.month.previous.claim && creator.month.previous.views > 0) mo.append(box(`Mes pasado (${creator.month.previous.label})`, "month", monthly, creator.month.previous, "previous"));
      const warn = creator.link.status !== "approved" ? el("div", { class: "notice" }, "Para reclamar necesitas tu cuenta de Roblox vinculada y aprobada (pestaña Mi Roblox).") : null;
      const rankBox = creator.rank ? rankCard(creator.rank) : null;
      const hist = el("div", { class: "box" }, el("h2", {}, "Lo que ya reclamaste"),
        creator.claims.length ? el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, el("th", {}, "Periodo"), el("th", {}, "Pack"), el("th", {}, "Vistas"), el("th", {}, "Fecha"))),
          el("tbody", {}, ...creator.claims.map((c) => el("tr", {}, el("td", {}, c.type === "week" ? `Semana ${c.key}` : `Mes ${c.key}`), el("td", {}, c.pack), el("td", {}, n(c.views)), el("td", {}, when(c.createdAt))))))
          : el("p", { class: "empty" }, "Todavía nada. ¡Sube tu primer video!"));
      s.replaceChildren(...[warn, rankBox, wk, mo, hist].filter(Boolean));
      // anchos por propiedades CSSOM (la CSP no permite style en línea)
      for (const f of s.querySelectorAll(".track__fill")) f.style.width = `${f.dataset.w}%`;
      for (const m of s.querySelectorAll(".track__mark")) m.style.left = `calc(${m.dataset.l}% - 2px)`;
    },

    async evidencias(s) {
      creator = await api("/api/creators/me");
      const today = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
      const form = el("form", { class: "form" },
        el("div", { class: "row" },
          el("label", {}, "Tipo", el("select", { name: "kind" }, el("option", { value: "video" }, "Video"), el("option", { value: "live" }, "Directo"))),
          el("label", {}, "Red", el("select", { name: "platform" }, ...["YouTube", "TikTok", "Twitch", "Kick", "Instagram", "Facebook", "Otra"].map((p) => el("option", {}, p)))),
          el("label", {}, "Publicado el", el("input", { name: "publishedOn", type: "date", required: true, value: today, max: today }))),
        el("label", {}, "Enlace del video o directo", el("input", { name: "url", type: "url", required: true, placeholder: "https://…", maxlength: "400" })),
        el("label", {}, "Título (opcional)", el("input", { name: "title", maxlength: "120" })),
        el("label", {}, "Captura de las estadísticas (opcional)", el("input", { name: "file", type: "file", accept: "image/*" })),
        el("label", {}, "Nota para el moderador (opcional)", el("textarea", { name: "note", maxlength: "500" })),
        el("div", { class: "form-actions" }, el("button", { class: "btn btn--yolk", type: "submit" }, "Subir evidencia")));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const f = new FormData(form);
        act(e.submitter, async () => {
          let file = null;
          const img = f.get("file");
          if (img && img.size) file = await uploadImage(img);
          return api("/api/creators/evidence", { kind: f.get("kind"), platform: f.get("platform"), publishedOn: f.get("publishedOn"), url: f.get("url"), title: f.get("title"), note: f.get("note"), file });
        }, "Evidencia enviada. Un moderador la revisará.", () => show("evidencias"));
      });
      const list = el("div", { class: "list" });
      const label = { pending: "En revisión", approved: "Aprobada", rejected: "Rechazada" };
      for (const ev of creator.evidences) {
        const actions = el("div", { class: "item__actions" });
        if (ev.status === "approved") {
          if (ev.track === "auto") { /* se cuentan solas */ }
          else if (!ev.recount) actions.append(el("button", { class: "btn btn--mini btn--white", type: "button", onclick: (e) => act(e.currentTarget, () => api("/api/creators/recount", { id: ev.id }), "Recuento pedido.", () => show("evidencias")) }, "Pedir recuento"));
          else actions.append(el("span", { class: "small muted" }, "Recuento pedido"));
          if (ev.bonus) actions.append(pill(ev.bonus.status, `Bono ${n(ev.bonus.robux)} R$: ${BONUS_LABEL[ev.bonus.status]}`));
          else if (ev.robuxEligible) actions.append(el("button", { class: "btn btn--mini btn--green", type: "button", onclick: (e) => act(e.currentTarget, () => api("/api/creators/bonus", { evidenceId: ev.id }), (o) => `Bono de ${n(o.robux)} Robux pedido.`, () => show("evidencias")) }, `Pedir bono de ${n(ev.robuxEligible)} R$`));
        }
        list.append(el("article", { class: "item" },
          el("div", { class: "item__head" }, el("span", { class: "item__title" }, `${ev.kind === "live" ? "🔴" : "🎬"} ${ev.title || ev.platform}`), pill(ev.status, label[ev.status])),
          el("p", { class: "item__meta" }, `${ev.platform} · publicado ${ev.publishedOn}${ev.status === "approved" ? ` · ${n(ev.views)} vistas` : ""} · `, link(ev.url, "abrir")),
          ev.status !== "rejected" ? el("p", { class: "item__meta" }, trackLine(ev)) : null,
          ev.reviewNote ? el("p", { class: "item__meta" }, `Nota: ${ev.reviewNote}`) : null,
          actions.childNodes.length ? actions : null));
      }
      s.replaceChildren(
        el("div", { class: "box" }, el("h2", {}, "Subir video o directo"),
          el("p", { class: "muted" }, "Tiene que ser de Sky Eggs y de tu canal. Un moderador lo revisa y lo aprueba."),
          el("p", { class: "small muted" }, "YouTube, TikTok, Twitch y Kick: las vistas se leen y se actualizan solas mientras el video cuente para un reclamo. Instagram, Facebook y otras: un moderador escribe las vistas (puedes pedir recuento)."),
          form),
        el("div", { class: "box" }, el("h2", {}, "Mis evidencias"), creator.evidences.length ? list : el("p", { class: "empty" }, "Aún no has subido nada.")));
    },

    async roblox(s) {
      creator = await api("/api/creators/me");
      const l = creator.link;
      const box = el("div", { class: "box" }, el("h2", {}, "Mi cuenta de Roblox"));
      if (l.status === "approved") {
        box.append(el("p", {}, "✅ Vinculada con ", el("strong", {}, `@${l.roblox.name}`), ` (${l.roblox.displayName}).`),
          el("p", { class: "muted" }, "Tus premios llegan al buzón de esta cuenta. Para cambiarla, habla con un moderador."));
        return s.replaceChildren(box);
      }
      if (l.status === "pending") {
        box.append(el("div", { class: "notice" }, "En revisión: un moderador confirmará que esta es tu cuenta."),
          accountChip({ ...l.roblox, avatar: null }));
      }
      if (l.status === "removed") {
        box.append(el("div", { class: "notice notice--bad" }, "Saliste del programa: para volver tienes que enviar una solicitud nueva (pestaña Aplicar)."));
        return s.replaceChildren(box);
      }
      if (l.status === "rejected") box.append(el("div", { class: "notice notice--bad" }, `La vinculación anterior fue rechazada${l.note ? `: ${l.note}` : "."} Puedes pedirla otra vez.`));
      box.append(
        el("p", { class: "muted mt" }, l.status === "pending" ? "¿Te equivocaste de cuenta? Elige la correcta:" : "Elige tu cuenta de Roblox. Tiene que haber jugado Sky Eggs al menos una vez."),
        accountPicker((p) => {
          if (!confirm(`¿Vincular @${p.name}? Un moderador confirmará que es tu cuenta.`)) return;
          act(document.activeElement, () => api("/api/creators/link", { userId: p.userId }), "Listo. Un moderador confirmará que es tu cuenta.", () => show("roblox"));
        }, "Busca tu cuenta (usuario o nombre visible)"));
      s.replaceChildren(box);
    },

    async bonos(s) {
      creator = await api("/api/creators/me");
      const r = program.robux;
      const bon = el("div", { class: "box" }, el("h2", {}, "Bono de Robux por video"),
        el("p", { class: "muted" }, `Desde ${n(r.minViews)} vistas: ${r.per10k} Robux por cada 10.000, hasta ${n(r.maxPerVideo)} por video. Se pide desde la evidencia aprobada; lo aprueba un moderador y luego el admin.`),
        creator.bonuses.length
          ? el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, el("th", {}, "Vistas"), el("th", {}, "Robux"), el("th", {}, "Estado"), el("th", {}, "Fecha"))),
            el("tbody", {}, ...creator.bonuses.map((b) => el("tr", {}, el("td", {}, n(b.views)), el("td", {}, `${n(b.robux)} R$`), el("td", {}, pill(b.status, BONUS_LABEL[b.status])), el("td", {}, when(b.createdAt))))))
          : el("p", { class: "empty" }, "Aún no has pedido bonos."));
      const sp = el("div", { class: "box" }, el("h2", {}, "Pedido especial (100.000 vistas al mes)"),
        el("p", { class: "muted" }, "Puedes pedirle algo al admin: un pase, un Admin Abuse, un título, alguna ventaja… Se conversa para que sea justo y dentro de las reglas."));
      if (creator.specialAvailable) {
        const form = el("form", { class: "form" },
          el("p", {}, `🎉 Llegaste a ${n(creator.specialAvailable.views)} vistas en ${creator.specialAvailable.month}.`),
          el("label", {}, "¿Qué te gustaría?", el("textarea", { name: "request", required: true, maxlength: "800" })),
          el("div", { class: "form-actions" }, el("button", { class: "btn btn--yolk", type: "submit" }, "Enviar pedido al admin")));
        form.addEventListener("submit", (e) => { e.preventDefault(); act(e.submitter, () => api("/api/creators/special", { request: new FormData(form).get("request") }), "Pedido enviado al admin.", () => show("bonos")); });
        sp.append(form);
      }
      if (creator.specials.length) sp.append(el("div", { class: "list" }, ...creator.specials.map((x) => el("div", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `${x.month} · ${n(x.views)} vistas`), pill(x.status, SPECIAL_LABEL[x.status])),
        el("p", { class: "item__meta" }, x.request), x.note ? el("p", { class: "item__meta" }, `Admin: ${x.note}`) : null))));
      else if (!creator.specialAvailable) sp.append(el("p", { class: "empty" }, "Cuando un mes llegues a 100.000 vistas aprobadas, aquí podrás hacer tu pedido."));
      s.replaceChildren(bon, sp);
    },

    async comandos(s) {
      const box = el("div", { class: "box" }, el("h2", {}, "Comandos por nivel"),
        el("p", { class: "muted" }, "Se escriben en el chat del juego. Cada nivel tiene también los de los anteriores."));
      for (const lv of program.levels) {
        box.append(el("div", { class: "cmd-level" },
          el("h3", {}, `${lv.emoji} ${lv.name}`), el("p", { class: "small muted" }, lv.requirement),
          el("dl", {}, ...lv.commands.flatMap((c) => [el("dt", {}, c.cmd), el("dd", {}, c.desc)]))));
      }
      s.replaceChildren(box);
    },

    guia(s) {
      const boxes = [...$("guide-tpl").content.querySelectorAll(":scope > .box")];
      s.replaceChildren(...welcomeBoxes(), ...boxes.filter((b) => !b.dataset.role || (b.dataset.role === "admin" ? isAdmin() : isMod())).map((b) => b.cloneNode(true)));
    },

    "mod-solicitudes": modPage((b) => modApplications(b), "Solicitudes para entrar al programa de creadores."),
    "mod-vinculos": modPage((b) => modLinks(b), "Cambios de cuenta de Roblox que pidieron los creadores."),
    "mod-evidencias": modPage((b) => modEvidences(b), "Videos y directos por revisar, y recuentos de vistas."),
    "mod-bonos": modPage((b) => modBonuses(b, isAdmin()), "Bonos de Robux por video (moderador y luego admin)."),
    "mod-especiales": modPage((b) => modSpecials(b), "Pedidos especiales de creadores con 100.000 vistas al mes."),
    "mod-creadores": modPage((b) => modCreators(b), null, true),
    "mod-avisos": modPage((b) => modNotices(b)),
    "mod-antiguos": modPage((b) => modLegacy(b)),
    "mod-registro": modPage((b) => modAudit(b), "Todo lo que hace el staff en esta página, con nombre y hora."),

    // ---------- Staff ----------
    "staff-aplicar": async (s) => staffApply(s),
    "staff-vincular": async (s) => staffLink(s),
    "staff-tareas": async (s) => staffTasks(s),
    "staff-excusas": async (s) => staffExcuses(s),
    "staff-excusas-todas": modPage((b) => staffExcusesAll(b), "Todas las excusas con el rango exacto de fechas que cubren y los días de ausencia. Filtra por estado, tipo o mes. El Admin puede corregir cualquiera."),
    "staff-excusas-revision": modPage((b) => staffExcuseReview(b), "Excusas de rangos inferiores. Si apruebas la de un mes que ya cerró sin cumplir, se le quita esa falta (y la salida, si estaba pendiente)."),
    "admin-staff-ajustes": async (s) => adminStaffSettings(s),
    "admin-staff-puntos": modPage((b) => staffPoints(b), "Suma puntos ya aprobados a cualquier miembro del staff, en cualquier tarea (también las automáticas) y en el mes que elijas (hasta 12 meses atrás). Si el mes ya cerró con falta y con esto se cumple, la falta se quita sola."),
    "staff-guia": async (s) => staffGuide(s),
    "staff-reportes": modPage((b) => staffCases(b), null, true),
    "historial": modPage((b) => historyPage(b), null, true),
    "staff-invitar": modPage((b) => staffInvites(b), "Crea un enlace privado para que alguien entre al staff con un rango, sin llenar el formulario. Solo tiene que entrar con Discord y tener su Roblox vinculado."),
    "staff-revision": modPage((b) => staffReview(b), "Evidencias de tareas del staff de rango inferior al tuyo."),
    "staff-equipo": modPage((b) => staffTeam(b)),
    "staff-solicitudes": modPage((b) => staffApplications(b), "Solicitudes para ser Helper y cuentas de staff antiguo por confirmar."),
    "staff-ascensos": modPage((b) => staffPromotions(b), "Ascenso a Moderator Jr: lo aprueba un Moderator o el Admin. A Moderator: solo el Admin."),
    "staff-antiguos": modPage((b) => staffLegacy(b)),
    "admin-suerte": async (s) => adminLuck(s),
    "admin-web": async (s) => webMetrics(s),
    "admin-relink": modPage((b) => adminRelink(b), "Si alguien perdió el acceso a su Discord, genera un enlace privado: con él vincula su Discord nuevo y conserva todo lo que tenía."),
    "admin-discord": modPage((b) => adminDiscord(b), "Comprueba paso a paso que el bot pueda poner y quitar roles."),
    // Dance Zone: el control vive en su propia página (/dance/control/), con la misma sesión.
    "admin-dance": modPage((b) => b.append(
      el("p", {}, "Show en vivo de TikTok: los usuarios del live escriben su usuario de Roblox, bailan en el place Dance Zone y compiten por regalos."),
      el("a", { class: "btn btn--yolk", href: "/dance/control/" }, "🕺 Abrir el control del live")), "Solo el dueño."),
  };

  // ---------- Reportes de jugadores (casos con seguimiento) ----------
  // Lista por prioridad → caso (#staff-reportes?caso=N) → ficha de jugador (#staff-reportes?jugador=nombre).
  const LEVEL = { critical: ["🔴", "Crítica", "rejected"], high: ["🟠", "Alta", "pending"], medium: ["🟡", "Media", "contacted"], low: ["🟢", "Baja", "approved"] };
  const CASE_ST = { open: ["pending", "Abierto"], valid: ["approved", "Válido"], invalid: ["rejected", "Falso"], inconclusive: ["", "Sin pruebas"] };
  const CRED = { high: ["approved", "Alta"], medium: ["pending", "Media"], low: ["rejected", "Baja"] };
  const DOW = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const dur = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  const presenceText = (p) => p.online ? `🟢 Conectado ahora (desde ${when(p.since)})` : p.lastSeen ? `⚫ Desconectado · visto ${ago(p.lastSeen)}` : "⚫ Nunca lo vimos en el juego";
  const credPill = (c) => pill(CRED[c.level][0], `${CRED[c.level][1]} ${c.score} %${c.warnings ? ` · ⚠️ ${c.warnings}` : ""}`);
  const robloxLink = (id, name) => link(`https://www.roblox.com/users/${id}/profile`, `@${name}`);
  const copyBtn = (text, label) => btn(label, "btn--white", async (b) => { try { await navigator.clipboard.writeText(text); b.textContent = "¡Copiado!"; } catch { b.textContent = text; } });

  async function staffCases(root) {
    if (routeParams.get("caso")) return caseView(root, Number(routeParams.get("caso")));
    if (routeParams.get("jugador")) return playerView(root, routeParams.get("jugador"));
    const status = el("select", { "aria-label": "Estado" }, ...[["open", "Abiertos"], ["closed", "Cerrados"], ["valid", "Válidos"], ["invalid", "Falsos"], ["inconclusive", "Sin pruebas"], ["all", "Todos"]].map(([v, l]) => el("option", { value: v, selected: v === (routeParams.get("estado") || "open") }, l)));
    const q = el("input", { type: "search", placeholder: "Buscar por jugador, reportante o #caso…", "aria-label": "Buscar" });
    const who = el("input", { type: "search", placeholder: "Ficha de un jugador (usuario o ID)", "aria-label": "Ficha de jugador" });
    const tiles = el("div", { class: "tiles tiles--4" });
    const list = el("div", { class: "list" });
    const paint = async (quiet) => {
      if (!quiet) list.replaceChildren(el("div", { class: "skeleton" }));
      const d = await api(`/api/mod/cases?status=${status.value}&q=${encodeURIComponent(q.value.trim())}`);
      const st = d.stats;
      tiles.replaceChildren(tile(String(st.open), "casos abiertos"), tile(String(st.online), "reportados conectados ahora", st.online ? "warn" : null),
        tile(String(st.unanswered), "sin respuesta del staff", st.unanswered ? "warn" : null), tile(`${st.valid} / ${st.invalid}`, "válidos / falsos (total)", "good"));
      list.replaceChildren(...(d.cases.length ? d.cases.map(caseCard) : [empty(status.value === "open" ? "No hay casos abiertos. ¡Todo tranquilo!" : "No hay casos en esta lista.")]));
      if (d.total > d.cases.length) list.append(el("p", { class: "small muted" }, `Mostrando ${d.cases.length} de ${d.total}. Usa la búsqueda para afinar.`));
      loadQueue().catch(() => {});
    };
    let t = null;
    q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => paint(), 300); });
    status.addEventListener("change", () => paint());
    who.addEventListener("keydown", (e) => { if (e.key === "Enter" && who.value.trim()) location.hash = `staff-reportes?jugador=${encodeURIComponent(who.value.trim())}`; });
    root.replaceChildren(
      el("div", { class: "box" },
        el("div", { class: "box-head" }, el("div", {}, el("h2", {}, "🚨 Reportes de jugadores"),
          el("p", { class: "muted small" }, "Los jugadores reportan con el botón 🚩 del juego (o ;Report). Los reportes contra la misma persona se juntan en un caso. Helper: sigue el caso, únete a su servidor y da tu opinión. Moderator Jr y Moderator: dan el veredicto final.")),
          el("div", { class: "form-actions box-head__tools" }, q, status)),
        tiles),
      el("div", { class: "box" }, list),
      el("div", { class: "box" }, el("h3", {}, "🔎 Ficha de un jugador"), el("p", { class: "small muted" }, "Casos en su contra, reportes que hizo, credibilidad, advertencias y a qué horas se conecta."),
        el("div", { class: "form-actions" }, who, btn("Ver ficha", "btn--yolk", () => { if (who.value.trim()) location.hash = `staff-reportes?jugador=${encodeURIComponent(who.value.trim())}`; }))));
    await paint();
    // En vivo: se refresca solo cada 40 s mientras sigas en la lista.
    pageTimer = setInterval(() => { if (current === "staff-reportes" && !routeParams.get("caso") && document.visibilityState === "visible" && document.activeElement !== q) paint(true).catch(() => {}); }, 40_000);
  }

  function caseCard(c) {
    const [le, ll, lp] = LEVEL[c.priority.level];
    const open = c.status === "open";
    return el("article", { class: `item case case--${open ? c.priority.level : "closed"}${open && c.presence.online && c.unanswered ? " item--urgent" : ""}` },
      el("div", { class: "item__head" },
        el("a", { class: "item__title", href: `#staff-reportes?caso=${c.id}` }, `${c.emoji} @${c.target.name}`),
        el("span", { class: "chips" }, open ? pill(lp, `${le} ${ll}`) : null, pill(CASE_ST[c.status][0], CASE_ST[c.status][1]), el("span", { class: "small muted" }, `#${c.id}`))),
      el("p", { class: "item__meta" }, `${c.categoryLabel} · ${c.reports} reporte(s) de ${c.reporters} persona(s)${c.credibilityAvg != null ? ` · credibilidad ${c.credibilityAvg} %` : ""}${c.prior.cases ? ` · ${c.prior.cases} caso(s) antes (${c.prior.valid} válidos)` : ""}`),
      el("p", { class: "item__meta" }, open ? presenceText(c.presence) : `⚖️ ${c.verdict?.by || "—"} · ${when(c.verdict?.at)}`, " · ",
        c.claimed ? `👀 Lo sigue ${c.claimed.name}` : open ? "Nadie lo sigue" : "", c.stances.confirm || c.stances.dismiss ? ` · Helpers: ✅ ${c.stances.confirm} ❎ ${c.stances.dismiss}` : ""),
      c.lastReason ? el("p", { class: "case__reason" }, `“${c.lastReason}”`) : null,
      el("div", { class: "item__actions" }, el("a", { class: "btn btn--mini btn--yolk", href: `#staff-reportes?caso=${c.id}` }, "Abrir caso"),
        open && c.presence.online && c.presence.jobId ? el("span", { class: "small" }, "🎮 Puedes unirte a su servidor desde el caso") : null,
        el("span", { class: "small muted" }, `Actualizado ${ago(c.updatedAt)}`)));
  }

  // Mapa de horas: filas = días (lunes a domingo), columnas = horas de Colombia; más oscuro = más minutos.
  function heatmap(sch) {
    const max = Math.max(1, ...sch.grid.flat());
    const grid = el("div", { class: "heat", role: "img", "aria-label": `Horas de conexión de los últimos ${sch.days} días` },
      el("span", {}), ...Array.from({ length: 24 }, (_, h) => el("span", { class: "heat__h" }, h % 3 === 0 ? String(h) : "")),
      ...sch.grid.flatMap((r, d) => [el("span", { class: "heat__d" }, DOW[d]), ...r.map((m, h) => {
        const cell = el("span", { class: "heat__c", title: `${DOW[d]} ${h}:00 – ${m} min` });
        cell.style.setProperty("--a", String(m ? 0.15 + 0.85 * (m / max) : 0));
        return cell;
      })]));
    return grid;
  }

  async function caseView(root, id) {
    const d = await api(`/api/mod/case?id=${id}`);
    const c = d.case;
    const open = c.status === "open";
    const [le, ll, lp] = LEVEL[c.priority.level];
    const refresh = () => show(`staff-reportes?caso=${id}`);
    const doAct = (b, body, ok) => act(b, () => api("/api/mod/case", { id, ...body }), ok, refresh);
    const join = d.target.joinUrl ? el("a", { class: "btn btn--mini btn--green", href: d.target.joinUrl, target: "_blank", rel: "noopener",
      onclick: () => { api("/api/mod/case", { id, action: "follow" }).catch(() => {}); } }, "🎮 Unirme a su servidor") : null;
    const head = el("div", { class: "box" },
      el("div", { class: "box-head" },
        el("div", {}, el("p", { class: "small" }, el("a", { href: "#staff-reportes" }, "← Todos los casos")),
          el("h2", {}, `${c.emoji} Caso #${c.id} · @${c.target.name}`),
          el("div", { class: "chips" }, pill(CASE_ST[c.status][0], CASE_ST[c.status][1]), open ? pill(lp, `${le} Prioridad ${ll} (${c.priority.score})`) : null, pill("", c.categoryLabel),
            c.claimed ? pill("contacted", `👀 ${c.claimed.name}`) : null)),
        el("div", { class: "form-actions" }, join,
          el("a", { class: "btn btn--mini btn--white", href: `https://www.roblox.com/users/${c.target.id}/profile`, target: "_blank", rel: "noopener" }, "👤 Perfil"),
          copyBtn(`;follow ${c.target.name}`, "📋 Copiar ;follow"),
          el("a", { class: "btn btn--mini btn--white", href: `#staff-reportes?jugador=${c.target.id}` }, "🔎 Ficha"))),
      el("div", { class: "tiles tiles--4" },
        tile(`${c.reports}`, `reportes de ${c.reporters} persona(s)`),
        tile(c.credibilityAvg != null ? `${c.credibilityAvg} %` : "—", "credibilidad media de quienes reportan", c.credibilityAvg != null && c.credibilityAvg < 50 ? "warn" : null),
        tile(c.presence.online ? "🟢" : "⚫", presenceText(c.presence), c.presence.online && open ? "warn" : null),
        tile(`✅ ${c.stances.confirm} · ❎ ${c.stances.dismiss}`, "opinión de Helpers (válido · falso)")),
      d.target.warnings.filter((w) => !w.revokedAt).length ? el("p", { class: "notice" }, `⚠️ @${c.target.name} también tiene ${d.target.warnings.filter((w) => !w.revokedAt).length} advertencia(s) por reportes falsos.`) : null,
      !open && c.verdict ? el("div", { class: `notice ${c.status === "valid" ? "notice--ok" : ""}` },
        el("strong", {}, `⚖️ Veredicto: ${CASE_ST[c.status][1]}`), ` · ${c.verdict.by} · ${when(c.verdict.at)}`,
        c.status === "valid" && c.verdict.sanction ? ` · Sanción: ${c.verdict.sanction.startsWith("other:") ? c.verdict.sanction.slice(6) : c.verdict.sanctionLabel}` : "",
        el("p", {}, c.verdict.note)) : null);

    // Reportes (quién, credibilidad, motivo)
    const VERD = { valid: ["approved", "Válido"], invalid: ["rejected", "Falso"], inconclusive: ["", "Sin pruebas"] };
    const reportsBox = el("div", { class: "box" }, el("h3", {}, `🚩 Reportes (${d.reports.length})`),
      el("div", { class: "list" }, ...d.reports.map((r) => el("article", { class: "item report" },
        el("div", { class: "item__head" },
          el("span", { class: "item__title" }, robloxLink(r.reporter.id, r.reporter.name), " ", el("a", { class: "small", href: `#staff-reportes?jugador=${r.reporter.id}` }, "ficha")),
          el("span", { class: "chips" }, credPill(r.credibility), r.verdict ? pill(VERD[r.verdict][0], VERD[r.verdict][1]) : null, r.rewarded ? pill("approved", "🥚 5 huevos") : null)),
        el("p", { class: "case__reason" }, el("strong", {}, `${r.categoryLabel}: `), r.reason),
        el("p", { class: "item__meta small" }, [when(r.createdAt), r.sameServer ? "estaba en el mismo servidor" : r.online ? "el reportado estaba conectado" : "desde otro servidor",
          r.lang ? `idioma ${r.lang.toUpperCase()}` : null, r.source === "button" ? "botón 🚩" : ";Report", `${r.credibility.valid} válidos · ${r.credibility.invalid} falsos · ${r.credibility.total} en total`].filter(Boolean).join(" · "))))));

    // Conexión
    const sch = d.schedule;
    const sessions = sch.sessions.slice(0, 12);
    const connBox = el("div", { class: "box" }, el("h3", {}, "🕒 Horario de conexión"),
      el("p", { class: "small muted" }, `${presenceText(c.presence)} · ${sch.totalHours} h jugadas en los últimos ${sch.days} días (hora de Colombia). Úsalo para saber cuándo entrar a verificar.`),
      heatmap(sch),
      sessions.length ? el("ul", { class: "sessions" }, ...sessions.map((x, i) => el("li", {},
        el("span", {}, el("strong", {}, when(x.start)), " → ", i === 0 && c.presence.online ? "🟢 sigue conectado" : new Date(x.end).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })),
        el("span", { class: "small muted" }, `${dur(x.end - x.start + 60000)} · servidor …${String(x.jobId).slice(-6)}`)))) : empty("Todavía no tenemos sesiones de este jugador."));

    // Trazabilidad
    const EV = { report: "🚩 reportó", report_extra: "➕ añadió detalles", comment: "💬 comentó", claim: "👀 empezó a seguir el caso", release: "↩️ dejó el caso", follow: "🎮 se unió a su servidor",
      verdict: "⚖️ dio el veredicto", reopen: "🔓 reabrió el caso", online: "🟢 aviso en Discord", reward: "🥚 premio", warning: "⚠️ advertencia", warning_revoked: "↩️ advertencia anulada", discord: "💬 Discord" };
    const timeline = el("ol", { class: "timeline" }, ...d.events.slice().reverse().map((e) => el("li", { class: `timeline__i timeline__i--${e.kind}` },
      el("div", { class: "small" }, el("strong", {}, e.actor || "Sistema"), ` ${e.stance === "confirm" ? "✅ cree que es válido" : e.stance === "dismiss" ? "❎ cree que es falso" : EV[e.kind] || e.kind}`, el("span", { class: "muted" }, ` · ${when(e.ts)}`)),
      e.text ? el("p", {}, e.text) : null,
      e.kind === "follow" && e.data ? el("p", { class: "small muted" }, e.data.online ? `Estaba conectado (servidor …${String(e.data.jobId || "").slice(-6)})` : "No estaba conectado") : null)));

    // Acciones del staff: comentario + opinión, seguimiento
    const stanceRow = el("fieldset", { class: "yesno" }, el("legend", {}, "Tu opinión"),
      ...[["", "Solo comentar"], ["confirm", "✅ Creo que es válido"], ["dismiss", "❎ Creo que es falso"]].map(([v, l]) =>
        el("label", { class: "check" }, el("input", { type: "radio", name: "stance", value: v, checked: v === "" }), l)));
    const comment = el("textarea", { name: "text", rows: "3", maxlength: "1000", placeholder: "Qué viste: ¿lo seguiste? ¿vuela, atraviesa paredes, estafa…? ¿Tienes video? Pega el enlace aquí." });
    const commentForm = el("form", { class: "form", "data-draft-key": `case-${id}-comment` }, open ? stanceRow : null, comment,
      el("div", { class: "form-actions" }, el("button", { class: "btn btn--yolk", type: "submit" }, "Publicar"),
        open && (!c.claimed || c.claimed.id === me.user.id || isModJr()) ? btn(c.claimed?.id === me.user.id ? "Dejar de seguir" : c.claimed ? "Tomar el caso" : "👀 Lo sigo yo", "btn--white", (b) => doAct(b, { action: c.claimed?.id === me.user.id ? "release" : "claim" }, c.claimed?.id === me.user.id ? "Dejaste el caso." : "Ahora sigues el caso: te avisamos en Discord cuando se conecte.")) : null));
    commentForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(commentForm);
      doAct(e.submitter, { action: "comment", text: f.get("text"), stance: f.get("stance") || null }, "Publicado en el caso (y en Discord).");
    });
    const actBox = el("div", { class: "box" }, el("h3", {}, "💬 Seguimiento"),
      el("p", { class: "small muted" }, open ? "Todo lo que pongas aquí queda en la trazabilidad del caso y actualiza su mensaje en Discord." : "El caso está cerrado: puedes dejar notas."), commentForm);

    // Veredicto (Moderator Jr, Moderator, Admin)
    let verdictBox = null;
    if (open && isModJr()) {
      const result = el("fieldset", { class: "yesno" }, el("legend", {}, "Veredicto final"),
        ...[["valid", "✅ Válido (era verdad)"], ["invalid", "❌ Falso"], ["inconclusive", "❔ Sin pruebas suficientes"]].map(([v, l]) =>
          el("label", { class: "check" }, el("input", { type: "radio", name: "result", value: v, required: true }), l)));
      const sanction = el("select", { name: "sanction" }, ...d.sanctions.map((x) => el("option", { value: x.key }, x.label)));
      const sanctionText = el("input", { name: "sanctionText", maxlength: "120", placeholder: "¿Cuál?" });
      const sanctionRow = el("div", { class: "row" }, el("label", {}, "Sanción aplicada", sanction), el("label", {}, "Otra sanción", sanctionText));
      const falses = el("fieldset", { class: "falses" }, el("legend", {}, "¿Qué reportes fueron falsos o sin motivo? (advertencia al reportante)"),
        ...d.reports.map((r) => el("label", { class: "check" }, el("input", { type: "checkbox", name: `false_${r.id}`, value: String(r.id) }), `@${r.reporter.name}: ${r.reason.slice(0, 80)}`)));
      const note = el("textarea", { name: "note", rows: "3", required: true, maxlength: "1000", placeholder: "Qué verificaste y por qué decides esto (lo verá el staff en Discord)." });
      const preview = el("p", { class: "small" });
      const vform = el("form", { class: "form", "data-draft-key": `case-${id}-verdict` }, result, sanctionRow, falses, el("label", {}, "Nota del veredicto", note), preview,
        el("div", { class: "form-actions" }, el("button", { class: "btn btn--green", type: "submit" }, "Cerrar caso con este veredicto")));
      const sync = () => {
        const r = new FormData(vform).get("result");
        sanctionRow.hidden = r !== "valid";
        sanctionText.hidden = sanction.value !== "other";
        falses.hidden = r !== "invalid";
        preview.textContent = r === "valid" ? `🥚 ${c.reporters} persona(s) recibirán 5 huevos aleatorios en su buzón.` : r === "invalid" ? "Los reportes que marques reciben una advertencia y su credibilidad baja." : r === "inconclusive" ? "Nadie recibe premio ni advertencia." : "";
      };
      vform.addEventListener("change", sync); sync();
      vform.addEventListener("submit", (e) => {
        e.preventDefault();
        const f = new FormData(vform);
        const falseReports = d.reports.filter((r) => f.get(`false_${r.id}`)).map((r) => r.id);
        doAct(e.submitter, { action: "verdict", result: f.get("result"), sanction: f.get("sanction"), sanctionText: f.get("sanctionText"), note: f.get("note"), falseReports },
          (o) => `Caso cerrado.${o.rewards ? ` 🥚 Premio enviado a ${o.rewards} persona(s).` : ""}${o.warnings ? ` ⚠️ ${o.warnings} advertencia(s).` : ""}`);
      });
      verdictBox = el("div", { class: "box box--verdict" }, el("h3", {}, "⚖️ Veredicto (Moderator Jr / Moderator)"),
        el("p", { class: "small muted" }, "Lee las opiniones de los Helpers en la trazabilidad. Si es válido, aplica la sanción en el juego y márcala aquí."), vform);
    } else if (open) {
      verdictBox = el("div", { class: "notice" }, "El veredicto final lo dan Moderator Jr o Moderator. Tu opinión y tus notas les ayudan a decidir.");
    } else if (isModJr()) {
      const why = el("input", { class: "wide", maxlength: "500", placeholder: "Por qué lo reabres (obligatorio)" });
      verdictBox = el("div", { class: "box" }, el("h3", {}, "🔓 Reabrir"), el("p", { class: "small muted" }, "Los premios enviados no se quitan; las advertencias de este caso se anulan."),
        el("div", { class: "form-actions" }, why, btn("Reabrir caso", "btn--white", (b) => doAct(b, { action: "reopen", text: why.value }, "Caso reabierto."))));
    }

    const others = d.others.length ? el("div", { class: "box" }, el("h3", {}, `📁 Otros casos de @${c.target.name}`), el("div", { class: "list" }, ...d.others.map(caseCard))) : null;
    root.replaceChildren(head, el("div", { class: "case-grid" },
      el("div", {}, reportsBox, actBox, verdictBox),
      el("div", {}, connBox, el("div", { class: "box" }, el("h3", {}, "🧭 Trazabilidad"), timeline))), ...(others ? [others] : []));
    // Mientras esté abierto, el estado de conexión se refresca solo (sin perder lo escrito: va en borrador).
    if (open) pageTimer = setInterval(async () => {
      if (current !== "staff-reportes" || Number(routeParams.get("caso")) !== id || document.visibilityState !== "visible") return;
      try { const x = await api(`/api/mod/case?id=${id}`); if (x.case.presence.online !== c.presence.online || x.events.length !== d.events.length || x.case.status !== c.status) { if (!root.contains(document.activeElement) || document.activeElement === document.body) refresh(); } } catch { /* sigue */ }
    }, 45_000);
  }

  async function playerView(root, q) {
    const d = await api(`/api/mod/player?q=${encodeURIComponent(q)}`);
    const p = d.player;
    const warnReason = el("input", { class: "wide", maxlength: "300", placeholder: "Motivo (p. ej. usa el botón de reportes para molestar)" });
    const warnBox = isModJr() ? el("div", { class: "form-actions" }, warnReason,
      btn("⚠️ Advertir", "btn--red", (b) => act(b, () => api("/api/mod/warning", { userId: p.id, reason: warnReason.value }), "Advertencia guardada: su credibilidad baja.", () => show(`staff-reportes?jugador=${p.id}`)))) : null;
    root.replaceChildren(
      el("div", { class: "box" },
        el("p", { class: "small" }, el("a", { href: "#staff-reportes" }, "← Todos los casos")),
        el("h2", {}, `🔎 @${p.name}`, p.displayName && p.displayName !== p.name ? el("span", { class: "muted" }, ` (${p.displayName})`) : null),
        el("div", { class: "form-actions" }, d.presence.joinUrl ? el("a", { class: "btn btn--mini btn--green", href: d.presence.joinUrl, target: "_blank", rel: "noopener" }, "🎮 Unirme a su servidor") : null,
          el("a", { class: "btn btn--mini btn--white", href: `https://www.roblox.com/users/${p.id}/profile`, target: "_blank", rel: "noopener" }, "👤 Perfil"), copyBtn(`;follow ${p.name}`, "📋 Copiar ;follow")),
        el("div", { class: "tiles tiles--4" }, tile(d.presence.online ? "🟢" : "⚫", presenceText(d.presence)), tile(String(d.cases.length), `caso(s) en su contra · ${d.cases.filter((x) => x.status === "valid").length} válidos`),
          tile(`${d.credibility.score} %`, `credibilidad al reportar (${d.credibility.total} reportes)`, d.credibility.level === "low" ? "warn" : null), tile(String(d.warnings.filter((w) => !w.revokedAt).length), "advertencias vigentes", d.warnings.some((w) => !w.revokedAt) ? "warn" : null))),
      el("div", { class: "case-grid" },
        el("div", {},
          el("div", { class: "box" }, el("h3", {}, "📁 Casos en su contra"), d.cases.length ? el("div", { class: "list" }, ...d.cases.map(caseCard)) : empty("Nadie lo ha reportado.")),
          el("div", { class: "box" }, el("h3", {}, "🚩 Reportes que hizo"), d.reportsMade.length ? el("ul", { class: "list-plain small" }, ...d.reportsMade.map((r) => el("li", {},
            el("a", { href: `#staff-reportes?caso=${r.caseId}` }, `#${r.caseId}`), ` @${r.targetName} · ${when(r.createdAt)} · `, r.verdict ? pill(r.verdict === "valid" ? "approved" : r.verdict === "invalid" ? "rejected" : "", { valid: "Válido", invalid: "Falso", inconclusive: "Sin pruebas" }[r.verdict]) : "en revisión", el("br"), el("span", { class: "muted" }, r.reason)))) : empty("No ha reportado a nadie.")),
          el("div", { class: "box" }, el("h3", {}, "⚠️ Advertencias"), d.warnings.length ? el("ul", { class: "list-plain small" }, ...d.warnings.map((w) => el("li", {},
            w.revokedAt ? el("s", {}, w.reason) : el("strong", {}, w.reason), ` · ${w.byName} · ${when(w.createdAt)}`, w.revokedAt ? ` · anulada por ${w.revokedBy}` : "",
            !w.revokedAt && isModJr() ? btn("Anular", "btn--white", (b) => act(b, () => api("/api/mod/warning", { revoke: w.id }), "Advertencia anulada.", () => show(`staff-reportes?jugador=${p.id}`))) : null))) : empty("Sin advertencias."), warnBox)),
        el("div", {}, el("div", { class: "box" }, el("h3", {}, "🕒 Horario de conexión"), el("p", { class: "small muted" }, `${d.schedule.totalHours} h en los últimos ${d.schedule.days} días (hora de Colombia).`), heatmap(d.schedule)))));
  }

  // ---------- Historial ----------
  const H_STATUS = { pending: "En revisión", contacted: "Contactado", approved: "Aprobado", rejected: "Rechazado", removed: "Fuera", open: "Abierto", resolved: "Resuelto", dismissed: "Descartado",
    active: "Activa", used: "Usada", revoked: "Cancelada", expired: "Vencida", pending_mod: "Por moderador", pending_admin: "Por admin", paid: "Pagado", cancelled: "Cancelado" };
  const statusPill = (st) => pill(["approved", "paid", "used", "resolved"].includes(st) ? "approved" : ["rejected", "removed", "revoked", "expired", "dismissed", "cancelled"].includes(st) ? "rejected" : ["contacted", "pending_admin"].includes(st) ? "contacted" : "pending", H_STATUS[st] || st);
  async function historyPage(root) {
    const { types } = await api("/api/mod/history");
    const type = el("select", { "aria-label": "Qué ver" }, ...types.map((t) => el("option", { value: t.key, selected: t.key === routeParams.get("tipo") }, t.label)));
    const status = el("select", { "aria-label": "Estado" }, el("option", { value: "all" }, "Todos los estados"));
    const q = el("input", { type: "search", placeholder: "Buscar por nombre, texto o #id…", "aria-label": "Buscar" });
    const list = el("div");
    const pager = el("div", { class: "form-actions" });
    let page = 1;
    const qLabel = (k) => staffProgram?.questions?.find((x) => x.key === k)?.label || k;
    const detail = (it) => {
      const rows = [];
      const add = (k, v) => { if (v != null && v !== "" && !(Array.isArray(v) && !v.length)) rows.push(el("div", { class: "kv" }, el("dt", {}, k), el("dd", {}, v))); };
      if (it.roblox?.name) add("Roblox", robloxLink(it.roblox.id, it.roblox.name));
      if (it.answers) for (const [k, v] of Object.entries(it.answers)) add(qLabel(k), String(v));
      add("Sobre mí", it.about); add("Correo", it.email);
      if (it.platforms?.length) add("Redes", el("span", {}, ...it.platforms.map((p) => el("span", {}, link(p.url, `${p.type} (${n(p.followers)})`), " "))));
      if (it.sampleUrl) add("Video de ejemplo", link(it.sampleUrl, it.sampleUrl));
      if (it.scope) add("Periodo", it.range ? rangeBox(it.range.from, it.range.to, it.scope === "week" ? "Semana" : "Mes") : it.period);
      if (it.awayFrom) add("Días de ausencia", rangeBox(it.awayFrom, it.awayTo));
      add("Motivo", it.reason);
      if (it.task) add("Tarea", `${it.task} · ${it.month} · pidió ${it.amount}${it.approved != null ? ` · aprobado ${it.approved}` : ""}`);
      add("Nota", it.note);
      if (it.url) add("Enlace", link(it.url, it.url));
      if (it.file) add("Captura", link(`/api/files/${it.file}`, "Ver captura"));
      if (it.from) add("Ascenso", `${RANK_NAME[it.from]} → ${RANK_NAME[it.to]} · pidió ${it.requestedBy}`);
      if (it.platform) add("Video", `${it.platform}${it.title ? ` · ${it.title}` : ""} · ${n(it.views ?? it.autoViews)} vistas`);
      if (it.robux) add("Bono", `${n(it.robux)} Robux por ${n(it.views)} vistas`);
      if (it.target) { add("Reportado", el("a", { href: `#staff-reportes?caso=${it.caseId}` }, `@${it.target.name} (caso #${it.caseId})`)); add("Reportó", robloxLink(it.reporter.id, it.reporter.name)); add("Resultado", it.verdict ? { valid: "Válido", invalid: "Falso", inconclusive: "Sin pruebas" }[it.verdict] + (it.rewarded ? " · 🥚 premio" : "") : null); }
      if (it.rank) add("Rango", RANK_NAME[it.rank]);
      add("Creada por", it.createdBy);
      if (it.review?.by) add("Revisó", `${it.review.by} · ${when(it.review.at)}`);
      add("Respuesta", it.review?.note);
      return el("dl", { class: "kvs" }, ...rows);
    };
    const title = (it) => it.owner?.name || it.target?.name && `@${it.reporter?.name} → @${it.target.name}` || it.roblox?.name || (it.rank && `${RANK_NAME[it.rank]}${it.note ? ` · ${it.note}` : ""}`) || `#${it.id}`;
    const paint = async () => {
      list.replaceChildren(el("div", { class: "skeleton" }));
      const d = await api(`/api/mod/history?type=${type.value}&status=${status.value}&q=${encodeURIComponent(q.value.trim())}&page=${page}`);
      const keep = status.value;
      status.replaceChildren(el("option", { value: "all" }, "Todos los estados"), ...d.statuses.map((x) => el("option", { value: x.s, selected: x.s === keep }, `${H_STATUS[x.s] || x.s} (${x.n})`)));
      list.replaceChildren(...(d.items.length ? [el("p", { class: "small muted" }, `${n(d.total)} en total`), ...d.items.map((it) => el("details", { class: "item hist" },
        el("summary", {}, el("span", { class: "item__title" }, `#${it.id} · ${title(it)}`), " ", statusPill(it.status), el("span", { class: "small muted" }, ` ${when(it.createdAt)}`)),
        detail(it)))] : [empty("No hay nada con esos filtros.")]));
      pager.replaceChildren(...[page > 1 ? btn("← Anteriores", "btn--white", () => { page--; paint(); }) : null, d.pages > 1 ? el("span", { class: "small muted" }, `Página ${d.page} de ${d.pages}`) : null, page < d.pages ? btn("Siguientes →", "btn--white", () => { page++; paint(); }) : null].filter(Boolean));
    };
    let t = null;
    type.addEventListener("change", () => { page = 1; status.value = "all"; paint(); });
    status.addEventListener("change", () => { page = 1; paint(); });
    q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { page = 1; paint(); }, 300); });
    root.replaceChildren(el("div", { class: "box" },
      el("div", { class: "box-head" }, el("div", {}, el("h2", {}, "🗂️ Historial"), el("p", { class: "muted small" }, "Todo lo que se ha enviado y cómo terminó, no solo lo pendiente. Toca una fila para ver todo el detalle.")),
        el("div", { class: "form-actions box-head__tools" }, type, status)),
      el("div", { class: "form-actions" }, q), list, pager));
    await paint();
  }

  // ---------- Invitaciones al staff ----------
  async function staffInvites(body) {
    const { invites, canModerator } = await api("/api/mod/invites");
    const rank = el("select", { "aria-label": "Rango" }, el("option", { value: "Helper" }, "Helper"), el("option", { value: "ModeratorJr" }, "Moderator Jr"), canModerator ? el("option", { value: "Moderator" }, "Moderator") : null);
    const hours = el("select", { "aria-label": "Vence en" }, ...[["24", "1 día"], ["72", "3 días"], ["168", "7 días"], ["336", "14 días"]].map(([v, t]) => el("option", { value: v, selected: v === "72" }, t)));
    const note = el("input", { class: "wide", maxlength: "120", placeholder: "Para quién es (queda en el registro)" });
    const result = el("div");
    const ST = { active: ["pending", "Activa"], used: ["approved", "Usada"], revoked: ["rejected", "Cancelada"], expired: ["rejected", "Vencida"] };
    const table = el("div");
    const draw = (rows) => table.replaceChildren(rows.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--cards" },
      el("thead", {}, el("tr", {}, ...["Rango", "Para", "Estado", "Quién la usó", "Creada", ""].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...rows.map((i) => el("tr", {},
        el("td", { "data-label": "Rango" }, el("span", { class: `pill pill--rank pill--${i.rank}` }, RANK_NAME[i.rank])),
        el("td", { class: "small", "data-label": "Para" }, i.note || "—"),
        el("td", { "data-label": "Estado" }, pill(ST[i.status][0], ST[i.status][1]), i.status === "active" ? el("span", { class: "sub" }, `vence ${when(i.expiresAt)}`) : null),
        el("td", { class: "small", "data-label": "Quién la usó" }, i.usedName || "—", i.usedAt ? el("span", { class: "sub" }, when(i.usedAt)) : null),
        el("td", { class: "small nowrap", "data-label": "Creada" }, when(i.createdAt), el("span", { class: "sub" }, i.createdBy)),
        el("td", {}, i.status === "active" ? btn("Cancelar", "btn--red", (b) => act(b, () => api("/api/mod/invites", { revoke: i.id }), "Invitación cancelada.", refresh)) : null)))))) : empty("Todavía no hay invitaciones."));
    async function refresh() { draw((await api("/api/mod/invites")).invites); }
    body.replaceChildren(
      el("ol", { class: "list-plain small" },
        el("li", {}, "Elige el rango y crea el enlace. Sirve una sola vez y vence solo."),
        el("li", {}, "Mándalo por mensaje privado. La persona lo abre, entra con Discord (tiene que estar en el servidor) y vincula su Roblox si aún no lo hizo."),
        el("li", {}, "Toca «Aceptar» y listo: rango en la página, rol en Discord y tag en el juego al conectarse. Si ya era staff de un rango menor, sube a este rango."),
        el("li", {}, "Moderator: solo el Admin puede invitar a ese rango.")),
      el("div", { class: "form-actions" }, rank, hours, note, btn("✉️ Crear enlace", "btn--yolk", (b) => act(b, async () => {
        const r = await api("/api/mod/invites", { rank: rank.value, hours: Number(hours.value), note: note.value.trim() || undefined });
        const input = el("input", { class: "wide", readonly: true, value: r.url, "aria-label": "Enlace de invitación" });
        input.addEventListener("focus", () => input.select());
        result.replaceChildren(el("div", { class: "notice notice--ok" }, el("p", {}, el("strong", {}, `Invitación de ${RANK_NAME[r.rank]} lista`), ` · vence ${when(r.expiresAt)} · un solo uso.`),
          el("div", { class: "form-actions" }, input, copyBtn(r.url, "Copiar")), el("p", { class: "small muted" }, "Solo se muestra ahora. Si la pierdes, cancélala y crea otra.")));
        return r;
      }, null, refresh))),
      result, el("h3", {}, "Invitaciones"), table);
    draw(invites);
  }

  // Aceptar una invitación (después del login).
  const pendingInvite = () => { try { return localStorage.getItem("se-invite"); } catch { return null; } };
  const dropInvite = () => { try { localStorage.removeItem("se-invite"); } catch { /* nada */ } };
  async function showInvite() {
    const token = pendingInvite();
    const section = $("view");
    $("page-title").textContent = "Invitación al staff";
    section.replaceChildren(el("div", { class: "skeleton" }));
    let d;
    try { d = await api(`/api/staff/invite?t=${encodeURIComponent(token)}`); }
    catch (e) { dropInvite(); flash(errText(e), "bad"); return show((location.hash || "#inicio").slice(1)); }
    const later = btn("Ahora no", "btn--white", () => { dropInvite(); show("inicio"); });
    section.replaceChildren(el("div", { class: "box invite-card" },
      el("p", { class: "invite-card__egg", "aria-hidden": "true" }, "🛡️"),
      el("h2", {}, `¡Te invitaron a ser ${d.rankName} de Sky Eggs!`),
      el("p", {}, `Invitación de ${d.createdBy} · vence ${when(d.expiresAt)}`),
      d.alreadyHigher ? el("div", { class: "notice" }, `Ya eres ${RANK_NAME[d.current]}: esta invitación no cambia nada.`) : el("p", { class: "muted" }, `Tu cuenta de Roblox @${me.user.roblox?.name} recibirá el rango en el juego la próxima vez que entres, y tu Discord el rol de ${d.rankName}.`),
      el("div", { class: "form-actions" }, d.alreadyHigher ? null : btn("✅ Aceptar", "btn--green", (b) => act(b, () => api("/api/staff/invite/accept", { token }), (o) => `¡Bienvenido al staff como ${RANK_NAME[o.rank]}!${o.discord === "pending_join" ? " Tu rol de Discord se pondrá cuando estés en el servidor." : ""}`,
        async () => { dropInvite(); me = await api("/api/me"); renderNav(); loadQueue().catch(() => {}); show("inicio"); maybeWelcome(); })), later)));
  }

  // Buscador de cuenta: solo jugadores que ya entraron a Sky Eggs (como el del huevo de la página).
  const GAME_URL = "https://www.roblox.com/es/games/77372347150746/Huevos-del-cielo";
  function accountPicker(onPick, label = "Busca tu cuenta de Roblox (usuario o nombre visible)") {
    const results = el("div", { class: "picks" });
    const input = el("input", { required: true, minlength: "3", maxlength: "32", placeholder: "Ej: PepitoGamer", autocomplete: "off" });
    const search = async () => {
      const q = input.value.trim().replace(/^@/, "");
      if (q.length < 3) return results.replaceChildren(el("p", { class: "small muted" }, "Escribe al menos 3 letras."));
      results.replaceChildren(el("p", { class: "small muted" }, "Buscando…"));
      try {
        const r = await api(`/api/players/search?played=1&q=${encodeURIComponent(q)}`);
        if (!r.players.length) {
          return results.replaceChildren(el("div", { class: "notice" },
            "No encontramos esa cuenta entre los jugadores de Sky Eggs. Tienes que jugar Sky Eggs al menos una vez antes de aplicar: entra, juega unos minutos y vuelve aquí. ",
            el("a", { href: GAME_URL, target: "_blank", rel: "noopener" }, "Jugar Sky Eggs")));
        }
        results.replaceChildren(el("p", { class: "small muted" }, r.players.length === 1 ? "¿Eres tú?" : "¿Cuál eres tú?"),
          ...r.players.map((p) => el("button", { class: "pickrow", type: "button", onclick: () => { results.replaceChildren(); onPick(p); } },
            el("img", { src: p.avatar || "/img/icon-192.png", alt: "" }),
            el("span", {}, el("strong", {}, p.displayName), ` @${p.name}`), el("span", { class: "pick__go" }, "¡Soy yo!"))));
      } catch (e) { results.replaceChildren(el("p", { class: "notice notice--bad" }, errText(e))); }
    };
    const go = el("button", { class: "btn btn--sm btn--white", type: "button", onclick: search }, "Buscar");
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); search(); } });
    return el("div", { class: "form" }, el("label", {}, label, el("div", { class: "form-actions" }, input, go)), results);
  }
  const accountChip = (p, onChange) => el("div", { class: "pickrow", role: "group" },
    el("img", { src: p.avatar || "/img/icon-192.png", alt: "" }),
    el("span", {}, el("strong", {}, p.displayName), ` @${p.name}`),
    onChange ? el("button", { class: "linkbtn", type: "button", onclick: onChange }, "Cambiar") : null);

  const BONUS_LABEL = { pending_mod: "Espera moderador", pending_admin: "Espera al admin", approved: "Aprobado (por pagar)", paid: "Pagado", rejected: "Rechazado" };
  const SPECIAL_LABEL = { pending: "En revisión", approved: "Aprobado", rejected: "Rechazado", done: "Hecho" };
  const tierText = (rarity) => ({ Epic: "épica", Legendary: "legendaria", Mythic: "mítica" }[rarity] || rarity);
  const LEVEL_NAME = { Active: "Creator Activo", Viral: "Creator Viral", Star: "Creator Estrella", Elite: "Creator Elite" };
  function describe(p) {
    if (!p) return "";
    const pets = p.bonus.map((b) => `${b.q} ${b.q > 1 ? "mascotas" : "mascota"} ${tierText(b.rarity)}${b.q > 1 ? "s" : ""}`).join(" y ");
    return `${p.vipDays} días de VIP (o ${p.boostHours} h de boost), ${pets}${p.level ? `, sube a ${LEVEL_NAME[p.level]}` : ""}`;
  }

  // ---------- Moderación: vistas ----------
  const userLine = (u) => (u ? `${u.globalName || u.username} · Discord @${u.username}` : "usuario desconocido");
  const day2 = (t) => new Date(t).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
  // Cuenta de Roblox elegida por el creador, con lo que sabemos de ella por el juego.
  const robloxLine = (id, name, display, player) => el("p", { class: "item__meta" }, "Roblox: ",
    link(`https://www.roblox.com/users/${id}/profile`, `@${name}${display && display !== name ? ` (${display})` : ""}`),
    ` · id ${id}`, player ? ` · juega desde ${day2(player.firstSeen)} · nivel ${player.level ?? "?"} · última vez ${day2(player.lastSeen)}` : "");
  // Lo mismo, pero como trozos para meterlos en una ficha.
  const robloxBits = (id, name, display, player) => [
    link(`https://www.roblox.com/users/${id}/profile`, `@${name}${display && display !== name ? ` (${display})` : ""}`),
    el("span", { class: "sub" }, player ? `juega desde ${day2(player.firstSeen)} · nivel ${player.level ?? "?"} · última vez ${day2(player.lastSeen)}` : `id ${id}`)];

  // ---------- Redes: fichas de colores, repetidas y videos sueltos ----------
  const PLAT_SHORT = { YouTube: "YT", TikTok: "TT", Twitch: "TW", Kick: "K", Instagram: "IG", Facebook: "FB", Otra: "🔗" };
  const PLATFORM_LIST = Object.keys(PLAT_SHORT);
  const compact = new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 1 });
  // Igual que canonicalUrl de la API: sin ?_r=…&_t=…, sin www. ni "/" final.
  function canonicalUrl(url) {
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^(www|m)\./, "").toLowerCase();
      const keep = host.includes("youtube.com") && u.pathname === "/watch" ? `?v=${u.searchParams.get("v") || ""}` : "";
      return `${host}${u.pathname.replace(/\/+$/, "").toLowerCase()}${keep}`;
    } catch { return String(url || "").trim().toLowerCase(); }
  }
  // Igual que looksLikeVideo de la API: un video o short suelto en vez del canal.
  function looksLikeVideo(url) {
    try {
      const u = new URL(url);
      const h = u.hostname.replace(/^(www|m)\./, "");
      if (h === "youtu.be") return true;
      if (h.endsWith("youtube.com")) return /^\/(shorts|watch|live|embed)\b/.test(u.pathname);
      if (h.endsWith("tiktok.com")) return /\/video\/|\/photo\//.test(u.pathname) || h.startsWith("vm.") || h.startsWith("vt.");
      if (h.endsWith("twitch.tv")) return /^\/videos\/|\/clip\//.test(u.pathname) || h.startsWith("clips.");
      if (h.endsWith("kick.com")) return /\/videos?\/|\/clips?\//.test(u.pathname);
      if (h.endsWith("instagram.com")) return /^\/(p|reel|reels|tv)\//.test(u.pathname);
      if (h.endsWith("facebook.com")) return /\/videos\/|\/reel\/|^\/watch/.test(u.pathname);
    } catch { /* enlace raro */ }
    return false;
  }
  const platType = (t) => (PLAT_SHORT[t] ? t : "Otra");
  const platChip = (p) => el("a", { class: `plat plat--${platType(p.type)}${looksLikeVideo(p.url) ? " is-video" : ""}`, href: p.url, target: "_blank", rel: "noopener noreferrer nofollow", title: p.url },
    el("span", { class: "plat__tag", "aria-hidden": "true" }, PLAT_SHORT[platType(p.type)]), p.type,
    p.followers ? el("span", { class: "plat__n" }, compact.format(p.followers)) : null);
  const platChips = (list) => (list.length ? el("div", { class: "plats" }, ...list.map(platChip)) : "—");
  const flag = (text, title) => el("span", { class: "flag", title }, text);
  // Cuántas redes repetidas y cuántos videos sueltos hay (para avisar al moderador).
  function platIssues(list) {
    const seen = new Set(); let dups = 0, videos = 0;
    for (const p of list) { const k = canonicalUrl(p.url); if (seen.has(k)) dups++; else seen.add(k); if (looksLikeVideo(p.url)) videos++; }
    return { dups, videos };
  }
  const issueFlags = (list, sample) => {
    const { dups, videos } = platIssues(list);
    return [dups ? flag(`🔁 ${dups} repetida${dups > 1 ? "s" : ""}`, "La misma red está pegada más de una vez") : null,
      videos ? flag(`🎞️ ${videos === 1 ? "Un video" : `${videos} videos`} en vez del canal`, "Pegó el enlace de un video o short, no el de su canal") : null];
  };
  // Lista de redes con su enlace completo y avisos por fila.
  function platList(list) {
    const seen = new Set();
    return el("ul", { class: "plat-list" }, ...list.map((p) => {
      const k = canonicalUrl(p.url); const dup = seen.has(k); seen.add(k);
      return el("li", {}, platChip(p), el("a", { class: "plat__url", href: p.url, target: "_blank", rel: "noopener noreferrer nofollow" }, p.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\?.*$/, "")),
        dup ? flag("🔁 Repetida") : null, looksLikeVideo(p.url) ? flag("🎞️ Es un video, no el canal") : null);
    }));
  }
  // Huevo con la inicial y un color fijo por persona.
  const EGG_COLORS = ["#4FB4FF", "#FF6FAE", "#3FC35A", "#FFB020", "#C77DFF", "#FF8A3D", "#2DD4BF"];
  function egg(name, small) {
    const txt = String(name || "?").replace(/^[@#]/, "");
    let h = 0; for (const ch of txt) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    const node = el("span", { class: `egg${small ? " egg--sm" : ""}`, "aria-hidden": "true" }, [...txt][0]?.toUpperCase() || "?");
    node.style.setProperty("--egg", EGG_COLORS[h % EGG_COLORS.length]);
    return node;
  }

  // Editor del moderador: corrige redes (repetidas, un short en vez del canal), video de ejemplo y correo.
  // app = { id, platforms, sample_url, email }. Queda en el Registro con el antes y el después.
  function appEditor(app, onDone) {
    const rowsBox = el("div", { class: "list" });
    const rowState = [];
    const check = () => {
      const seen = new Set();
      for (const r of rowState) {
        const url = r.url.value.trim();
        const k = canonicalUrl(url);
        const dup = url && seen.has(k); if (url) seen.add(k);
        const video = url && looksLikeVideo(url);
        r.row.classList.toggle("is-dup", Boolean(dup)); r.row.classList.toggle("is-video", Boolean(video));
        r.flags.replaceChildren(...[dup ? flag("🔁 Repetida: se quita al guardar") : null, video ? flag("🎞️ Parece un video o short: pon el enlace del canal (ej. youtube.com/@usuario)") : null].filter(Boolean));
      }
    };
    const addRow = (p = { type: "YouTube", url: "", followers: 0 }) => {
      const type = el("select", { "aria-label": "Red" }, ...PLATFORM_LIST.map((t) => el("option", { value: t, selected: t === platType(p.type) }, t)));
      const url = el("input", { type: "url", value: p.url || "", placeholder: "https://… (enlace del canal)", "aria-label": "Enlace del canal", maxlength: "400" });
      const followers = el("input", { type: "number", min: "0", value: p.followers ? String(p.followers) : "", placeholder: "Seguidores", "aria-label": "Seguidores" });
      const flags = el("div", { class: "prow__flags" });
      const r = { type, url, followers, flags };
      const del = el("button", { class: "icon-btn", type: "button", title: "Quitar esta red", "aria-label": "Quitar esta red", onclick: () => { rowState.splice(rowState.indexOf(r), 1); r.row.remove(); check(); } }, "🗑️");
      r.row = el("div", { class: "prow" }, type, url, followers, del, flags);
      url.addEventListener("input", check);
      rowState.push(r); rowsBox.append(r.row);
    };
    for (const p of app.platforms || []) addRow(p);
    if (!rowState.length) addRow();
    const dedupe = () => {
      const seen = new Map();
      for (const r of [...rowState]) {
        const k = canonicalUrl(r.url.value.trim());
        if (!r.url.value.trim()) continue;
        const first = seen.get(k);
        if (first) {
          first.followers.value = String(Math.max(Number(first.followers.value) || 0, Number(r.followers.value) || 0) || "");
          rowState.splice(rowState.indexOf(r), 1); r.row.remove();
        } else seen.set(k, r);
      }
      check();
    };
    const sample = el("input", { type: "url", value: app.sample_url || "", placeholder: "https://… (opcional)", maxlength: "400" });
    const email = el("input", { type: "email", value: app.email || "", placeholder: "correo@ejemplo.com (opcional)", maxlength: "120" });
    const note = noteInput("Qué corregiste (opcional, queda en el registro)");
    const box = el("div", { class: "editor" },
      el("h3", { class: "editor__title" }, "✏️ Corregir datos de la solicitud"),
      el("p", { class: "hint" }, "Quita redes repetidas o cambia un video suelto por el enlace de su canal. El creador no recibe aviso; el cambio queda en el Registro con tu nombre."),
      rowsBox,
      el("div", { class: "form-actions" },
        el("button", { class: "btn btn--mini btn--white", type: "button", onclick: () => { if (rowState.length >= 6) return flash("Máximo 6 redes.", "bad"); addRow(); } }, "➕ Agregar red"),
        el("button", { class: "btn btn--mini btn--white", type: "button", onclick: dedupe }, "🔁 Quitar repetidas")),
      el("div", { class: "row" },
        el("label", { class: "form" }, el("span", { class: "field__label" }, "Video de ejemplo"), sample),
        el("label", { class: "form" }, el("span", { class: "field__label" }, "Correo"), email)),
      el("div", { class: "form-actions" }, note,
        btn("Guardar cambios", "btn--green", (b) => {
          const platforms = rowState.map((r) => ({ type: r.type.value, url: r.url.value.trim(), followers: Number(r.followers.value) || 0 })).filter((p) => p.url);
          if (!platforms.length) return flash(ERRORS.need_platform, "bad");
          act(b, () => api("/api/mod/application/edit", { id: app.id, platforms, sampleUrl: sample.value.trim(), email: email.value.trim(), note: note.value }), "Datos corregidos. El cambio quedó en el Registro.", onDone);
        }),
        btn("Cancelar", "btn--white", () => box.remove())));
    check();
    return box;
  }

  const refreshMod = () => show(current);
  const noteInput = (ph = "Nota (se guarda en el registro)") => el("input", { class: "wide", placeholder: ph, maxlength: "500" });
  const btn = (text, cls, fn) => el("button", { class: `btn btn--mini ${cls}`, type: "button", onclick: (e) => fn(e.currentTarget) }, text);
  const empty = (t) => el("p", { class: "empty" }, t);

  function modApplications(body) {
    const items = queue.applications.map((a) => {
      const note = noteInput();
      const editSlot = el("div");
      const name = a.user ? a.user.globalName || a.user.username : "?";
      const field = (label, ...value) => el("div", { class: "field" }, el("span", { class: "field__label" }, label), el("div", { class: "field__value" }, ...value));
      return el("article", { class: "item app-card" },
        el("div", { class: "item__head" },
          el("div", { class: "app-card__who" }, egg(name),
            el("div", {}, el("span", { class: "item__title" }, name), el("p", { class: "item__meta" }, a.user ? `Discord @${a.user.username}` : "usuario desconocido"))),
          el("div", { class: "inline" }, a.user && !a.user.roles.inGuild ? flag("🚪 No está en el Discord", "Puedes aprobarla: el rol de Discord se le pone solo cuando se una al servidor") : null,
            ...issueFlags(a.platforms).filter(Boolean), pill(a.status, a.status === "contacted" ? "Contactado" : "Nueva"))),
        el("div", { class: "app-card__grid" },
          field("Roblox", ...(a.roblox_user_id ? robloxBits(a.roblox_user_id, a.roblox_name, null, a.player) : [a.roblox_name])),
          field("Enviada", when(a.created_at), a.email ? el("span", { class: "sub" }, a.email) : el("span", { class: "sub" }, "sin correo")),
          a.sample_url ? field("Video de ejemplo", el("a", { href: a.sample_url, target: "_blank", rel: "noopener noreferrer nofollow" }, a.sample_url.replace(/^https?:\/\/(www\.)?/, "").replace(/\?.*$/, ""))) : null),
        field("Redes", platList(a.platforms)),
        el("blockquote", { class: "quote" }, a.about),
        a.review_note ? el("p", { class: "item__meta" }, `Nota (${a.reviewed_by}): ${a.review_note}`) : null,
        a.edited_by ? el("p", { class: "edited" }, `✏️ Datos corregidos por ${a.edited_by} · ${when(a.edited_at)}`) : null,
        editSlot,
        el("div", { class: "item__actions" }, note,
          a.status === "pending" ? btn("Contactado", "btn--white", (b) => act(b, () => api("/api/mod/application", { id: a.id, action: "contacted", note: note.value }), "Marcada como contactada.", refreshMod)) : null,
          btn("Aprobar (y confirmar su Roblox)", "btn--green", (b) => act(b, () => api("/api/mod/application", { id: a.id, action: "approve", note: note.value }), (o) => `Aprobada${o.linked ? " y cuenta de Roblox vinculada" : ""}. ${o.discordRole === "ok" ? "El rol de Content Creator se puso solo en Discord." : o.discordRole === "pending_join" ? "Todavía no está en el servidor de Discord: el rol se le pondrá solo cuando se una (el panel le pide unirse)." : o.discordRole === "error" ? "No se pudo poner el rol en Discord: dáselo a mano." : "Dale el rol de Content Creator en Discord."} El rango Creator y el correo de bienvenida llegan solos al juego.`, refreshMod)),
          btn("Rechazar", "btn--red", (b) => { if (!note.value.trim()) return flash("Escribe el motivo en la nota.", "bad"); act(b, () => api("/api/mod/application", { id: a.id, action: "reject", note: note.value }), (o) => `Rechazada.${o.discordRole === "removed" ? " Se le quitó el rol de Content Creator en Discord." : o.discordRole === "error" ? " No se pudo quitar el rol en Discord: hazlo a mano si lo tenía." : ""} Si tenía rango en el juego, se le quita al entrar.`, refreshMod); }),
          btn("✏️ Corregir datos", "btn--white", () => { if (!editSlot.firstChild?.isConnected) editSlot.replaceChildren(appEditor(a, refreshMod)); editSlot.firstChild.scrollIntoView({ block: "nearest", behavior: "smooth" }); })));
    });
    body.replaceChildren(...(items.length ? [el("div", { class: "list" }, ...items)] : [empty("No hay solicitudes pendientes.")]));
  }

  function modLinks(body) {
    const items = queue.links.map((c) => {
      const note = noteInput();
      return el("article", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, userLine(c.user)), pill("pending", "Confirmar cuenta")),
        robloxLine(c.roblox_user_id, c.roblox_name, c.roblox_display, c.player),
        el("p", { class: "item__meta" }, `Pedido ${when(c.link_requested_at)}. Confirma con el creador (por Discord o en el juego) que esa es su cuenta.`),
        el("div", { class: "item__actions" }, note,
          btn("Aprobar", "btn--green", (b) => act(b, () => api("/api/mod/link", { discordId: c.discord_id, action: "approve", note: note.value }), "Vinculación aprobada.", refreshMod)),
          btn("Rechazar", "btn--red", (b) => { if (!note.value.trim()) return flash("Escribe el motivo en la nota.", "bad"); act(b, () => api("/api/mod/link", { discordId: c.discord_id, action: "reject", note: note.value }), "Vinculación rechazada.", refreshMod); })));
    });
    body.replaceChildren(...(items.length ? [el("div", { class: "list" }, ...items)] : [empty("No hay vinculaciones pendientes.")]));
  }

  function modEvidences(body) {
    const items = queue.evidences.map((e) => {
      const views = el("input", { type: "number", min: "0", placeholder: "Vistas fijas", value: e.status === "approved" ? String(e.views) : "" });
      const note = noteInput();
      const recount = e.status === "approved";
      const meta = e.auto_meta || {};
      const canAuto = e.auto_views != null;
      const action = recount ? "update" : "approve";
      const dateWarn = meta.uploadDate && meta.uploadDate !== e.published_on ? ` ⚠️ el creador puso ${e.published_on}` : "";
      return el("article", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `${e.kind === "live" ? "🔴 Directo" : "🎬 Video"} · ${userLine(e.user)}`), pill(recount ? "pending_mod" : "pending", recount ? `Revisar vistas (ahora ${n(e.views)})` : "Nueva")),
        el("p", { class: "item__meta" }, `${e.platform} · publicado ${e.published_on}${e.title ? ` · ${e.title}` : ""} · `, link(e.url, "abrir enlace")),
        canAuto ? el("p", { class: "item__meta" }, `🔎 Leído de la plataforma: ${n(e.auto_views)} vistas`, meta.channel ? ` · canal “${meta.channel}”` : "", meta.uploadDate ? ` · publicado ${meta.uploadDate}${dateWarn}` : "", ` · ${ago(e.auto_checked_at)}`) : null,
        el("p", { class: "item__meta" }, trackLine(e)),
        e.note ? el("p", { class: "item__meta" }, `Nota del creador: ${e.note}`) : null,
        e.file ? el("a", { href: `/api/files/${e.file}`, target: "_blank", rel: "noopener" }, el("img", { class: "proof", src: `/api/files/${e.file}`, alt: "Captura de estadísticas" })) : null,
        el("div", { class: "item__actions" },
          canAuto ? btn(recount ? "Usar automáticas" : "Aprobar con vistas automáticas", "btn--green", (b) =>
            act(b, () => api("/api/mod/evidence", { id: e.id, action, mode: "auto", note: note.value }), "Aprobada: las vistas se actualizan solas.", refreshMod)) : null,
          e.platform !== "Instagram" && e.platform !== "Facebook" ? btn("Volver a leer", "btn--white", (b) =>
            act(b, () => api("/api/mod/evidence/probe", { id: e.id }), (o) => (o.ok ? `Leídas: ${n(o.views)} vistas.` : `No se pudieron leer: ${o.error}`), refreshMod)) : null),
        el("div", { class: "item__actions" }, views, note,
          btn(recount ? "Fijar vistas" : "Aprobar con vistas fijas", canAuto ? "btn--white" : "btn--green", (b) => {
            if (views.value === "") return flash("Escribe las vistas que tiene ahora.", "bad");
            act(b, () => api("/api/mod/evidence", { id: e.id, action, mode: "fixed", views: Number(views.value), note: note.value }), recount ? "Vistas fijadas." : "Evidencia aprobada con vistas fijas.", refreshMod);
          }),
          recount ? null : btn("Rechazar", "btn--red", (b) => { if (!note.value.trim()) return flash("Escribe el motivo en la nota.", "bad"); act(b, () => api("/api/mod/evidence", { id: e.id, action: "reject", note: note.value }), "Evidencia rechazada.", refreshMod); })));
    });
    body.replaceChildren(...(items.length ? [el("div", { class: "list" }, ...items)] : [empty("No hay evidencias por revisar.")]));
  }

  function modBonuses(body, admin) {
    const items = queue.bonuses.map((b) => {
      const note = noteInput();
      const acts = [];
      if (b.status === "pending_mod") acts.push(btn("Aprobar (moderador)", "btn--green", (x) => act(x, () => api("/api/mod/bonus", { id: b.id, action: "approve", note: note.value }), "Aprobado. Pasa al admin.", refreshMod)));
      if (admin && b.status === "pending_admin") acts.push(btn("Aprobación final", "btn--green", (x) => act(x, () => api("/api/mod/bonus", { id: b.id, action: "approve", note: note.value }), "Aprobado. Paga desde el grupo y márcalo pagado.", refreshMod)));
      if (admin && b.status === "approved") acts.push(btn("Marcar pagado", "btn--yolk", (x) => { if (!confirm(`¿Ya pagaste ${b.robux} Robux?`)) return; act(x, () => api("/api/mod/bonus", { id: b.id, action: "paid", note: note.value }), "Marcado como pagado.", refreshMod); }));
      acts.push(btn("Rechazar", "btn--red", (x) => { if (!note.value.trim()) return flash("Escribe el motivo en la nota.", "bad"); act(x, () => api("/api/mod/bonus", { id: b.id, action: "reject", note: note.value }), "Bono rechazado.", refreshMod); }));
      return el("article", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `${n(b.robux)} R$ · ${userLine(b.user)}`), pill(b.status, BONUS_LABEL[b.status])),
        el("p", { class: "item__meta" }, `${n(b.views)} vistas · ${b.platform} · ${b.published_on} · `, link(b.url, "abrir video")),
        b.mod_by ? el("p", { class: "item__meta" }, `Moderador: ${b.mod_by} (${when(b.mod_at)})${b.admin_by ? ` · Admin: ${b.admin_by}` : ""}`) : null,
        b.note ? el("p", { class: "item__meta" }, `Nota: ${b.note}`) : null,
        el("div", { class: "item__actions" }, note, ...acts));
    });
    body.replaceChildren(...(items.length ? [el("div", { class: "list" }, ...items)] : [empty("No hay bonos pendientes.")]));
  }

  function modSpecials(body) {
    const items = queue.specials.map((x) => {
      const note = noteInput("Lo acordado con el creador");
      return el("article", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `${userLine(x.user)} · ${x.month} · ${n(x.views)} vistas`), pill(x.status, SPECIAL_LABEL[x.status])),
        el("p", { class: "item__meta" }, x.request),
        x.review_note ? el("p", { class: "item__meta" }, `Acordado: ${x.review_note}`) : null,
        el("div", { class: "item__actions" }, note,
          x.status === "pending" ? btn("Aprobar", "btn--green", (b) => act(b, () => api("/api/mod/special", { id: x.id, action: "approve", note: note.value }), "Aprobado.", refreshMod)) : null,
          x.status === "approved" ? btn("Hecho", "btn--yolk", (b) => act(b, () => api("/api/mod/special", { id: x.id, action: "done", note: note.value }), "Marcado como hecho.", refreshMod)) : null,
          btn("Rechazar", "btn--red", (b) => act(b, () => api("/api/mod/special", { id: x.id, action: "reject", note: note.value }), "Rechazado.", refreshMod))));
    });
    body.replaceChildren(...(items.length ? [el("div", { class: "list" }, ...items)] : [empty("No hay pedidos especiales.")]));
  }

  // ---------- Rangos, avisos y panel de creadores ----------
  const LEVEL_ORDER = ["Creator", "Active", "Viral", "Star", "Elite"];
  const levelOf = (key) => program.levels.find((l) => l.key === key);
  const levelName = (key) => (key === "None" ? "Sin rango" : levelOf(key)?.name || key || "—");
  const NOTICE_TEXT = {
    welcome: () => "🎬 Bienvenida al programa (rango Creator)",
    promoted: (p) => `⬆️ Subió a ${levelName(p)}`,
    demotion_warning: (p) => `⚠️ Aviso: sin video esta semana, puede bajar de ${levelName(p)}`,
    demoted: (p) => `⬇️ Bajó de ${levelName(p)} a Creator (semana sin videos)`,
    removal_warning: () => "🚨 Aviso: segunda semana sin video, saldrá del programa el domingo",
    removed_inactive: () => "🚪 Salió del programa: 2 semanas seguidas sin videos",
    rejected: () => "❌ Solicitud rechazada: rango del juego quitado",
    legacy_join: (p) => `📨 Creador antiguo: aplicar antes del ${p}`,
    legacy_removed: (p) => (p === "rejected" ? "❌ Rango quitado: solicitud rechazada" : "❌ Rango quitado: no aplicó a tiempo"),
    removed: () => "❌ Sacado del programa",
    tier_set: (p) => `✏️ Rango cambiado a ${levelName(p)}`,
  };
  const noticeText = (kind, param) => (NOTICE_TEXT[kind] ? NOTICE_TEXT[kind](param) : kind);
  const DELIVERY = { pending: ["pending", "Espera a que entre al juego"], delivered: ["approved", "En su buzón"], cancelled: ["rejected", "Cancelado"] };

  function rankCard(r) {
    const idx = LEVEL_ORDER.indexOf(r.tier);
    const next = program.levels[idx + 1];
    const lv = levelOf(r.tier);
    const box = el("div", { class: "box" }, el("h2", {}, `Tu nivel: ${lv ? `${lv.emoji} ${lv.name}` : "—"}`));
    if (next) {
      const pct = Math.min(100, (r.weekViews / next.minWeekViews) * 100);
      box.append(el("p", {}, `Esta semana llevas ${n(r.weekViews)} vistas aprobadas. Con ${n(next.minWeekViews)} subes a ${next.emoji} ${next.name} (te faltan ${n(Math.max(0, next.minWeekViews - r.weekViews))}).`),
        el("div", { class: "track", role: "img", "aria-label": `${n(r.weekViews)} de ${n(next.minWeekViews)} vistas` }, el("div", { class: "track__fill", "data-w": pct })));
    } else box.append(el("p", {}, "¡Estás en el nivel más alto! Mantén al menos un video por semana."));
    if (idx > 0 || r.idleWeeks >= 1) {
      box.append(r.weekVideos > 0
        ? el("p", { class: "small muted" }, `✅ Ya subiste ${r.weekVideos} ${r.weekVideos === 1 ? "video" : "videos"} esta semana: conservas tu nivel.`)
        : el("div", { class: "notice notice--bad" }, `Aún no subes ningún video esta semana. Si llega el domingo ${day(r.weekEndsAt - 1)} sin video, vuelves a Creator.`));
    }
    if (r.idleWeeks >= 1 && r.weekVideos === 0) box.append(el("div", { class: "notice notice--bad" }, `🚨 La semana pasada no subiste videos. Si esta semana tampoco subes ninguno (antes del domingo ${day(r.weekEndsAt - 1)}), sales del programa y tendrás que volver a aplicar.`));
    box.append(el("p", { class: "small muted" }, "Los niveles suben solos con las vistas de la semana (lunes a domingo). El juego y Discord se actualizan solos y te llega un correo al buzón."));
    return box;
  }

  // Barras simples (una serie): vistas aprobadas por semana. Tooltip nativo + tabla accesible.
  function weekBars(weeks, label = "Vistas aprobadas por semana") {
    const max = Math.max(1, ...weeks.map((w) => w.views));
    const fig = el("figure", { class: "bars" }, el("figcaption", { class: "small muted" }, label));
    const row = el("div", { class: "bars__row", role: "img", "aria-label": weeks.map((w) => `${w.label}: ${n(w.views)}`).join("; ") });
    for (const w of weeks) {
      const bar = el("div", { class: "bars__bar", "data-h": Math.max(2, (w.views / max) * 100), title: `${w.label}: ${n(w.views)} vistas · ${w.videos} videos` });
      row.append(el("div", { class: "bars__col" }, el("span", { class: "bars__val" }, w.views ? n(w.views) : ""), bar, el("span", { class: "bars__lbl" }, w.label.split(" – ")[0])));
    }
    fig.append(row);
    requestAnimationFrame(() => { for (const b of row.querySelectorAll(".bars__bar")) b.style.height = `${b.dataset.h}%`; });
    return fig;
  }
  const rankChip = (key, prefix = "") => {
    const lv = key && levelOf(key);
    const chip = el("span", { class: "rank" }, `${prefix}${lv ? `${lv.emoji} ${lv.name}` : levelName(key)}`);
    if (lv) chip.style.setProperty("--tier", lv.color);
    return chip;
  };
  const vids = (k) => `${k} ${k === 1 ? "video" : "videos"}`;
  const tile = (value, label, kind) => el("div", { class: `tile${kind ? ` tile--${kind}` : ""}` }, el("strong", {}, value), el("span", {}, label));

  async function modCreators(root) {
    const d = await api("/api/mod/creators");
    const s = d.summary;
    const tiles = el("div", { class: "tiles tiles--4" },
      tile(String(s.creators), "creadores activos"),
      tile(n(s.weekViews), `vistas esta semana · ${d.week.label}`),
      tile(n(s.monthViews), `vistas en ${d.month}`),
      tile(String(s.weekVideos), "videos esta semana"),
      tile(String(s.atRisk), "en riesgo de bajar", s.atRisk ? "warn" : null),
      tile(String(s.pendingEvidences), "evidencias por revisar"),
      tile(`${n(s.robuxPaid)} R$`, "bonos pagados"),
      tile(d.bot ? "Automático" : "A mano", "roles de Discord", d.bot ? null : "warn"));
    const tiers = el("div", { class: "tiers" }, ...LEVEL_ORDER.map((k) => {
      const lv = levelOf(k);
      const chip = el("span", { class: "tierchip" }, el("b", {}, String(s.byTier[k] || 0)), `${lv.emoji} ${lv.name}`);
      chip.style.setProperty("--tier", lv.color);
      return chip;
    }));
    const rules = el("div", { class: "rules" }, "Suben solos con las vistas de la semana:",
      ...LEVEL_ORDER.slice(1).map((k) => rankChip(k, `${n(levelOf(k).minWeekViews)} → `)));
    const plat = d.platforms.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
      el("thead", {}, el("tr", {}, el("th", {}, "Red"), el("th", { class: "num-cell" }, "Videos"), el("th", { class: "num-cell" }, "Vistas"))),
      el("tbody", {}, ...d.platforms.map((p) => el("tr", {},
        el("td", {}, el("span", { class: `plat plat--${platType(p.platform)}` }, el("span", { class: "plat__tag", "aria-hidden": "true" }, PLAT_SHORT[platType(p.platform)]), p.platform)),
        el("td", { class: "num-cell" }, String(p.videos)), el("td", { class: "num-cell" }, n(p.views)))))))
      : empty("Aún no hay videos aprobados este mes.");

    const filter = el("input", { class: "wide", placeholder: "🔎 Buscar por Discord, Roblox o red…", type: "search", "aria-label": "Buscar creador" });
    const tierFilter = el("select", { "aria-label": "Filtrar por rango" }, el("option", { value: "" }, "Todos los rangos"), ...LEVEL_ORDER.map((k) => el("option", { value: k }, levelName(k))), el("option", { value: "risk" }, "⚠️ En riesgo"), el("option", { value: "other" }, "Sin aprobar / fuera"));
    const tableBox = el("div");
    const detailBox = el("div");
    const countText = el("p", { class: "muted small" });
    const label = { approved: "Vinculado", pending: "En revisión", rejected: "Rechazado", removed: "Salió del programa", none: "Sin vincular" };
    const statusOf = (c) => (c.atRisk
      ? pill(c.warned ? "pending_mod" : "pending", c.idleWeeks >= 1 ? (c.warned ? "Avisado: saldrá" : "2.ª semana sin video") : c.warned ? "Avisado" : "Sin video aún")
      : c.linkStatus === "approved" && c.tier !== "None" ? pill("approved", "Al día") : pill("rejected", c.tier === "None" ? "Fuera" : label[c.linkStatus] || "—"));
    const td = (lbl, attrs, ...kids) => el("td", { "data-label": lbl, ...attrs }, ...kids);
    const paint = () => {
      const q = filter.value.trim().toLowerCase();
      const tf = tierFilter.value;
      const rows = d.creators.filter((c) => {
        if (tf === "risk" && !c.atRisk) return false;
        if (tf === "other" && c.linkStatus === "approved" && c.tier !== "None") return false;
        if (tf && tf !== "risk" && tf !== "other" && c.tier !== tf) return false;
        if (!q) return true;
        return [c.discord, c.roblox?.name, c.roblox?.displayName, ...c.platforms.map((p) => `${p.type} ${p.url}`)].join(" ").toLowerCase().includes(q);
      });
      countText.textContent = rows.length === d.creators.length ? `${rows.length} creadores` : `${rows.length} de ${d.creators.length} creadores`;
      tableBox.replaceChildren(rows.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--creators tbl--cards" },
        el("thead", {}, el("tr", {}, el("th", {}, "Creador"), el("th", {}, "Rango"), el("th", {}, "Redes"),
          el("th", { class: "num-cell" }, "Semana"), el("th", { class: "num-cell" }, "Mes"),
          el("th", {}, "Estado"), el("th", {}, el("span", { class: "sr-only" }, "Acciones")))),
        el("tbody", {}, ...rows.map((c) => {
          const mismatch = c.tier && c.gameTier && c.gameTier !== c.tier;
          const { dups, videos } = platIssues(c.platforms);
          return el("tr", { class: c.atRisk ? "is-risk" : null },
            td("Creador", {}, el("div", { class: "who-cell" }, egg(c.discord, true), el("div", {},
              el("strong", {}, c.discord.replace(/ \(@.*\)$/, "")),
              c.roblox ? link(`https://www.roblox.com/users/${c.roblox.userId}/profile`, `@${c.roblox.name}`) : el("span", { class: "sub" }, "sin Roblox"),
              el("span", { class: "sub" }, [label[c.linkStatus] || c.linkStatus, c.level != null ? `nivel ${c.level}` : null, c.lastSeen ? `jugó ${ago(c.lastSeen)}` : null].filter(Boolean).join(" · "))))),
            td("Rango", {}, c.tier ? rankChip(c.tier) : "—",
              mismatch ? el("span", { class: "sub" }, `En el juego: ${levelName(c.gameTier)}`) : null,
              c.next ? el("span", { class: "sub" }, `Faltan ${n(c.next.missing)} para ${c.next.name.replace("Creator ", "")}`) : null),
            td("Redes", {}, platChips(c.platforms), dups || videos ? el("div", {}, ...issueFlags(c.platforms).filter(Boolean)) : null),
            td("Semana", { class: "num-cell" }, el("span", { class: "big" }, n(c.weekViews)), el("span", { class: "sub" }, `${vids(c.weekVideos)} · antes ${n(c.prevWeekViews)}`)),
            td("Mes", { class: "num-cell" }, n(c.monthViews), el("span", { class: "sub" }, vids(c.monthVideos)),
              el("span", { class: "sub" }, `total ${n(c.totalViews)} · ${n(c.robuxPaid)} R$`)),
            td("Estado", {}, statusOf(c), el("span", { class: "sub" }, c.lastVideo ? `último video ${new Date(`${c.lastVideo}T12:00:00`).toLocaleDateString("es-CO", { day: "numeric", month: "short" })}` : "sin videos"),
              c.pendingEvidences ? el("span", { class: "sub" }, `${c.pendingEvidences} por revisar`) : null),
            el("td", { class: "actions-cell" }, btn("Ver", "btn--yolk", () => showCreator(detailBox, c))));
        })))) : empty("Nadie coincide con el filtro."));
    };
    filter.addEventListener("input", paint);
    tierFilter.addEventListener("change", paint);
    paint();
    root.replaceChildren(
      el("section", { class: "box" },
        el("div", { class: "box-head" }, el("div", {}, el("h2", {}, "Resumen del programa"), rules)),
        tiles, tiers,
        el("p", { class: "hint mt" }, `Una semana sin videos baja a Creator; 2 semanas seguidas lo sacan del programa (pierde el rango y el rol de Discord y vuelve a aplicar). Creadores antiguos: fecha límite ${new Date(s.legacyDeadline).toLocaleDateString("es-CO", { dateStyle: "long" })}.`)),
      el("div", { class: "split" },
        el("section", { class: "box" }, el("h2", {}, "📈 Vistas por semana"), weekBars(d.weeks, "Vistas aprobadas de todos los creadores (la amarilla es esta semana)")),
        el("section", { class: "box" }, el("h2", {}, "📱 Redes este mes"), plat)),
      el("section", { class: "box" },
        el("div", { class: "box-head" }, el("div", {}, el("h2", {}, "🎬 Todos los creadores"), countText), el("div", { class: "form-actions box-head__tools" }, filter, tierFilter)),
        tableBox),
      detailBox);
  }

  async function showCreator(box, c) {
    box.replaceChildren(el("div", { class: "skeleton" }));
    const d = await api(`/api/mod/creator?discordId=${encodeURIComponent(c.discordId)}`).catch((e) => { flash(errText(e), "bad"); return null; });
    if (!d) return box.replaceChildren();
    const select = el("select", { "aria-label": "Rango nuevo" }, ...LEVEL_ORDER.map((k) => el("option", { value: k, selected: k === c.tier }, levelName(k))), el("option", { value: "None", selected: c.tier === "None" }, "Sacar del programa (sin rango)"));
    const editSlot = el("div");
    const card = el("section", { class: "box detail" },
      el("div", { class: "box-head" },
        el("div", { class: "who-cell" }, egg(c.discord), el("div", {}, el("h2", {}, c.discord.replace(/ \(@.*\)$/, "")),
          el("span", { class: "sub" }, [c.discord.match(/\(@.*\)$/)?.[0]?.slice(1, -1), c.roblox ? `Roblox @${c.roblox.name}` : null].filter(Boolean).join(" · ")))),
        el("div", { class: "inline" }, c.tier ? rankChip(c.tier) : null, btn("Cerrar", "btn--white", () => box.replaceChildren()))),
      weekBars(d.history, "Sus vistas aprobadas por semana (las barras vacías son semanas sin vistas)"),
      el("h3", {}, "Redes"),
      c.platforms.length ? platList(c.platforms) : empty("No puso redes en su solicitud."),
      c.application ? el("div", { class: "item__actions" },
        btn("✏️ Corregir redes", "btn--white", () => {
          if (!editSlot.firstChild?.isConnected) editSlot.replaceChildren(appEditor({ id: c.application.id, platforms: c.platforms, sample_url: c.application.sampleUrl, email: c.application.email }, refreshMod));
          editSlot.firstChild.scrollIntoView({ block: "nearest", behavior: "smooth" });
        })) : null,
      editSlot,
      c.linkStatus === "approved" ? el("div", {}, el("h3", {}, "Cambiar rango a mano"), el("div", { class: "form-actions" }, select,
        btn("Guardar", "btn--yolk", (b) => {
          if (select.value === c.tier) return flash("Ya tiene ese rango.", "bad");
          if (select.value === "None" && !confirm("¿Sacarlo del programa? Pierde el rango en el juego y en Discord.")) return;
          act(b, () => api("/api/mod/creator/tier", { discordId: c.discordId, tier: select.value }),
            (o) => `Rango cambiado. ${o.discord === "ok" ? "Discord actualizado." : o.discord === "error" ? "No se pudo cambiar en Discord: hazlo a mano." : "Cambia el rol de Discord a mano."} El juego lo aplica cuando entre.`, refreshMod);
        }))) : null,
      el("h3", {}, "Avisos al buzón"),
      d.notices.length ? el("ul", { class: "list" }, ...d.notices.map((x) => el("li", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, noticeText(x.kind, x.param)), pill(...(DELIVERY[x.delivery] || ["pending", x.delivery || "—"]))),
        el("p", { class: "item__meta" }, `${when(x.createdAt)} · ${x.actor || "Sistema"}${x.deliveredAt ? ` · entregado ${when(x.deliveredAt)}` : ""}`)))) : empty("Sin avisos todavía."),
      el("h3", {}, "Evidencias"),
      d.evidences.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, el("th", {}, "Fecha"), el("th", {}, "Red"), el("th", {}, "Video"), el("th", {}, "Estado"), el("th", { class: "num-cell" }, "Vistas"))),
        el("tbody", {}, ...d.evidences.map((e) => el("tr", {}, el("td", { class: "nowrap" }, e.publishedOn), el("td", {}, e.platform), el("td", {}, link(e.url, e.title || "abrir")),
          el("td", {}, pill(e.status, { pending: "En revisión", approved: "Aprobada", rejected: "Rechazada" }[e.status] || e.status)), el("td", { class: "num-cell" }, n(e.views)))))))
        : empty("No ha subido evidencias."));
    box.replaceChildren(card);
    card.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function modNotices(body) {
    const { notices } = await api("/api/mod/notices?limit=300");
    body.replaceChildren(el("p", { class: "small muted" }, "Todo lo que el sistema o un moderador le mandó a cada creador por el buzón del juego. “Espera a que entre al juego” = le llega la próxima vez que se conecte."),
      notices.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
        el("thead", {}, el("tr", {}, ...["Cuándo", "Jugador", "Aviso", "Quién", "Entrega"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...notices.map((x) => el("tr", {},
          el("td", {}, when(x.created_at)),
          el("td", {}, x.roblox_name ? link(`https://www.roblox.com/users/${x.roblox_user_id}/profile`, `@${x.roblox_name}`) : `#${x.roblox_user_id}`, x.discord_username ? el("div", { class: "small muted" }, `Discord @${x.discord_username}`) : null),
          el("td", {}, noticeText(x.kind, x.param)),
          el("td", {}, x.actor || "Sistema"),
          el("td", {}, pill(...(DELIVERY[x.delivery] || ["pending", x.delivery || "—"])), x.delivered_at ? el("div", { class: "small muted" }, when(x.delivered_at)) : null))))))
        : empty("Todavía no se ha enviado ningún aviso."));
  }

  async function modLegacy(body) {
    const { legacy, deadline, days } = await api("/api/mod/legacy");
    const STATUS = { notified: ["pending", "Avisado"], applied: ["contacted", "Aplicó"], approved: ["approved", "Aprobado"], removed: ["rejected", "Rango quitado"] };
    body.replaceChildren(
      el("div", { class: "notice" }, `Jugadores que ya tenían el rango de creador en el juego sin pasar por esta página. Al entrar al juego reciben un aviso y tienen ${days} días para aplicar; si no, pierden el rango. Fecha límite para todos: ${new Date(deadline).toLocaleDateString("es-CO", { dateStyle: "long" })}. Quien aplicó a tiempo conserva el rango mientras revisan su solicitud (apruébala o recházala en “Solicitudes”).`),
      legacy.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
        el("thead", {}, el("tr", {}, ...["Jugador", "Nivel que tenía", "Estado", "Avisado", "Plazo", "Solicitud", "Última vez"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...legacy.map((l) => el("tr", {},
          el("td", {}, link(`https://www.roblox.com/users/${l.roblox_user_id}/profile`, `@${l.name}`)),
          el("td", {}, levelName(LEVEL_ORDER[l.game_tier - 1])),
          el("td", {}, pill(...(STATUS[l.status] || ["pending", l.status]))),
          el("td", {}, when(l.notified_at)),
          el("td", {}, l.status === "notified" ? `${when(l.deadline_at)} (${l.deadline_at > Date.now() ? `faltan ${Math.ceil((l.deadline_at - Date.now()) / 3_600_000)} h` : "vencido: se quita al entrar"})` : "—"),
          el("td", {}, l.app_status || "sin solicitud"),
          el("td", {}, l.last_seen ? ago(l.last_seen) : "—"))))))
        : empty("Aún no ha entrado al juego ningún creador antiguo (se detectan al conectarse)."));
  }

  const ACTION_TEXT = {
    "application.approve": "aprobó la solicitud de", "application.reject": "rechazó la solicitud de", "application.contacted": "contactó a", "application.edit": "corrigió los datos de la solicitud de",
    "link.approve": "aprobó la vinculación de", "link.reject": "rechazó la vinculación de",
    "evidence.approve": "aprobó una evidencia de", "evidence.probe": "volvió a leer las vistas de una evidencia", "evidence.reject": "rechazó una evidencia de", "evidence.update": "actualizó las vistas de",
    "bonus.approve": "aprobó un bono de", "bonus.reject": "rechazó un bono de", "bonus.paid": "pagó el bono de",
    "special.approve": "aprobó el pedido de", "special.reject": "rechazó el pedido de", "special.done": "cumplió el pedido de",
    claim: "reclamó un pack para", "codes.create": "generó códigos", "gift.send": "envió un regalo a", upload: "subió una captura",
    "tier.promoted": "subió de rango a", "tier.demoted": "bajó de rango a", "tier.tier_set": "cambió el rango de", "tier.removed": "sacó del programa a",
    "legacy.notified": "avisó al creador antiguo", "legacy.removed": "quitó el rango al creador antiguo",
    "relink.create": "creó un enlace de re-vinculación para", "relink.revoke": "canceló el enlace de re-vinculación de", "relink.complete": "re-vinculó un Discord nuevo a la cuenta de", "relink.mod_role_error": "no pudo mover el rol de moderador a",
    "discord.roles": "actualizó los roles de Discord de", "discord.roles_error": "no pudo cambiar los roles de Discord de",
  };
  async function modAudit(body) {
    const { audit } = await api("/api/mod/audit?limit=200");
    body.replaceChildren(audit.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
      el("thead", {}, el("tr", {}, el("th", {}, "Cuándo"), el("th", {}, "Quién"), el("th", {}, "Qué"), el("th", {}, "Detalles"))),
      el("tbody", {}, ...audit.map((a) => el("tr", {},
        el("td", { class: "nowrap" }, when(a.ts)),
        el("td", {}, el("strong", { class: "nowrap" }, a.actor_name.replace(/ \(@.*\)$/, "")), el("span", { class: "sub" }, [a.actor_name.match(/\(@.*\)$/)?.[0]?.slice(1, -1), a.actor_role].filter(Boolean).join(" · "))),
        el("td", {}, `${ACTION_TEXT[a.action] || a.action} ${a.target || ""}`),
        el("td", { class: "small details-cell" }, a.details ? Object.entries(a.details).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${v}`).join(" · ") : ""))))))
      : empty("El registro está vacío."));
  }

  // ======================================================================
  // ---------- Programa de staff ----------
  // ======================================================================
  const RANK_NAME = { Helper: "Helper", ModeratorJr: "Moderator Jr", Moderator: "Moderator", None: "Fuera del staff" };
  const rankPill = (r) => el("span", { class: `pill pill--rank pill--${r || "None"}` }, RANK_NAME[r] || r || "—");
  const hours = (v) => `${String(v ?? 0).replace(".", ",")} h`;

  async function staffApply(s) {
    const st = await api("/api/staff/me");
    const a = st.application;
    const box = el("div", { class: "box" }, el("h2", {}, "Aplica para ser Helper"),
      el("p", { class: "muted" }, "Helper es la entrada al staff de Sky Eggs. Ayudas a los jugadores en el juego y en Discord, tienes comandos propios y puedes ascender a Moderator Jr y Moderator. Mira todo el programa en "),
      el("p", {}, el("a", { href: "/staff/", target: "_blank", rel: "noopener" }, "skyeggs.pro/staff →")));
    if (st.staff && st.staff.rank !== "None" && st.staff.linkStatus === "approved") return s.replaceChildren(el("div", { class: "notice" }, `Ya eres ${RANK_NAME[st.staff.rank]}.`));
    if (a && (a.status === "pending" || a.status === "contacted")) {
      box.append(el("p", {}, "Estado de tu solicitud: ", pill(a.status, a.status === "contacted" ? "Te contactamos: revisa Discord" : "En revisión")));
      return s.replaceChildren(box);
    }
    if (a?.status === "rejected") box.append(el("div", { class: "notice notice--bad" }, `Tu última solicitud fue rechazada${a.review_note ? `: ${a.review_note}` : "."} Puedes volver a aplicar 14 días después.`));
    // Por defecto, la cuenta de Roblox ya vinculada al panel (antes había que buscarla otra vez).
    const linked = me.user.roblox;
    let account = linked ? { userId: linked.userId, name: linked.name, displayName: linked.displayName || linked.name } : null;
    const accountBox = el("div");
    const paintAccount = () => accountBox.replaceChildren(account
      ? el("div", { class: "form" }, el("label", {}, "Tu cuenta de Roblox"), accountChip(account, linked ? null : () => { account = null; paintAccount(); }), linked ? el("p", { class: "hint" }, "Es la cuenta vinculada a tu panel.") : null)
      : accountPicker((p) => { account = p; paintAccount(); form?._draftSave?.(); }));
    let form = null;
    paintAccount();
    const fields = staffProgram.questions.map((q) => {
      const name = `q_${q.key}`;
      const label = `${q.label}${q.required ? " *" : ""}`;
      if (q.type === "yesno") return el("fieldset", { class: "yesno" }, el("legend", {}, label),
        el("label", { class: "check" }, el("input", { type: "radio", name, value: "si", required: q.required }), "Sí"),
        el("label", { class: "check" }, el("input", { type: "radio", name, value: "no" }), "No"));
      return el("label", {}, label, q.type === "long"
        ? el("textarea", { name, required: q.required, maxlength: "1200", rows: "3" })
        : el("input", { name, required: q.required, maxlength: "200" }));
    });
    form = el("form", { class: "form form--staff" },
      el("div", { class: "notice" }, "Tu usuario de Discord es con el que entraste. Elige abajo tu cuenta de Roblox: así quedan vinculadas las dos."),
      accountBox, ...fields,
      el("label", { class: "check" }, el("input", { name: "age13", type: "checkbox", required: true }), "Tengo 13 años o más y acepto las normas del staff"),
      el("div", { class: "form-actions" }, el("button", { class: "btn btn--yolk", type: "submit" }, "Enviar solicitud")));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!account) return flash(ERRORS.pick_account, "bad");
      const f = new FormData(form);
      const answers = Object.fromEntries(staffProgram.questions.map((q) => [q.key, f.get(`q_${q.key}`) || ""]));
      act(e.submitter, () => api("/api/staff/apply", { robloxUserId: account.userId, answers, age13: f.get("age13") === "on" }),
        "¡Solicitud enviada! Un Moderator la revisará y te escribirá por Discord.", () => show("staff-aplicar"));
    });
    keepDraft(form, "staff-aplicar", { get: () => account, set: (v) => { if (!linked && v?.userId) { account = v; paintAccount(); } } });
    box.append(form);
    s.replaceChildren(box);
  }

  async function staffLink(s) {
    const st = await api("/api/staff/me");
    const dl = new Date(st.linkDeadline).toLocaleDateString("es-CO", { dateStyle: "long" });
    const box = el("div", { class: "box" }, el("h2", {}, `Vincula tu cuenta de ${RANK_NAME[st.discordRank] || "staff"}`),
      el("p", {}, `Ya eres parte del staff, así que no tienes que llenar el formulario. Solo vincula tu Roblox antes del ${dl}. Si no lo haces, pierdes el rango en el juego y en Discord y tendrás que volver a aplicar.`));
    if (st.staff?.linkStatus === "pending") {
      box.append(el("div", { class: "notice" }, "En revisión: un Moderator confirmará que esta es tu cuenta."), accountChip({ ...st.staff.roblox, displayName: st.staff.roblox?.name, avatar: null }));
      return s.replaceChildren(box);
    }
    box.append(el("p", { class: "small muted" }, "Si el juego ya te vio con tu etiqueta de staff en esa cuenta, se confirma al instante."),
      accountPicker((p) => {
        if (!confirm(`¿Vincular @${p.name}?`)) return;
        act(document.activeElement, () => api("/api/staff/link", { userId: p.userId }),
          (o) => (o.auto ? `¡Listo! Cuenta confirmada como ${RANK_NAME[o.rank]}.` : "Enviado: un Moderator confirmará tu cuenta."), async () => { me = await api("/api/me"); renderNav(); show(roles().staffLinked ? "staff-tareas" : "staff-vincular"); });
      }, "Busca tu cuenta de Roblox"));
    s.replaceChildren(box);
  }

  // Tareas del mes: cada una con su cuota obligatoria (min) y su meta opcional (goal).
  function progressBlock(p, title) {
    const box = el("div", { class: "box" }, el("div", { class: "item__head" }, el("h2", {}, title),
      el("div", { class: "inline" },
        el("span", { class: `pill ${p.complete ? "pill--approved" : "pill--pending"}` }, p.excused ? "Excusado" : p.complete ? "Cuotas cumplidas" : `Obligatorias ${p.done}/${p.required} · ${p.percent}%`),
        el("span", { class: "pill pill--contacted" }, `Desempeño ${p.performance}%`))),
      el("p", { class: "small muted" }, "Las cuotas obligatorias (marca ▲) mantienen tu rango. Las metas opcionales suman desempeño: con buen desempeño puedes pedir ascenso. Si nadie rompe las reglas o no llegan solicitudes, las tareas opcionales no te perjudican."));
    const grid = el("div", { class: "task-grid" });
    for (const t of p.tasks) {
      const top = Math.max(t.goal, t.min, 1);
      const bar = el("div", { class: "meter meter--goal" }, el("div", { class: "meter__fill", "data-w": Math.min(100, (t.value / top) * 100) }),
        t.min > 0 && t.goal > t.min ? el("span", { class: "meter__min", "data-l": (t.min / top) * 100, title: `Cuota obligatoria: ${t.min}` }) : null);
      const v = String(t.value).replace(".", ",");
      grid.append(el("div", { class: `task${t.done && t.required ? " is-done" : ""}${t.goalDone ? " is-goal" : ""}${t.required ? "" : " is-optional"}` },
        el("div", { class: "task__head" }, el("strong", {}, t.name), el("span", { class: "task__val" }, `${v} ${t.unit}`)),
        bar,
        el("div", { class: "task__marks" },
          t.min > 0 ? el("span", { class: `mark mark--req${t.done ? " ok" : ""}` }, `▲ Obligatoria: ${t.min}${t.done ? " ✔" : ""}`) : el("span", { class: "mark" }, "Solo opcional"),
          t.goal > 0 ? el("span", { class: `mark mark--goal${t.goalDone ? " ok" : ""}` }, `★ Meta: ${t.goal}${t.goalDone ? " ✔" : ""}`) : null),
        el("p", { class: "small muted" }, `${t.track === "auto" ? "Se mide solo" : "Con evidencias"}${t.pending ? ` · ${t.pending} en revisión` : ""}`)));
    }
    box.append(grid);
    requestAnimationFrame(() => {
      for (const f of box.querySelectorAll(".meter__fill")) f.style.width = `${f.dataset.w}%`;
      for (const m of box.querySelectorAll(".meter__min")) m.style.left = `${m.dataset.l}%`;
    });
    return box;
  }

  async function staffTasks(s) {
    const st = await api("/api/staff/me");
    if (!st.current) return s.replaceChildren(el("div", { class: "notice" }, "Todavía no tienes un rango de staff activo."));
    const rank = st.staff.rank;
    const evTasks = staffProgram.tasks.filter((t) => t.track === "evidence" && ((t.min[rank] || 0) > 0 || (t.goal[rank] || 0) > 0));
    const head = el("div", { class: "box hero-card" },
      el("div", {}, el("p", { class: "small muted" }, "Tu rango"), el("h2", {}, `${staffProgram.ranks.find((r) => r.key === rank)?.emoji || ""} ${RANK_NAME[rank]}`),
        el("p", { class: "small muted" }, `En el staff desde ${new Date(st.staff.joinedAt).toLocaleDateString("es-CO", { dateStyle: "medium" })}${st.staff.roblox ? ` · Roblox @${st.staff.roblox.name}` : ""}`)),
      el("div", { class: "hero-card__stats" },
        tile(String(st.current.activity.actions), "comandos este mes"), tile(String(st.current.activity.reportsFiled), "reportes enviados"),
        tile(`${st.current.performance}%`, "desempeño del mes", st.current.performance >= 75 ? "good" : null),
        tile(String(st.staff.strikes), "meses sin cumplir", st.staff.strikes ? "warn" : null)));
    const pub = el("input", { type: "checkbox", checked: st.staff.publicProfile });
    pub.addEventListener("change", () => act(pub, () => api("/api/staff/public-profile", { on: pub.checked }), (o) => (o.publicProfile ? "Apareces en skyeggs.pro/staff." : "Ya no apareces en skyeggs.pro/staff.")));
    const pubBox = el("div", { class: "box" }, el("h2", {}, "Tu perfil en skyeggs.pro/staff"),
      el("p", { class: "small muted" }, "En la página del staff hay un carrusel con tu foto y nombre de Roblox, tu rango y si estás conectado (con un botón para unirse a tu servidor). No se muestra tu Discord ni tus horas."),
      el("label", { class: "check" }, pub, "Mostrar mi perfil en la página del staff"));
    const warn = st.staff.strikes && !st.removalDueAt ? el("div", { class: "notice notice--bad" }, `Tienes ${st.staff.strikes} mes sin cumplir las cuotas obligatorias. Con ${staffProgram.failMonthsToRemove} seguidos bajas un rango${rank === "Helper" ? " (como Helper, sales del staff)" : ""}.`) : null;
    const form = el("form", { class: "form" },
      el("div", { class: "row" },
        el("label", {}, "Tarea", el("select", { name: "task" }, ...evTasks.map((t) => el("option", { value: t.key }, t.name)))),
        el("label", {}, "¿Cuánto suma?", el("input", { name: "amount", type: "number", min: "1", max: "500", value: "1", required: true })),
        el("label", {}, "Mes", el("select", { name: "month" }, el("option", { value: "current" }, "Este mes"), el("option", { value: "previous" }, "Mes pasado (hasta el día 3)")))),
      el("label", {}, "Enlace a la prueba (mensaje de Discord, video…) — opcional si subes captura", el("input", { name: "url", type: "url", placeholder: "https://…" })),
      el("label", {}, "Captura", el("input", { name: "file", type: "file", accept: "image/*" })),
      el("label", {}, "¿Qué hiciste?", el("textarea", { name: "note", required: true, maxlength: "600", rows: "2" })),
      el("div", { class: "form-actions" }, el("button", { class: "btn btn--yolk", type: "submit" }, "Subir evidencia")));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(form);
      act(e.submitter, async () => {
        let file = null;
        const img = f.get("file");
        if (img && img.size) file = await uploadImage(img);
        return api("/api/staff/evidence", { task: f.get("task"), amount: Number(f.get("amount")), month: f.get("month"), url: f.get("url"), note: f.get("note"), file });
      }, "Evidencia enviada. Un rango superior la revisará.", () => show("staff-tareas"));
    });
    const TASK_NAME = Object.fromEntries(staffProgram.tasks.map((t) => [t.key, t.name]));
    const evList = st.evidences.length ? el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Fecha", "Tarea", "Pide", "Suma", "Estado", "Nota"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...st.evidences.map((e) => el("tr", {}, el("td", {}, when(e.createdAt)), el("td", {}, TASK_NAME[e.task] || e.task), el("td", {}, String(e.amount)),
        el("td", {}, e.approved == null ? "—" : String(e.approved)), el("td", {}, pill(e.status, { pending: "En revisión", approved: "Aprobada", rejected: "Rechazada" }[e.status])), el("td", { class: "small" }, e.reviewNote || "")))))
      : empty("Aún no subiste evidencias.");
    const next = staffProgram.path[staffProgram.path.indexOf(rank) + 1];
    const promo = el("div", { class: "box" }, el("h2", {}, "Ascenso"));
    const pending = st.promotions.find((p) => p.status === "pending");
    if (!next) promo.append(el("p", { class: "muted" }, "Estás en el rango más alto del staff."));
    else if (pending) promo.append(el("p", {}, `Pediste subir a ${RANK_NAME[pending.toRank]}: `, pill("pending", "en revisión")));
    else {
      const reason = el("textarea", { maxlength: "600", rows: "2", placeholder: "Cuenta por qué estás listo (tareas cumplidas, ayudas, eventos…)" });
      promo.append(el("p", { class: "muted" }, `Siguiente rango: ${RANK_NAME[next]} (${staffProgram.promotions[next]}).`), checksList(st.promotion.checks));
      if (st.promotion.eligible) promo.append(reason, el("div", { class: "form-actions" }, btn("Pedir ascenso", "btn--green", (b) => act(b, () => api("/api/staff/promotion", { reason: reason.value }), "Ascenso pedido.", () => show("staff-tareas")))));
      else promo.append(el("p", { class: "small muted" }, "Cuando cumplas todo podrás pedirlo aquí. Un rango superior también puede proponerte."));
    }
    if (st.removalDueAt) s.dataset.removal = "1";
    const removal = st.removalDueAt ? el("div", { class: "notice notice--bad" }, `No cumpliste las cuotas obligatorias ${st.staff.strikes} meses seguidos: ${rank === "Helper" ? "sales del staff" : "bajas un rango"} el ${new Date(st.removalDueAt).toLocaleDateString("es-CO", { dateStyle: "long" })} si no presentas una excusa. `, el("a", { href: "#staff-excusas" }, "Presentar excusa →")) : null;
    s.replaceChildren(...[head, removal, warn, weekCard(st.week, "Cuota de esta semana"), weeksBlock(st.current), progressBlock(st.current, `Tareas de ${st.current.month}`),
      el("div", { class: "box" }, el("h2", {}, "Subir evidencia"), el("p", { class: "small muted" }, "Las semanas, los días y las acciones de moderación se miden solos (juego y Discord). Para ayudas, invitaciones, eventos y bugs sube capturas."), form),
      el("div", { class: "box" }, el("h2", {}, "Mis evidencias"), evList), promo,
      st.previous.tasks.length ? progressBlock(st.previous, `Mes pasado (${st.previous.month})`) : null, pubBox].filter(Boolean));
  }

  function staffGuide(s) {
    const p = staffProgram;
    s.replaceChildren(
      el("div", { class: "box" }, el("h2", {}, "Normas del staff"), el("ul", { class: "list-plain" }, ...p.rules.map((r) => el("li", {}, r)))),
      ...p.ranks.map((r) => el("div", { class: "box rank-card", "data-rank": r.key },
        el("h2", {}, `${r.emoji} ${r.name}`), el("p", { class: "muted" }, r.summary),
        el("h3", {}, "En el juego"), el("dl", { class: "cmds" }, ...r.game.flatMap((c) => [el("dt", {}, c.cmd), el("dd", {}, c.desc)])),
        el("h3", {}, "En Discord"), el("ul", { class: "list-plain" }, ...r.discord.map((d) => el("li", {}, d))),
        el("h3", {}, "Beneficios"), el("ul", { class: "list-plain" }, ...r.benefits.map((d) => el("li", {}, d))),
        el("h3", {}, "Tareas del mes"), el("ul", { class: "list-plain" }, ...p.tasks.filter((t) => (t.min[r.key] || 0) > 0 || (t.goal[r.key] || 0) > 0).map((t) => el("li", {},
          el("strong", {}, t.name), `: ${t.min[r.key] ? `▲ obligatoria ${t.min[r.key]}` : "solo opcional"}${t.goal[r.key] ? ` · ★ meta ${t.goal[r.key]}` : ""} ${t.unit} — ${t.desc}`))),
        p.weekly ? el("p", { class: "small" }, `Cuota semanal: ${String(p.weekly[r.key].hours).replace(".", ",")} h (juego activo + Discord), con al menos ${String(p.weekly[r.key].minGameHours).replace(".", ",")} h en el juego.`) : null)));
  }

  async function staffReview(body) {
    const { evidences } = await api("/api/mod/staff/evidence");
    const TASK = Object.fromEntries(staffProgram.tasks.map((t) => [t.key, t]));
    body.replaceChildren(evidences.length ? el("div", { class: "list" }, ...evidences.map((e) => {
      const amount = el("input", { type: "number", min: "0", max: "500", value: String(e.amount), class: "num" });
      const note = noteInput();
      return el("article", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `${TASK[e.task]?.name || e.task} · ${userLine(e.user)}`), rankPill(e.rank)),
        el("p", { class: "item__meta" }, `Pide sumar ${e.amount} ${TASK[e.task]?.unit || ""} al mes ${e.month} · ${when(e.created_at)}${e.url ? " · " : ""}`, e.url ? link(e.url, "abrir enlace") : ""),
        el("p", {}, e.note),
        e.file ? el("a", { href: `/api/files/${e.file}`, target: "_blank", rel: "noopener" }, el("img", { class: "proof", src: `/api/files/${e.file}`, alt: "Captura" })) : null,
        el("div", { class: "item__actions" }, el("label", { class: "small" }, "Suma ", amount), note,
          btn("Aprobar", "btn--green", (b) => act(b, () => api("/api/mod/staff/evidence", { id: e.id, action: "approve", amount: Number(amount.value), note: note.value }), "Evidencia aprobada.", refreshMod)),
          btn("Rechazar", "btn--red", (b) => { if (!note.value.trim()) return flash("Escribe el motivo en la nota.", "bad"); act(b, () => api("/api/mod/staff/evidence", { id: e.id, action: "reject", note: note.value }), "Evidencia rechazada.", refreshMod); })));
    })) : empty("No hay evidencias del staff por revisar."));
  }

  // Barras dobles por hora: jugadores conectados (promedio) y minutos de staff conectado.
  function coverageChart(cov) {
    const maxP = Math.max(1, ...cov.players), maxS = Math.max(1, ...cov.staffMinutes);
    const row = el("div", { class: "cov", role: "img", "aria-label": "Jugadores y staff por hora del día" });
    for (let h = 0; h < 24; h++) {
      const p = el("div", { class: "cov__p", "data-h": (cov.players[h] / maxP) * 100, title: `${h}:00 · ${cov.players[h]} jugadores (promedio)` });
      const st = el("div", { class: "cov__s", "data-h": (cov.staffMinutes[h] / maxS) * 100, title: `${h}:00 · ${cov.staffMinutes[h]} min de staff por día` });
      row.append(el("div", { class: "cov__col" }, el("div", { class: "cov__bars" }, p, st), el("span", { class: "cov__lbl" }, h % 3 === 0 ? `${h}h` : "")));
    }
    requestAnimationFrame(() => { for (const b of row.querySelectorAll("[data-h]")) b.style.height = `${Math.max(2, b.dataset.h)}%`; });
    return el("figure", { class: "bars" }, el("figcaption", { class: "small muted" }, "Cobertura por hora (últimos 14 días, hora de Colombia)"),
      el("div", { class: "legend" }, el("span", { class: "legend__p" }, "Jugadores conectados"), el("span", { class: "legend__s" }, "Minutos de staff")), row,
      el("p", { class: "small muted" }, "Las horas con muchos jugadores y poco staff son las que conviene cubrir con nuevos Helpers."));
  }

  async function staffTeam(body) {
    const d = await api("/api/mod/staff");
    const s = d.summary;
    const tiles = el("div", { class: "tiles" },
      tile(String(s.total), "miembros del staff"), tile(String(s.online), "conectados ahora", s.online ? "good" : null),
      tile(`${String(s.hoursWeek).replace(".", ",")} h`, "jugadas en 7 días"), tile(`${s.complete}/${s.total}`, `cumplieron ${d.month}`),
      tile(String(s.atRisk), "por debajo del 50 %", s.atRisk ? "warn" : null), tile(String(s.reportsOpen), "reportes abiertos", s.reportsOpen ? "warn" : null),
      tile(s.reportAvgHours == null ? "—" : `${String(s.reportAvgHours).replace(".", ",")} h`, "respuesta media a reportes"),
      tile(String(s.legacyPending), "staff antiguo sin vincular", s.legacyPending ? "warn" : null),
      tile(`${s.weekMet}/${s.total}`, "con la cuota de esta semana"), tile(`${h1(s.discordHoursMonth)} h`, "de actividad en Discord este mes"),
      tile(String(s.removalsPending), "con salida pendiente", s.removalsPending ? "warn" : null));
    const ranks = el("div", { class: "tiers" }, ...staffProgram.ranks.map((r) => { const c = el("span", { class: "tierchip" }, `${r.emoji} ${r.name}: ${s.byRank[r.key] || 0}`); c.style.setProperty("--tier", r.color); return c; }));
    const isA = isAdmin();
    const rows = d.members.map((m) => {
      const sel = el("select", {}, ...["Helper", "ModeratorJr", "Moderator", "None"].filter((k) => isA || k !== "Moderator").map((k) => el("option", { value: k, selected: k === m.rank }, RANK_NAME[k])));
      const canEdit = m.linkStatus === "approved" && (isA || m.rank !== "Moderator") && isMod();
      return el("tr", { class: m.progress && m.progress.percent < 50 ? "is-risk" : null },
        el("td", {}, el("span", { class: `dot ${m.online ? "dot--on" : ""}`, title: m.online ? "Conectado" : "Desconectado" }), m.discord, m.roblox ? el("div", { class: "small muted" }, link(`https://www.roblox.com/users/${m.roblox.userId}/profile`, `@${m.roblox.name}`)) : null),
        el("td", {}, rankPill(m.rank), m.gameRank && m.gameRank !== m.rank ? el("div", { class: "small muted" }, `En el juego: ${RANK_NAME[m.gameRank]}`) : null, m.linkStatus === "pending" ? el("div", { class: "small muted" }, "vínculo pendiente") : null),
        el("td", {}, m.online ? "ahora" : ago(m.lastSeen)),
        el("td", {}, hours(m.hoursToday), el("div", { class: "small muted" }, `${hours(m.hoursWeek)} 7 días · ${hours(m.afkWeek)} AFK`)),
        el("td", {}, m.week ? el("div", {}, m.week.met ? pill("approved", m.week.excused ? "Excusada" : "Cumplida") : pill("pending", `${h1(m.week.totalHours)}/${h1(m.week.targetHours)} h`),
          el("div", { class: "small muted" }, `${h1(m.week.gameHours)} juego · ${h1(m.week.discordHours)} Discord`)) : "—"),
        el("td", {}, m.progress ? el("div", {}, el("div", { class: "meter meter--sm" }, el("div", { class: "meter__fill", "data-w": m.progress.percent })), el("span", { class: "small" }, `${m.progress.percent}% · ${m.progress.done}/${m.progress.required}`), el("div", { class: "small muted" }, `desempeño ${m.progress.performance}%`)) : "—"),
        el("td", {}, m.progress ? `${m.progress.activity.actions} cmds · ${m.progress.activity.reportsFiled} rep. · ${m.progress.activity.discordMessages} msj. Discord` : "—"),
        el("td", {}, String(m.strikes || 0), m.removalDueAt ? el("div", { class: "small bad-text" }, `sale el ${new Date(m.removalDueAt).toLocaleDateString("es-CO")}`) : null),
        el("td", {}, canEdit ? el("div", { class: "inline" }, sel, btn("Guardar", "btn--white", (b) => {
          if (sel.value === m.rank) return;
          if (sel.value === "None" && !confirm("¿Sacarlo del staff? Pierde el rango en el juego y en Discord.")) return;
          act(b, () => api("/api/mod/staff/rank", { discordId: m.discordId, rank: sel.value }), (o) => `Rango cambiado. ${o.discord === "ok" ? "Discord actualizado." : o.discord === "error" ? "No se pudo cambiar en Discord: revisa «Bot de Discord»." : "Cámbialo a mano en Discord."}`, refreshMod);
        })) : ""));
    });
    const table = rows.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
      el("thead", {}, el("tr", {}, ...["Miembro", "Rango", "Última vez", "Horas hoy", "Semana", "Tareas del mes", "Actividad", "Meses sin cumplir", ""].map((h) => el("th", {}, h)))), el("tbody", {}, ...rows))) : empty("Todavía no hay staff vinculado.");
    body.replaceChildren(el("p", { class: "small muted" }, `Tareas de ${d.month}. Fecha límite del staff antiguo: ${new Date(s.linkDeadline).toLocaleDateString("es-CO", { dateStyle: "long" })}. Roles de Discord: ${d.bot ? "automáticos" : "a mano (falta el bot)"}.`),
      tiles, ranks, coverageChart(d.coverage), el("h3", { class: "mt" }, "Equipo"), table);
    requestAnimationFrame(() => { for (const f of body.querySelectorAll(".meter__fill")) f.style.width = `${f.dataset.w}%`; });
  }

  async function staffApplications(body) {
    const [{ applications }, team] = await Promise.all([api("/api/mod/staff/applications"), api("/api/mod/staff")]);
    const links = team.members.filter((m) => m.linkStatus === "pending");
    const Q = Object.fromEntries(staffProgram.questions.map((q) => [q.key, q.label]));
    const linkBox = links.length ? el("div", { class: "list" }, ...links.map((m) => el("article", { class: "item" },
      el("div", { class: "item__head" }, el("span", { class: "item__title" }, `🔗 ${m.discord}`), rankPill(m.rank)),
      el("p", { class: "item__meta" }, "Staff antiguo · Roblox ", m.roblox ? link(`https://www.roblox.com/users/${m.roblox.userId}/profile`, `@${m.roblox.name}`) : "—", ". Confirma con él que es su cuenta."),
      el("div", { class: "item__actions" },
        btn("Confirmar", "btn--green", (b) => act(b, () => api("/api/mod/staff/link", { discordId: m.discordId, action: "approve" }), "Cuenta confirmada.", refreshMod)),
        btn("Rechazar", "btn--red", (b) => act(b, () => api("/api/mod/staff/link", { discordId: m.discordId, action: "reject" }), "Vínculo rechazado.", refreshMod)))))) : null;
    const apps = applications.length ? el("div", { class: "list" }, ...applications.map((a) => {
      const note = noteInput();
      return el("article", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `🛟 ${userLine(a.user)}`), pill(a.status, a.status === "contacted" ? "Contactado" : "Nueva")),
        robloxLine(a.roblox_user_id, a.roblox_name, null, a.player),
        el("p", { class: "item__meta" }, `Enviada ${when(a.created_at)}`),
        el("details", { class: "answers" }, el("summary", {}, "Ver respuestas del formulario"),
          el("dl", {}, ...Object.entries(a.answers).filter(([, v]) => v).flatMap(([k, v]) => [el("dt", {}, Q[k] || k), el("dd", {}, v === "si" ? "Sí" : v === "no" ? "No" : v)]))),
        el("div", { class: "item__actions" }, note,
          a.status === "pending" ? btn("Contactado", "btn--white", (b) => act(b, () => api("/api/mod/staff/application", { id: a.id, action: "contacted", note: note.value }), "Marcada como contactada.", refreshMod)) : null,
          btn("Aprobar como Helper", "btn--green", (b) => act(b, () => api("/api/mod/staff/application", { id: a.id, action: "approve", note: note.value }), (o) => `Aprobado. ${o.discordRole === "ok" ? "Rol Helper puesto en Discord." : o.discordRole === "pending_join" ? "Todavía no está en el servidor: el rol se le pondrá solo cuando se una." : o.discordRole === "error" ? "No se pudo poner el rol en Discord (revisa «Bot de Discord»)." : "Dale el rol Helper en Discord."} La etiqueta y los comandos llegan solos al juego.`, refreshMod)),
          btn("Rechazar", "btn--red", (b) => { if (!note.value.trim()) return flash("Escribe el motivo en la nota.", "bad"); act(b, () => api("/api/mod/staff/application", { id: a.id, action: "reject", note: note.value }), "Rechazada.", refreshMod); })));
    })) : empty("No hay solicitudes de Helper pendientes.");
    body.replaceChildren(...[linkBox && el("h3", {}, "Cuentas de staff antiguo por confirmar"), linkBox, el("h3", {}, "Solicitudes de Helper"), apps].filter(Boolean));
  }

  async function staffPromotions(body) {
    const d = await api("/api/mod/staff");
    body.replaceChildren(d.promotions.length ? el("div", { class: "list" }, ...d.promotions.map((p) => {
      const note = noteInput();
      const adminOnly = p.to_rank === "Moderator";
      return el("article", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `${userLine(p.user)}: ${RANK_NAME[p.from_rank]} → ${RANK_NAME[p.to_rank]}`), adminOnly ? pill("pending_admin", "Solo el Admin") : null),
        el("p", { class: "item__meta" }, `Pedido por ${p.requested_by} · ${when(p.created_at)}`), el("p", {}, p.reason || ""),
        p.check ? el("details", { class: "answers" }, el("summary", {}, p.check.eligible ? "✔ Cumple los requisitos" : "✖ No cumple todos los requisitos (puedes aprobarlo igual)"), checksList(p.check.checks)) : null,
        (!adminOnly || isAdmin()) ? el("div", { class: "item__actions" }, note,
          btn("Aprobar ascenso", "btn--green", (b) => act(b, () => api("/api/mod/staff/promotion", { id: p.id, action: "approve", note: note.value }), "Ascenso aprobado.", refreshMod)),
          btn("Rechazar", "btn--red", (b) => act(b, () => api("/api/mod/staff/promotion", { id: p.id, action: "reject", note: note.value }), "Ascenso rechazado.", refreshMod))) : null);
    })) : empty("No hay ascensos pendientes."));
  }

  async function staffLegacy(body) {
    const d = await api("/api/mod/staff");
    const dl = new Date(d.summary.linkDeadline).toLocaleDateString("es-CO", { dateStyle: "long" });
    const ST = { pending: ["pending", "Sin vincular"], notified: ["pending", "Avisado en el juego"], linked: ["approved", "Vinculado"], removed: ["rejected", "Rango quitado"] };
    body.replaceChildren(
      el("div", { class: "notice" }, `El staff que ya existía no llena el formulario: solo vincula Discord + Roblox antes del ${dl}. Después, a quien no lo hizo se le quita el rango en el juego (al entrar) y en Discord (con el bot y «Server Members Intent»).`),
      isAdmin() ? el("div", { class: "form-actions" }, btn("Leer los roles de Discord ahora", "btn--white", (b) => act(b, () => api("/api/mod/staff/sync", {}), (o) => `Leídos ${o.members} miembros con rol de staff · ${o.changes} cambio(s).`, refreshMod))) : null,
      el("h3", {}, "En Discord"),
      d.legacyDiscord.length ? el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Usuario", "Rol", "Estado", "Visto"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...d.legacyDiscord.map((x) => el("tr", {}, el("td", {}, x.username || `#${x.discord_id}`), el("td", {}, RANK_NAME[x.rank] || x.rank), el("td", {}, pill(...(ST[x.status] || ["pending", x.status]))), el("td", {}, ago(x.seen_at))))))
        : empty("Sin datos de Discord todavía (necesita el bot con «Server Members Intent»)."),
      el("h3", {}, "En el juego"),
      d.legacyGame.length ? el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Jugador", "Etiqueta", "Estado", "Última vez"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...d.legacyGame.map((x) => el("tr", {}, el("td", {}, link(`https://www.roblox.com/users/${x.roblox_user_id}/profile`, `@${x.name}`)), el("td", {}, RANK_NAME[["Helper", "ModeratorJr", "Moderator"][x.staff_tier - 1]] || "—"), el("td", {}, pill(...(ST[x.status] || ["pending", x.status]))), el("td", {}, x.last_seen ? ago(x.last_seen) : "—")))))
        : empty("Aún no entró al juego nadie con etiqueta de staff sin vincular."));
  }

  // ---------- Administración ----------
  // ---------- Gráficas y listas compartidas (Prueba tu suerte y Métricas de la página) ----------
  // Barras por día (una serie), mismo estilo que "Vistas por semana". El último día va en amarillo.
  function dayBars(points, label, unit = "") {
    const max = Math.max(1, ...points.map((p) => p.v));
    const every = Math.ceil(points.length / 10);
    const fig = el("figure", { class: "bars bars--days" }, el("figcaption", { class: "small muted" }, label));
    const row = el("div", { class: "bars__row", role: "img", "aria-label": `${label}: ${points.map((p) => `${p.day} ${n(p.v)}`).join("; ")}` });
    points.forEach((p, i) => {
      const bar = el("div", { class: "bars__bar", "data-h": p.v ? Math.max(3, (p.v / max) * 100) : 1, title: `${p.day}: ${n(p.v)}${unit}` });
      const showLbl = i === points.length - 1 || (i % every === 0 && points.length - 1 - i >= every / 2);
      row.append(el("div", { class: "bars__col" }, el("span", { class: "bars__val" }, points.length <= 14 && p.v ? n(p.v) : ""), bar,
        el("span", { class: "bars__lbl" }, showLbl ? (p.label || p.day.slice(5).replace("-", "/")) : "")));
    });
    if (!points.some((p) => p.v)) fig.append(el("p", { class: "empty" }, "Sin datos en este periodo"));
    else fig.append(row);
    requestAnimationFrame(() => { for (const b of row.querySelectorAll(".bars__bar")) b.style.height = `${b.dataset.h}%`; });
    return fig;
  }
  // Lista con barra horizontal: [{ label, value, sub? }]. total = 100 % de la barra (por defecto, el mayor).
  function hlist(rows, { total, fmtValue = (v) => n(v), empty: emptyText = "Sin datos todavía.", color } = {}) {
    if (!rows.length) return empty(emptyText);
    const max = total || Math.max(1, ...rows.map((r) => r.value));
    return el("ul", { class: "hlist" }, ...rows.map((r) => {
      const fill = el("span", { class: "hlist__fill" });
      fill.style.width = `${Math.max(1.5, Math.min(100, (r.value / max) * 100))}%`;
      if (r.color || color) fill.style.background = r.color || color;
      return el("li", { class: "hlist__row", title: r.title || null },
        el("span", { class: "hlist__label" }, r.label, r.sub ? el("small", {}, r.sub) : null),
        el("span", { class: "hlist__bar", "aria-hidden": "true" }, fill),
        el("strong", { class: "hlist__val" }, fmtValue(r.value, r)));
    }));
  }
  const pct = (v, d = 0) => `${(100 * (v || 0)).toLocaleString("es-CO", { maximumFractionDigits: d, minimumFractionDigits: d })}%`;
  const secs = (v) => { const s2 = Math.round(v || 0); return s2 < 60 ? `${s2} s` : `${Math.floor(s2 / 60)} min ${s2 % 60 ? `${s2 % 60} s` : ""}`.trim(); };
  const periodSelect = (value, onChange) => {
    const sel = el("select", { "aria-label": "Periodo" }, ...[["1", "Hoy"], ["7", "7 días"], ["30", "30 días"], ["90", "90 días"]].map(([v, t]) => el("option", { value: v, selected: v === String(value) }, t)));
    sel.addEventListener("change", () => onChange(Number(sel.value)));
    return sel;
  };

  // ---------- Administración: Prueba tu suerte ----------
  // Antes era un iframe con el panel viejo (/admin/); ahora se arma aquí con las mismas tarjetas, fichas y
  // tablas que el resto del panel (pedido del dueño 2026-12-08). /admin/ sigue existiendo (login con contraseña).
  const LUCK_TIERS = [
    ["common", "Común", "#9AA7BD", 40], ["uncommon", "Poco común", "#3FC35A", 20], ["rare", "Raro", "#4FB4FF", 13], ["epic", "Épico", "#C77DFF", 8],
    ["legendary", "Legendario", "#FFC21A", 8], ["mythic", "Mítico", "#FF6FAE", 6], ["ancestral", "Ancestral", "#00C9A3", 5],
  ];
  const LUCK_NAME = Object.fromEntries(LUCK_TIERS.map((t) => [t[0], t[1]]));
  const LUCK_COLOR = Object.fromEntries(LUCK_TIERS.map((t) => [t[0], t[2]]));
  const PET_NAME = { common: "común", uncommon: "poco común", rare: "rara", epic: "épica", legendary: "legendaria", mythic: "mítica", ancestral: "ancestral" };
  const tierTag = (k) => { const c = el("span", { class: "tierchip tierchip--sm" }, LUCK_NAME[k] || k); c.style.setProperty("--tier", LUCK_COLOR[k] || "#999"); return c; };
  let luckDays = 30;

  async function adminLuck(root) {
    const [m, codesRes, pend] = await Promise.all([api(`/api/admin/metrics?days=${luckDays}`), api("/api/admin/codes"), api("/api/admin/pending")]);
    const codes = codesRes.codes || [];
    const gameAlive = m.connections.lastServerPull && Date.now() - m.connections.lastServerPull < 10 * 60_000;
    const lim = m.limits.maxPerDay;
    const totalAll = Object.values(m.rolls.byTierAll).reduce((a, b) => a + b, 0);
    const sumRolls = (d) => Object.values(d.rolls).reduce((a, b) => a + b, 0);
    const refresh = () => show(current);

    const head = el("section", { class: "box" },
      el("div", { class: "box-head" },
        el("div", {}, el("h2", {}, "🥚 Prueba tu suerte"),
          el("p", { class: "muted small" }, `Hoy ${m.today} (hora de Colombia) · actualizado ${when(m.generatedAt)}`)),
        el("div", { class: "form-actions box-head__tools" }, periodSelect(luckDays, (d) => { luckDays = d; refresh(); }), btn("Actualizar", "btn--white", refresh),
          el("a", { class: "btn btn--mini btn--white", href: "/admin/", target: "_blank", rel: "noopener" }, "Panel con contraseña ↗"))),
      el("div", { class: "rules" }, pill(gameAlive ? "approved" : "rejected", gameAlive ? "Juego conectado" : "Juego sin señal (10 min)"),
        `Última señal ${when(m.connections.lastServerPull)} · nivel mínimo ${m.limits.minLevel} · códigos vencen en ${m.limits.codeTtlHours} h`),
      el("div", { class: "tiers" }, el("strong", { class: "small" }, "Límite diario por cuenta:"), ...LUCK_TIERS.map(([k, name, color]) => {
        const max = ["legendary", "mythic", "ancestral"].includes(k) ? lim[k] ?? 0 : null;
        const c = el("span", { class: "tierchip tierchip--sm" }, max == null ? `${name}: sin premio` : `${name}: ${max} al día`);
        c.style.setProperty("--tier", color); return c;
      }), el("span", { class: "small muted" }, "Se reinicia a medianoche (Colombia). Los regalos y reenvíos del panel no gastan el tope.")),
      el("div", { class: "tiles tiles--4" },
        tile(n(m.rolls.today), `tiradas hoy · ${n(m.rolls.total)} en total`),
        tile(n(m.connections.visitorsToday), `visitantes hoy · ${n(m.connections.visitorsRange)} en el periodo`),
        tile(n(m.connections.playersToday), `jugadores en el juego hoy · ${n(m.connections.serversToday)} servidores`),
        tile(n(m.rewards.deliveredToday), `premios entregados hoy · ${n(m.rewards.pending)} pendientes`, m.rewards.pending > 20 ? "warn" : null),
        tile(n(m.rolls.byTierToday.ancestral), "ancestrales hoy", "good"),
        tile(n(m.rolls.byTierToday.mythic), `míticas hoy · ${n(m.rolls.byTierToday.legendary)} legendarias`),
        tile(n(m.rolls.cappedTotal), "ganaron pero ya tenían el tope del día"),
        tile(n(m.codes.active), `códigos activos · ${n(m.codes.redeemed)} canjeados`)));

    const tiersTbl = el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
      el("thead", {}, el("tr", {}, el("th", {}, "Rareza"), el("th", { class: "num-cell" }, "Hoy"), el("th", { class: "num-cell" }, "Periodo"),
        el("th", { class: "num-cell" }, "Total"), el("th", { class: "num-cell" }, "% real"), el("th", { class: "num-cell" }, "% esperado"))),
      el("tbody", {}, ...LUCK_TIERS.map(([k, , , exp]) => el("tr", {},
        el("td", {}, tierTag(k)),
        el("td", { class: "num-cell" }, n(m.rolls.byTierToday[k])), el("td", { class: "num-cell" }, n(m.rolls.byTierRange[k])),
        el("td", { class: "num-cell" }, n(m.rolls.byTierAll[k])),
        el("td", { class: "num-cell" }, totalAll ? `${((100 * (m.rolls.byTierAll[k] || 0)) / totalAll).toFixed(2)}%` : "—"),
        el("td", { class: "num-cell" }, `${exp}%`))))));
    const prizeBox = el("section", { class: "box" }, el("h2", {}, "🎁 Códigos y premios"),
      el("div", { class: "tiles" },
        tile(n(m.codes.issued), "códigos generados"), tile(n(m.codes.redeemed), "canjeados"), tile(n(m.codes.expired), "vencidos"),
        tile(n(m.rewards.delivered), "premios entregados"), tile(n(m.rewards.bySource.user), "por buzón"), tile(n(m.rewards.bySource.code), "por código")),
      el("div", { class: "tiers" }, ...["ancestral", "mythic", "legendary"].map((k) => {
        const c = el("span", { class: "tierchip" }, el("b", {}, n(m.rewards.byTier[k])), `${LUCK_NAME[k]} ganadas`);
        c.style.setProperty("--tier", LUCK_COLOR[k]); return c;
      })),
      el("p", { class: "hint mt" }, `Modo buzón: ${n(m.rolls.byMode.user)} tiradas · modo código: ${n(m.rolls.byMode.code)} tiradas.`));

    // ---- Acciones: códigos y regalos ----
    const tierOptions = (list) => list.map((k) => el("option", { value: k }, `${LUCK_NAME[k]}${k === "ancestral" ? " 💠" : ""}`));
    const codeTier = el("select", { "aria-label": "Rareza" }, ...tierOptions(["ancestral", "mythic", "legendary"]));
    const codeCount = el("input", { type: "number", min: "1", max: "50", value: "1", "aria-label": "Cantidad" });
    const codeDays = el("input", { type: "number", min: "1", max: "30", value: "7", "aria-label": "Vence en días" });
    const codeOut = el("div");
    const pretty = (c) => `${c.slice(0, 3)}-${c.slice(3, 8)}-${c.slice(8)}`;
    const codeBox = el("section", { class: "box" }, el("h2", {}, "🎟️ Generar códigos"),
      el("p", { class: "hint" }, "Para sorteos o Discord. Un solo uso, no piden nivel ni cuentan para el tope diario. Se canjean en Tienda → Códigos."),
      el("div", { class: "form-actions mt" },
        el("label", { class: "field" }, el("span", {}, "Rareza"), codeTier), el("label", { class: "field" }, el("span", {}, "Cantidad"), codeCount),
        el("label", { class: "field" }, el("span", {}, "Vence en (días)"), codeDays),
        btn("Generar", "btn--yolk", (b) => act(b, () => api("/api/admin/codes", { tier: codeTier.value, count: Number(codeCount.value), days: Number(codeDays.value) }), (o) => `${o.codes.length} código(s) ${LUCK_NAME[o.tier].toLowerCase()} listos.`, (o) => {
          const ta = el("textarea", { class: "wide codes-out", rows: String(Math.min(10, Math.max(2, o.codes.length))), readonly: true, "aria-label": "Códigos generados" }, o.codes.map(pretty).join("\n"));
          codeOut.replaceChildren(ta, el("div", { class: "form-actions mt" }, btn("Copiar todos", "btn--white", async (b2) => {
            try { await navigator.clipboard.writeText(ta.value); b2.textContent = "¡Copiados!"; } catch { ta.select(); b2.textContent = "Cópialos con Ctrl+C"; }
          })));
          refreshTables();
        }))),
      codeOut);

    let giftTarget = null;
    const giftQ = el("input", { class: "wide", placeholder: "Usuario o nombre visible (mín. 3 letras)", maxlength: "32", "aria-label": "Jugador" });
    const giftPicks = el("div", { class: "list" });
    const giftTier = el("select", { "aria-label": "Mascota" }, ...tierOptions(["ancestral", "mythic", "legendary", "epic", "rare", "uncommon", "common"]));
    const giftCount = el("input", { type: "number", min: "1", max: "10", value: "1", "aria-label": "Cantidad" });
    const giftForm = el("div", { hidden: true });
    const giftTo = el("p", { class: "small" });
    const doSearch = async (b) => {
      const q = giftQ.value.trim();
      if (q.length < 3) return flash("Escribe al menos 3 letras.", "bad");
      await act(b, () => api(`/api/players/search?q=${encodeURIComponent(q)}`), null, (r) => {
        giftForm.hidden = true; giftTarget = null;
        giftPicks.replaceChildren(...(r.players.length ? r.players.map((p) => el("article", { class: "item" },
          el("div", { class: "item__head" },
            el("span", { class: "item__title" }, `${p.displayName} `, el("span", { class: "muted small" }, `@${p.name}${p.played ? " · juega Sky Eggs" : " · nunca entró al juego"}`)),
            btn("Elegir", "btn--yolk", () => { giftTarget = p; giftPicks.replaceChildren(); giftTo.textContent = `Para: ${p.displayName} (@${p.name}) · id ${p.userId}`; giftForm.hidden = false; })))) : [empty("No se encontró esa cuenta.")]));
      });
    };
    giftQ.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doSearch(searchBtn); } });
    const searchBtn = btn("Buscar", "btn--white", doSearch);
    giftForm.append(giftTo, el("div", { class: "form-actions" }, el("label", { class: "field" }, el("span", {}, "Mascota"), giftTier), el("label", { class: "field" }, el("span", {}, "Cantidad"), giftCount),
      btn("Enviar al buzón", "btn--yolk", (b) => {
        if (!giftTarget) return;
        const c = Number(giftCount.value);
        const what = `${c} mascota${c > 1 ? "s" : ""} ${PET_NAME[giftTier.value]}${c > 1 && !PET_NAME[giftTier.value].endsWith("n") ? "s" : ""}`;
        if (!window.confirm(`¿Enviar ${what} a @${giftTarget.name}?`)) return;
        return act(b, () => api("/api/admin/gift", { userId: giftTarget.userId, tier: giftTier.value, count: c }),
          (o) => `Enviado: ${what} para @${o.player.name}. ${o.player.played ? "Le llega en menos de un minuto si está conectado." : "Le llegará cuando entre al juego."}`, refreshTables);
      })));
    const giftBox = el("section", { class: "box" }, el("h2", {}, "🎁 Enviar regalo a un jugador"),
      el("p", { class: "hint" }, "Una tirada de mascota de esa rareza en su buzón. Llega aunque no tenga el nivel mínimo y no gasta su tope diario."),
      el("div", { class: "form-actions mt" }, giftQ, searchBtn), giftPicks, giftForm);

    // ---- Premios pendientes: motivo y reenvío ----
    const resend = (b, body, what) => {
      if (!window.confirm(what)) return;
      return act(b, () => api("/api/admin/reward/resend", body), (o) => `${o.resent} premio(s) reenviado(s) como regalo del staff.`, () => show(current));
    };
    const reasonPill = (rs) => pill(rs.code === "soon" ? "approved" : rs.code === "game_old" ? "rejected" : "pending", rs.text);
    const pendBox = el("section", { class: "box" },
      el("div", { class: "box-head" },
        el("div", {}, el("h2", {}, `⏳ Premios pendientes (${n(pend.rewards.length)})`),
          el("p", { class: "hint" }, "El juego los entrega cuando el jugador está conectado y cumple el nivel. «Reenviar» crea una copia nueva como regalo del staff (sin nivel mínimo ni tope) y anula la vieja: no se duplica.")),
        pend.rewards.length ? btn("Reenviar todos los pendientes", "btn--yolk", (b) => resend(b, { allPending: true }, `¿Reenviar los ${pend.rewards.length} premios pendientes como regalo del staff?`)) : null),
      pend.rewards.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--cards" },
        el("thead", {}, el("tr", {}, ...["Fecha", "Jugador", "Rareza", "Por qué sigue pendiente", ""].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...pend.rewards.map((r) => el("tr", {},
          el("td", { "data-label": "Fecha" }, when(r.createdAt)),
          el("td", { "data-label": "Jugador" }, r.name ? `${r.displayName && r.displayName !== r.name ? `${r.displayName} ` : ""}@${r.name}` : `#${r.userId}`, el("span", { class: "sub" }, `nivel ${r.level ?? "?"} · visto ${when(r.lastSeen)}`)),
          el("td", { "data-label": "Rareza" }, tierTag(r.tier)),
          el("td", { "data-label": "Motivo" }, reasonPill(r.reason)),
          el("td", { "data-label": "" }, btn("Reenviar", "btn--white", (b) => resend(b, { ids: [r.id] }, `¿Reenviar esta mascota ${PET_NAME[r.tier]} a ${r.name ? "@" + r.name : "#" + r.userId}?`)))))))) : el("p", { class: "hint" }, "✅ No hay premios pendientes."));

    // ---- Tablas ----
    const tablesBox = el("div");
    const who = (r) => (r.name ? (r.displayName && r.displayName !== r.name ? `${r.displayName} (@${r.name})` : `@${r.name}`) : `#${r.userId}`);
    const paintTables = (mm, cc) => {
      const st = { active: ["pending", "Activo"], redeemed: ["approved", "Canjeado"], expired: ["rejected", "Vencido"] };
      tablesBox.replaceChildren(
        el("div", { class: "split" },
          el("section", { class: "box" }, el("h2", {}, "🧾 Últimos premios"),
            mm.rewards.recent.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--cards" },
              el("thead", {}, el("tr", {}, ...["Fecha", "Jugador", "Rareza", "Origen", "Estado", ""].map((h) => el("th", {}, h)))),
              el("tbody", {}, ...mm.rewards.recent.filter((r) => r.status !== "cancelled").map((r) => el("tr", {},
                el("td", { "data-label": "Fecha" }, when(r.createdAt)), el("td", { "data-label": "Jugador" }, who(r)), el("td", { "data-label": "Rareza" }, tierTag(r.tier)),
                el("td", { "data-label": "Origen", title: r.code || null }, r.source === "admin" ? (r.code ? "Código del panel" : "Regalo del panel") : r.source === "code" ? "Código" : "Buzón"),
                el("td", { "data-label": "Estado" }, r.status === "delivered" ? pill("approved", `Entregado ${when(r.deliveredAt)}`) : r.status === "resent" ? pill("rejected", "Reenviado") : pill("pending", "Pendiente")),
                el("td", { "data-label": "" }, r.status === "pending" || r.status === "delivered" ? btn("Reenviar", "btn--white", (b) => resend(b, { ids: [r.id] },
                  r.status === "delivered" ? `Este premio ya figura entregado. ¿Mandarle OTRA mascota ${PET_NAME[r.tier]} a ${who(r)} (por si no le llegó)?` : `¿Reenviar esta mascota ${PET_NAME[r.tier]} a ${who(r)}?`)) : null)))))) : empty("Todavía no hay premios.")),
          el("section", { class: "box" }, el("h2", {}, "🏆 Quién más ganó (7 días)"),
            mm.rewards.topUsers.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
              el("thead", {}, el("tr", {}, el("th", {}, "Jugador"), el("th", { class: "num-cell" }, "Anc."), el("th", { class: "num-cell" }, "Míticas"), el("th", { class: "num-cell" }, "Leg."), el("th", { class: "num-cell" }, "Total"))),
              el("tbody", {}, ...mm.rewards.topUsers.map((r) => el("tr", {}, el("td", {}, who(r)), el("td", { class: "num-cell" }, n(r.ancestral)), el("td", { class: "num-cell" }, n(r.mythic)), el("td", { class: "num-cell" }, n(r.legendary)), el("td", { class: "num-cell" }, n(r.total)))))))
              : empty("Sin premios en los últimos 7 días."))),
        el("section", { class: "box" }, el("h2", {}, "🎟️ Códigos generados en el panel"),
          cc.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--cards" },
            el("thead", {}, el("tr", {}, ...["Código", "Rareza", "Creado", "Vence", "Estado"].map((h) => el("th", {}, h)))),
            el("tbody", {}, ...cc.map((c) => el("tr", {},
              el("td", { "data-label": "Código" }, el("code", {}, pretty(c.code))), el("td", { "data-label": "Rareza" }, tierTag(c.tier)),
              el("td", { "data-label": "Creado" }, when(c.createdAt)), el("td", { "data-label": "Vence" }, when(c.expiresAt)),
              el("td", { "data-label": "Estado" }, c.status === "redeemed" ? pill("approved", `Canjeado por ${who({ userId: c.redeemedBy, name: c.name, displayName: c.displayName })}`) : pill(...(st[c.status] || ["pending", c.status])))))))) : empty("Todavía no has generado códigos.")));
    };
    async function refreshTables() {
      const [mm, cc] = await Promise.all([api(`/api/admin/metrics?days=${luckDays}`), api("/api/admin/codes")]).catch(() => [null, null]);
      if (mm) paintTables(mm, cc.codes || []);
    }
    paintTables(m, codes);

    const s = m.series;
    root.replaceChildren(head,
      pendBox,
      el("div", { class: "split" }, el("section", { class: "box" }, el("h2", {}, "🎲 Tiradas por rareza"), tiersTbl), prizeBox),
      el("div", { class: "split split--even" },
        el("section", { class: "box" }, el("h2", {}, "📊 Tiradas por día"), dayBars(s.map((d) => ({ day: d.day, v: sumRolls(d) })), "Huevos abiertos en la página")),
        el("section", { class: "box" }, el("h2", {}, "👀 Visitantes por día"), dayBars(s.map((d) => ({ day: d.day, v: d.visitors })), "Visitantes únicos de la página (por día)"))),
      el("div", { class: "split split--even" },
        el("section", { class: "box" }, el("h2", {}, "🎮 Jugadores en el juego"), dayBars(s.map((d) => ({ day: d.day, v: d.players })), "Jugadores conectados al juego por día")),
        el("section", { class: "box" }, el("h2", {}, "🎁 Premios por día"), dayBars(s.map((d) => ({ day: d.day, v: d.rewards })), "Premios ganados por día"))),
      el("div", { class: "split split--even" }, codeBox, giftBox),
      tablesBox);
  }

  // ---------- Administración: Métricas de la página ----------
  // Pedido del dueño 2026-12-08: por dónde navegan, qué hacen, dónde fallan, bots, el gancho de cada sección.
  // Datos de /js/track.js (navegador) y del espejo de nginx (todas las visitas, también bots). API: webstats.js.
  const SECTION_NAME = { portada: "Portada (arriba)", "como-se-juega": "Cómo se juega", "huevos-miticos": "Huevos míticos", huevo: "Prueba tu suerte", creadores: "Carrusel de creadores", discord: "Banda de Discord", footer: "Pie de página" };
  const CLICK_NAME = {
    "play-nav": "▶️ Jugar (barra de arriba)", "play-hero": "▶️ Jugar gratis (portada)", "play-egg": "▶️ Abrir huevos de verdad", "play-footer": "▶️ Jugar (pie)", "play-menu": "▶️ Jugar (menú del celular)",
    "discord-hero": "💬 Discord (portada)", "discord-band": "💬 Discord (banda)", "egg-tap": "🥚 Toque al huevo", "code-copy": "📋 Copiar código",
    "out:roblox.com": "↗️ Salió a Roblox", "out:discord.gg": "↗️ Salió a Discord", "out:discord.com": "↗️ Salió a Discord",
  };
  const clickName = (t) => CLICK_NAME[t] || (t.startsWith("menu:") ? `☰ Menú → ${t.slice(5)}` : t.startsWith("menu-section:") ? `☰ Menú → #${t.slice(13)}` : t.startsWith("link:") ? `🔗 ${t.slice(5)}` : t.startsWith("out:") ? `↗️ ${t.slice(4)}` : t.startsWith("btn:") ? `🔘 ${t.slice(4)}` : t);
  const regionName = (() => { try { const d = new Intl.DisplayNames(["es"], { type: "region" }); return (cc) => (cc && cc !== "—" ? `${d.of(cc) || cc}` : "Desconocido"); } catch { return (cc) => cc; } })();
  const ccFlag = (cc) => (/^[A-Z]{2}$/.test(cc || "") ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) : "🌐");
  let webDays = 7;

  async function webMetrics(root) {
    const d = await api(`/api/admin/web?days=${webDays}`);
    const T = d.totals;
    const refresh = () => show(current);
    const fresh = d.tracking.lastEvent && Date.now() - d.tracking.lastEvent < 6 * 3_600_000;
    const hitsFresh = d.tracking.lastHit && Date.now() - d.tracking.lastHit < 6 * 3_600_000;

    const head = el("section", { class: "box" },
      el("div", { class: "box-head" },
        el("div", {}, el("h2", {}, "📈 Métricas de la página"),
          el("p", { class: "muted small" }, `skyeggs.pro · desde ${d.from} · actualizado ${when(d.generatedAt)} · sin bots en las cifras de personas`)),
        el("div", { class: "form-actions box-head__tools" }, periodSelect(webDays, (v) => { webDays = v; refresh(); }), btn("Actualizar", "btn--white", refresh))),
      el("div", { class: "rules" },
        pill(fresh ? "approved" : "pending", fresh ? "Eventos del navegador: llegando" : "Eventos del navegador: sin datos recientes"),
        pill(hitsFresh ? "approved" : "pending", hitsFresh ? "Visitas de nginx (bots): llegando" : "Visitas de nginx: sin datos recientes"),
        `Último evento ${when(d.tracking.lastEvent)} · última visita vista por nginx ${when(d.tracking.lastHit)}`),
      el("div", { class: "tiles tiles--4" },
        tile(n(T.visitors), "visitantes (únicos por día)"),
        tile(n(T.sessions), `sesiones · ${pct(T.returningRate)} vuelven otro día`),
        tile(n(T.pageviews), `páginas vistas · ${T.sessions ? (T.pageviews / T.sessions).toFixed(1) : "0"} por sesión`),
        tile(secs(T.avgEngagedSec), "tiempo activo medio por sesión"),
        tile(pct(T.bounceRate), "rebote: se van sin tocar nada en < 10 s", T.bounceRate > 0.6 ? "warn" : null),
        tile(pct(T.playRate, 1), `tocan «Jugar» · ${pct(T.discordRate, 1)} van a Discord`, T.playRate > 0.15 ? "good" : null),
        tile(pct(T.interactionRate), `interactúan · bajan ${T.avgScroll}% de la página en promedio`),
        tile(n(T.botHits), `visitas de bots · ${pct(T.botShare)} del tráfico`, T.botShare > 0.5 ? "warn" : null)));

    // ---- Lo más importante, en frases (el "gancho") ----
    const tips = [];
    const homeSec = d.sections.filter((x) => SECTION_NAME[x.id]);
    if (T.sessions) {
      const egg = d.funnel.find((f) => f.key === "egg_seen"), tap = d.funnel.find((f) => f.key === "tap"), open = d.funnel.find((f) => f.key === "open");
      if (d.homeSessions && egg) tips.push(`👀 ${pct(egg.sessions / d.homeSessions)} de quienes entran a la portada llegan a «Prueba tu suerte»${tap && egg.sessions ? `, y de ellos ${pct(tap.sessions / egg.sessions)} tocan el huevo` : ""}.`);
      if (open && tap && tap.sessions && open.sessions / tap.sessions < 0.7) tips.push(`🧱 Solo ${pct(open.sessions / tap.sessions)} de los que tocan el huevo lo abren: muchos se traban al buscar su cuenta (mira «Búsquedas sin resultado» y «Fallos»).`);
      if (T.bounceRate > 0.5) tips.push(`🚪 ${pct(T.bounceRate)} se va sin tocar nada en menos de 10 s: la portada tiene que enganchar antes (título, botón Jugar, huevo).`);
      const weakest = [...homeSec].filter((x) => x.id !== "footer").sort((a, b) => a.reach - b.reach)[0];
      if (weakest && homeSec.length > 2) tips.push(`📉 La sección menos vista de la portada es «${SECTION_NAME[weakest.id]}» (${pct(weakest.reach)} de las visitas llega hasta ella).`);
      const sticky = [...homeSec].sort((a, b) => b.dwellSec - a.dwellSec)[0];
      if (sticky && sticky.dwellSec) tips.push(`🧲 Donde más se quedan: «${SECTION_NAME[sticky.id]}» (${secs(sticky.dwellSec)} de media).`);
      const topClick = d.clicks[0];
      if (topClick) tips.push(`👆 Lo más tocado: ${clickName(topClick.target)} (${n(topClick.n)} veces, ${n(topClick.sessions)} sesiones).`);
      const mobile = d.sources.devices.find((x) => x.k === "móvil");
      if (mobile) tips.push(`📱 ${pct(mobile.n / T.sessions)} de las visitas son desde el celular.`);
      if (d.errors.length) tips.push(`🐞 Hay ${n(d.errors.reduce((a, x) => a + x.n, 0))} errores de JS en ${n(T.sessionsWithErrors)} sesiones: revisa «Errores y fallos».`);
    }
    if (T.botHits) {
      const topBot = d.bots.byName[0];
      tips.push(`🤖 ${pct(T.botShare)} del tráfico son bots${topBot ? `; el que más entra es ${topBot.name} (${n(topBot.hits)} visitas)` : ""}.`);
    }
    const tipsBox = el("section", { class: "box" }, el("h2", {}, "💡 Lo más importante"),
      tips.length ? el("ul", { class: "insights" }, ...tips.map((t) => el("li", {}, t))) : empty("Aún no hay datos suficientes. Vuelve cuando entren visitas con la versión nueva de la página."));

    // ---- Tráfico ----
    const traffic = el("div", { class: "split split--even" },
      el("section", { class: "box" }, el("h2", {}, "🧑 Personas por día"), dayBars(d.series.map((x) => ({ day: x.day, v: x.sessions })), "Sesiones de personas (sin bots)")),
      el("section", { class: "box" }, el("h2", {}, "🤖 Bots por día"), dayBars(d.series.map((x) => ({ day: x.day, v: x.botHits })), "Visitas de bots vistas por nginx")));
    const hours = el("section", { class: "box" }, el("h2", {}, "🕒 A qué hora entran"),
      dayBars(d.hours.map((h) => ({ day: `${String(h.hour).padStart(2, "0")}:00`, label: `${h.hour}h`, v: h.sessions })), "Sesiones por hora del día (hora de Colombia)"));

    // ---- Gancho: embudo y secciones ----
    const f0 = d.funnel[0]?.sessions || 0;
    const funnel = el("section", { class: "box" }, el("h2", {}, "🥚 Embudo de «Prueba tu suerte»"),
      f0 ? el("ol", { class: "funnel" }, ...d.funnel.map((f, i) => {
        const prev = i ? d.funnel[i - 1].sessions : f.sessions;
        const fill = el("span", { class: "funnel__fill" }); fill.style.width = `${Math.max(2, (f.sessions / f0) * 100)}%`;
        return el("li", { class: "funnel__step" },
          el("div", { class: "funnel__top" }, el("span", {}, f.label), el("strong", {}, n(f.sessions))),
          el("span", { class: "funnel__bar" }, fill),
          el("span", { class: "funnel__sub" }, i ? `${pct(prev ? f.sessions / prev : 0)} del paso anterior · ${pct(f.sessions / f0)} del total` : "100 %"));
      })) : empty("Aún nadie entró a la portada en este periodo."),
      d.eggTiers.length ? el("div", { class: "tiers" }, ...d.eggTiers.map((t) => { const c = el("span", { class: "tierchip" }, el("b", {}, n(t.n)), LUCK_NAME[t.tier] || t.tier); c.style.setProperty("--tier", LUCK_COLOR[t.tier] || "#999"); return c; })) : null,
      el("p", { class: "hint mt" }, `Búsquedas de cuenta: ${n(d.searches.total)} · sin resultado: ${n(d.searches.empty)}${d.searches.total ? ` (${pct(d.searches.empty / d.searches.total)})` : ""}.`));
    const sectionsBox = el("section", { class: "box" }, el("h2", {}, "🧭 Hasta dónde llegan en la portada"),
      hlist(homeSec.map((x) => ({ label: SECTION_NAME[x.id], sub: `llegan a los ${secs(x.reachSec)} · se quedan ${secs(x.dwellSec)}`, value: x.reach })), { total: 1, fmtValue: (v) => pct(v), empty: "Sin datos de secciones todavía." }),
      el("h3", { class: "mt" }, "Scroll"),
      hlist(d.scroll.map((x) => ({ label: `Bajaron al ${x.depth}%`, value: x.sessions })), { total: Math.max(1, T.sessions), fmtValue: (v) => `${n(v)} · ${pct(T.sessions ? v / T.sessions : 0)}` }));

    // ---- Navegación: clics y páginas ----
    const clicksBox = el("section", { class: "box" }, el("h2", {}, "👆 Qué tocan más"),
      hlist(d.clicks.map((c) => ({ label: clickName(c.target), sub: `${n(c.sessions)} sesiones · ${c.path || ""}`, value: c.n, title: c.target })), { empty: "Aún no hay clics registrados." }),
      d.misc.length ? el("p", { class: "hint mt" }, d.misc.map((x) => `${x.type === "lang" ? "Idioma" : x.type === "menu" ? "Menú del celular" : x.type === "pick" ? "Eligió cuenta" : x.type}${x.target ? ` (${x.target})` : ""}: ${n(x.n)}`).join(" · ")) : null);
    const pagesBox = el("section", { class: "box" }, el("h2", {}, "📄 Páginas"),
      d.pages.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
        el("thead", {}, el("tr", {}, el("th", {}, "Página"), el("th", { class: "num-cell" }, "Vistas"), el("th", { class: "num-cell" }, "Sesiones"), el("th", { class: "num-cell" }, "Tiempo activo"))),
        el("tbody", {}, ...d.pages.map((p) => el("tr", {}, el("td", {}, el("code", {}, p.path)), el("td", { class: "num-cell" }, n(p.views)), el("td", { class: "num-cell" }, n(p.sessions)), el("td", { class: "num-cell" }, secs(p.avgSeconds))))))) : empty("Sin páginas vistas todavía."),
      el("div", { class: "split split--even mt" },
        el("div", {}, el("h3", {}, "Entran por"), hlist(d.entries.map((x) => ({ label: x.k, value: x.n })))),
        el("div", {}, el("h3", {}, "Se van desde"), hlist(d.exits.map((x) => ({ label: x.k, value: x.n }))))));

    // ---- Origen y dispositivos ----
    const sourcesBox = el("section", { class: "box" }, el("h2", {}, "🌎 De dónde vienen"),
      el("h3", {}, "Países"), hlist(d.sources.countries.map((x) => ({ label: `${ccFlag(x.k)} ${regionName(x.k)}`, value: x.n }))),
      el("h3", { class: "mt" }, "Sitios que los mandan"), hlist(d.sources.referrers.map((x) => ({ label: x.k === "—" ? "Directo / sin referente" : x.k, value: x.n }))),
      d.sources.utm.some((x) => x.k !== "—") ? el("div", {}, el("h3", { class: "mt" }, "Campañas (utm_source)"), hlist(d.sources.utm.filter((x) => x.k !== "—").map((x) => ({ label: x.k, value: x.n })))) : null);
    const devicesBox = el("section", { class: "box" }, el("h2", {}, "📱 Cómo entran"),
      el("h3", {}, "Dispositivo"), hlist(d.sources.devices.map((x) => ({ label: x.k, value: x.n })), { total: Math.max(1, T.sessions), fmtValue: (v) => pct(v / Math.max(1, T.sessions)) }),
      el("h3", { class: "mt" }, "Idioma de la página"), hlist(d.sources.langs.map((x) => ({ label: x.k === "en" ? "Inglés" : x.k === "es" ? "Español" : x.k, value: x.n })), { total: Math.max(1, T.sessions), fmtValue: (v) => pct(v / Math.max(1, T.sessions)) }),
      el("h3", { class: "mt" }, "Navegador"), hlist(d.sources.browsers.map((x) => ({ label: x.k, value: x.n }))),
      el("h3", { class: "mt" }, "Sistema"), hlist(d.sources.os.map((x) => ({ label: x.k, value: x.n }))));

    // ---- Errores y fallos ----
    const vital = (k) => d.vitals.find((v) => v.metric === k);
    const lcp = vital("lcp_ms"), load = vital("load_ms");
    const errorsBox = el("section", { class: "box" }, el("h2", {}, "🐞 Errores y fallos"),
      el("div", { class: "tiles" },
        tile(n(T.sessionsWithErrors), "sesiones con errores de JS", T.sessionsWithErrors ? "warn" : "good"),
        tile(n(d.fails.reduce((a, x) => a + x.n, 0)), "fallos de la API (búsqueda, tirada…)", d.fails.length ? "warn" : "good"),
        tile(lcp ? `${(lcp.avg / 1000).toFixed(1)} s` : "—", "carga visual (LCP medio)", lcp && lcp.avg > 2500 ? "warn" : null),
        tile(load ? `${(load.avg / 1000).toFixed(1)} s` : "—", "carga completa media")),
      el("h3", { class: "mt" }, "Errores de JavaScript"),
      d.errors.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--cards" },
        el("thead", {}, el("tr", {}, ...["Error", "Dónde", "Veces", "Sesiones", "Último"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...d.errors.map((e) => el("tr", {}, el("td", { "data-label": "Error" }, e.message), el("td", { "data-label": "Dónde" }, el("code", {}, `${e.path || ""} ${e.meta || ""}`)),
          el("td", { "data-label": "Veces" }, n(e.n)), el("td", { "data-label": "Sesiones" }, n(e.sessions)), el("td", { "data-label": "Último" }, when(e.last)))))))
        : el("p", { class: "hint" }, "✅ Sin errores de JavaScript en este periodo."),
      el("h3", { class: "mt" }, "Fallos al usar la página"),
      d.fails.length ? hlist(d.fails.map((f) => ({ label: `${f.what === "search" ? "Buscar cuenta" : f.what === "roll" ? "Abrir huevo" : f.what}`, sub: f.code || null, value: f.n }))) : el("p", { class: "hint" }, "✅ Sin fallos registrados."));

    // ---- Bots ----
    const botsBox = el("section", { class: "box" }, el("h2", {}, "🤖 Bots y rastreadores"),
      el("p", { class: "hint" }, "Los ve nginx en cada página pedida (los bots no ejecutan JavaScript). Buscadores e IA ayudan al SEO; los escáneres buscan fallos (p. ej. /wp-login.php) y se pueden ignorar: la página es estática."),
      el("div", { class: "split split--even mt" },
        el("div", {}, el("h3", {}, "Quiénes"), hlist(d.bots.byName.map((b) => ({ label: b.name, sub: `${n(b.ips)} IP · último ${when(b.last)}`, value: b.hits }))),
          d.bots.jsSessions.length ? el("p", { class: "hint mt" }, `Sesiones con JavaScript marcadas como bot: ${d.bots.jsSessions.map((b) => `${b.name} ${n(b.n)}`).join(" · ")}`) : null),
        el("div", {}, el("h3", {}, "Rutas que no existen (escaneos)"), hlist(d.bots.unknown.map((p) => ({ label: p.path, sub: `${n(p.bots)} de bots · ${n(p.ips)} IP`, value: p.hits })), { empty: "Nadie pidió rutas raras.", color: "var(--chicle)" }))),
      el("h3", { class: "mt" }, "Páginas más pedidas (personas + bots)"),
      hlist(d.bots.paths.map((p) => ({ label: p.path, sub: `${n(p.bots)} de bots${p.kind === "unknown" ? " · no existe" : ""}`, value: p.hits }))),
      d.bots.topIps.length ? el("details", { class: "mt" }, el("summary", {}, "IPs que más piden (anónimas)"),
        el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, el("th", {}, "IP (hash)"), el("th", { class: "num-cell" }, "Visitas"), el("th", {}, "Bot"), el("th", {}, "User-agent"))),
          el("tbody", {}, ...d.bots.topIps.map((x) => el("tr", {}, el("td", {}, el("code", {}, x.ip.slice(0, 10))), el("td", { class: "num-cell" }, n(x.hits)), el("td", {}, x.bot || "—"), el("td", { class: "small" }, (x.ua || "—").slice(0, 90)))))))) : null);

    // ---- Últimas sesiones ----
    const recentBox = el("section", { class: "box" }, el("h2", {}, "🕵️ Últimas visitas"),
      el("p", { class: "hint" }, "Anónimas: sin IP ni datos personales. Sirven para ver recorridos reales."),
      d.recent.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--cards" },
        el("thead", {}, el("tr", {}, ...["Cuándo", "Dónde", "Dispositivo", "Entró / salió", "Páginas", "Clics", "Tiempo", "Scroll", "Viene de"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...d.recent.map((x) => el("tr", { class: x.errors ? "is-risk" : null },
          el("td", { "data-label": "Cuándo" }, when(x.at), x.ret ? el("span", { class: "sub" }, "volvió") : null),
          el("td", { "data-label": "Dónde" }, `${ccFlag(x.country)} ${x.country || "—"}`, el("span", { class: "sub" }, x.lang === "en" ? "inglés" : "español")),
          el("td", { "data-label": "Dispositivo" }, x.device || "—", el("span", { class: "sub" }, `${x.browser || ""} · ${x.os || ""}`)),
          el("td", { "data-label": "Entró / salió" }, el("code", {}, x.landing || "—"), x.lastPath && x.lastPath !== x.landing ? el("span", { class: "sub" }, `→ ${x.lastPath}`) : null),
          el("td", { "data-label": "Páginas", class: "num-cell" }, n(x.pages)), el("td", { "data-label": "Clics", class: "num-cell" }, n(x.clicks)),
          el("td", { "data-label": "Tiempo", class: "num-cell" }, secs(x.engaged / 1000)), el("td", { "data-label": "Scroll", class: "num-cell" }, `${x.scroll}%`),
          el("td", { "data-label": "Viene de" }, x.ref || "directo", x.utm ? el("span", { class: "sub" }, `utm: ${x.utm}`) : null, x.errors ? el("span", { class: "sub" }, `🐞 ${x.errors} error(es)`) : null)))))) : empty("Sin visitas todavía."));

    root.replaceChildren(head, tipsBox, traffic,
      el("div", { class: "split" }, funnel, sectionsBox),
      el("div", { class: "split" }, clicksBox, pagesBox),
      hours,
      el("div", { class: "split split--even" }, sourcesBox, devicesBox),
      errorsBox, botsBox, recentBox);
  }

  // Re-vincular el Discord de alguien que perdió el acceso (solo el admin).
  async function adminRelink(body) {
    const { links, accounts } = await api("/api/mod/relink");
    const result = el("div");
    const list = el("div");
    const search = el("input", { class: "wide", placeholder: "Buscar por nombre de Discord o de Roblox…", "aria-label": "Buscar cuenta" });
    const hours = el("select", { "aria-label": "Duración del enlace" }, ...[["6", "6 horas"], ["24", "24 horas"], ["72", "3 días"], ["168", "7 días"]].map(([v, t]) => el("option", { value: v, selected: v === "24" }, t)));
    const note = el("input", { class: "wide", placeholder: "Nota (opcional, queda en el registro)", maxlength: "200" });
    const what = (a) => [a.creator ? `🎥 Creador${a.creator.status === "approved" ? ` (${a.creator.tier})` : " (pendiente)"}` : null, a.staff ? `🛡️ ${a.staff.rank}` : null, a.moderator ? "🔧 Moderador" : null].filter(Boolean).join(" · ");
    const showLink = (r, a) => {
      const input = el("input", { class: "wide", readonly: true, value: r.url, "aria-label": "Enlace privado" });
      input.addEventListener("focus", () => input.select());
      result.replaceChildren(el("div", { class: "notice notice--ok" },
        el("p", {}, el("strong", {}, `Enlace listo para ${a.name}`), ` · vence ${when(r.expiresAt)} · sirve una sola vez.`),
        el("div", { class: "form-actions" }, input, btn("Copiar", "btn--yolk", async (b) => {
          try { await navigator.clipboard.writeText(r.url); b.textContent = "¡Copiado!"; } catch { input.select(); b.textContent = "Selecciónalo y copia (Ctrl+C)"; }
        })),
        el("p", { class: "small muted" }, "Mándaselo por un medio privado. Solo se muestra ahora; si lo pierdes, genera otro (el anterior se cancela). Cuando entre con su Discord nuevo, se mueve todo y el bot cambia los roles.")));
      result.scrollIntoView({ block: "nearest" });
    };
    const makeLink = (a) => async (b) => act(b, async () => {
      const r = await api("/api/mod/relink", { discordId: a.id, hours: Number(hours.value), note: note.value.trim() || undefined });
      showLink(r, a);
      return r;
    }, null, () => refreshLinks());
    const accountRow = (a) => el("tr", {},
      el("td", { "data-label": "Discord actual" }, el("strong", {}, a.name)), el("td", { "data-label": "Roblox" }, a.robloxName || "—"), el("td", { class: "small", "data-label": "En el programa" }, what(a)),
      el("td", {}, btn("Generar enlace", "btn--yolk", makeLink(a))));
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      const shown = accounts.filter((a) => !q || `${a.name} ${a.robloxName || ""}`.toLowerCase().includes(q));
      if (!shown.length) { list.replaceChildren(empty("No hay cuentas con ese nombre.")); return; }
      const head = el("thead", {}, el("tr", {}, el("th", {}, "Discord actual"), el("th", {}, "Roblox"), el("th", {}, "En el programa"), el("th", {}, "")));
      const table = el("table", { class: "tbl tbl--cards" }, head, el("tbody", {}, ...shown.slice(0, 60).map(accountRow)));
      list.replaceChildren(...[el("div", { class: "tbl-wrap" }, table), shown.length > 60 ? el("p", { class: "small muted" }, "Hay más resultados: escribe más letras para afinar.") : null].filter(Boolean));
    };
    const linksBox = el("div");
    const STATUS = { active: ["pending", "Activo"], used: ["approved", "Usado"], revoked: ["rejected", "Cancelado"], expired: ["rejected", "Vencido"] };
    const linkRow = (l) => el("tr", {},
      el("td", { "data-label": "Cuenta vieja" }, el("strong", {}, l.oldName), l.note ? el("span", { class: "sub" }, l.note) : null),
      el("td", { "data-label": "Estado" }, pill(STATUS[l.status][0], STATUS[l.status][1]), l.status === "active" ? el("span", { class: "sub" }, `vence ${when(l.expiresAt)}`) : null),
      el("td", { "data-label": "Nuevo Discord" }, l.newName || "—", l.usedAt ? el("span", { class: "sub" }, when(l.usedAt)) : null),
      el("td", { class: "small nowrap", "data-label": "Creado" }, when(l.createdAt), el("span", { class: "sub" }, l.createdBy.replace(/ \(@.*\)$/, ""))),
      el("td", {}, l.status === "active" ? btn("Cancelar", "btn--red", (b) => act(b, () => api("/api/mod/relink/revoke", { id: l.id }), "Enlace cancelado.", () => refreshLinks())) : null));
    const drawLinks = (rows) => {
      if (!rows.length) { linksBox.replaceChildren(empty("Todavía no has generado enlaces.")); return; }
      const head = el("thead", {}, el("tr", {}, el("th", {}, "Cuenta vieja"), el("th", {}, "Estado"), el("th", {}, "Nuevo Discord"), el("th", {}, "Creado"), el("th", {}, "")));
      linksBox.replaceChildren(el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--cards" }, head, el("tbody", {}, ...rows.map(linkRow)))));
    };
    async function refreshLinks() { drawLinks((await api("/api/mod/relink")).links); }
    search.addEventListener("input", draw);
    body.replaceChildren(
      el("ol", { class: "list-plain small" },
        el("li", {}, "Elige la cuenta de Discord que la persona ya no puede usar y genera el enlace. Es de un solo uso y vence solo."),
        el("li", {}, "La persona lo abre, elige su Discord NUEVO en la pantalla de Discord (si le sale su cuenta vieja, que toque «¿No eres tú?») y listo."),
        el("li", {}, "Se mueve todo: creador o staff, rango, evidencias, bonos, metas, su cuenta de Roblox y el rol de moderador. El bot quita los roles de la cuenta vieja y los pone en la nueva (si aún no está en el servidor, se ponen al unirse)."),
        el("li", {}, "No se puede usar con un Discord nuevo que ya tenga su propio progreso, ni con cuentas de admin.")),
      el("div", { class: "form-actions" }, search, hours, note), result, list,
      el("h3", {}, "Enlaces recientes"), linksBox);
    draw(); drawLinks(links);
  }

  async function adminDiscord(body) {
    const uid = el("input", { placeholder: "ID de Discord de un usuario (opcional)", inputmode: "numeric", maxlength: "25" });
    const out = el("div");
    const run = async (b) => {
      b.disabled = true;
      out.replaceChildren(el("p", { class: "small muted" }, "Comprobando…"));
      try {
        const r = await api(`/api/mod/discord/check${uid.value.trim() ? `?userId=${encodeURIComponent(uid.value.trim())}` : ""}`);
        out.replaceChildren(el("div", { class: `notice ${r.ok ? "notice--ok" : "notice--bad"}` }, r.ok ? "✅ Todo listo: el bot puede poner y quitar los roles." : "❌ Hay algo por arreglar (mira la primera línea en rojo)."),
          el("ul", { class: "checks" }, ...r.checks.map((c) => el("li", { class: c.ok ? "ok" : "bad" }, el("strong", {}, `${c.ok ? "✔" : "✖"} ${c.label}`), c.detail ? el("span", { class: "small muted" }, ` — ${c.detail}`) : null))));
      } catch (e) { out.replaceChildren(el("div", { class: "notice notice--bad" }, errText(e))); } finally { b.disabled = false; }
    };
    body.replaceChildren(
      el("ol", { class: "list-plain small" },
        el("li", {}, "Un error 404 al poner un rol casi siempre es que el bot no está en el servidor (código 10004) o que ese usuario ya salió del servidor (10007)."),
        el("li", {}, "403 = al bot le falta «Gestionar roles» o su rol está por debajo del rol que intenta poner."),
        el("li", {}, "Para leer quién tiene rol de staff en Discord, activa «Server Members Intent» en la pestaña Bot de tu app.")),
      el("div", { class: "form-actions" }, uid, btn("Comprobar", "btn--yolk", run)), out);
    body.parentElement.after(await botStatusBox());
  }

  // Anuncios de videos, alertas de huevos, botones e imágenes del juego.
  async function botStatusBox() {
    const box = el("section", { class: "box" }, el("h2", {}, "📣 Anuncios, alertas y botones"));
    let st;
    try { st = await api("/api/mod/bot/status"); } catch (e) { box.append(el("div", { class: "notice notice--bad" }, errText(e))); return box; }
    const ch = (id) => (id ? el("code", {}, `#${id}`) : "—");
    const check = (ok, label, detail) => el("li", { class: ok ? "ok" : "bad" }, el("strong", {}, `${ok ? "✔" : "✖"} ${label}`), detail ? el("span", { class: "small muted" }, " — ", detail) : null);
    box.append(el("ul", { class: "checks" },
      check(st.bot, "Bot conectado (DISCORD_BOT_TOKEN)", st.bot ? null : "sin token no hay anuncios ni alertas"),
      check(st.interactions, "Botones activos (DISCORD_PUBLIC_KEY + Interactions Endpoint URL)", st.interactions ? "funcionan 🚪 Unirse, 🔔 Egg Ping, ❤️ Me gusta y 📺 Más del creador" : el("span", {}, "pon la Public Key en el .env y en el Developer Portal la URL ", el("code", {}, st.interactionsUrl))),
      check(true, "Canal de videos aprobados", el("span", {}, ch(st.videoChannel), st.videoPingRole ? " · avisa a " : " · sin rol de aviso (DISCORD_ROLE_VIDEO_PING)", st.videoPingRole ? ch(st.videoPingRole) : null)),
      check(true, "Canal de alertas de huevos", el("span", {}, ch(st.eggChannel), " · ping a ", ch(st.eggPingRole), " · texto en inglés; los botones responden en el idioma de cada persona")),
      check(st.assets.total > 0, `Imágenes del juego guardadas: ${st.assets.saved || 0} de ${st.assets.total || 0}`, st.assets.total ? `${st.assets.apiKey ? "con ROBLOX_API_KEY (originales)" : "sin ROBLOX_API_KEY: miniaturas públicas (las privadas fallan)"}${st.assets.errors ? ` · ${st.assets.errors} con error` : ""}` : "vacío: el catálogo llega cuando arranca un servidor del juego publicado (no hace falta tocar nada)")));
    const acts = el("div", { class: "form-actions" },
      isAdmin() ? btn("🥚 Probar alerta de huevo", "btn--yolk", (b) => act(b, () => api("/api/mod/bot/test-egg", {}), "Alerta de prueba enviada al canal de huevos (sale como [STUDIO]).", () => show(current))) : null,
      isAdmin() ? btn("🔴 Probar alerta de huevo Mythic", "btn--white", (b) => act(b, () => api("/api/mod/bot/test-egg", { mythic: true }), "Alerta Mythic de prueba enviada (roja, con el aviso de huevo frágil).", () => show(current))) : null,
      isAdmin() ? btn("🖼️ Volver a bajar las imágenes", "btn--white", (b) => act(b, () => api("/api/mod/assets/sync", { force: true }), (o) => (o.started ? `Bajando ${o.total} imágenes en segundo plano. Vuelve en un minuto.` : "Todavía no hay catálogo: lo manda cada servidor del juego al arrancar (hace falta la versión publicada). Cuando entre alguien al juego, las imágenes se bajan solas."), () => setTimeout(() => show(current), 1500))) : null);
    box.append(acts);
    const when2 = (t) => (t ? ago(t) : "—");
    box.append(el("h3", {}, "Últimas alertas de huevos"), st.alerts.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
      el("thead", {}, el("tr", {}, ...["", "Huevo", "Isla", "Estado", "Discord", "Cuándo", ""].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...st.alerts.map((x) => el("tr", {}, el("td", {}, `#${x.id}`), el("td", {}, x.asset, x.studio ? el("span", { class: "sub" }, "prueba") : null), el("td", {}, x.place || "—"),
        el("td", {}, { active: "🟢 en el mapa", grabbed: `✅ ${x.grabbed_by_name || ""}`, gone: "⌛ se fue" }[x.status] || x.status),
        el("td", {}, x.posted ? pill("approved", "Publicada") : pill("rejected", "No salió"), x.post_error ? el("span", { class: "sub" }, x.post_error) : null),
        el("td", { class: "nowrap" }, when2(x.created_at)),
        el("td", { class: "actions-cell" }, btn("Reenviar", "btn--white", (b) => act(b, () => api("/api/mod/bot/resend-egg", { id: x.id }), (o) => (o.sent ? "Reenviada con el formato actual (se borró el mensaje anterior)." : `No salió: ${o.reason}`), () => show(current)))))))))
      : empty("Todavía no hay alertas. Llegan cuando nace un huevo absurdo en el juego publicado."));
    box.append(el("h3", {}, "Últimos videos aprobados"), st.videos.length ? el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
      el("thead", {}, el("tr", {}, el("th", {}, "Video"), el("th", {}, "Red"), el("th", { class: "num-cell" }, "Vistas"), el("th", {}, "Discord"), el("th", {}, ""))),
      el("tbody", {}, ...st.videos.map((v) => el("tr", {}, el("td", {}, link(v.url, v.title || "abrir")), el("td", {}, v.platform), el("td", { class: "num-cell" }, n(v.views)),
        el("td", {}, v.posted ? pill("approved", "Anunciado") : pill("pending", "Sin anunciar"), v.announce_error ? el("span", { class: "sub" }, v.announce_error) : null),
        el("td", { class: "actions-cell" }, btn(v.posted ? "Reenviar" : "Anunciar", "btn--white", (b) => act(b, () => api("/api/mod/bot/announce-video", { id: v.id, resend: Boolean(v.posted) }), (o) => (o.sent ? (v.posted ? "Reenviado con el formato actual (se borró el anuncio anterior)." : "Anunciado en Discord.") : `No salió: ${o.reason}`), () => show(current)))))))))
      : empty("Todavía no hay videos aprobados."));
    return box;
  }

  // ---------- Inicio por rol ----------
  const PRIO = { 1: ["urgent", "Urgente"], 2: ["high", "Importante"], 3: ["low", "Cuando puedas"] };
  async function homeDashboard(u) {
    const h = await api("/api/home");
    const out = [];
    const hello = el("div", { class: "box hero-card home-hero" },
      el("div", {}, el("p", { class: "small muted" }, new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })),
        el("h2", {}, `Hola, ${u.globalName || u.username}`),
        el("p", { class: "muted" }, h.items.length ? `Tienes ${h.items.length} cosa(s) pendiente(s)${h.items.some((i) => i.priority === 1) ? ", empieza por las urgentes." : "."}` : "Todo al día. ¡Buen trabajo!")),
      h.me ? el("div", { class: "hero-card__stats" },
        tile(h.me.week.met ? "✔" : `${String(h.me.week.totalHours).replace(".", ",")}/${h.me.week.targetHours} h`, "cuota de la semana", h.me.week.met ? "good" : null),
        tile(`${h.me.month.percent}%`, "cuotas obligatorias", h.me.month.complete ? "good" : h.me.month.percent < 50 ? "warn" : null),
        tile(`${h.me.month.performance}%`, "desempeño", h.me.month.performance >= 75 ? "good" : null),
        tile(String(h.me.strikes), "meses sin cumplir", h.me.strikes ? "warn" : null)) : null);
    out.push(hello);
    if (!u.roles.inGuild) out.push(el("div", { class: "notice" }, "No estás en el Discord de Sky Eggs. Únete y vuelve a entrar para que podamos ver tus roles. ",
      el("a", { href: "https://discord.gg/sTgtR7KdGQ", target: "_blank", rel: "noopener" }, "Unirme al Discord")));
    if (h.items.length) out.push(el("div", { class: "box" }, el("h2", {}, "Pendientes"),
      el("ul", { class: "todo" }, ...h.items.map((i) => {
        const [cls, label] = PRIO[i.priority];
        return el("li", { class: `todo__item todo--${cls}` },
          el("span", { class: "todo__icon", "aria-hidden": "true" }, i.icon),
          el("div", { class: "todo__body" }, el("div", { class: "todo__head" }, el("strong", {}, i.title), i.count ? el("span", { class: "count" }, String(i.count)) : null, el("span", { class: `prio prio--${cls}` }, label)),
            i.detail ? el("p", { class: "small muted" }, i.detail) : null),
          el("a", { class: "btn btn--mini btn--white", href: `#${i.page}` }, "Ir"));
      }))));
    if (h.quick.length) out.push(el("div", { class: "box" }, el("h2", {}, "Accesos rápidos"),
      el("div", { class: "quick" }, ...h.quick.map((q) => el("a", { class: "quick__btn", href: `#${q.page}` }, el("span", { "aria-hidden": "true" }, q.icon), q.label)))));
    if (h.team) out.push(el("div", { class: "box" }, el("h2", {}, "El equipo ahora"),
      el("div", { class: "tiles" }, tile(`${h.team.online}/${h.team.total}`, "staff conectado", h.team.online ? "good" : "warn"),
        tile(`${h.team.weekMet}/${h.team.total}`, "con la cuota de la semana"), tile(String(h.team.atRisk), "en riesgo este mes", h.team.atRisk ? "warn" : null),
        tile(String(h.team.reportsOpen), "reportes abiertos", h.team.reportsOpen ? "warn" : null)),
      h.team.onlineNow.length ? el("p", { class: "small" }, "En el juego: ", ...h.team.onlineNow.flatMap((m, i) => [i ? ", " : "", rankPill(m.rank), ` ${m.name}`])) : el("p", { class: "small muted" }, "Nadie del staff está en el juego ahora.")));
    return out;
  }

  const checksList = (checks) => el("ul", { class: "checks" }, ...checks.map((c) => el("li", { class: c.ok ? "ok" : "bad" }, el("strong", {}, `${c.ok ? "✔" : "✖"} ${c.label}`), c.detail ? el("span", { class: "small muted" }, ` — ${c.detail}`) : null)));
  const h1 = (v) => String(v).replace(".", ",");

  // Cuota semanal: barra apilada juego + Discord con la meta y el mínimo en el juego.
  function weekCard(w, title) {
    const max = Math.max(w.targetHours, w.totalHours, 0.1);
    const g = el("div", { class: "qbar__game", "data-w": (w.gameHours / max) * 100, title: `Juego: ${h1(w.gameHours)} h` });
    const d = el("div", { class: "qbar__discord", "data-w": (w.discordHours / max) * 100, title: `Discord: ${h1(w.discordHours)} h` });
    const goal = el("div", { class: "qbar__goal", "data-l": (w.targetHours / max) * 100 }, el("span", {}, `${h1(w.targetHours)} h`));
    const min = el("div", { class: "qbar__min", "data-l": (w.minGameHours / max) * 100, title: `Mínimo en el juego: ${h1(w.minGameHours)} h` });
    const box = el("div", { class: "box" },
      el("div", { class: "item__head" }, el("h2", {}, title), w.excused ? pill("approved", "Excusada") : w.met ? pill("approved", "Cumplida") : pill("pending", `Faltan ${h1(w.missingHours || w.missingGameHours)} h`)),
      el("p", { class: "small muted" }, `Semana del ${w.start.split("-").reverse().join("/")} al ${w.end.split("-").reverse().join("/")}. Cuentan las horas activo en el juego (el AFK no) y lo que escribes en el Discord. Esta semana te piden ${h1(w.requiredGameHours)} h en el juego: baja cuanto más ayudes en Discord, hasta un mínimo de ${h1(w.minGameHours)} h.`),
      el("div", { class: "qbar", role: "img", "aria-label": `${h1(w.gameHours)} h en el juego y ${h1(w.discordHours)} h en Discord de ${h1(w.targetHours)} h` }, g, d, min, goal),
      el("div", { class: "legend" }, el("span", { class: "legend__p" }, `Juego ${h1(w.gameHours)} h`), el("span", { class: "legend__s" }, `Discord ${h1(w.discordHours)} h`), el("span", { class: "legend__m" }, `Mínimo en el juego ${h1(w.minGameHours)} h`)));
    requestAnimationFrame(() => {
      for (const b of box.querySelectorAll("[data-w]")) b.style.width = `${b.dataset.w}%`;
      for (const b of box.querySelectorAll("[data-l]")) b.style.left = `${Math.min(100, b.dataset.l)}%`;
    });
    return box;
  }
  function weeksBlock(p) {
    if (!p.weeks?.length) return null;
    return el("div", { class: "box" }, el("h2", {}, `Semanas de ${p.month}`),
      el("div", { class: "weeks" }, ...p.weeks.map((w) => el("div", { class: `wk${w.met ? " is-met" : ""}${w.current ? " is-current" : ""}${!w.ended && !w.current ? " is-future" : ""}` },
        el("strong", {}, `${w.start.slice(8)}/${w.start.slice(5, 7)}`),
        el("span", {}, w.excused ? "Excusada" : w.met ? "✔ Cumplida" : w.current ? `${h1(w.totalHours)}/${h1(w.targetHours)} h` : w.ended ? `✖ ${h1(w.totalHours)} h` : "—"),
        el("span", { class: "small muted" }, `${h1(w.gameHours)} juego · ${h1(w.discordHours)} Discord`)))));
  }

  // ---------- Excusas ----------
  // Las fechas llegan como "AAAA-MM-DD" (hora de Colombia): se arman en local para que no se corran un día.
  const ymd = (d) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd); };
  const ymdKey = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  const xLocale = () => (window.SE?.lang === "en" ? "en-US" : "es-CO");
  const tr = (es, en) => (window.SE?.t ? window.SE.t(es, en) : es);
  const dayText = (d) => ymd(d).toLocaleDateString(xLocale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const dayFull = (d) => { const t = dayText(d); return t[0].toUpperCase() + t.slice(1); };
  const daySpan = (from, to) => Math.round((ymd(to) - ymd(from)) / 86_400_000) + 1;
  const monthName = (m) => ymd(`${m}-01`).toLocaleDateString(xLocale(), { month: "long", year: "numeric" });
  const awayOf = (x) => [x.awayFrom ?? x.away_from ?? null, x.awayTo ?? x.away_to ?? null];
  const excuseTitle = (x) => (x.scope === "week"
    ? tr(`Semana del ${dayText(x.range.from)}`, `Week of ${dayText(x.range.from)}`)
    : tr(`Mes de ${monthName(x.period)}`, `Month of ${monthName(x.period)}`));
  // Rango grande y claro: desde → hasta · N días.
  const rangeBox = (from, to, label) => el("div", { class: "daterange" },
    label ? el("span", { class: "daterange__label" }, label) : null,
    el("span", { class: "daterange__day" }, el("small", {}, tr("Desde", "From")), dayFull(from)),
    el("span", { class: "daterange__arrow", "aria-hidden": "true" }, "→"),
    el("span", { class: "daterange__day" }, el("small", {}, tr("Hasta", "To")), dayFull(to)),
    el("span", { class: "daterange__days" }, tr(`${daySpan(from, to)} día(s)`, `${daySpan(from, to)} day(s)`)));
  const X_STATUS = { pending: "En revisión", approved: "Aprobada", rejected: "Rechazada" };
  // Ficha de una excusa: periodo que cubre, días de ausencia, motivo, prueba y revisión.
  const excuseDetail = (x, extra = []) => {
    const [af, at] = awayOf(x);
    const rows = [];
    const add = (k, v) => { if (v != null && v !== "") rows.push(el("div", { class: "kv" }, el("dt", {}, k), el("dd", {}, v))); };
    add(tr("Cubre", "Covers"), rangeBox(x.range.from, x.range.to, x.scope === "week" ? tr("Semana completa", "Whole week") : tr("Mes completo", "Whole month")));
    add(tr("Días de ausencia", "Days away"), af ? rangeBox(af, at) : el("span", { class: "muted" }, tr("No indicó días exactos", "No exact days given")));
    add(tr("Motivo", "Reason"), x.reason);
    if (x.url) add(tr("Prueba", "Proof"), link(x.url, tr("Ver prueba", "View proof")));
    add(tr("Enviada", "Sent"), when(x.createdAt ?? x.created_at));
    const by = x.reviewedBy ?? x.reviewed_by, note = x.reviewNote ?? x.review_note;
    if (by || note) add(tr("Respuesta", "Response"), `${by ? `${by}: ` : ""}${note || ""}`);
    const ed = x.editedAt ?? x.edited_at;
    if (ed) add(tr("Editada", "Edited"), `${x.edited_by ? `${x.edited_by} · ` : ""}${when(ed)}`);
    for (const [k, v] of extra) add(k, v);
    return el("dl", { class: "kvs" }, ...rows);
  };
  // Dos fechas opcionales limitadas al periodo (min/max) y con aviso si van al revés.
  const awayInputs = (range, from = "", to = "") => {
    const a = el("input", { type: "date", name: "awayFrom", value: from || "", min: range.from, max: range.to });
    const b = el("input", { type: "date", name: "awayTo", value: to || "", min: range.from, max: range.to });
    a.addEventListener("change", () => { if (a.value && (!b.value || b.value < a.value)) b.value = a.value; b.min = a.value || range.from; });
    const setRange = (r) => { for (const i of [a, b]) { i.min = r.from; i.max = r.to; if (i.value && (i.value < r.from || i.value > r.to)) i.value = ""; } };
    const row = el("div", { class: "row" }, el("label", {}, tr("Ausente desde (opcional)", "Away from (optional)"), a), el("label", {}, tr("Ausente hasta (opcional)", "Away until (optional)"), b));
    const check = () => {
      if (!a.value && !b.value) return true;
      if (!a.value || !b.value) { flash(tr("Pon las dos fechas de ausencia o déjalas vacías.", "Fill in both away dates or leave them empty."), "bad"); return false; }
      if (b.value < a.value) { flash(tr("La fecha «hasta» va antes de «desde».", "The “until” date is before “from”."), "bad"); return false; }
      return true;
    };
    return { row, a, b, setRange, check };
  };

  async function staffExcuses(s) {
    const st = await api("/api/staff/me");
    if (!st.current) return s.replaceChildren(el("div", { class: "notice" }, "Todavía no tienes un rango de staff activo."));
    const r = st.excuseRules;
    const opts = st.excuseOptions;
    const short = (d) => ymd(d).toLocaleDateString(xLocale(), { weekday: "short", day: "numeric", month: "short" });
    const kind = el("select", { name: "kind" }, ...opts.map((o) => el("option", { value: o.key, disabled: !o.open, selected: o.key === "month:previous" ? Boolean(st.removalDueAt) && o.open : false },
      `${tr(o.label, { "Esta semana": "This week", "La semana pasada": "Last week", "Este mes": "This month", "El mes pasado": "Last month" }[o.label])} (${short(o.from)} → ${short(o.to)})${o.open ? "" : tr(" · plazo vencido", " · deadline passed")}`)));
    const preview = el("div");
    const away = awayInputs(opts[0]);
    const paintPreview = () => {
      if (!kind.value || kind.selectedOptions[0]?.disabled) kind.value = opts.find((x) => x.open).key;
      const o = opts.find((x) => x.key === kind.value);
      away.setRange(o);
      preview.replaceChildren(...[rangeBox(o.from, o.to, tr("Esta excusa cubre", "This excuse covers")),
        o.until ? el("p", { class: "small muted" }, tr(`Puedes pedirla hasta el ${new Date(o.until).toLocaleDateString(xLocale(), { dateStyle: "long" })}.`, `You can request it until ${new Date(o.until).toLocaleDateString(xLocale(), { dateStyle: "long" })}.`)) : null].filter(Boolean));
    };
    kind.addEventListener("change", paintPreview);
    paintPreview();
    const form = el("form", { class: "form" },
      el("div", { class: "row" }, el("label", {}, "¿Qué no vas a poder (o no pudiste) cumplir?", kind)),
      preview,
      el("p", { class: "small muted" }, tr("Si solo faltas unos días, márcalos: así quien revisa sabe exactamente cuándo no estás.", "If you're only away a few days, mark them so the reviewer knows exactly when you're out.")),
      away.row,
      el("label", {}, "Motivo", el("textarea", { name: "reason", required: true, maxlength: "800", rows: "3", placeholder: "Ej.: exámenes finales, viaje sin internet, enfermedad…" })),
      el("label", {}, "Prueba o enlace (opcional)", el("input", { name: "url", type: "url", placeholder: "https://…" })),
      el("div", { class: "form-actions" }, el("button", { class: "btn btn--yolk", type: "submit" }, "Enviar excusa")));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!away.check()) return;
      const f = new FormData(form);
      const [scope, which] = String(f.get("kind")).split(":");
      act(e.submitter, () => api("/api/staff/excuse", { scope, which, reason: f.get("reason"), url: f.get("url"), awayFrom: f.get("awayFrom"), awayTo: f.get("awayTo") }), "Excusa enviada. Un rango superior la revisará.", () => show("staff-excusas"));
    });
    // Mis excusas: tarjetas con el rango claro; las que siguen en revisión se pueden corregir.
    const mine = st.excuses.map((x) => {
      const box = el("div");
      const edit = (editBtn) => {
        editBtn.hidden = true;
        const [af, at] = awayOf(x);
        const aw = awayInputs(x.range, af, at);
        const reason = el("textarea", { required: true, maxlength: "800", rows: "3" }); reason.value = x.reason;
        const url = el("input", { type: "url", placeholder: "https://…", value: x.url || "" });
        box.replaceChildren(el("div", { class: "form" }, aw.row, el("label", {}, tr("Motivo", "Reason"), reason), el("label", {}, tr("Prueba o enlace (opcional)", "Proof or link (optional)"), url),
          el("div", { class: "form-actions" },
            btn(tr("Guardar cambios", "Save changes"), "btn--yolk", (b) => { if (aw.check()) act(b, () => api("/api/staff/excuse/edit", { id: x.id, reason: reason.value, url: url.value, awayFrom: aw.a.value, awayTo: aw.b.value }), tr("Excusa actualizada.", "Excuse updated."), () => show("staff-excusas")); }),
            btn(tr("Cancelar", "Cancel"), "btn--white", () => { editBtn.hidden = false; box.replaceChildren(excuseDetail(x)); }))));
      };
      box.append(excuseDetail(x));
      return el("article", { class: "item" },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `📝 ${excuseTitle(x)}`), pill(x.status, X_STATUS[x.status])),
        box,
        x.status === "pending" ? el("div", { class: "item__actions" }, btn(tr("Editar", "Edit"), "btn--white", edit)) : null);
    });
    s.replaceChildren(...[
      st.removalDueAt ? el("div", { class: "notice notice--bad" }, `Sales del staff el ${new Date(st.removalDueAt).toLocaleDateString("es-CO", { dateStyle: "long" })} si no te aprueban una excusa del mes pasado. Mientras esté en revisión no se aplica.`) : null,
      el("div", { class: "box" }, el("h2", {}, "Presentar una excusa"),
        el("p", { class: "muted" }, `Si una semana o un mes no puedes cumplir, cuéntalo aquí. Si la aprueban, esa semana cuenta como cumplida o ese mes no suma falta, y mantienes tu rango. Tienes ${r.days} días después del cierre de mes para excusar el mes pasado. Excusas aprobadas este año: ${r.usedThisYear} de ${r.maxPerYear}.`), form),
      el("div", { class: "box" }, el("h2", {}, "Mis excusas"),
        el("p", { class: "small muted" }, tr("Mientras una excusa está en revisión puedes corregir el motivo, la prueba y los días.", "While an excuse is under review you can fix the reason, proof and days.")),
        mine.length ? el("div", { class: "list" }, ...mine) : empty("No has presentado excusas."))].filter(Boolean));
  }

  async function staffExcuseReview(body) {
    const { excuses } = await api("/api/mod/staff/excuses");
    body.replaceChildren(excuses.length ? el("div", { class: "list" }, ...excuses.map((x) => {
      const note = noteInput("Respuesta (obligatoria si rechazas)");
      return el("article", { class: `item${x.removal_due_at ? " item--urgent" : ""}` },
        el("div", { class: "item__head" }, el("span", { class: "item__title" }, `📝 ${userLine(x.user)} · ${excuseTitle(x)}`), rankPill(x.rank)),
        el("p", { class: "item__meta" }, `${x.strikes} mes(es) sin cumplir`,
          x.removal_due_at ? el("strong", {}, ` · sale del staff el ${new Date(x.removal_due_at).toLocaleDateString("es-CO")} si se rechaza`) : ""),
        excuseDetail(x),
        el("div", { class: "item__actions" }, note,
          btn("Aprobar", "btn--green", (b) => act(b, () => api("/api/mod/staff/excuse", { id: x.id, action: "approve", note: note.value }), "Excusa aprobada: mantiene su rango.", refreshMod)),
          btn("Rechazar", "btn--red", (b) => { if (!note.value.trim()) return flash("Escribe el motivo en la respuesta.", "bad"); act(b, () => api("/api/mod/staff/excuse", { id: x.id, action: "reject", note: note.value }), "Excusa rechazada.", refreshMod); })));
    })) : empty("No hay excusas por revisar."));
  }

  // Todas las excusas (cualquier estado). Moderator Jr+ ve las de rangos inferiores; el Admin, todas y las edita.
  // Admin: sumar puntos a mano a cualquier tarea y mes (p. ej. a quien no pudo adjuntar su evidencia).
  async function staffPoints(body) {
    const info = await api("/api/mod/staff/points");
    const RANK = { Helper: "Helper", ModeratorJr: "Moderator Jr", Moderator: "Moderator" };
    const TASK = Object.fromEntries(info.tasks.map((t) => [t.key, t]));
    const monthLabel = (m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
    const form = el("form", { class: "form" },
      el("div", { class: "row" },
        el("label", {}, "Miembro del staff", el("select", { name: "discordId", required: true },
          el("option", { value: "" }, "Elige…"), ...info.staff.map((s) => el("option", { value: s.discordId }, `${s.name}${s.roblox ? ` · @${s.roblox}` : ""} (${RANK[s.rank] || s.rank})`)))),
        el("label", {}, "Mes", el("select", { name: "month" }, ...info.months.map((m, i) => el("option", { value: m }, `${monthLabel(m)}${i === 0 ? " (este mes)" : ""}`))))),
      el("div", { class: "row" },
        el("label", {}, "Tarea", el("select", { name: "task" }, ...info.tasks.map((t) => el("option", { value: t.key }, `${t.name}${t.track === "auto" ? " (automática)" : ""}`)))),
        el("label", {}, "Puntos a sumar", el("input", { name: "amount", type: "number", min: "1", max: "500", value: "1", required: true }))),
      el("label", {}, "Enlace a la prueba (opcional)", el("input", { name: "url", type: "url", placeholder: "https://…" })),
      el("label", {}, "Captura (opcional)", el("input", { name: "file", type: "file", accept: "image/*" })),
      el("label", {}, "Motivo (lo ve el miembro en sus evidencias)", el("textarea", { name: "note", maxlength: "600", rows: "2", placeholder: "Evidencia que no pudo adjuntar por el error de la página" })),
      el("div", { class: "form-actions" }, el("button", { class: "btn btn--yolk", type: "submit" }, "Sumar puntos")));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(form);
      act(e.submitter, async () => {
        let file = null;
        const img = f.get("file");
        if (img && img.size) file = await uploadImage(img);
        return api("/api/mod/staff/points", { discordId: f.get("discordId"), month: f.get("month"), task: f.get("task"), amount: Number(f.get("amount")), url: f.get("url"), note: f.get("note"), file });
      }, (o) => `Puntos sumados a ${monthLabel(o.month)}.${o.strikeCleared ? " Ese mes ya se cumple: se le quitó la falta." : ""}`, () => show("admin-staff-puntos"));
    });
    const rows = info.grants.map((g) => el("tr", {},
      el("td", {}, when(g.createdAt)), el("td", {}, g.name), el("td", {}, monthLabel(g.month)), el("td", {}, TASK[g.task]?.name || g.task),
      el("td", {}, String(g.approved)), el("td", { class: "small" }, g.note || ""),
      el("td", {}, g.status === "approved"
        ? btn("Quitar", "btn--white", (b) => { if (confirm(`¿Quitar ${g.approved} punto(s) a ${g.name}?`)) act(b, () => api("/api/mod/staff/points/revoke", { id: g.id }), "Puntos quitados.", () => show("admin-staff-puntos")); })
        : pill("rejected", "Quitado"))));
    body.append(
      el("div", { class: "box" }, el("h2", {}, "Sumar puntos"), form),
      el("div", { class: "box" }, el("h2", {}, "Puntos sumados a mano"),
        rows.length ? el("table", { class: "tbl" }, el("thead", {}, el("tr", {}, ...["Fecha", "Miembro", "Mes", "Tarea", "Puntos", "Motivo", ""].map((h) => el("th", {}, h)))), el("tbody", {}, ...rows))
          : empty("Todavía no sumaste puntos a mano.")));
  }

  async function staffExcusesAll(body) {
    const status = el("select", { "aria-label": "Estado" }, el("option", { value: "" }, "Todos los estados"), ...Object.entries(X_STATUS).map(([k, v]) => el("option", { value: k }, v)));
    const scope = el("select", { "aria-label": "Tipo" }, el("option", { value: "" }, "Semanas y meses"), el("option", { value: "week" }, "Solo semanas"), el("option", { value: "month" }, "Solo meses"));
    const month = el("input", { type: "month", "aria-label": "Mes" });
    const q = el("input", { type: "search", placeholder: "Buscar por nombre, motivo o fecha…", "aria-label": "Buscar" });
    const list = el("div");
    const editor = (x, slot, editBtn) => {
      editBtn.hidden = true;
      const sc = el("select", {}, el("option", { value: "week", selected: x.scope === "week" }, "Semana"), el("option", { value: "month", selected: x.scope === "month" }, "Mes"));
      const wk = el("input", { type: "date", value: x.scope === "week" ? x.period : "" });
      const mo = el("input", { type: "month", value: x.scope === "month" ? x.period : x.period.slice(0, 7) });
      const [af, at] = awayOf(x);
      const aw = awayInputs(x.range, af, at);
      const reason = el("textarea", { maxlength: "800", rows: "3" }); reason.value = x.reason;
      const url = el("input", { type: "url", value: x.url || "", placeholder: "https://…" });
      const st = el("select", {}, ...Object.entries(X_STATUS).map(([k, v]) => el("option", { value: k, selected: k === x.status, disabled: x.status === "approved" && k !== "approved" }, v)));
      const note = el("input", { class: "wide", maxlength: "500", value: x.review_note || "", placeholder: "Respuesta (obligatoria si queda rechazada)" });
      const preview = el("div");
      // La semana siempre empieza en lunes: cualquier día elegido se lleva al lunes de esa semana.
      const period = () => {
        if (sc.value === "month") return mo.value;
        if (!wk.value) return "";
        const d = ymd(wk.value); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
        return ymdKey(d);
      };
      const range = () => {
        const p = period();
        if (!p) return null;
        if (sc.value === "week") { const d = ymd(p); d.setDate(d.getDate() + 6); return { from: p, to: ymdKey(d) }; }
        const end = new Date(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0);
        return { from: `${p}-01`, to: ymdKey(end) };
      };
      const paint = () => {
        wk.hidden = sc.value !== "week"; mo.hidden = sc.value !== "month";
        const r = range();
        if (r) aw.setRange(r);
        preview.replaceChildren(r ? rangeBox(r.from, r.to, "Cubrirá") : el("p", { class: "small muted" }, "Elige la semana o el mes."));
      };
      for (const i of [sc, wk, mo]) i.addEventListener("change", paint);
      paint();
      slot.replaceChildren(el("div", { class: "form" },
        el("div", { class: "row" }, el("label", {}, "Tipo", sc), el("label", {}, "Semana (cualquier día; se usa su lunes) / mes", wk, mo)),
        preview, aw.row,
        el("label", {}, "Motivo", reason), el("label", {}, "Prueba o enlace", url),
        el("div", { class: "row" }, el("label", {}, "Estado", st), el("label", {}, "Respuesta", note)),
        x.status === "approved" ? el("p", { class: "small muted" }, "Ya está aprobada: no puede volver atrás. Si la pasas a otro periodo, se le quita la falta de ese periodo también.") : null,
        el("div", { class: "form-actions" },
          btn("Guardar cambios", "btn--yolk", (b) => {
            if (!aw.check()) return;
            if (!period()) return flash("Elige la semana o el mes.", "bad");
            act(b, () => api("/api/mod/staff/excuse/edit", { id: x.id, scope: sc.value, period: period(), awayFrom: aw.a.value, awayTo: aw.b.value, reason: reason.value, url: url.value, status: st.value, note: note.value }), "Excusa actualizada.", paintList);
          }),
          btn("Cancelar", "btn--white", () => { editBtn.hidden = false; slot.replaceChildren(excuseDetail(x)); }))));
    };
    async function paintList() {
      list.replaceChildren(el("div", { class: "skeleton" }));
      const qs = new URLSearchParams({ status: status.value, scope: scope.value, month: month.value, q: q.value.trim() });
      const d = await api(`/api/mod/staff/excuses/all?${qs}`);
      const count = (k) => d.excuses.filter((x) => x.status === k).length;
      list.replaceChildren(...(d.excuses.length ? [
        el("p", { class: "small muted" }, `${n(d.excuses.length)} excusa(s) · ${count("pending")} en revisión · ${count("approved")} aprobadas · ${count("rejected")} rechazadas`),
        ...d.excuses.map((x) => {
          const slot = el("div");
          slot.append(excuseDetail(x, [["Rango", rankPill(x.rank)]]));
          const [af, at] = awayOf(x);
          return el("details", { class: "item hist" },
            el("summary", {}, el("span", { class: "item__title" }, `#${x.id} · ${userLine(x.user)} · ${excuseTitle(x)}`), " ", pill(x.status, X_STATUS[x.status]),
              el("span", { class: "small muted" }, ` ${x.range.from.split("-").reverse().join("/")} → ${x.range.to.split("-").reverse().join("/")}${af ? ` · ausente ${af.split("-").reverse().join("/")} → ${at.split("-").reverse().join("/")}` : ""}`)),
            slot,
            d.canEdit ? el("div", { class: "item__actions" }, btn("Editar", "btn--white", (b) => editor(x, slot, b))) : null);
        })] : [empty("No hay excusas con esos filtros.")]));
    }
    let t = null;
    for (const i of [status, scope, month]) i.addEventListener("change", paintList);
    q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(paintList, 300); });
    body.replaceChildren(el("div", { class: "row" }, status, scope, month, q), list);
    await paintList();
  }

  // ---------- Ajustes del staff (Admin) ----------
  async function adminStaffSettings(s) {
    const d = await api("/api/mod/staff/settings");
    const st = structuredClone(d.settings);
    const ro = !isAdmin();
    const RK = ["Helper", "ModeratorJr", "Moderator"];
    const numIn = (get, set, { min = 0, max = 500, step = 1 } = {}) => {
      const i = el("input", { type: "number", min: String(min), max: String(max), step: String(step), value: String(get()), class: "num", disabled: ro });
      i.addEventListener("input", () => set(Number(i.value)));
      return i;
    };
    const TASKS = staffProgram.tasks;
    const pair = (t, r) => el("div", { class: "pair" },
      el("label", { class: "pair__item" }, el("span", {}, "▲ Obligatoria"), numIn(() => st.targets[t.key].min[r], (v) => { st.targets[t.key].min[r] = v; }, { max: t.key === "weeks" ? 5 : 500 })),
      el("label", { class: "pair__item" }, el("span", {}, "★ Meta"), numIn(() => st.targets[t.key].goal[r], (v) => { st.targets[t.key].goal[r] = v; }, { max: t.key === "weeks" ? 5 : 500 })));
    const targets = el("table", { class: "tbl tbl--grid" },
      el("thead", {}, el("tr", {}, el("th", {}, "Tarea del mes"), ...RK.map((r) => el("th", {}, RANK_NAME[r])))),
      el("tbody", {}, ...TASKS.map((t) => el("tr", {}, el("th", { scope: "row" }, t.name, el("div", { class: "small muted" }, `${t.unit}${t.track === "auto" ? " · automática" : " · con evidencia"}`)),
        ...RK.map((r) => el("td", {}, pair(t, r)))))));
    const weekly = el("table", { class: "tbl tbl--grid" },
      el("thead", {}, el("tr", {}, el("th", {}, "Cuota semanal"), ...RK.map((r) => el("th", {}, RANK_NAME[r])))),
      el("tbody", {},
        el("tr", {}, el("th", { scope: "row" }, "Horas de conexión (juego + Discord)"), ...RK.map((r) => el("td", {}, numIn(() => st.weekly[r].hours, (v) => { st.weekly[r].hours = v; }, { max: 80, step: 0.5 })))),
        el("tr", {}, el("th", { scope: "row" }, "Mínimo en el juego", el("div", { class: "small muted" }, "aunque escriba mucho en Discord")), ...RK.map((r) => el("td", {}, numIn(() => st.weekly[r].minGameHours, (v) => { st.weekly[r].minGameHours = v; }, { max: 80, step: 0.5 }))))));
    const promo = el("table", { class: "tbl tbl--grid" },
      el("thead", {}, el("tr", {}, el("th", {}, "Para pedir ascenso a"), el("th", {}, "Moderator Jr"), el("th", {}, "Moderator"))),
      el("tbody", {}, ...[["minDays", "Días mínimos en su rango", 365], ["minPerformance", "% de desempeño (metas opcionales)", 100], ["completeMonths", "Meses con las cuotas cumplidas seguidos", 6]].map(([k, label, max]) =>
        el("tr", {}, el("th", { scope: "row" }, label), ...["ModeratorJr", "Moderator"].map((r) => el("td", {}, numIn(() => st.promotion[r][k], (v) => { st.promotion[r][k] = v; }, { max })))))));
    const rules = el("div", { class: "form" }, el("div", { class: "row" }, ...[
      ["failMonthsToRemove", "Meses seguidos sin cumplir para bajar un rango (0 = nunca)", 12], ["excuseDays", "Días para presentar excusa antes de bajar", 30],
      ["maxExcusesPerYear", "Excusas aprobadas por año", 24], ["warnDay", "Día del mes del aviso", 28], ["warnPercent", "Avisar si va por debajo del %", 100], ["graceDays", "Días para subir evidencias del mes pasado", 10],
    ].map(([k, label, max]) => el("label", {}, label, numIn(() => st.rules[k], (v) => { st.rules[k] = v; }, { max })))));
    const chans = el("textarea", { rows: "2", placeholder: "IDs de canales separados por coma (clic derecho en el canal → Copiar ID)", disabled: ro }, st.discord.channels.join(", "));
    chans.addEventListener("input", () => { st.discord.channels = chans.value.split(/[\s,]+/).filter(Boolean); });
    const counts = el("input", { type: "checkbox", checked: st.discord.countsForDays, disabled: ro });
    counts.addEventListener("change", () => { st.discord.countsForDays = counts.checked; });
    const chStatus = (list) => list.length ? el("ul", { class: "checks" }, ...list.map((c) => el("li", { class: c.error ? "bad" : "ok" },
      el("strong", {}, `${c.error ? "✖" : "✔"} #${c.name || c.id}`), el("span", { class: "small muted" }, c.error ? ` — ${c.error}` : c.lastRead ? ` — leído ${ago(c.lastRead)}` : " — todavía no se leyó")))) : el("p", { class: "small muted" }, "Sin canales: la actividad en Discord no cuenta todavía.");
    const chBox = el("div", {}, chStatus(d.channels));
    const discord = el("div", { class: "form" },
      el("label", {}, "Canales que cuentan como actividad", chans),
      el("div", { class: "row" },
        el("label", {}, "Ventana (minutos con al menos un mensaje)", numIn(() => st.discord.windowMinutes, (v) => { st.discord.windowMinutes = v; }, { min: 1, max: 30 })),
        el("label", {}, "Peso (1 = cada minuto en Discord vale 1 minuto de juego)", numIn(() => st.discord.weight, (v) => { st.discord.weight = v; }, { max: 3, step: 0.05 })),
        el("label", {}, "Tope por día (minutos)", numIn(() => st.discord.dailyCapMinutes, (v) => { st.discord.dailyCapMinutes = v; }, { max: 600 }))),
      el("label", { class: "check" }, counts, "Un día con 10 minutos de actividad en Discord cuenta como día activo"),
      chBox,
      !ro ? el("div", { class: "form-actions" }, btn("Leer los canales ahora", "btn--white", (b) => act(b, () => api("/api/mod/staff/discord-poll", {}), (o) => { chBox.replaceChildren(chStatus(o.channels)); return `${o.messages} mensaje(s) nuevos, ${o.counted} del staff.${o.errors.length ? " Hay errores en algún canal." : ""}`; }))) : null,
      el("p", { class: "small muted" }, "El bot lee cada 5 minutos solo quién escribió y cuándo (nunca el texto, no hace falta «Message Content Intent»). Necesita «Ver canal» y «Leer el historial de mensajes» en esos canales. La primera lectura empieza desde ese momento, no cuenta mensajes viejos."));
    // Anuncios en Discord: activar cada aviso y elegir a quién mencionar.
    const MN = { Helper: "Helper", ModeratorJr: "Moderator Jr", Moderator: "Moderator", Admin: "Admin", Creator: "Creadores", auto: "Rango que revisa" };
    const anOn = el("input", { type: "checkbox", checked: st.announce.enabled, disabled: ro });
    anOn.addEventListener("change", () => { st.announce.enabled = anOn.checked; });
    const evRows = Object.entries(d.announceEvents).map(([k, meta]) => {
      const e = st.announce.events[k];
      const on = el("input", { type: "checkbox", checked: e.on, disabled: ro });
      on.addEventListener("change", () => { e.on = on.checked; });
      const opts = (meta.mention.includes("auto") ? ["auto"] : []).concat(d.mentionable);
      return el("tr", {}, el("td", {}, el("label", { class: "check" }, on, meta.name)),
        el("td", {}, el("div", { class: "chips" }, ...opts.map((m) => {
          const c = el("input", { type: "checkbox", checked: e.mention.includes(m), disabled: ro });
          c.addEventListener("change", () => { e.mention = c.checked ? [...new Set([...e.mention, m])] : e.mention.filter((x) => x !== m); });
          return el("label", { class: "chip" }, c, MN[m] || m);
        }))));
    });
    const announceBox = el("div", { class: "form" },
      el("label", { class: "check" }, anOn, `Mandar avisos al canal de anuncios del staff (#${d.announceChannel})`),
      el("label", {}, "Minutos entre menciones del mismo aviso (en medio sale sin mención)", numIn(() => st.announce.mentionEveryMinutes, (v) => { st.announce.mentionEveryMinutes = v; }, { max: 1440 })),
      el("div", { class: "tbl-wrap" }, el("table", { class: "tbl tbl--grid" }, el("thead", {}, el("tr", {}, el("th", {}, "Aviso"), el("th", {}, "Mencionar a"))), el("tbody", {}, ...evRows))),
      el("p", { class: "small muted" }, "El bot necesita «Enviar mensajes» y «Mencionar @everyone, @here y todos los roles» en ese canal (o que los roles se puedan mencionar). Las bajadas de rango nunca se anuncian."));
    const save = !ro ? el("div", { class: "form-actions sticky-actions" },
      btn("Guardar ajustes", "btn--yolk", (b) => act(b, () => api("/api/mod/staff/settings", { settings: st }), "Ajustes guardados. Se aplican desde ya a las tareas y cuotas.", async () => { staffProgram = await api("/api/staff/program"); show("admin-staff-ajustes"); })),
      btn("Volver a los valores por defecto", "btn--white", (b) => { if (confirm("¿Volver a los valores por defecto?")) act(b, () => api("/api/mod/staff/settings", { reset: true }), "Ajustes restablecidos.", () => show("admin-staff-ajustes")); }),
      d.updatedAt ? el("span", { class: "small muted" }, `Último cambio: ${d.updatedBy} · ${when(d.updatedAt)}`) : null) : el("div", { class: "notice" }, "Solo el Admin cambia estos valores. Así se mide tu rango.");
    s.replaceChildren(
      el("div", { class: "box" }, el("h2", {}, "Cuota semanal de conexión"), el("p", { class: "small muted" }, "Se cumple si juego + crédito de Discord llega a las horas y el juego llega al mínimo. Con más actividad en Discord se piden menos horas en el juego, nunca menos que el mínimo."), el("div", { class: "scrollx" }, weekly)),
      el("div", { class: "box" }, el("h2", {}, "Actividad en Discord"), discord),
      el("div", { class: "box" }, el("h2", {}, "Tareas del mes"), el("p", { class: "small muted" }, "▲ Obligatoria = cuota para mantener el rango (0 = no es obligatoria). ★ Meta = objetivo opcional más alto que suma desempeño para ascender (0 = no cuenta). Las semanas nunca piden más de las que tiene el mes."), el("div", { class: "scrollx" }, targets)),
      el("div", { class: "box" }, el("h2", {}, "Requisitos de ascenso"), el("p", { class: "small muted" }, "Para que el propio miembro pida el ascenso. Un rango superior puede proponerlo igual, y al final decide quien aprueba (a Moderator, solo el Admin)."), el("div", { class: "scrollx" }, promo)),
      el("div", { class: "box" }, el("h2", {}, "Faltas, avisos y excusas"), el("p", { class: "small muted" }, "Al llegar a los meses sin cumplir, primero tiene unos días para presentar excusa; después baja un rango (Moderator → Moderator Jr → Helper → fuera)."), rules),
      el("div", { class: "box" }, el("h2", {}, "Avisos en Discord"), announceBox),
      save);
  }

  // ---------- Arranque ----------
  // Ventana obligatoria: paso "server" (unirse al Discord) o "roblox" (vincular la cuenta).
  function showGate(step) {
    const u = me.user;
    $("view-login").hidden = true; $("view-app").hidden = true; $("gate").hidden = false; $("gate").querySelector(".gate__card").prepend($("flash")); // avisos dentro de la ventana
    $("gate").querySelector(".gate__card").prepend($("flash")); // los avisos se ven dentro de la ventana
    document.body.classList.remove("is-app", "nav-open"); $("nav").replaceChildren(); $("page-title").textContent = "Panel";
    $("who").hidden = false;
    $("who-pic").src = u.avatar || "/img/icon-192.png";
    $("who-name").textContent = u.globalName || u.username;
    $("who-badges").replaceChildren();
    $("gate-name").textContent = u.globalName || u.username;
    const order = ["discord", "server", "roblox"];
    for (const li of $("gate").querySelectorAll("[data-step]")) {
      const i = order.indexOf(li.dataset.step), cur = order.indexOf(step);
      li.className = i < cur ? "is-done" : i === cur ? "is-current" : "";
    }
    $("gate-join").hidden = step !== "server";
    $("gate-link").hidden = step !== "roblox";
    $("gate").setAttribute("aria-labelledby", step === "server" ? "gate-title" : "gate-link-title");
    if (step === "server") {
      $("join-check").href = `/api/auth/discord/login?next=${encodeURIComponent("/creadores/panel/" + (location.hash || ""))}`;
      let checked = false;
      try { checked = sessionStorage.getItem("se-join-check") === "1"; sessionStorage.removeItem("se-join-check"); } catch { /* sin almacenamiento */ }
      if (checked) flash("Todavía no te vemos en el servidor. Revisa que te uniste con esta misma cuenta de Discord y vuelve a intentarlo.", "bad");
    } else {
      $("gate-picker").replaceChildren(accountPicker(async (p) => {
        try {
          await api("/api/account/roblox", { robloxUserId: p.userId });
          flash(`¡Listo! Tu cuenta @${p.name} quedó vinculada.`, "ok");
          start();
        } catch (e) { flash(errText(e), "bad"); showGate("roblox"); }
      }, "Tu usuario de Roblox (o nombre visible)"));
      $("gate-picker").querySelector("input")?.focus();
    }
  }

  // ---------- Bienvenida al programa (modal con videos, una sola vez) ----------
  // Sale al entrar por primera vez después de ser aprobado (creador o staff). Hay que marcar que se vio
  // y se entendió todo; queda guardado en la API. El mismo contenido vive en la pestaña Guía.
  const RANK_LABEL = { Helper: "Helper", ModeratorJr: "Moderator Jr", Moderator: "Moderator" };
  const fmtN = (v) => Number(v || 0).toLocaleString("es-CO");
  const RARITY = { Epic: "épica", Legendary: "legendaria", Mythic: "mítica" };
  const RARITY_PL = { Epic: "épicas", Legendary: "legendarias", Mythic: "míticas" };
  const welcomeFor = () => [
    roles().creator && !me?.onboarding?.creator && "creator",
    (roles().staffLinked || (roles().moderator && !isAdmin())) && !me?.onboarding?.staff && "staff",
  ].filter(Boolean);

  function videoEmbed(v) {
    const src = v.site === "tiktok" ? `https://www.tiktok.com/player/v1/${v.id}?description=1` : `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1`;
    return el("figure", { class: `wvideo wvideo--${v.site}` },
      el("div", { class: "wvideo__frame" }, el("iframe", { src, title: v.title, loading: "lazy", allow: "encrypted-media; picture-in-picture; fullscreen", referrerpolicy: "strict-origin-when-cross-origin" })),
      el("figcaption", {}, v.title, " · ", link(v.url, v.site === "tiktok" ? "Abrir en TikTok" : "Abrir en YouTube")));
  }
  const wsec = (title, ...kids) => el("section", { class: "wsec" }, el("h3", {}, title), ...kids);
  const wlist = (items) => el("ul", { class: "wlist" }, ...items.filter(Boolean).map((x) => el("li", {}, x)));

  function creatorWelcome() {
    const pg = program || {};
    const levels = pg.levels || [];
    const packs = pg.packs || [];
    const rb = pg.robux || { minViews: 10000, per10k: 100, maxPerVideo: 1000 };
    const grace = pg.claimGraceDays || { week: 3, month: 5 };
    return [
      el("p", { class: "wlead" }, "¡Ya eres parte del Programa de Creadores de Sky Eggs! Mira los videos y lee esto con calma: aquí está todo lo que necesitas para ganar premios grabando el juego."),
      el("div", { class: "wvideos" }, ...(pg.welcomeVideos || []).map(videoEmbed)),
      wsec("🎬 Cómo funciona, paso a paso", el("ol", { class: "wlist" },
        el("li", {}, "Graba y publica videos o directos de Sky Eggs en tus redes."),
        el("li", {}, "Sube cada uno en la pestaña “Evidencias”: el enlace y la fecha en que lo publicaste. Cada enlace se sube una sola vez."),
        el("li", {}, "Un moderador lo revisa. En YouTube, TikTok, Twitch y Kick las vistas se leen y se actualizan solas; en otras redes las escribe el moderador."),
        el("li", {}, `Reclama tus premios en “Mis metas”: una vez por semana (hasta ${grace.week} días después del domingo) y una vez por mes (hasta ${grace.month} días después de que termine).`),
        el("li", {}, "Entra al juego y abre el buzón del Lobby: ahí llega tu premio."))),
      levels.length ? wsec("⭐ Tu rango sube solo", el("p", {}, "Depende de las vistas aprobadas de la semana (lunes a domingo, hora de Colombia):"),
        el("div", { class: "wchips" }, ...levels.map((l) => el("span", { class: "wchip" }, `${l.emoji} ${l.name}`, el("small", {}, l.minWeekViews ? `${fmtN(l.minWeekViews)} vistas` : "al entrar")))),
        el("p", { class: "small" }, "Cada rango trae comandos nuevos en el juego (pestaña “Comandos de creador”).")) : null,
      packs.length ? wsec("🎁 Premios que puedes reclamar", el("div", { class: "tbl-wrap" }, el("table", { class: "tbl" },
        el("thead", {}, el("tr", {}, ...["Periodo", "Vistas", "Videos", "Premio"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...packs.map((p) => el("tr", {},
          el("td", {}, p.period === "week" ? "Semana" : "Mes"), el("td", {}, fmtN(p.minViews)), el("td", {}, String(p.minVideos)),
          el("td", {}, [`${p.vipDays} días de VIP`, `boosts x2 por ${p.boostHours} h`, ...(p.bonus || []).map((b) => b.q > 1 ? `${b.q} mascotas ${RARITY_PL[b.rarity] || b.rarity}` : `1 mascota ${RARITY[b.rarity] || b.rarity}`), p.extra].filter(Boolean).join(" · ")))))))) : null,
      wsec("💸 Bono de Robux", el("p", {}, `${fmtN(rb.per10k)} Robux por cada ${fmtN(10000)} vistas de un video (desde ${fmtN(rb.minViews)} y hasta ${fmtN(rb.maxPerVideo)} por video). Lo pides desde la evidencia y lo aprueban un moderador y el admin.`)),
      wsec("⚠️ Importante", wlist([
        "Si una semana entera no subes ningún video, vuelves a Creator. Con 2 semanas seguidas sin videos sales del programa y tienes que volver a aplicar.",
        "Nada de vistas compradas ni videos de otros: se rechazan y puedes salir del programa.",
        "Usa tus comandos con respeto: ;Kick solo con quien rompe las reglas, nunca por diversión.",
        "Todo queda registrado. Si tienes dudas, pregunta en el Discord.",
      ])),
    ];
  }

  function staffWelcome() {
    const sp = staffProgram || {};
    const rank = staffRank() || (roles().moderator ? "Moderator" : "Helper");
    const r = (sp.ranks || []).find((x) => x.key === rank);
    const must = (sp.tasks || []).filter((t) => (t.min?.[rank] || 0) > 0);
    const extra = (sp.tasks || []).filter((t) => !(t.min?.[rank] > 0) && (t.goal?.[rank] || 0) > 0);
    return [
      el("p", { class: "wlead" }, `Ahora eres ${r ? `${r.emoji} ${r.name}` : RANK_LABEL[rank] || rank}. Mira el video y lee esto con calma: así funcionan tu rango, tus tareas y las reglas.`),
      el("div", { class: "wvideos" }, ...(sp.welcomeVideos || []).map(videoEmbed)),
      r ? wsec("🛡️ Tu trabajo", el("p", {}, r.summary), wlist(r.discord || [])) : null,
      must.length || extra.length ? wsec("✅ Tus tareas del mes",
        must.length ? el("p", {}, el("strong", {}, "Cuotas obligatorias (mantienen tu rango):")) : null,
        must.length ? wlist(must.map((t) => `${t.name}: ${t.min[rank]} ${t.unit}${t.goal?.[rank] > t.min[rank] ? ` (meta opcional ${t.goal[rank]})` : ""}.`)) : null,
        extra.length ? el("p", {}, el("strong", {}, "Metas opcionales (suman desempeño para ascender):")) : null,
        extra.length ? wlist(extra.map((t) => `${t.name}: ${t.goal[rank]} ${t.unit}.`)) : null,
        el("p", { class: "small" }, "Tu avance se ve en “Mis tareas del mes”. El tiempo activo en el juego (el AFK no cuenta) y la actividad en el Discord suman a tu cuota semanal.")) : null,
      wsec("📏 Reglas del staff", wlist(sp.rules || [])),
      wsec("⬆️ Ascensos y excusas", wlist([
        sp.promotions ? `Moderator Jr: ${sp.promotions.ModeratorJr}. Moderator: ${sp.promotions.Moderator}.` : null,
        `¿No puedes cumplir (exámenes, viaje, enfermedad)? Presenta una excusa en “Excusas” (hasta ${sp.excuseDays ?? 5} días después).`,
        `Si pasas ${sp.failMonthsToRemove ?? 2} meses seguidos sin cumplir las cuotas obligatorias, bajas un rango.`,
        "Tus comandos y funciones están en “Comandos y funciones” y en el juego con ;StaffHelp.",
      ])),
    ];
  }

  function openWelcome(programKey) {
    return new Promise((resolve) => {
      const content = programKey === "creator" ? creatorWelcome() : staffWelcome();
      const title = programKey === "creator" ? "🎬 Bienvenido al Programa de Creadores" : "🛡️ Bienvenido al staff de Sky Eggs";
      const nVideos = ((programKey === "creator" ? program : staffProgram)?.welcomeVideos || []).length;
      const check = el("input", { type: "checkbox", id: "welcome-ok" });
      const ok = el("button", { class: "btn btn--yolk btn--lg", type: "button", disabled: true }, "✅ ¡Entendido!");
      check.addEventListener("change", () => { ok.disabled = !check.checked; });
      const dlg = el("dialog", { class: "welcome", "aria-labelledby": "welcome-title" },
        el("div", { class: "welcome__body" }, el("h2", { id: "welcome-title" }, title), ...content),
        el("footer", { class: "welcome__foot" },
          el("label", { class: "check", for: "welcome-ok" }, check, `${nVideos === 1 ? "Vi el video" : nVideos ? "Vi los videos" : "Leí todo"}${nVideos ? ", leí todo" : ""} y entendí cómo funciona el programa. Me comprometo a cumplir las reglas.`),
          ok));
      // Es obligatorio confirmar: Esc no lo cierra.
      dlg.addEventListener("cancel", (e) => e.preventDefault());
      ok.addEventListener("click", async () => {
        ok.disabled = true;
        try {
          await api("/api/onboarding/ack", { program: programKey });
          me.onboarding = { ...(me.onboarding || {}), [programKey]: true };
          dlg.close(); dlg.remove();
          flash("¡Listo! Puedes volver a verlo cuando quieras en la pestaña Guía.", "ok");
          resolve(true);
        } catch (e) { flash(errText(e), "bad"); ok.disabled = !check.checked; }
      });
      document.body.append(dlg);
      dlg.showModal();
      dlg.querySelector(".welcome__body").scrollTop = 0;
    });
  }
  let welcoming = false;
  async function maybeWelcome() {
    if (welcoming) return;
    welcoming = true;
    try { for (const k of welcomeFor()) await openWelcome(k); } finally { welcoming = false; }
  }
  // Copia de la bienvenida en la pestaña Guía (sin casilla).
  function welcomeBoxes() {
    const out = [];
    if (isCreator()) out.push(el("div", { class: "box" }, el("h2", {}, "🎬 Bienvenida al Programa de Creadores"), ...creatorWelcome()));
    if (roles().staffLinked || roles().moderator) out.push(el("div", { class: "box" }, el("h2", {}, "🛡️ Bienvenida al staff"), ...staffWelcome()));
    return out;
  }

  async function start() {
    const params = new URLSearchParams(location.search);
    const loginErr = params.get("error");
    // Invitación al staff (?invitacion=…): se guarda para después del login de Discord.
    if (params.get("invitacion")) {
      try { localStorage.setItem("se-invite", params.get("invitacion")); } catch { /* sin almacenamiento */ }
      params.delete("invitacion");
      history.replaceState(null, "", location.pathname + (params.toString() ? `?${params}` : "") + location.hash);
    }
    if (loginErr || params.get("relink")) { history.replaceState(null, "", location.pathname + location.hash); }
    try {
      [me, program] = await Promise.all([api("/api/me"), program ? Promise.resolve(program) : api("/api/creators/program")]);
    } catch {
      $("view-login").hidden = false;
      return flash("No pudimos conectar con el servidor. Inténtalo en un momento.", "bad");
    }
    if (loginErr) flash(LOGIN_ERRORS[loginErr] || "No se pudo iniciar sesión.", "bad");
    else if (params.get("relink") === "ok") flash("✅ Tu Discord nuevo quedó vinculado. Conservas todo lo que tenías.", "ok");
    const triedLogin = takeLoginTry();
    if (!me.user) {
      $("view-app").hidden = true; $("who").hidden = true; $("gate").hidden = true; $("view-login").hidden = false; $("contenido").prepend($("flash"));
      $("contenido").prepend($("flash"));
      document.body.classList.remove("is-app"); $("nav").replaceChildren(); $("page-title").textContent = "Panel";
      const next = encodeURIComponent("/creadores/panel/" + (location.hash || ""));
      $("login-btn").href = `/api/auth/discord/login?next=${next}`;
      $("login-pick").href = `/api/auth/discord/login?pick=1&next=${next}`;
      $("login-btn").onclick = $("login-pick").onclick = markLoginTry;
      if (!me.discord) flash(LOGIN_ERRORS.discord_off, "bad");
      else if (triedLogin && !loginErr) showLoginHelp();
      else if (pendingInvite()) flash("✉️ Tienes una invitación al staff de Sky Eggs. Entra con Discord para aceptarla.", "ok");
      return;
    }
    // Requisitos (obligatorios): estar en el servidor de Discord y tener la cuenta de Roblox vinculada.
    const needServer = !me.user.roles.inGuild;
    const needRoblox = !needServer && !me.user.roblox;
    if (needServer || needRoblox) return showGate(needServer ? "server" : "roblox");
    $("gate").hidden = true; $("contenido").prepend($("flash"));
    $("contenido").prepend($("flash"));
    $("view-login").hidden = true; $("view-app").hidden = false; $("who").hidden = false;
    document.body.classList.add("is-app");
    const u = me.user;
    $("who-pic").src = u.avatar || "/img/icon-192.png";
    $("who-name").textContent = u.globalName || u.username;
    const RANK_NAME = { Helper: "Helper", ModeratorJr: "Moderator Jr", Moderator: "Moderator" };
    $("who-badges").replaceChildren(...[
      u.roles.admin && el("span", { class: "badge badge--admin" }, "Admin"),
      !u.roles.admin && u.roles.staffRank && el("span", { class: `badge badge--staff badge--${u.roles.staffRank}` }, RANK_NAME[u.roles.staffRank]),
      !u.roles.admin && !u.roles.staffRank && u.roles.moderator && el("span", { class: "badge badge--mod" }, "Moderador"),
      u.roles.creator && el("span", { class: "badge badge--creator" }, "Creador"),
    ].filter(Boolean));
    if (!staffProgram) staffProgram = await api("/api/staff/program").catch(() => null);
    renderNav();
    if (isHelper()) loadQueue().catch(() => {});
    if (pendingInvite()) return showInvite();
    show((location.hash || "#inicio").slice(1));
    maybeWelcome();
  }

  // Tema claro / oscuro (botón arriba a la derecha). La elección se guarda en este navegador.
  const themeLabel = () => { const dark = document.documentElement.dataset.theme === "dark"; $("theme-btn").setAttribute("aria-label", dark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"); $("theme-btn").setAttribute("aria-pressed", String(dark)); };
  $("theme-btn").addEventListener("click", () => { window.seTheme?.toggle(); themeLabel(); });
  document.addEventListener("se-theme", themeLabel);
  themeLabel();
  // La foto de Discord no siempre carga (CSP o enlace viejo): usa el huevo de Sky Eggs.
  $("who-pic").addEventListener("error", (e) => { if (!e.currentTarget.src.endsWith("/img/icon-192.png")) e.currentTarget.src = "/img/icon-192.png"; });
  $("burger").addEventListener("click", () => document.body.classList.toggle("nav-open"));
  $("scrim").addEventListener("click", () => document.body.classList.remove("nav-open"));
  $("join-logout").addEventListener("click", () => $("logout").click());
  $("join-check").addEventListener("click", () => { try { sessionStorage.setItem("se-join-check", "1"); } catch { /* sin almacenamiento */ } });
  $("logout").addEventListener("click", async () => {
    await api("/api/auth/logout", {}).catch(() => {});
    me = null; creator = null; queue = null;
    start();
  });
  window.addEventListener("hashchange", () => { if (me?.user) show(location.hash.slice(1)); });
  start();
})();
