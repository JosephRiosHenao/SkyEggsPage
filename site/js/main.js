// Sky Eggs: huevo interactivo conectado al juego.
// El resultado lo decide el servidor (/api/roll); aquí solo se anima.
(() => {
  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  const egg = document.getElementById("egg");
  if (!egg) return;
  const $ = (id) => document.getElementById(id);
  const result = $("egg-result");
  const again = $("egg-again");
  const confetti = $("confetti");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Textos en el idioma de la página (js/i18n.js). Probabilidades iguales a api/src/config.js (TIERS).
  const t = (es, en) => (window.SE ? window.SE.t(es, en) : es);
  const track = (...a) => { if (window.SE_TRACK) window.SE_TRACK(...a); };
  const TIERS = {
    common: { name: () => t("¡Común!", "Common!"), odds: () => t("4 de cada 10 huevos", "4 in 10 eggs"), color: "#D7E3F4" },
    uncommon: { name: () => t("¡Poco común!", "Uncommon!"), odds: () => t("1 de cada 5 huevos", "1 in 5 eggs"), color: "#5BE07A" },
    rare: { name: () => t("¡Raro!", "Rare!"), odds: () => t("1 de cada 8 huevos", "1 in 8 eggs"), color: "#4FB4FF" },
    epic: { name: () => t("¡Épico!", "Epic!"), odds: () => t("1 de cada 12 huevos", "1 in 12 eggs"), color: "#C77DFF" },
    legendary: { name: () => t("¡Legendario!", "LEGENDARY!"), odds: () => t("1 de cada 12 huevos", "1 in 12 eggs"), color: "#FFC21A", pet: () => t("legendaria", "Legendary"), pets: () => t("legendarias", "Legendary") },
    mythic: { name: () => t("¡MÍTICO!", "MYTHIC!"), odds: () => t("1 de cada 17 huevos", "1 in 17 eggs"), color: "#FF6FAE", pet: () => t("mítica", "Mythic"), pets: () => t("míticas", "Mythic") },
    ancestral: { name: () => t("¡¡ANCESTRAL!!", "ANCESTRAL!!"), odds: () => t("1 de cada 20 huevos", "1 in 20 eggs"), color: "#00EBBE", pet: () => t("ancestral", "Ancestral"), pets: () => t("ancestrales", "Ancestral") },
  };
  const leftText = (r) => t(
    `Hoy te quedan ${r.mythic ?? 0} míticas, ${r.legendary ?? 0} legendarias y ${r.ancestral ?? 0} ancestrales.`,
    `Left today: ${r.mythic ?? 0} Mythic, ${r.legendary ?? 0} Legendary and ${r.ancestral ?? 0} Ancestral.`);
  const TAPS = 3;
  let taps = 0;
  let busy = false;

  // ---------- Almacenamiento (puede no existir en algunos navegadores) ----------
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ } },
  };
  let mode = store.get("se_mode") === "code" ? "code" : "mail";
  let me = store.get("se_player"); // { userId, name, displayName, avatar }

  const api = async (path, body, signal) => {
    const res = await fetch(path, body === undefined
      ? { headers: { accept: "application/json" }, signal }
      : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "error"), { status: res.status });
    return data;
  };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  api("/api/visit", {}).catch(() => {});

  // ---------- Pestañas ----------
  const tabs = { mail: $("tab-mail"), code: $("tab-code") };
  const panels = { mail: $("panel-mail"), code: $("panel-code") };
  const setMode = (m) => {
    mode = m;
    store.set("se_mode", m);
    for (const k of Object.keys(tabs)) {
      tabs[k].setAttribute("aria-selected", String(k === m));
      tabs[k].tabIndex = k === m ? 0 : -1;
      panels[k].hidden = k !== m;
    }
  };
  for (const k of Object.keys(tabs)) {
    tabs[k].addEventListener("click", () => { setMode(k); track("egg", "mode", null, k); });
    tabs[k].addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const next = k === "mail" ? "code" : "mail";
        setMode(next);
        tabs[next].focus();
      }
    });
  }

  // ---------- Buscar la cuenta (usuario o nombre visible) ----------
  // Las cuentas aparecen MIENTRAS escribes (tras una pausa corta) y también con
  // Enter o "Buscar". El formulario se maneja aquí: la página nunca se recarga.
  const finder = $("finder");
  const input = $("finder-q");
  const help = $("finder-help");
  const list = $("finder-list");
  const meBox = $("me");
  const helpText = () => t("Escribe tu @usuario o el nombre que se ve arriba de tu personaje. Las cuentas aparecen mientras escribes.",
    "Type your @username or the name above your character. Accounts show up as you type.");
  const say = (text, isError) => { help.textContent = text; help.classList.toggle("is-error", Boolean(isError)); };

  const MIN_Q = 3; // la API pide al menos 3 letras
  const TYPE_DELAY = 450; // ms de pausa al escribir antes de buscar
  const CACHE_MS = 5 * 60 * 1000;
  const clean = (raw) => String(raw || "").normalize("NFKC").replace(/^\s*@/, "").replace(/\s+/g, " ").trim().slice(0, 32);
  const found = new Map(); // búsqueda (minúsculas) → { at, players }
  let typeTimer = 0;
  let searchCtrl = null;
  let searchSeq = 0; // descarta respuestas que llegan tarde
  let shownQ = ""; // búsqueda cuyas cuentas están en la lista
  let slowUntil = 0; // tras un "vas muy rápido" no se busca al escribir

  const clearPicks = () => { list.replaceChildren(); shownQ = ""; };

  const renderPicks = (players) => {
    list.replaceChildren();
    for (const p of players) {
      const li = el("li");
      const b = el("button", "pick");
      b.type = "button";
      const img = el("img", "pick__pic");
      img.src = p.avatar || "/img/icon-192.png";
      img.alt = "";
      img.width = 52; img.height = 52;
      const text = el("span", "pick__text");
      text.append(el("span", "pick__dn", p.displayName), el("br"), el("span", "pick__un", `@${p.name}`));
      if (p.played) { text.append(el("br"), el("span", "pick__badge", t("Juega Sky Eggs", "Plays Sky Eggs"))); }
      b.append(img, text, el("span", "pick__go", t("¡Soy yo!", "That's me!")));
      b.setAttribute("aria-label", `${p.displayName}, @${p.name}${p.played ? t(", juega Sky Eggs", ", plays Sky Eggs") : ""}. ${t("Elegir esta cuenta", "Choose this account")}`);
      b.addEventListener("click", () => choose(p));
      li.append(b);
      list.append(li);
    }
  };

  // typed = true: búsqueda mientras escribe (no mueve el foco ni marca errores fuertes).
  const search = async (raw, typed = false) => {
    clearTimeout(typeTimer);
    const q = clean(raw);
    if (q.length < MIN_Q) {
      searchSeq += 1;
      if (searchCtrl) searchCtrl.abort();
      clearPicks();
      const miss = MIN_Q - q.length;
      if (typed) say(q.length ? t(`Escribe ${miss} ${miss === 1 ? "letra" : "letras"} más…`, `Type ${miss} more ${miss === 1 ? "letter" : "letters"}…`) : helpText());
      else say(t("Escribe al menos 3 letras.", "Type at least 3 letters."), true);
      return;
    }
    const key = q.toLowerCase();
    if (key === shownQ && list.childElementCount) {
      if (!typed) list.querySelector("button")?.focus();
      return;
    }
    if (typed && Date.now() < slowUntil) return;
    const seq = ++searchSeq;
    if (searchCtrl) searchCtrl.abort();
    searchCtrl = null;

    let players;
    const hit = found.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) {
      players = hit.players;
    } else {
      const ctrl = new AbortController();
      searchCtrl = ctrl;
      say(t("Buscando…", "Searching…"));
      try {
        const r = await api(`/api/players/search?q=${encodeURIComponent(q)}`, undefined, ctrl.signal);
        players = Array.isArray(r.players) ? r.players : [];
        found.set(key, { at: Date.now(), players });
        if (found.size > 100) found.delete(found.keys().next().value);
      } catch (err) {
        if (ctrl.signal.aborted || seq !== searchSeq) return; // ya escribiste otra cosa
        track("fail", "search", null, err.status ? `http_${err.status}` : "network");
        if (err.status === 429) {
          slowUntil = Date.now() + 8000;
          say(typed ? t("Termina de escribir y pulsa Buscar.", "Finish typing and press Search.") : t("Vas muy rápido. Espera unos segundos y vuelve a buscar.", "Too fast! Wait a few seconds and search again."), true);
        } else {
          say(t("No pudimos buscar ahora. Intenta otra vez.", "We couldn't search right now. Try again."), true);
        }
        return;
      }
    }
    if (seq !== searchSeq) return;
    shownQ = key;
    renderPicks(players);
    if (!typed || !hit) track("search", typed ? "typed" : "submit", players.length);
    if (!players.length) {
      say(typed ? t("Aún no aparece. Sigue escribiendo o revisa cómo se escribe.", "Not showing yet. Keep typing or check the spelling.") : t("No encontramos esa cuenta. Revisa cómo se escribe.", "We couldn't find that account. Check the spelling."), !typed);
      return;
    }
    say(players.length === 1 ? t("¿Eres tú? Toca tu cuenta.", "Is this you? Tap your account.") : t("¿Cuál eres tú? Toca tu cuenta.", "Which one is you? Tap your account."));
    if (!typed) list.querySelector("button")?.focus();
  };

  const renderMe = async () => {
    const has = Boolean(me && me.userId);
    finder.hidden = has;
    meBox.hidden = !has;
    clearPicks();
    if (!has) return;
    $("me-pic").src = /^https:\/\/[a-z0-9.-]+\.rbxcdn\.com\//.test(me.avatar || "") ? me.avatar : "/img/icon-192.png";
    $("me-name").textContent = me.displayName && me.displayName !== me.name ? `${me.displayName} (@${me.name})` : `@${me.name}`;
    $("me-left").textContent = "";
    try {
      const r = await api(`/api/players/remaining?userId=${me.userId}`);
      $("me-left").textContent = leftText(r.remaining);
    } catch { /* no es grave */ }
  };

  const choose = (p) => {
    me = { userId: p.userId, name: p.name, displayName: p.displayName, avatar: p.avatar };
    store.set("se_player", me);
    renderMe();
    say(helpText());
    track("pick", "account", null, p.played ? "plays" : "new");
    // Siguiente paso: el huevo (la cuenta ya quedó elegida).
    hint(t("¡Listo! Ahora toca el huevo.", "Ready! Now tap the egg."));
  };

  input.addEventListener("input", () => {
    clearTimeout(typeTimer);
    if (clean(input.value).length < MIN_Q) { search(input.value, true); return; }
    typeTimer = setTimeout(() => search(input.value, true), TYPE_DELAY);
  });

  // Teclado: flecha abajo entra en la lista; Escape la cierra.
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      const first = list.querySelector("button");
      if (first) { e.preventDefault(); first.focus(); }
    } else if (e.key === "Escape" && list.childElementCount) {
      clearPicks();
      say(helpText());
    }
  });
  list.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Escape") return;
    const buttons = [...list.querySelectorAll("button")];
    const i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    if (e.key === "Escape") { input.focus(); return; }
    const next = e.key === "ArrowDown" ? i + 1 : i - 1;
    if (next < 0) input.focus();
    else buttons[Math.min(next, buttons.length - 1)].focus();
  });

  finder.addEventListener("submit", (e) => {
    e.preventDefault();
    search(input.value);
  });

  $("me-change").addEventListener("click", () => {
    const prev = me && me.name;
    me = null;
    store.del("se_player");
    renderMe();
    // Deja el nombre anterior escrito para corregirlo sin teclear todo otra vez.
    if (prev) input.value = prev;
    input.focus();
    input.select();
  });

  // ---------- Huevo ----------
  const hint = (text) => {
    const left = TAPS - taps;
    result.style.removeProperty("--tier");
    result.innerHTML = "";
    result.append(el("p", "egg-result__hint"));
    const p = result.firstChild;
    if (text) p.textContent = text;
    else if (t("es", "en") === "en") { p.append(el("b", null, String(left)), ` ${left === 1 ? "tap" : "taps"} left`); }
    else { p.append("Faltan ", el("b", null, String(left)), ` ${left === 1 ? "toque" : "toques"}`); }
  };

  const burst = (color) => {
    if (reduced) return;
    const colors = [color, "#FFC21A", "#FF6FAE", "#4FB4FF", "#FFFFFF"];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 36; i++) {
      const p = document.createElement("i");
      const a = Math.random() * Math.PI * 2;
      const d = 120 + Math.random() * 170;
      p.style.setProperty("--x", `${Math.cos(a) * d}px`);
      p.style.setProperty("--y", `${Math.sin(a) * d - 60}px`);
      p.style.setProperty("--r", `${Math.random() * 720 - 360}deg`);
      p.style.setProperty("--c", colors[i % colors.length]);
      p.style.animationDelay = `${Math.random() * 0.08}s`;
      frag.appendChild(p);
    }
    confetti.replaceChildren(frag);
  };

  const prizeLines = (tier, r) => {
    const info = TIERS[tier];
    const out = [];
    if (r.code) {
      out.push(el("p", "egg-result__prize", t(`¡Ganaste una mascota ${info.pet()}! Tu código:`, `You won a ${info.pet()} pet! Your code:`)));
      const box = el("div", "code-box");
      const pretty = `${r.code.slice(0, 3)}-${r.code.slice(3, 8)}-${r.code.slice(8)}`;
      const code = el("span", "code-box__code", pretty);
      const copy = el("button", "btn btn--yolk btn--sm", t("Copiar", "Copy"));
      copy.type = "button";
      copy.dataset.track = "code-copy";
      copy.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(r.code); copy.textContent = t("¡Copiado!", "Copied!"); } catch { copy.textContent = t("Cópialo a mano", "Copy it by hand"); }
      });
      box.append(code, copy);
      out.push(box);
      const days = Math.max(1, Math.round((r.expiresAt - Date.now()) / 86_400_000));
      out.push(el("p", "egg-result__sub", t(`Canjéalo en el juego: Tienda → Códigos. Vence en ${days} ${days === 1 ? "día" : "días"} y solo sirve una vez.`,
        `Redeem it in the game: Shop → Codes. It expires in ${days} ${days === 1 ? "day" : "days"} and works only once.`)));
    } else if (r.reward) {
      out.push(el("p", "egg-result__prize", t(`¡Mascota ${info.pet()} enviada a tu buzón! 🎁`, `${info.pet()} pet sent to your mailbox! 🎁`)));
      out.push(el("p", "egg-result__sub", r.reward.needsLevel
        ? t(`Te llega cuando seas nivel ${r.reward.needsLevel} en el juego. Ábrela en el buzón del Lobby.`, `It arrives when you reach level ${r.reward.needsLevel} in the game. Open it in the Lobby mailbox.`)
        : t("Entra al juego y ábrela en el buzón del Lobby.", "Join the game and open it in the Lobby mailbox.")));
    } else if (r.capped) {
      out.push(el("p", "egg-result__prize", t(`Ya cobraste todas las mascotas ${info.pets()} de hoy.`, `You already claimed all of today's ${info.pets()} pets.`)));
      out.push(el("p", "egg-result__sub", t("Vuelve mañana para ganar más.", "Come back tomorrow to win more.")));
    }
    return out;
  };

  const open = async () => {
    busy = true;
    egg.setAttribute("aria-busy", "true");
    let r;
    try {
      r = await api("/api/roll", mode === "mail" ? { mode: "user", userId: me.userId } : { mode: "code" });
    } catch (err) {
      busy = false;
      egg.removeAttribute("aria-busy");
      taps = TAPS - 1;
      egg.dataset.taps = String(taps);
      if (err.message === "unknown_player") { me = null; store.del("se_player"); renderMe(); }
      track("fail", "roll", null, err.message || (err.status ? `http_${err.status}` : "network"));
      hint(err.status === 429 ? t("¡Despacio! Espera unos segundos y toca otra vez.", "Slow down! Wait a few seconds and tap again.") : t("No pudimos abrir el huevo. Toca otra vez.", "We couldn't open the egg. Tap again."));
      return;
    }
    busy = false;
    egg.removeAttribute("aria-busy");
    const tier = TIERS[r.tier] ? r.tier : "common";
    const info = TIERS[tier];
    egg.style.setProperty("--tier", info.color);
    egg.classList.add("is-open");
    egg.setAttribute("aria-label", t("Huevo abierto", "Egg opened"));
    egg.setAttribute("aria-disabled", "true");
    result.style.setProperty("--tier", info.color);
    result.replaceChildren(el("p", "egg-result__tier", info.name()), el("p", "egg-result__odds", t(`Sale ${info.odds()}.`, `Comes out in ${info.odds()}.`)), ...prizeLines(tier, r));
    result.classList.toggle("is-ancestral", tier === "ancestral");
    again.hidden = false;
    burst(info.color);
    track("egg", "open", null, tier);
    if (r.code || r.reward) track("egg", "prize", null, `${tier}:${r.code ? "code" : "mail"}`);
    else if (r.capped) track("egg", "capped", null, tier);
    if (r.remaining && me) $("me-left").textContent = leftText(r.remaining);
  };

  egg.addEventListener("click", () => {
    if (busy || egg.classList.contains("is-open")) return;
    if (mode === "mail" && !(me && me.userId)) {
      hint(t("Primero escribe tu usuario de Roblox arriba y toca tu cuenta, o elige “Quiero un código”.", "First type your Roblox username above and tap your account, or choose “I want a code”."));
      track("egg", "blocked", null, "no_account");
      input.focus({ preventScroll: true });
      return;
    }
    taps += 1;
    if (taps === 1) track("egg", "tap");
    egg.dataset.taps = String(taps);
    egg.classList.remove("is-shaking");
    void egg.offsetWidth; // reinicia la animación
    egg.classList.add("is-shaking");
    if (taps >= TAPS) open(); else hint();
  });

  again.addEventListener("click", () => {
    taps = 0;
    delete egg.dataset.taps;
    egg.classList.remove("is-open", "is-shaking");
    egg.removeAttribute("aria-disabled");
    egg.setAttribute("aria-label", t("Tocar el huevo", "Tap the egg"));
    result.classList.remove("is-ancestral");
    confetti.replaceChildren();
    again.hidden = true;
    hint();
    egg.focus();
  });

  setMode(mode);
  renderMe();
  // Límite diario por rareza: lo dice la API (/api/odds, mismo valor que aplica el servidor).
  let limits = { legendary: 5, mythic: 5, ancestral: 2 };
  const paintLimits = () => {
    const names = { legendary: t("Legendaria", "Legendary"), mythic: t("Mítica", "Mythic"), ancestral: t("Ancestral", "Ancestral") };
    const box = document.querySelector("[data-limits]");
    if (box) box.textContent = ["legendary", "mythic", "ancestral"].map((k) => `${names[k]} ${limits[k]}`).join(" · ");
    for (const m of document.querySelectorAll("[data-max]")) m.textContent = t(`máx. ${limits[m.dataset.max]}/día`, `max ${limits[m.dataset.max]}/day`);
  };
  fetch("/api/odds", { headers: { accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j) return;
    for (const tier of j.tiers || []) if (tier.prize && Number.isFinite(tier.dailyMax)) limits[tier.key] = tier.dailyMax;
    paintLimits();
  }).catch(() => {});
  paintLimits();
  document.addEventListener("se:lang", paintLimits);

  // Cambio de idioma: repinta los textos que arma este script.
  document.addEventListener("se:lang", () => {
    renderMe();
    if (!egg.classList.contains("is-open")) hint();
    egg.setAttribute("aria-label", egg.classList.contains("is-open") ? t("Huevo abierto", "Egg opened") : t("Tocar el huevo", "Tap the egg"));
  });

  // Respaldo: si el formulario se envió sin este script (p. ej. un main.js viejo
  // en la caché del navegador), la búsqueda llega en la URL (?q=…#huevo).
  // Se recupera, se quita de la URL y se busca, sin perder lo que se escribió.
  try {
    const params = new URLSearchParams(location.search);
    const urlQ = params.get("q");
    if (urlQ !== null) {
      params.delete("q");
      const rest = params.toString();
      history.replaceState(null, "", `${location.pathname}${rest ? `?${rest}` : ""}#huevo`);
      if (!(me && me.userId) && clean(urlQ)) {
        setMode("mail");
        input.value = clean(urlQ);
        $("huevo").scrollIntoView({ block: "start" });
        search(urlQ);
      }
    }
  } catch { /* URL rara: se ignora */ }
})();
