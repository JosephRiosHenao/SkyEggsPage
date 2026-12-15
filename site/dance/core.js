// Dance Zone: conexión en vivo con la API (SSE) y música sincronizada con el juego.
// La música y los bailes de Roblox usan el mismo reloj: el de esta PC (Date.now() aquí y
// DateTime.now() en el cliente de Roblox). La API solo dice en qué milisegundo empezó la vuelta
// (epoch) y cuánto dura (loopMs); cada uno calcula la fase por su cuenta, así no hay retraso de red.
(() => {
  const params = new URLSearchParams(location.search);
  const key = params.get("k") || "";

  // ---------- conexión ----------
  function connect({ onState, onEvent, onStatus, view = "panel" }) {
    let es = null;
    let retry = 1000;
    const open = () => {
      const q = new URLSearchParams({ view });
      if (key) q.set("k", key);
      es = new EventSource(`/api/dance/stream?${q}`);
      es.addEventListener("open", () => { retry = 1000; onStatus?.("ok"); });
      es.addEventListener("state", (e) => { try { onState?.(JSON.parse(e.data)); } catch (err) { console.error(err); } });
      es.addEventListener("event", (e) => { try { onEvent?.(JSON.parse(e.data)); } catch (err) { console.error(err); } });
      es.addEventListener("error", () => {
        onStatus?.("down");
        es.close();
        setTimeout(open, retry);
        retry = Math.min(15000, retry * 2);
      });
    };
    open();
    return () => es?.close();
  }

  // ---------- música en bucle sincronizada ----------
  // Fase = (ahora - epoch - offset) mod loopMs. Al empezar cada vuelta se salta al inicio; dentro de
  // la vuelta, un desfase pequeño se corrige acelerando o frenando un poco la canción (sin cortes) y
  // solo un salto grande (> 0.4 s) vuelve a posicionar. Antes se reposicionaba con 45 ms de desfase
  // cada 50 ms: en Firefox currentTime avanza a saltos y la canción se reiniciaba sin parar.
  function musicPlayer() {
    const audio = new Audio();
    audio.preload = "auto";
    audio.crossOrigin = "anonymous";
    audio.preservesPitch = true;   // al corregir la velocidad no cambia el tono
    let cfg = { url: "", loopMs: 10000, epoch: 0, playing: false, volume: 0.8, offsetMs: 0 };
    let blocked = false;
    let lastLoop = -1;
    let prevEpoch = null;
    const listeners = new Set();
    const setBlocked = (b) => { if (b !== blocked) { blocked = b; listeners.forEach((f) => f(b)); } };

    const phase = () => {
      const t = Date.now() - cfg.epoch - cfg.offsetMs;
      const loop = Math.floor(t / cfg.loopMs);
      return { loop, ms: ((t % cfg.loopMs) + cfg.loopMs) % cfg.loopMs };
    };
    async function play() {
      try { await audio.play(); setBlocked(false); } catch { setBlocked(true); }
    }
    let lastSeek = 0;
    const seek = (t) => { try { audio.currentTime = t; lastSeek = performance.now(); } catch {} };
    function step() {
      if (!cfg.playing || !cfg.url) { if (!audio.paused) audio.pause(); lastLoop = -1; return; }
      const { loop, ms } = phase();
      const target = ms / 1000;
      const dur = Number.isFinite(audio.duration) ? audio.duration : Infinity;
      // Vuelta más larga que la canción: el resto de la vuelta es silencio.
      if (target >= dur - 0.03) { if (!audio.paused) audio.pause(); lastLoop = loop; return; }
      if (audio.readyState < 1) { if (audio.paused) play(); return; }   // aún cargando
      if (loop !== lastLoop) {
        lastLoop = loop;
        seek(target);                       // vuelta nueva: la canción empieza con el baile
        audio.playbackRate = 1;
      } else if (!audio.seeking && performance.now() - lastSeek > 800) {
        const drift = audio.currentTime - target;
        if (Math.abs(drift) > 0.4) seek(target);
        else audio.playbackRate = Math.abs(drift) < 0.03 ? 1 : Math.min(1.06, Math.max(0.94, 1 - drift * 0.6));
      }
      if (audio.paused) play();
    }
    setInterval(step, 120);
    document.addEventListener("visibilitychange", step);

    return {
      audio,
      phase,
      update(next) {
        const url = next.url || "";
        cfg = { ...cfg, ...next };
        audio.volume = Math.max(0, Math.min(1, cfg.volume ?? 0.8));
        if (audio.dataset.src !== url) {
          audio.dataset.src = url;
          if (url) audio.src = url; else { audio.pause(); audio.removeAttribute("src"); audio.load(); }
          lastLoop = -1;
        }
        // Epoch nuevo (otra canción, nuevo líder, ronda nueva): se vuelve a empezar desde la fase.
        if (next.epoch !== undefined && next.epoch !== prevEpoch) { prevEpoch = next.epoch; lastLoop = -1; }
        step();
      },
      mute(m) { audio.muted = m; },
      unlock: play,
      onBlocked(fn) { listeners.add(fn); fn(blocked); },
    };
  }

  // ---------- utilidades ----------
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : String(kid));
    return n;
  };
  const fmtTime = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
  // Reordena una lista con animación (FLIP): mide antes, cambia el DOM, anima la diferencia.
  function flip(container, apply) {
    const before = new Map([...container.children].map((c) => [c.dataset.key, c.getBoundingClientRect()]));
    apply();
    for (const c of container.children) {
      const b = before.get(c.dataset.key);
      if (!b) continue;
      const a = c.getBoundingClientRect();
      const dy = b.top - a.top;
      const dx = b.left - a.left;
      if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0,0)" }], { duration: 650, easing: "cubic-bezier(.2,.9,.25,1.15)" });
    }
  }

  // ---------- efectos de sonido (sintetizados con Web Audio: sin archivos) ----------
  function sfxEngine() {
    let ctx = null;
    let master = null;
    let volume = 0.7;
    const ensure = () => {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = volume;
        const comp = ctx.createDynamicsCompressor();
        master.connect(comp).connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    };
    const t0 = () => ensure().currentTime + 0.01;
    function tone(freq, start, dur, { type = "sine", gain = 0.3, slide = 0, attack = 0.005 } = {}) {
      const c = ensure();
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, start);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), start + dur);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(gain, start + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(g).connect(master);
      o.start(start); o.stop(start + dur + 0.05);
    }
    function noise(start, dur, { gain = 0.25, from = 800, to = 6000, q = 1 } = {}) {
      const c = ensure();
      const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = "bandpass"; f.Q.value = q;
      f.frequency.setValueAtTime(from, start);
      f.frequency.exponentialRampToValueAtTime(to, start + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(gain, start + dur * 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      src.connect(f).connect(g).connect(master);
      src.start(start); src.stop(start + dur);
    }
    const note = (n) => 440 * 2 ** ((n - 69) / 12);
    const arp = (notes, step, opts) => { const s = t0(); notes.forEach((n, i) => tone(note(n), s + i * step, opts.dur || 0.25, opts)); };
    const sounds = {
      // Moneda: más aguda cuanto más largo el combo.
      coin(combo = 1) { const s = t0(); const b = 84 + Math.min(combo, 12); tone(note(b), s, 0.09, { type: "square", gain: 0.12 }); tone(note(b + 7), s + 0.07, 0.18, { type: "square", gain: 0.12 }); },
      bigGift() { arp([72, 76, 79, 84, 88, 91], 0.06, { type: "triangle", gain: 0.22, dur: 0.35 }); noise(t0() + 0.1, 0.5, { gain: 0.08, from: 3000, to: 12000 }); },
      join() { const s = t0(); tone(note(79), s, 0.12, { type: "sine", gain: 0.25, slide: 1.5 }); tone(note(88), s + 0.08, 0.25, { type: "triangle", gain: 0.18 }); },
      move() { noise(t0(), 0.35, { gain: 0.18, from: 400, to: 5000, q: 2 }); const s = t0() + 0.25; tone(note(84), s, 0.2, { type: "triangle", gain: 0.2 }); tone(note(91), s + 0.08, 0.3, { type: "triangle", gain: 0.2 }); },
      front() { const s = t0(); tone(220, s, 0.6, { type: "sawtooth", gain: 0.12, slide: 4 }); noise(s, 0.6, { gain: 0.15, from: 300, to: 9000 }); arp([72, 76, 79, 84], 0.09, { type: "square", gain: 0.12, dur: 0.4 }); },
      leader() { arp([84, 88, 91], 0.07, { type: "triangle", gain: 0.2, dur: 0.3 }); },
      round() { const s = t0(); [0, 4, 7].forEach((i) => tone(note(60 + i), s, 0.9, { type: "sawtooth", gain: 0.09 })); tone(55, s, 0.3, { type: "sine", gain: 0.5, slide: 0.5 }); noise(s, 0.2, { gain: 0.2, from: 100, to: 400 }); },
      tick(urgent = false) { tone(urgent ? 1760 : 1200, t0(), 0.05, { type: "square", gain: urgent ? 0.14 : 0.08 }); },
      // Cuenta atrás de los últimos 10 s: cada segundo más agudo; 3-2-1 con golpe doble; 0 = bocina.
      countdown(sec) {
        const s = t0();
        const n = 72 + (10 - sec) * 1.5;
        tone(note(n), s, 0.16, { type: "square", gain: sec <= 3 ? 0.2 : 0.13 });
        tone(70, s, 0.18, { type: "sine", gain: sec <= 3 ? 0.55 : 0.35, slide: 0.5 });
        if (sec <= 3) { tone(note(n + 12), s + 0.12, 0.2, { type: "square", gain: 0.16 }); noise(s, 0.12, { gain: 0.18, from: 2000, to: 9000 }); }
      },
      buzzer() { const s = t0(); [0, 3, 7].forEach((i) => tone(note(55 + i), s, 0.9, { type: "sawtooth", gain: 0.13, slide: 1.02 })); tone(55, s, 0.6, { type: "sine", gain: 0.6, slide: 0.5 }); },
      drumroll(ms = 1200) { const s = t0(); const steps = Math.floor(ms / 45); for (let i = 0; i < steps; i++) noise(s + i * 0.045, 0.05, { gain: 0.08 + 0.25 * (i / steps), from: 150, to: 700, q: 0.7 }); tone(60, s + ms / 1000, 0.4, { type: "sine", gain: 0.6, slide: 0.5 }); },
      cheer() { const s = t0(); for (let i = 0; i < 6; i++) noise(s + i * 0.12, 1.4, { gain: 0.07, from: 600 + Math.random() * 400, to: 2500 + Math.random() * 1500, q: 0.8 }); },
      winner() {
        sounds.drumroll(1100);
        const s = t0() + 1.15;
        [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(note(n), s + i * 0.07, 0.45, { type: "square", gain: 0.12 }));
        [72, 76, 79, 84].forEach((n) => tone(note(n), s + 0.55, 1.5, { type: "triangle", gain: 0.13 }));
        noise(s + 0.5, 1.4, { gain: 0.12, from: 2000, to: 9000 });
        setTimeout(() => sounds.cheer(), 1500);
      },
      dethrone() { const s = t0(); tone(110, s, 0.8, { type: "sine", gain: 0.5, slide: 0.4 }); noise(s, 0.5, { gain: 0.3, from: 120, to: 60 }); arp([79, 75, 72, 67], 0.1, { type: "sawtooth", gain: 0.08, dur: 0.3 }); },
      bad() { tone(160, t0(), 0.25, { type: "sawtooth", gain: 0.12, slide: 0.7 }); },
    };
    return {
      play(name, ...args) { try { sounds[name]?.(...args); } catch {} },
      setVolume(v) { volume = Math.max(0, Math.min(1, Number(v) || 0)); if (master) master.gain.value = volume; },
      unlock() { ensure(); return ctx?.state === "running"; },
      get ready() { return ctx?.state === "running"; },
    };
  }

  // ---------- confeti (canvas a pantalla completa, fondo transparente) ----------
  function confetti(host, { count = 160, colors = ["#FF4FA0", "#2FA8FF", "#FFA31A", "#FFD23F", "#7CFF9B", "#ffffff"] } = {}) {
    const c = el("canvas", { class: "confetti" });
    host.append(c);
    const ctx = c.getContext("2d");
    const W = (c.width = innerWidth * devicePixelRatio);
    const H = (c.height = innerHeight * devicePixelRatio);
    const parts = Array.from({ length: count }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.55, vx: (Math.random() - 0.5) * W * 0.03, vy: -Math.random() * H * 0.035 - H * 0.01,
      s: (6 + Math.random() * 8) * devicePixelRatio, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[(Math.random() * colors.length) | 0],
    }));
    const start = performance.now();
    (function frame(now) {
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.vy += H * 0.0009; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx *= 0.99;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        ctx.globalAlpha = Math.max(0, 1 - t / 3800);
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
      }
      if (t < 3800) requestAnimationFrame(frame); else c.remove();
    })(start);
  }

  // Número que sube contando (para los puntajes).
  function countTo(node, to, ms = 450) {
    const from = Number(node.dataset.value || 0);
    node.dataset.value = String(to);
    if (from === to) { node.textContent = String(to); return; }
    const start = performance.now();
    (function frame(now) {
      const k = Math.min(1, (now - start) / ms);
      node.textContent = String(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(frame);
    })(start);
  }

  // Foto redonda de un donador (o su inicial si no hay foto).
  function avatar(src, label, cls = "") {
    const wrap = el("span", { class: `ava ${cls}`, title: label || "" });
    if (src) {
      const img = el("img", { src, alt: "", referrerpolicy: "no-referrer" });
      img.addEventListener("error", () => { img.remove(); wrap.textContent = (label || "?").trim().charAt(0).toUpperCase(); });
      wrap.append(img);
    } else wrap.textContent = (label || "?").trim().charAt(0).toUpperCase();
    return wrap;
  }

  window.Dance = { connect, musicPlayer, el, fmtTime, flip, key, params, sfxEngine, confetti, countTo, avatar };
})();
