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

  // ---------- audio compartido ----------
  // Un solo AudioContext para música y efectos, con un limitador al final: nada pasa de 0 dB
  // (la saturación al sumar música + efectos sonaba como estática).
  let sharedAudio = null;
  function audioOut() {
    if (!sharedAudio) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "playback" });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2; limiter.knee.value = 0; limiter.ratio.value = 20;
      limiter.attack.value = 0.002; limiter.release.value = 0.2;
      limiter.connect(ctx.destination);
      sharedAudio = { ctx, input: limiter };
    }
    if (sharedAudio.ctx.state === "suspended") sharedAudio.ctx.resume().catch(() => {});
    return sharedAudio;
  }

  // ---------- música en bucle sincronizada ----------
  // Fase = (ahora - epoch - offset) mod loopMs. La canción se decodifica entera y suena con Web Audio
  // (AudioBufferSourceNode en bucle): el reloj de audio no se traba ni repite trozos como un <audio>
  // que se reposiciona, y no se cambia la velocidad (eso metía ruido). Solo si el desfase pasa de
  // 60 ms se vuelve a arrancar en su sitio con un fundido corto. Cambios de canción = fundido cruzado.
  // Volumen: cada canción se mide al cargarla (RMS de las partes con sonido) y se lleva al mismo nivel.
  const TARGET_DB = -16;        // nivel al que se llevan todas las canciones
  const MAX_DECODED = 4;        // canciones decodificadas en memoria a la vez
  function loudnessGain(buf) {
    // RMS por bloques de 400 ms; se ignoran los silencios (< -50 dB) y se usa el promedio del resto.
    const block = Math.floor(buf.sampleRate * 0.4);
    const chans = [...Array(buf.numberOfChannels)].map((_, c) => buf.getChannelData(c));
    let peak = 0;
    const levels = [];
    for (let i = 0; i + block <= buf.length; i += block) {
      let sum = 0;
      for (const d of chans) for (let j = i; j < i + block; j += 4) { const v = d[j]; sum += v * v; if (v > peak) peak = v; else if (-v > peak) peak = -v; }
      const rms = Math.sqrt(sum / (Math.ceil(block / 4) * chans.length));
      const db = 20 * Math.log10(rms || 1e-9);
      if (db > -50) levels.push(db);
    }
    if (!levels.length) return 1;
    levels.sort((a, b) => a - b);
    const mid = levels.slice(Math.floor(levels.length * 0.1));   // sin el 10 % más bajo
    const loud = 10 * Math.log10(mid.reduce((a, db) => a + 10 ** (db / 10), 0) / mid.length);
    // Sube o baja hasta el nivel objetivo, sin pasarse (el limitador cuida los picos que quedan).
    return Math.min(4, Math.max(0.2, 10 ** ((TARGET_DB - loud) / 20)));
  }

  function musicPlayer() {
    let cfg = { url: "", loopMs: 10000, epoch: 0, playing: false, volume: 0.8, offsetMs: 0, gain: 1 };
    let blocked = false;
    const listeners = new Set();
    const setBlocked = (b) => { if (b !== blocked) { blocked = b; listeners.forEach((f) => f(b)); } };
    const cache = new Map();      // url → Promise<{ buf, norm }>
    let out = null;               // { ctx, master }
    let cur = null;               // { url, loopMs, epoch, src, gain, startCtx, startPos, len }
    let failed = new Set();       // canciones que no se pudieron decodificar (se usa <audio> de respaldo)
    let fallback = null;

    const ensure = () => {
      if (!out) {
        const a = audioOut();
        const master = a.ctx.createGain();
        master.gain.value = cfg.volume;
        master.connect(a.input);
        out = { ctx: a.ctx, master };
        a.ctx.addEventListener("statechange", () => setBlocked(a.ctx.state !== "running"));
      } else if (out.ctx.state === "suspended") out.ctx.resume().catch(() => {});
      return out;
    };
    function load(url) {
      if (cache.has(url)) { const p = cache.get(url); cache.delete(url); cache.set(url, p); return p; }   // LRU
      const p = (async () => {
        const res = await fetch(url, { credentials: "same-origin" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await ensure().ctx.decodeAudioData(await res.arrayBuffer());
        return { buf, norm: loudnessGain(buf) };
      })();
      p.catch(() => { failed.add(url); cache.delete(url); });
      cache.set(url, p);
      while (cache.size > MAX_DECODED) cache.delete(cache.keys().next().value);
      return p;
    }
    // Las que pueden sonar pronto se bajan ya (al caché del navegador) y las cercanas se decodifican.
    function preload(urls) { for (const u of urls || []) if (u && !failed.has(u) && !cache.has(u)) load(u).catch(() => {}); }

    const loopLen = () => cfg.loopMs / 1000;
    const latency = () => (out.ctx.outputLatency || 0) + (out.ctx.baseLatency || 0);
    // Hora del reloj de la PC (ms) en la que se OYE el instante T del reloj de audio. getOutputTimestamp
    // dice qué instante de audio salía por el parlante y cuándo: así no hay desfase fijo por la latencia.
    let precise = false;   // true si la última cuenta usó la marca de salida (recién activado el audio aún no hay)
    const heardAt = (T) => {
      const ts = out.ctx.getOutputTimestamp?.();
      precise = Boolean(ts && ts.contextTime > 0 && ts.performanceTime > 0);
      if (precise) return Date.now() - (performance.now() - ts.performanceTime) + (T - ts.contextTime) * 1000;
      return Date.now() + (T - out.ctx.currentTime + latency()) * 1000;
    };
    // Segundo de la vuelta que tiene que sonar en el instante de audio T.
    const posAt = (T) => {
      const t = heardAt(T) - cfg.epoch - cfg.offsetMs;
      return ((t % cfg.loopMs) + cfg.loopMs) % cfg.loopMs / 1000;
    };

    function stopCur(fade = 0.35) {
      if (!cur) return;
      const { src, gain } = cur;
      const t = out.ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + fade);
      try { src.stop(t + fade + 0.05); } catch {}
      cur = null;
    }
    function startNow(item, fade) {
      const { ctx, master } = ensure();
      const buf = item.buf;
      const len = loopLen();
      const lead = 0.06;
      const pos = posAt(ctx.currentTime + lead);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      // La vuelta dura loopMs: si la canción es más larga se corta ahí; si es más corta, el resto es silencio.
      src.loop = len <= buf.duration + 0.02;
      if (src.loop) { src.loopStart = 0; src.loopEnd = Math.min(len, buf.duration); }
      const gain = ctx.createGain();
      const level = item.norm * (cfg.gain || 1);
      const when = ctx.currentTime + lead;
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(level, when + fade);
      src.connect(gain).connect(master);
      stopCur(Math.max(0.05, fade));
      if (!src.loop && pos >= buf.duration) {   // estamos en el silencio del final de la vuelta
        cur = { url: cfg.url, loopMs: cfg.loopMs, epoch: cfg.epoch, offsetMs: cfg.offsetMs, src: null, gain, item, waitUntil: when + (len - pos), level };
        return;
      }
      src.start(when, pos);
      cur = { url: cfg.url, loopMs: cfg.loopMs, epoch: cfg.epoch, offsetMs: cfg.offsetMs, src, gain, item, startCtx: when, startPos: pos, len, level, precise };
    }
    // Dónde va de verdad la canción que suena (segundo de la vuelta).
    const playingPos = () => {
      const el = out.ctx.currentTime - cur.startCtx;
      const p = cur.startPos + el;
      return cur.src.loop ? p % Math.min(cur.len, cur.item.buf.duration) : p;
    };

    let busy = false;
    async function step() {
      if (busy) return;
      if (!cfg.playing || !cfg.url) { if (out) stopCur(0.6); fallback?.stop(); return; }
      if (failed.has(cfg.url)) { stopCur(0.3); (fallback ||= legacyPlayer(setBlocked)).update(cfg); return; }
      fallback?.stop();
      const { ctx } = ensure();
      if (ctx.state !== "running") { setBlocked(true); return; }
      setBlocked(false);
      const same = cur && cur.url === cfg.url && cur.loopMs === cfg.loopMs && cur.epoch === cfg.epoch && cur.offsetMs === cfg.offsetMs;
      if (!same) {
        busy = true;
        try {
          const url = cfg.url;
          // Otra canción que todavía no está lista (descargando): la anterior se apaga ya, no sigue sonando
          // mientras el juego baila la nueva; al estar lista entra en su punto exacto.
          const pending = load(url);
          let ready = false;
          pending.then(() => { ready = true; }, () => {});
          await Promise.resolve();
          if (!ready && cur && cur.url !== url) stopCur(0.25);
          const item = await pending;
          // Cambio de canción: fundido cruzado; misma canción con otro epoch: fundido corto.
          if (cfg.playing && cfg.url === url) startNow(item, cur && cur.url === url ? 0.12 : 0.35);
        } catch { /* failed → respaldo en el siguiente paso */ }
        finally { busy = false; }
        return;
      }
      // Volumen propio de la canción cambiado desde el control.
      const level = cur.item.norm * (cfg.gain || 1);
      if (Math.abs(level - cur.level) > 0.001) { cur.level = level; cur.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.1); }
      // Vuelta con silencio al final: arranca al empezar la siguiente vuelta.
      if (!cur.src) { if (ctx.currentTime >= cur.waitUntil - 0.08) startNow(cur.item, 0.02); return; }
      if (!cur.src.loop) {
        // Canción más corta que la vuelta: al terminar la canción se espera y se vuelve a empezar.
        if (playingPos() >= cur.item.buf.duration - 0.02 || posAt(ctx.currentTime) < cur.startPos - 0.5) startNow(cur.item, 0.02);
        return;
      }
      // Desfase con el reloj de la PC (el baile del juego). Pasa poco: el reloj de audio es muy estable.
      const len = Math.min(cur.len, cur.item.buf.duration);
      let drift = playingPos() - posAt(ctx.currentTime);
      drift = ((drift + len / 2) % len + len) % len - len / 2;
      // Dos lecturas seguidas fuera de margen (una sola puede ser ruido del reloj): se recoloca.
      cur.off = Math.abs(drift) > 0.07 ? (cur.off || 0) + 1 : 0;
      // Arrancó con la cuenta aproximada (sin marca de salida): en cuanto la hay, se afina una vez.
      if (cur.off >= 2 || (!cur.precise && precise && Math.abs(drift) > 0.01)) startNow(cur.item, 0.08);
    }
    setInterval(step, 250);
    document.addEventListener("visibilitychange", step);

    return {
      phase() { const t = Date.now() - cfg.epoch - cfg.offsetMs; const loop = Math.floor(t / cfg.loopMs); return { loop, ms: ((t % cfg.loopMs) + cfg.loopMs) % cfg.loopMs }; },
      update(next) {
        cfg = { ...cfg, ...next };
        if (out) out.master.gain.setTargetAtTime(Math.max(0, Math.min(1, cfg.volume ?? 0.8)), out.ctx.currentTime, 0.05);
        preload([cfg.url, ...(next.preload || [])]);
        step();
      },
      // Para revisar desde la consola (?debug=1): qué suena, dónde va y cuánto se desfasa del reloj.
      debug() {
        if (!cur || !out) return { playing: false, ctx: out?.ctx.state || "none", fallback: Boolean(fallback) };
        const len = Math.min(cur.len || 0, cur.item.buf.duration);
        const now = cur.src ? playingPos() : null;
        const want = posAt(out.ctx.currentTime);
        return { ctx: out.ctx.state, url: cur.url, pos: now, want, drift: now == null ? null : ((now - want + len / 2) % len + len) % len - len / 2, norm: cur.item.norm, level: cur.level, latency: latency() };
      },
      mute(m) { if (out) out.master.gain.value = m ? 0 : cfg.volume; },
      // Baja la música mientras habla el narrador (on) y la vuelve a subir (off), con rampa suave.
      duck(on) { if (!out) return; out.master.gain.setTargetAtTime(Math.max(0, Math.min(1, cfg.volume ?? 0.8)) * (on ? 0.35 : 1), out.ctx.currentTime, on ? 0.08 : 0.35); },
      unlock() { const { ctx } = ensure(); return ctx.resume().then(() => { setBlocked(ctx.state !== "running"); step(); }).catch(() => setBlocked(true)); },
      onBlocked(fn) { listeners.add(fn); fn(blocked); },
    };
  }

  // Respaldo: <audio> (solo si la canción no se pudo decodificar, p. ej. un enlace externo sin CORS).
  function legacyPlayer(setBlocked) {
    const audio = new Audio();
    audio.preload = "auto";
    let lastLoop = -1;
    let cfg = {};
    return {
      update(next) {
        cfg = next;
        if (audio.dataset.src !== cfg.url) { audio.dataset.src = cfg.url; audio.src = cfg.url; lastLoop = -1; }
        audio.volume = Math.max(0, Math.min(1, (cfg.volume ?? 0.8) * Math.min(1, cfg.gain || 1)));
        const t = Date.now() - cfg.epoch - cfg.offsetMs;
        const loop = Math.floor(t / cfg.loopMs);
        const target = (((t % cfg.loopMs) + cfg.loopMs) % cfg.loopMs) / 1000;
        if (audio.readyState >= 1 && (loop !== lastLoop || Math.abs(audio.currentTime - target) > 0.5)) { lastLoop = loop; try { audio.currentTime = target; } catch {} }
        if (audio.paused) audio.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
      },
      stop() { if (!audio.paused) audio.pause(); },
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
    // Mismo AudioContext y limitador que la música (ver audioOut).
    const ensure = () => {
      if (!ctx) {
        const a = audioOut();
        ctx = a.ctx;
        master = ctx.createGain();
        master.gain.value = volume;
        master.connect(a.input);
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
      // Trueno (entrada a la pista con rayo): chasquido agudo + retumbo grave que se apaga.
      thunder() { const s = t0(); noise(s, 0.18, { gain: 0.45, from: 6000, to: 1500, q: 0.6 }); noise(s + 0.05, 2.2, { gain: 0.5, from: 400, to: 40, q: 0.5 }); tone(48, s + 0.05, 1.8, { type: "sine", gain: 0.6, slide: 0.6 }); },
      // Barrido de cámara: ruido que sube y baja de tono (acompaña los planos especiales).
      whoosh() { const s = t0(); noise(s, 0.45, { gain: 0.16, from: 300, to: 4000, q: 1.2 }); noise(s + 0.2, 0.35, { gain: 0.08, from: 5000, to: 900, q: 1 }); },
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

  // ---------- narrador (mp3 de Edge-TTS que genera la API) ----------
  // Cola: una frase a la vez. Mientras habla, la música baja (music.duck).
  // sinkId: id del dispositivo de salida (p. ej. un cable de audio virtual). Con sinkId usa un
  // AudioContext propio con esa salida; sin él, el de la música (con su limitador).
  function voicePlayer(music, { sinkId = "" } = {}) {
    const queue = [];
    let busy = false;
    let own = null;
    const output = () => {
      if (!sinkId) return audioOut();
      if (!own) {
        const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "playback" });
        if (ctx.setSinkId) ctx.setSinkId(sinkId).catch(() => {});
        own = { ctx, input: ctx.destination };
      }
      if (own.ctx.state === "suspended") own.ctx.resume().catch(() => {});
      return own;
    };
    async function next() {
      if (busy || !queue.length) return;
      busy = true;
      const { url, volume } = queue.shift();
      try {
        const { ctx, input } = output();
        const buf = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = Math.max(0, Math.min(1.5, volume ?? 1));
        src.buffer = buf;
        src.connect(gain).connect(input);
        music?.duck(true);
        await new Promise((resolve) => { src.onended = resolve; src.start(); setTimeout(resolve, (buf.duration + 1) * 1000); });
      } catch {}
      music?.duck(false);
      busy = false;
      setTimeout(next, 250);
    }
    return {
      say(url, volume) { if (queue.length < 4) queue.push({ url, volume }); next(); },
      // Activa la salida y confirma que Chrome la aceptó (si no, devuelve el error en vez de callarse).
      async unlock() {
        const o = output();
        if (sinkId && o.ctx.setSinkId) {
          try { await o.ctx.setSinkId(sinkId); } catch (e) { return { ok: false, error: e.message || String(e) }; }
          if (o.ctx.sinkId !== sinkId) return { ok: false, error: "Chrome no cambió la salida" };
        } else if (sinkId) return { ok: false, error: "Este navegador no permite elegir la salida (usa Chrome 110 o más nuevo)" };
        await o.ctx.resume();
        return { ok: true };
      },
      // Tono corto de prueba por la salida elegida (para ver moverse el micrófono en LIVE Studio).
      beep() {
        const { ctx, input } = output();
        const osc = ctx.createOscillator(); const g = ctx.createGain();
        osc.frequency.value = 660; g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
        osc.connect(g).connect(input); osc.start(); osc.stop(ctx.currentTime + 0.65);
      },
    };
  }

  // ---------- recarga sola con la versión nueva ----------
  // LIVE Studio deja las fuentes «Enlace» abiertas horas: si se despliega una versión nueva (cambia el ?v=
  // de los scripts en el HTML), la pantalla se recarga sola. También se recarga si el control lo pide.
  function autoReload() {
    const mine = (document.querySelector('script[src*="core.js"]')?.getAttribute("src") || "").split("v=")[1] || "";
    if (!mine || mine.startsWith("__")) return;
    setInterval(async () => {
      try {
        const html = await (await fetch(location.pathname, { cache: "no-store" })).text();
        const now = (/core\.js\?v=([^"'&]+)/.exec(html) || [])[1];
        if (now && now !== mine) location.reload();
      } catch {}
    }, 60_000);
  }

  window.Dance = { connect, musicPlayer, voicePlayer, autoReload, el, fmtTime, flip, key, params, sfxEngine, confetti, countTo, avatar };
})();
