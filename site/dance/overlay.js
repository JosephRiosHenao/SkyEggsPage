// Pantallas del live de Dance Zone (TikTok LIVE Studio → fuente "Enlace"). Fondo transparente.
// ?view=top (barra + regalos + top 3 donadores) · queue (fila) · alerts (anuncios grandes + confeti)
//       · feed (regalos y entradas) · audio (música + efectos de sonido) · all (todo junto, para probar)
// ?k=<clave del overlay> (la da el control) · &sfx=1 efectos en cualquier vista · &sfx=0 sin efectos · &bg=1 fondo de prueba
(() => {
  const { connect, musicPlayer, voicePlayer, autoReload, el, fmtTime, flip, params, sfxEngine, confetti, countTo, avatar } = window.Dance;
  const view = params.get("view") || "all";
  const stage = document.getElementById("stage");
  document.body.classList.add(`ov--${view}`);
  if (params.get("bg") === "1") document.body.classList.add("ov--bg");
  const COLORS = ["pink", "blue", "orange", "green", "purple"];   // bailarines 1..5 (4 y 5 solo en el modo de 5)
  const HOW = ["🎮 Escribe tu nombre de jugador en el chat para bailar", "💃 Bailan {n} a la vez · los demás esperan en la fila", "🔥 El más apoyado baila adelante", "🏆 Gana la ronda y defiende tu racha"];
  const has = (v) => view === "all" || view === v;
  let state = null;
  let prev = null;

  // ---------- sonido ----------
  const wantSfx = params.get("sfx") === "1" || (params.get("sfx") !== "0" && (view === "audio" || view === "all"));
  const sfx = wantSfx ? sfxEngine() : null;
  const play = (name, ...a) => sfx?.play(name, ...a);
  // Nombres largos se recortan para que no se pisen en la barra.
  const short = (s, max) => { const a = [...String(s || "")]; return a.length > max ? `${a.slice(0, max - 1).join("")}…` : a.join(""); };
  const giftImg = (g, cls = "gift-ico") => (g?.icon ? el("img", { class: cls, src: g.icon, alt: g.name || "", title: g.name || "" }) : el("span", { class: `${cls} gift-ico--txt` }, "🎁"));

  // ==================== BARRA DE ARRIBA ====================
  const T = {};
  if (has("top")) {
    T.root = el("section", { class: "top" });
    T.round = el("div", { class: "top__round" }, el("span", { class: "top__roundtxt" }, "DANCE ZONE"));
    T.names = el("div", { class: "top__names" });
    T.bar = el("div", { class: "top__bar" });
    T.under = el("div", { class: "top__under" });
    T.timer = el("div", { class: "top__timer" }, "00:00");
    T.dj = el("div", { class: "top__dj" });
    T.flash = el("div", { class: "top__flash" });
    T.segs = [0, 1, 2, 3, 4].map((i) => {
      const score = el("span", { class: "seg__score" }, "0");
      const combo = el("span", { class: "seg__combo" });
      const seg = el("div", { class: `seg seg--${COLORS[i]}` }, el("span", { class: "seg__shine" }), score, combo);
      Object.assign(seg, { score, combo, comboN: 0, comboAt: 0 });
      T.bar.append(seg);
      return seg;
    });
    T.cols = [0, 1, 2, 3, 4].map((i) => {
      const img = el("img", { class: "name__img", alt: "" });
      const label = el("span", { class: "name__label" }, "—");
      const streak = el("span", { class: "name__streak" });
      // El que va ganando no lleva corona: su nombre se vuelve dorado y brilla (CSS .is-lead).
      const col = el("div", { class: `name name--${COLORS[i]}` }, el("span", { class: "name__face" }, img), el("span", { class: "name__txt" }, label, streak));
      Object.assign(col, { img, label, streak });
      T.names.append(col);
      return col;
    });
    // Debajo de cada bailarín: su regalo (ícono real) + sus 3 mayores donadores.
    T.groups = [0, 1, 2, 3, 4].map((i) => {
      const gift = el("span", { class: "grp__gift" });
      const donors = el("span", { class: "grp__donors" });
      // En un desempate, el que va atrás no se apaga: «¡AÚN EN JUEGO!» (sin pedir nada).
      const chance = el("span", { class: "grp__chance" }, "🔥 ¡AÚN EN JUEGO!");
      const g = el("div", { class: `grp grp--${COLORS[i]}` }, gift, donors, chance);
      Object.assign(g, { gift, donors, giftKey: "" });
      T.under.append(g);
      return g;
    });
    // Desempate: cartel junto a la ronda cuando 2 (o 3) van iguales con puntos.
    T.duel = el("div", { class: "top__duel" }, "⚔️ ¡DESEMPATE! ⚔️");
    T.round.append(T.duel);   // al lado del cartel de la ronda: no tapa la barra ni los nombres
    // Cómo jugar: letrero fijo y discreto (sin sonido ni ventanas que saltan) que va rotando.
    // TikTok castiga pedir interacción de forma mecánica y repetida; un letrero de reglas no lo es.
    T.how = el("div", { class: "top__how" }, el("span", { class: "top__howtxt" }, HOW[0]));
    T.root.append(T.round, T.names, T.bar, T.under, el("div", { class: "top__foot" }, T.timer, T.dj), params.get("how") === "0" ? null : T.how, T.flash);
    let howN = 0;
    setInterval(() => {
      const txt = T.how.firstChild;
      howN = (howN + 1) % HOW.length;
      txt.animate([{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 250, fill: "forwards" }).finished.then(() => {
        txt.textContent = HOW[howN].replace("{n}", String(state?.dancers?.length || 3));
        txt.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 300, fill: "forwards" });
      });
    }, 6000);
    stage.append(T.root);
  }

  function renderDonors(group, top, slot) {
    const key = top.map((d) => d.id).join(",");
    if (group.donors.dataset.key === key) return;
    group.donors.dataset.key = key;
    flip(group.donors, () => {
      const keep = new Map([...group.donors.children].map((c) => [c.dataset.key, c]));
      group.donors.replaceChildren(...top.map((d, rank) => {
        let node = keep.get(d.id);
        if (!node) {
          node = el("span", { class: "donor", "data-key": d.id }, avatar(d.avatar, d.nick));
          node.animate([{ transform: "scale(0) rotate(-90deg)" }, { transform: "scale(1.35)", offset: 0.6 }, { transform: "scale(1)" }], { duration: 520, easing: "ease-out" });
        }
        node.classList.toggle("donor--1", rank === 0);
        node.title = `${d.nick} · ${d.coins}`;
        return node;
      }));
    });
    group.donors.classList.toggle("is-empty", !top.length);
    void slot;
  }

  // Foto siempre visible (si falta o la de Roblox ya no carga, un círculo con la inicial): así el nombre
  // no baja hasta quedar encima de la barra.
  const initialFace = (name) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#2a3170"/><text x="32" y="43" font-family="Arial,sans-serif" font-size="30" font-weight="700" fill="#fff" text-anchor="middle">${String(name || "?").trim().charAt(0).toUpperCase().replace(/[<&>"]/g, "") || "?"}</text></svg>`)}`;
  function setFace(col, d) {
    const fallback = initialFace(d ? d.display || d.name : "?");
    const want = d?.avatar || fallback;
    col.img.hidden = false;
    if (col.img.dataset.want === want) return;
    col.img.dataset.want = want;
    col.img.onerror = () => { if (col.img.src !== fallback) col.img.src = fallback; };
    col.img.src = want;
  }

  // Nombre completo: si no cabe en su columna, se desplaza de lado a lado para leerlo entero.
  function setLabel(col, text) {
    if (col.label.dataset.text === text) return;
    col.label.dataset.text = text;
    const inner = el("span", { class: "name__scroll" }, text);
    col.label.replaceChildren(inner);
    col.label.classList.remove("is-marquee");
    marquee(col);
  }
  function marquee(col) {
    requestAnimationFrame(() => {
      const inner = col.label.firstChild;
      if (!inner) return;
      const over = inner.scrollWidth - col.label.clientWidth;
      col.label.classList.toggle("is-marquee", over > 2);
      if (over > 2) {
        inner.style.setProperty("--shift", `${-over - 6}px`);
        inner.style.animationDuration = `${Math.max(4, over / 18 + 3)}s`;
      }
    });
  }
  // El ancho de cada columna cambia con los puntos: se recalcula de vez en cuando.
  setInterval(() => T.cols?.forEach((c) => !c.hidden && marquee(c)), 2000);

  // La barra entera tiene que caber en la fuente de LIVE Studio: si se pasa de alto, se encoge (--fit).
  let fitAt = 0;
  function fitTop() {
    const now = performance.now();
    if (now - fitAt < 500) return;
    fitAt = now;
    requestAnimationFrame(() => {
      const fit = Number(T.root.style.getPropertyValue("--fit")) || 1;
      const h = T.root.scrollHeight / fit;   // alto a tamaño normal
      const want = Math.max(0.55, Math.min(1, (innerHeight - 4) / h));
      if (Math.abs(want - fit) > 0.02) T.root.style.setProperty("--fit", want.toFixed(3));
    });
  }
  addEventListener("resize", () => { fitAt = 0; if (T.root) fitTop(); });

  function renderTop(s) {
    const txt = { off: "DANCE ZONE", waiting: "¡ESPERANDO BAILARINES!", round: `RONDA ${s.round.n}`, result: `RONDA ${s.round.n} · FINAL`, paused: "⏸ PAUSA" }[s.phase] || "DANCE ZONE";
    const rt = T.round.firstChild;
    if (rt.textContent !== txt) {
      rt.textContent = txt;
      T.round.animate([{ transform: "scale(1.25)" }, { transform: "scale(1)" }], { duration: 380, easing: "cubic-bezier(.2,.9,.25,1.4)" });
    }
    // Antes de la ronda (esperando, off) solo queda el letrero: sin barra ni nombres, para que nadie
    // mande regalos creyendo que ya suman.
    T.root.classList.toggle("is-idle", !["round", "paused", "result"].includes(s.phase));
    // 3 o 5 bailarines: los puestos 4 y 5 solo se ven en el modo de 5.
    const n = s.dancers.length;
    T.root.classList.toggle("top--five", n === 5);
    // Mismo orden que en el escenario: con 5 el bailarín 5 está a la izquierda de todo y el 4 a la derecha.
    const ORDER = n === 5 ? [1, 2, 3, 4, 0] : [0, 1, 2, 3, 4];
    for (let i = 0; i < 5; i++) {
      for (const node of [T.segs[i], T.cols[i], T.groups[i]]) { node.hidden = i >= n; node.style.order = String(ORDER[i]); }
      // Bordes redondos solo en los extremos que se ven (el orden visible no es el del HTML).
      T.segs[i].classList.toggle("seg--first", i < n && ORDER[i] === 0);
      T.segs[i].classList.toggle("seg--last", i < n && ORDER[i] === n - 1);
    }
    const scores = s.dancers.map((d) => d?.score || 0);
    const total = scores.reduce((a, b) => a + b, 0);
    s.dancers.forEach((d, i) => {
      const seg = T.segs[i];
      const col = T.cols[i];
      const grp = T.groups[i];
      seg.style.flexGrow = String(total > 0 ? 0.14 + 0.62 * (scores[i] / total) : 1 / n);
      col.style.flexGrow = seg.style.flexGrow;   // la foto y el regalo siguen a su segmento de la barra
      grp.style.flexGrow = seg.style.flexGrow;
      countTo(seg.score, scores[i]);
      setLabel(col, d ? d.display || d.name : "Puesto libre");
      col.title = d ? `${d.display} (@${d.name})` : "";
      setFace(col, d);
      col.streak.textContent = d?.champion ? `🔥x${d.champion}` : "";
      const lead = d?.pose === "lead" || d?.pose === "win";
      col.classList.toggle("is-lead", lead);
      col.classList.toggle("is-back", d?.pose === "back" || d?.pose === "lose");
      col.classList.toggle("is-loading", d?.state === "loading");
      col.classList.toggle("is-empty", !d);
      seg.classList.toggle("is-lead", lead);
      const g = s.gifts.slots[i];
      const gk = `${g.id}|${g.icon}`;
      if (grp.giftKey !== gk) { grp.giftKey = gk; grp.gift.replaceChildren(giftImg(g, "grp__ico")); }
      renderDonors(grp, d?.top || [], i);
    });
    // Desempate: los empatados laten enfrentados y el que va atrás sigue «en juego».
    const duel = isDuel(s);
    const maxS = Math.max(...scores);
    s.dancers.forEach((d, i) => {
      const inDuel = duel && d && (d.score || 0) === maxS;
      T.segs[i].classList.toggle("is-duel", Boolean(inDuel));
      T.segs[i].classList.toggle("is-chance", Boolean(duel && d && !inDuel));
      T.groups[i].classList.toggle("is-chance", Boolean(duel && d && !inDuel));
      T.cols[i].classList.toggle("is-duel", Boolean(inDuel));
    });
    T.root.classList.toggle("is-duel", duel);
    fitTop();
    // DJ: foto de TikTok (o la de Roblox si no tiene) + nombre.
    const djKey = s.dj ? `${s.dj.name}|${s.dj.avatar}` : "";
    if (T.dj.dataset.key !== djKey) {
      const changed = Boolean(T.dj.dataset.key);
      T.dj.dataset.key = djKey;
      T.dj.replaceChildren(...(s.dj ? [avatar(s.dj.avatar, s.dj.nick || s.dj.name, "dj__ava"), el("span", { class: "dj__txt" }, el("small", {}, "🎧 DJ"), el("span", { class: "dj__name" }, s.dj.name))] : []));
      if (changed && s.dj) T.dj.animate([{ transform: "scale(1.5)", filter: "brightness(2)" }, { transform: "scale(1)", filter: "brightness(1)" }], { duration: 600, easing: "cubic-bezier(.2,.9,.3,1.4)" });
    }
  }

  function voteFx(e) {
    const { slot, points } = e.effect;
    if (T.root) {
      const seg = T.segs[slot];
      const now = performance.now();
      seg.comboN = now - seg.comboAt < 2600 ? seg.comboN + 1 : 1;
      seg.comboAt = now;
      // Ícono del regalo que sube y "explota" en la barra.
      const fly = el("span", { class: "fly" }, giftImg(e.gift, "fly__ico"), el("b", {}, `+${points}`));
      T.groups[slot].append(fly);
      fly.animate([{ transform: "translate(-50%, 30px) scale(.4)", opacity: 0 }, { transform: "translate(-50%, -10px) scale(1.25)", opacity: 1, offset: 0.35 }, { transform: "translate(-50%, -78px) scale(.8)", opacity: 0 }], { duration: 1100, easing: "cubic-bezier(.2,.9,.3,1)" }).finished.then(() => fly.remove());
      seg.animate([{ filter: "brightness(1.9)" }, { filter: "brightness(1)" }], { duration: 420 });
      seg.animate([{ transform: "translateY(0)" }, { transform: "translateY(-4px)" }, { transform: "translateY(0)" }], { duration: 220 });
      burst(seg, COLORS[slot], Math.min(18, 6 + points));
      if (seg.comboN >= 3) {
        seg.combo.textContent = `COMBO x${seg.comboN}`;
        seg.combo.animate([{ transform: "translate(-50%, 0) scale(.5) rotate(-8deg)", opacity: 0 }, { transform: "translate(-50%, 0) scale(1.3) rotate(4deg)", opacity: 1, offset: 0.4 }, { transform: "translate(-50%, 0) scale(1)", opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 1500, easing: "ease-out" });
      }
      if (e.effect.topRank === 0) T.groups[slot].querySelector(".donor--1")?.animate([{ transform: "scale(1.6)" }, { transform: "scale(1)" }], { duration: 500, easing: "ease-out" });
    }
    play(e.coins >= 30 ? "bigGift" : "coin", (T.segs?.[slot]?.comboN) || 1);
  }

  // Chispas que salen de un elemento.
  function burst(host, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const p = el("span", { class: `spark spark--${color}` });
      host.append(p);
      const a = Math.random() * Math.PI * 2;
      const r = 30 + Math.random() * 60;
      p.animate([{ transform: "translate(-50%, -50%) scale(1)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px)) scale(0)`, opacity: 0 }], { duration: 500 + Math.random() * 400, easing: "cubic-bezier(.1,.8,.3,1)" }).finished.then(() => p.remove());
    }
  }

  function topFlash(text, cls = "") {
    if (!T.flash) return;
    const n = el("span", { class: `flash ${cls}` }, text);
    T.flash.replaceChildren(n);
    n.animate([{ transform: "scale(.2) rotate(-10deg)", opacity: 0 }, { transform: "scale(1.2) rotate(3deg)", opacity: 1, offset: 0.3 }, { transform: "scale(1)", opacity: 1, offset: 0.75 }, { transform: "scale(1.1)", opacity: 0 }], { duration: 1600, easing: "ease-out" }).finished.then(() => n.remove());
  }

  // ==================== FILA ====================
  const Q = {};
  if (has("queue")) {
    Q.root = el("section", { class: "queue is-empty" });
    Q.list = el("ol", { class: "queue__list" });
    Q.more = el("p", { class: "queue__more" });
    Q.legend = el("div", { class: "queue__legend" });
    Q.root.append(el("h2", { class: "queue__title" }, "FILA"), el("p", { class: "queue__how" }, "Escribe tu nombre de jugador en el chat"), Q.legend, Q.list, Q.more);
    stage.append(Q.root);
  }
  const MAX_ROWS = Number(params.get("rows")) || 8;
  const rows = new Map();
  function queueRow(e) {
    let row = rows.get(e.rid);
    if (!row) {
      const pos = el("span", { class: "row__pos" });
      row = el("li", { class: "row", "data-key": String(e.rid) }, pos, avatar(e.avatar || e.tt?.avatar, e.name, "row__ava"),
        el("span", { class: "row__text" }, el("span", { class: "row__name" }, e.display || e.name), el("span", { class: "row__sub" }, `@${e.name}`)));
      row.pos = pos;
      rows.set(e.rid, row);
      row.animate([{ transform: "translateX(120%) scale(.8)", opacity: 0 }, { transform: "translateX(-6%) scale(1.04)", opacity: 1, offset: 0.7 }, { transform: "translateX(0) scale(1)" }], { duration: 650, easing: "ease-out" });
    }
    return row;
  }
  // Regalo de la fila: ícono + texto; si el texto no cabe en su mitad, se desplaza de lado a lado.
  function legendChip(color, gift, text) {
    return el("span", { class: `chip chip--${color}` }, giftImg(gift, "chip__ico"), el("span", { class: "chip__txt" }, el("span", { class: "chip__scroll" }, text)));
  }
  function fitLegend() {
    for (const box of Q.legend?.querySelectorAll(".chip__txt") || []) {
      const inner = box.firstChild;
      const over = inner.scrollWidth - box.clientWidth;
      box.classList.toggle("is-marquee", over > 2);
      if (over > 2) inner.style.setProperty("--shift", `${-over - 4}px`);
    }
  }
  addEventListener("resize", () => requestAnimationFrame(fitLegend));
  setTimeout(fitLegend, 1500);   // cuando cargan las fuentes y los íconos

  function renderQueue(s) {
    const lk = `${s.gifts.bump.icon}|${s.gifts.front.icon}|${s.gifts.bump.name}|${s.gifts.front.name}|${s.gifts.clear?.icon}|${s.gifts.clear?.name}|${s.gifts.dj?.icon}|${s.gifts.dj?.name}`;
    if (Q.legend.dataset.key !== lk) {
      Q.legend.dataset.key = lk;
      Q.legend.replaceChildren(
        legendChip("green", s.gifts.bump, "fila con prioridad"),
        legendChip("gold", s.gifts.front, "primero en fila"),
        s.gifts.clear?.name ? legendChip("red", s.gifts.clear, "vaciar fila") : null,
        s.gifts.dj?.name ? legendChip("purple", s.gifts.dj, "ser el DJ") : null);
      requestAnimationFrame(fitLegend);
    }
    const list = s.queue.slice(0, MAX_ROWS);
    const keep = new Set(list.map((e) => e.rid));
    for (const [rid, row] of rows) if (!keep.has(rid)) {
      rows.delete(rid);
      row.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.6) translateX(-40%)" }], { duration: 300 }).finished.then(() => row.remove());
    }
    flip(Q.list, () => list.forEach((e, i) => {
      const row = queueRow(e);
      row.pos.textContent = String(i + 1);
      row.classList.toggle("is-next", i === 0);
      Q.list.append(row);
    }));
    Q.more.textContent = s.queue.length > MAX_ROWS ? `+${s.queue.length - MAX_ROWS} más en la fila` : "";
    // Sin nadie en la fila, la pantalla se oculta (aparece con animación cuando entra el primero).
    Q.root.classList.toggle("is-empty", s.queue.length === 0);
  }
  function moveFx(rid, front, gift) {
    const row = rows.get(rid);
    if (row) {
      row.classList.add(front ? "is-front" : "is-bump");
      const tag = el("span", { class: `row__tag ${front ? "row__tag--gold" : ""}` }, giftImg(gift, "chip__ico"), front ? "¡PRIMERO EN FILA!" : "⭐ FILA CON PRIORIDAD");
      row.append(tag);
      tag.animate([{ transform: "scale(0)", opacity: 0 }, { transform: "scale(1.3)", opacity: 1, offset: 0.3 }, { transform: "scale(1)", opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 1800 }).finished.then(() => tag.remove());
      burst(row, front ? "gold" : "green", front ? 24 : 10);
      setTimeout(() => row.classList.remove("is-front", "is-bump"), 1800);
    }
    play(front ? "front" : "move");
  }

  // ==================== ANUNCIOS ====================
  const A = {};
  if (has("alerts")) { A.root = el("section", { class: "alerts" }); stage.append(A.root); }
  const bigQueue = [];
  let bigBusy = false;
  // La cola de anuncios corre igual en todas las vistas (sin dibujar donde no hay anuncios),
  // así el sonido de la vista de audio cae justo cuando aparece cada cartel.
  function big(content, cls, ms, onShow) {
    bigQueue.push({ content, cls, ms, onShow });
    if (!bigBusy) nextBig();
  }
  function nextBig() {
    const item = bigQueue.shift();
    if (!item) { bigBusy = false; return; }
    bigBusy = true;
    if (!A.root) { item.onShow?.(); setTimeout(nextBig, item.ms + 380); return; }
    const card = el("div", { class: `big ${item.cls || ""}` }, el("span", { class: "big__rays" }), ...item.content);
    A.root.replaceChildren(card);
    item.onShow?.();
    card.animate([{ transform: "scale(.2) rotate(-8deg)", opacity: 0 }, { transform: "scale(1.12) rotate(2deg)", opacity: 1, offset: 0.55 }, { transform: "scale(.97)", offset: 0.8 }, { transform: "scale(1)", opacity: 1 }], { duration: 700, easing: "ease-out" });
    setTimeout(() => card.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.7) translateY(30px)" }], { duration: 380, easing: "ease-in" }).finished.then(() => { card.remove(); nextBig(); }), item.ms);
  }

  // ==================== FEED ====================
  const F = {};
  if (has("feed")) { F.root = el("section", { class: "feed" }); stage.append(F.root); }
  function toast(content, cls = "") {
    if (!F.root) return;
    const t = el("div", { class: `toast ${cls}` }, ...content);
    F.root.prepend(t);
    while (F.root.children.length > 5) F.root.lastChild.remove();
    t.animate([{ transform: "translateX(-110%) scale(.9)", opacity: 0 }, { transform: "translateX(4%) scale(1.03)", opacity: 1, offset: 0.7 }, { transform: "translateX(0) scale(1)" }], { duration: 420, easing: "ease-out" });
    setTimeout(() => t.animate([{ opacity: 1 }, { opacity: 0, transform: "translateX(-30%)" }], { duration: 400 }).finished.then(() => t.remove()), 5200);
  }

  // ==================== EVENTOS ====================
  function onEvent(e) {
    switch (e.type) {
      case "gift": {
        const ef = e.effect;
        if (ef?.type === "vote") voteFx(e);
        else if (ef?.type === "move") moveFx(ef.rid, ef.front, e.gift);
        else if (ef?.type === "clear") { topFlash("¡FILA VACÍA!", "flash--hurry"); play("front"); }
        else play(e.coins >= 30 ? "bigGift" : "coin");
        const who = e.tt?.nick || "Alguien";
        const what = ef?.type === "vote" ? ` → ${state?.dancers?.[ef.slot]?.display || `bailarín ${ef.slot + 1}`}` : ef?.type === "move" ? (ef.front ? " · primero en fila" : " · fila con prioridad") : ef?.type === "clear" ? " · vació la fila" : "";
        toast([avatar(e.tt?.avatar, who, "toast__ava"), el("span", { class: "toast__txt" }, el("b", {}, who), ` envió ${e.count > 1 ? `${e.count}× ` : ""}`), giftImg(e.gift, "toast__ico"), el("span", { class: "toast__txt" }, what)], `toast--gift${e.coins >= 30 ? " toast--big" : ""}`);
        break;
      }
      // El control pide recargar las pantallas (versión nueva).
      case "reload":
        location.reload();
        break;
      // Narrador: frase en mp3 (solo la pantalla de audio la reproduce).
      case "say":
        if (view === "voice" || !e.external) voice?.say(e.url, e.volume);
        break;
      // Un bailarín ya está en la pista (el juego lo vistió): trueno con el rayo de la entrada.
      case "ready":
        play("thunder");
        break;
      case "join":
        play("join");
        toast([avatar(e.entry.avatar, e.entry.name, "toast__ava"), el("span", { class: "toast__txt" }, e.where === "dancer" ? `💃 ${e.entry.display || e.entry.name} ¡sube al escenario!` : `✅ ${e.entry.display || e.entry.name} entró a la fila (#${e.position})`)], "toast--join");
        break;
      case "rename":
        play("join");
        toast([avatar(e.entry.avatar, e.entry.name, "toast__ava"), el("span", { class: "toast__txt" }, `✏️ ${e.from.name} → ${e.entry.display || e.entry.name} (fila #${e.position})`)], "toast--join");
        break;
      case "reject":
        play("bad");
        toast([el("span", { class: "toast__txt" }, `⚠️ ${e.entry.name}: su personaje no cargó`)], "toast--bad");
        break;
      case "round_start": {
        const champ = state?.champion;
        big([el("p", { class: "big__kicker" }, "💃 ¡A BAILAR! 🕺"), el("p", { class: "big__title" }, `RONDA ${e.n}`),
          e.trend ? el("p", { class: "big__trend" }, `🎵 ${e.trend}`) : null,
          el("p", { class: "big__sub" }, champ && e.n > 1 ? `🔥 ${champ.name} defiende su racha x${champ.wins}. ¿Quién lo derrocará?` : "¡Que empiece el baile!")], "big--round", 2600, () => play("round"));
        break;
      }
      case "winner":
        if (e.dethroned) {
          big([el("p", { class: "big__kicker" }, "👑💥 ¡DERROCADO! 💥👑"), el("p", { class: "big__title big__title--sm" }, e.entry?.display || e.entry?.name || ""),
            el("p", { class: "big__sub" }, `venció a ${e.dethroned.name} y su racha de ${e.dethroned.wins}`)], "big--dethrone", 2600, () => play("dethrone"));
        }
        if (e.entry) {
          big([
            el("p", { class: "big__kicker" }, "🏆 ¡GANADOR! 🏆"),
            e.entry.avatar ? el("img", { class: "big__img", src: e.entry.avatar, alt: "" }) : null,
            el("p", { class: "big__title" }, e.entry.display || e.entry.name),
            e.wins > 1 ? el("p", { class: "big__streak" }, `🔥 ¡${e.wins} RONDAS SEGUIDAS! 🔥`) : null,
            e.entry.top?.length ? el("div", { class: "big__donors" }, el("span", {}, "Gracias a:"), ...e.entry.top.map((d, i) => el("span", { class: "big__donor" }, avatar(d.avatar, d.nick, i === 0 ? "ava--gold" : ""), d.nick))) : null,
            // El premio es por ganar la ronda (no por donar) y se reclama en el juego: así se invita a entrar.
            state?.showPrize === false ? null : el("p", { class: "big__sub" }, `@${e.entry.name} · 🥚 Su premio lo espera en Huevos del Cielo`),
          ], "big--win", 7000, () => { play("winner"); if (A.root) confetti(A.root); });
        } else {
          // Empate: nadie gana (ni premio). Los empatados siguen solo si no hay nadie en la fila.
          const tied = e.tied || [];
          big([
            el("p", { class: "big__kicker" }, e.points > 0 ? "🤝 ¡EMPATE! 🤝" : "Ronda terminada"),
            tied.length && e.points > 0 ? el("div", { class: "big__tied" }, ...tied.map((d) => el("span", { class: "big__donor" }, avatar(d.avatar, d.name), short(d.display || d.name, 14)))) : null,
            el("p", { class: "big__sub" }, e.points > 0 ? `Empataron con ${e.points} puntos · ¡nadie gana esta vez!` : "Nadie donó esta vez · ¡siguientes bailarines!"),
          ], "big--round", 4500, () => play("dethrone"));
        }
        break;
      // Recordatorio de cómo jugar (poco frecuente, sin sonido y sin pedir regalos ni likes).
      case "prompt": {
        const v = PROMPTS[promptN++ % PROMPTS.length];
        big([el("p", { class: "big__kicker" }, v[0]), el("p", { class: "big__title big__title--sm" }, "🎮 CÓMO ENTRAR A BAILAR"),
          el("p", { class: "big__sub" }, v[1]), el("p", { class: "big__example" }, "Ejemplo: ", el("b", {}, "Electro2306"))], "big--prompt", 4500);
        break;
      }
      default:
    }
  }
  const PROMPTS = [
    ["💃 ¿QUIERES BAILAR? 🕺", "Escribe tu nombre de jugador en el chat y tu personaje sube al escenario"],
    ["🎤 ¡TU PERSONAJE EN EL LIVE!", "Solo tu nombre de jugador en el chat, sin nada más"],
  ];
  let promptN = 0;

  // Empate con puntos en plena ronda (2 o 3 iguales arriba).
  function isDuel(s) {
    if (s.phase !== "round") return false;
    const sc = s.dancers.map((d) => d?.score || 0);
    const max = Math.max(...sc);
    return max > 0 && sc.filter((x) => x === max).length >= 2;
  }

  // Cambios que se notan comparando estados (nuevo líder, entradas al escenario, desempate).
  function diff(s) {
    if (!prev) return;
    if (isDuel(s) && !isDuel(prev)) {
      const behind = s.dancers.some((d) => d && (d.score || 0) < Math.max(...s.dancers.map((x) => x?.score || 0)));
      topFlash(behind ? "⚔️ ¡EMPATE ARRIBA! ⚔️" : "⚔️ ¡TRIPLE EMPATE! ⚔️", "flash--duel");
      play("move");
    }
    const leadNow = s.dancers.findIndex((d) => d?.pose === "lead");
    const leadBefore = prev.dancers.findIndex((d) => d?.pose === "lead");
    if (s.phase === "round" && leadNow >= 0 && leadNow !== leadBefore) {
      topFlash(`🔥 ¡${s.dancers[leadNow].display || s.dancers[leadNow].name} VA GANANDO!`, `flash--${COLORS[leadNow]}`);
      play("leader");
    }
  }

  // ==================== MÚSICA ====================
  let music = null;
  let voice = null;
  autoReload();
  // ==================== VOZ DEL NARRADOR (?view=voice) ====================
  // Se abre en Chrome (no en LIVE Studio): solo el narrador, por la salida que elijas (por ejemplo
  // «CABLE Input» de VB-Cable, que LIVE Studio usa como micrófono «CABLE Output»).
  if (view === "voice") {
    document.body.classList.add("ov--bg");
    const KEY = "dance-voice-sink";
    let saved = "";
    try { saved = localStorage.getItem(KEY) || ""; } catch {}
    const pick = el("select", { class: "vsel" });
    const status = el("p", { class: "vstatus" }, "Elige la salida y toca «Activar».");
    const start = el("button", { class: "unlock vbtn", type: "button" }, "🎙️ Activar voz");
    const test = el("button", { class: "unlock vbtn", type: "button", hidden: true }, "🔔 Probar tono por esta salida");
    test.addEventListener("click", () => voice?.beep());
    const box = el("div", { class: "vbox" }, el("h1", {}, "🎙️ Voz del narrador"),
      el("p", {}, "Deja esta pestaña abierta en Chrome. La voz sale por el dispositivo elegido y no por la pantalla de audio de LIVE Studio."),
      pick, start, test, status);
    stage.append(box);
    async function listDevices() {
      // Chrome solo da los nombres de los dispositivos con permiso de micrófono (no se graba nada).
      try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach((t) => t.stop()); } catch {}
      const outs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput" && d.deviceId);
      if (!outs.some((d) => d.label)) status.textContent = "⚠️ Chrome no dio permiso de micrófono: sin él no se ven las salidas. Toca el candado de la barra de direcciones → Micrófono → Permitir, y recarga.";
      pick.replaceChildren(...outs.map((d) => el("option", { value: d.deviceId, selected: d.deviceId === saved }, d.label || "Salida sin nombre")));
      if (!outs.some((d) => d.deviceId === saved)) { const cable = outs.find((d) => /cable input|vb-audio|virtual/i.test(d.label)); if (cable) pick.value = cable.deviceId; }
    }
    start.addEventListener("click", async () => {
      try { localStorage.setItem(KEY, pick.value); } catch {}
      if (!pick.value) { status.textContent = "⚠️ Elige una salida (si no hay, da permiso de micrófono y recarga)."; return; }
      voice = voicePlayer(null, { sinkId: pick.value });
      const r = await voice.unlock();
      if (!r.ok) { status.textContent = `❌ No se pudo usar esa salida: ${r.error}`; voice = null; return; }
      status.textContent = `✅ Activa: la voz sale por «${pick.selectedOptions[0]?.textContent || "salida"}». Toca «Probar tono» y mira si se mueve el micrófono en LIVE Studio.`;
      start.hidden = true;
      test.hidden = false;
      voice.beep();
    });
    listDevices();
  }
  if (view === "audio" || (view === "all" && params.get("audio") !== "0")) {
    music = musicPlayer();
    if (params.get("debug") === "1") window.danceMusic = music;
    voice = voicePlayer(music);
    const hint = el("button", { class: "unlock", type: "button", onclick: () => { music.unlock(); sfx?.unlock(); } }, "🔊 Toca para activar el sonido");
    stage.append(hint);
    music.onBlocked((b) => { hint.hidden = !b; });
  }
  if (sfx && !music) {
    const hint = el("button", { class: "unlock", type: "button", onclick: () => { sfx.unlock(); hint.hidden = true; } }, "🔊 Toca para activar los efectos");
    stage.append(hint);
    setTimeout(() => { if (sfx.unlock()) hint.hidden = true; }, 300);
  }

  // Número gigante de la cuenta atrás (vista de anuncios), y "¡TIEMPO!" al llegar a 0.
  function countFx(sec) {
    if (!A.root || bigBusy) return;
    const n = el("div", { class: `count ${sec <= 3 ? "count--hot" : ""}` }, sec > 0 ? String(sec) : "¡TIEMPO!");
    A.root.append(n);
    n.animate([{ transform: "scale(3)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.25 }, { transform: "scale(1.05)", opacity: 0.95, offset: 0.7 }, { transform: "scale(.6)", opacity: 0 }], { duration: 950, easing: "ease-out" }).finished.then(() => n.remove());
    if (sec <= 3) burst(n, sec === 0 ? "gold" : "pink", 18);
  }

  // ==================== RELOJ ====================
  let clockOffset = 0;
  let lastCue = null;
  let lastSec = -1;
  function tick() {
    if (state) {
      let ms = state.round.totalMs;
      if (state.phase === "round") ms = state.round.endsAt - (Date.now() + clockOffset);
      else if (state.phase === "paused") ms = state.round.remainingMs;
      else if (state.phase === "result") ms = 0;
      const sec = Math.max(0, Math.ceil(ms / 1000));
      // Pausa entre rondas: "SIGUIENTE RONDA EN N" en la barra.
      if (T.round && state.phase === "waiting" && state.round.startsAt) {
        const left = Math.max(0, Math.ceil((state.round.startsAt - (Date.now() + clockOffset)) / 1000));
        const txt = left > 0 ? `SIGUIENTE RONDA EN ${left}` : "¡PREPÁRENSE!";
        if (T.round.firstChild.textContent !== txt) { T.round.firstChild.textContent = txt; T.round.animate([{ transform: "scale(1.2)" }, { transform: "scale(1)" }], { duration: 300 }); }
      }
      if (T.timer) {
        T.timer.textContent = fmtTime(ms);
      }
      if (state.phase === "round" && sec !== lastSec && lastSec !== -1) {
        if (sec <= 10 && sec > 0) {
          play("countdown", sec);
          // La cuenta grande la muestra la pantalla de anuncios (countFx); la barra no repite otra.
          countFx(sec);
        } else if (sec === 0) { play("buzzer"); countFx(0); }
      }
      lastSec = sec;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  connect({
    view,
    onState(s) {
      state = s;
      clockOffset = s.now - Date.now();
      if (T.root) renderTop(s);
      if (Q.root) renderQueue(s);
      diff(s);
      prev = s;
      // Cambio de cámara importante (DJ nuevo, líder, ganador, giro): «whoosh» con el plano.
      if (s.camCue?.id && s.camCue.id !== lastCue) { if (lastCue !== null && ["dj", "leader", "winner", "spin", "round"].includes(s.camCue.type)) play("whoosh"); lastCue = s.camCue.id; }
      if (music) music.update({ url: s.music.url, loopMs: s.music.loopMs, epoch: s.music.epoch, playing: s.music.playing, volume: s.music.volume, offsetMs: s.music.offsetMs, gain: s.music.gain ?? 1, preload: s.music.preload || [] });
      sfx?.setVolume(s.music.sfxVolume ?? 0.7);
      document.body.classList.toggle("is-off", s.phase === "off");
    },
    onEvent,
    onStatus(st) { document.body.classList.toggle("is-down", st === "down"); },
  });
})();
