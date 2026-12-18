// Narrador de Dance Zone: voz de Microsoft Edge "Leer en voz alta" (Edge-TTS, voz es-CO-GonzaloNeural).
// Es el mismo servicio que usa el navegador Edge (no es una API oficial con clave): si Microsoft lo cambia,
// el narrador se calla y el show sigue igual. Cada frase se guarda como mp3 en MEDIA_DIR/dance/voice
// (por hash del texto): las repetidas no se vuelven a pedir.
// Ver docs/sistemas/dance-zone.md del proyecto.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM = "143.0.3650.75";
const URL_BASE = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
export const VOICE = "es-CO-GonzaloNeural";

// Firma Sec-MS-GEC v2 (desde oct. 2026 Microsoft solo acepta esta; la v1 da 403). Port de edge-tts
// (rany2/edge-tts, drm.py): SHA-256 con un prefijo propio de Microsoft ya horneado en el estado inicial
// + una suma "CS64". Valor = "<16 hex>-<64 hex>" sobre "<ticks de Windows redondeados a 5 min><token>".
const M = 0xFFFFFFFFn;
const H = (list) => list.map(BigInt);
const SHA_INITIAL = H([0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19]);
const SHA_STATE = H([0xFD9FBEA2, 0x91243CE7, 0xBE499094, 0xCD2E1E0A, 0x6C006F49, 0x04BD35AB, 0xFEB0A7E4, 0x03EFFBD2]);
const SHA_SCHEDULE = H([0xEB24BF9E, 0x1558691F, 0xA0C09EE2, 0x0CFA32BA, 0xA622EE8C, 0xD1DD9491, 0xC0DD25A0, 0xF9E70AB6, 0xF0C31573, 0x7058CE4E, 0x7188E606, 0x00E5AB33, 0xD258B060, 0x72766564]);
const K = H([0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5, 0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5, 0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3, 0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174,
  0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC, 0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA, 0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7, 0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967,
  0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13, 0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85, 0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3, 0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070,
  0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5, 0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3, 0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208, 0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2]);
const SHA_ADJ = 0xC9DC06A7n;
const K_BLOCK = [...K.slice(0, 14), SHA_ADJ, ...K.slice(15)];
const SIG0_ADJ = 0x059C0B80n;
const SIG1_ADJ = 0x000B92C0n;
const CS64_COEF = [[0xE82E91B1, 0xB32700D0], [0x44DE24C6, 0x88DFF51D], [0x3BEB65BC, 0x29514038], [0xC89C5933, 0xB328CBDF], [0x8D1EC211, 0xD405B4D5], [0x314EF5D5, 0x26E55F3C], [0xE92491B1, 0x607801C6],
  [0xF0A5B9D5, 0x82B2C1FB], [0x06064CF3, 0xFA51A3DA], [0xDA79FA60, 0x207CC464], [0xBED20560, 0x3C3C74F3], [0x89F9C9F8, 0xD2D14B61], [0x35FA38C6, 0xBB04A2C1], [0xCB49E3C6, 0xC5626167]].map(H);
const CS64_FACTOR = 0x82893933n;
const CS64_ADJ0 = 0xF2F90B1An;
const CS64_ADJ1 = 0x0B1A0000n;
const rotr = (x, n) => ((x >> BigInt(n)) | (x << BigInt(32 - n))) & M;
const rol16 = (x) => (((x & M) << 16n) | ((x & M) >> 16n)) & M;
const sigma0 = (v) => rotr(v, 7) ^ rotr(v, 18) ^ (v >> 3n);
const sigma1 = (v) => rotr(v, 17) ^ rotr(v, 19) ^ (v >> 10n);
function expand(w, first = 16) { for (let i = first; i < 64; i++) w[i] = (sigma1(w[i - 2]) + w[i - 7] + sigma0(w[i - 15]) + w[i - 16]) & M; }
function rounds(state, w, first = 0) {
  let [a, b, c, d, e, f, g, h] = state;
  const k = first === 14 ? K_BLOCK : K;
  for (let i = first; i < 64; i++) {
    const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + (g ^ (e & (f ^ g))) + k[i] + w[i]) & M;
    const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) | (c & (a | b)))) & M;
    [a, b, c, d, e, f, g, h] = [(t1 + t2) & M, a, b, c, (d + t1) & M, e, f, g];
  }
  return [a, b, c, d, e, f, g, h];
}
const be = (buf, i, n) => { let v = 0n; for (let j = 0; j < n; j++) v = (v << 8n) | BigInt(buf[i + j] ?? 0); return v; };
function shaInit(d) {
  const w = new Array(14).fill(0n);
  w.push(be(d, 0, 3), be(d, 3, 4));
  for (let i = 16; i < 30; i++) {
    let v = SHA_SCHEDULE[i - 16];
    if (i - 2 >= 14) v += i === 16 ? sigma1(w[i - 2]) ^ SIG1_ADJ : sigma1(w[i - 2]);
    if (i - 7 >= 14) v += w[i - 7];
    if (i - 15 >= 14) v += i === 29 ? sigma0(w[i - 15]) ^ SIG0_ADJ : sigma0(w[i - 15]);
    w.push(v & M);
  }
  w.push((sigma1(w[28]) + w[23] + sigma0(w[15]) + w[14] + SHA_ADJ - K[14] + (1n << 34n)) & M);
  expand(w, 31);
  const work = rounds(SHA_STATE, w, 14);
  return SHA_INITIAL.map((x, i) => (x + work[i]) & M);
}
function shaDigest(data) {
  const length = 57 + data.length;
  const padLen = (((55 - length) % 64) + 64) % 64;
  const padded = Buffer.concat([data.subarray(7), Buffer.from([0x80]), Buffer.alloc(padLen), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(length * 8)); return b; })()]);
  let state = shaInit(data.subarray(0, 7));
  for (let o = 0; o < padded.length; o += 64) {
    const w = []; for (let j = 0; j < 16; j++) w.push(be(padded, o + j * 4, 4));
    expand(w);
    const work = rounds(state, w);
    state = state.map((x, i) => (x + work[i]) & M);
  }
  const out = Buffer.alloc(32); state.forEach((x, i) => out.writeUInt32BE(Number(x), i * 4));
  return out;
}
function cs64(data, digest) {
  let keyA = BigInt(digest.readUInt32LE(0)) | 1n;
  let keyB = BigInt(digest.readUInt32LE(4)) | 1n;
  const factors = [(keyA * CS64_FACTOR) & M, (keyB * CS64_FACTOR) & M];
  const terms = CS64_COEF.map(([c], i) => (c * factors[i % 2]) & M);
  const offsets = CS64_COEF.map(([, o]) => o);
  const raw = Buffer.concat([Buffer.from([0]), data]);
  const padded = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4)]);
  const words = []; for (let i = 0; i < padded.length; i += 4) words.push(BigInt(padded.readUInt32LE(i)));
  if (words.length % 2) words.push(0n);
  words.forEach((word, i) => {
    let term = word * (i % 2 === 0 ? keyA : keyB);
    let offset = rol16(word) * (i % 2 === 0 ? 0xEF0569FBn : 0xC31713DBn);
    if (i === 0) { term += CS64_ADJ0 * factors[0]; offset += CS64_ADJ1; }
    terms.push(term & M); offsets.push(offset & M);
  });
  let swapAcc = 0n, swapLast = 0n, state = 0n, acc = 0n;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i], y = terms[i + 1];
    let t = rol16((offsets[i] + x) & M);
    let q = (t * 0x76F50F34n) & M;
    swapAcc += (rol16(q) * 0xC3EFEA97n + q) & M;
    t = rol16((offsets[i + 1] + y) & M);
    q = (t * 0x1881CE3Cn) & M;
    swapLast = (rol16(q) * 0x35BD1EC9n + q) & M;
    swapAcc = (swapAcc + swapLast) & M;
    state = (state * keyA + x) & M;
    state = (rol16(state) * 0xCF98B111n) & M;
    state = (rol16(state) * 0x87085B9Fn) & M;
    state = (rol16(state) * 0x12CEB96Dn) & M;
    state = (rol16(state) * 0x257E1D83n) & M;
    acc += state;
    t = (state * keyB + y) & M;
    t = (rol16(t) * 0xA27416F5n) & M;
    t = (rol16(t) * 0xD38396FFn) & M;
    state = (rol16((rol16(t) * 0x7C932B89n) & M) * 0xBFA49F69n) & M;
    acc = (acc + state) & M;
  }
  return [swapLast ^ state, swapAcc ^ acc];
}
let clockSkew = 0;   // segundos; se corrige con la hora del servidor si responde 403
export function secMsGec(unixSeconds = Date.now() / 1000 + clockSkew) {
  let ticks = Math.floor(unixSeconds) + 11644473600;
  ticks -= ticks % 300;
  const data = Buffer.from(`${BigInt(ticks) * 10_000_000n}${TOKEN}`, "ascii");
  const digest = shaDigest(data);
  const [lo, hi] = cs64(data, digest);
  const c = Buffer.alloc(8); c.writeUInt32LE(Number(lo), 0); c.writeUInt32LE(Number(hi), 4);
  return `${c.toString("hex").toUpperCase()}-${digest.toString("hex").toUpperCase()}`;
}
const xml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);

// Texto → mp3 (Buffer). rate/pitch como en SSML ("+10%", "+0Hz").
// "ws" se carga al usarse: las pruebas de GitHub Actions corren sin node_modules (sin npm ci).
export async function synthesize(text, { voice = VOICE, rate = "+8%", pitch = "+0Hz", timeoutMs = 12_000 } = {}) {
  const { default: WebSocket } = await import("ws");
  return new Promise((resolve, reject) => {
    const url = `${URL_BASE}?TrustedClientToken=${TOKEN}&Sec-MS-GEC=${secMsGec()}&Sec-MS-GEC-Version=2-${CHROMIUM}&ConnectionId=${randomUUID().replace(/-/g, "")}`;
    const ws = new WebSocket(url, {
      headers: {
        Pragma: "no-cache", "Cache-Control": "no-cache", "Accept-Encoding": "gzip, deflate, br, zstd", "Accept-Language": "en-US,en;q=0.9",
        Cookie: `muid=${randomUUID().replace(/-/g, "").toUpperCase()};`,
        Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
        "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM.split(".")[0]}.0.0.0 Safari/537.36 Edg/${CHROMIUM.split(".")[0]}.0.0.0`,
      },
    });
    const chunks = [];
    const timer = setTimeout(() => { ws.terminate(); reject(new Error("tts_timeout")); }, timeoutMs);
    const done = (err) => { clearTimeout(timer); try { ws.close(); } catch {} if (err) reject(err); else if (!chunks.length) reject(new Error("tts_empty")); else resolve(Buffer.concat(chunks)); };
    ws.on("open", () => {
      const ts = new Date().toString();
      ws.send(`X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
        '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}');
      ws.send(`X-RequestId:${randomUUID().replace(/-/g, "")}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n` +
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='es-ES'><voice name='${voice}'><prosody pitch='${pitch}' rate='${rate}' volume='+0%'>${xml(text)}</prosody></voice></speak>`);
    });
    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        // 2 bytes = largo de la cabecera; después la cabecera ("Path:audio") y el audio.
        const len = data.readUInt16BE(0);
        if (data.subarray(2, 2 + len).toString().includes("Path:audio")) chunks.push(data.subarray(2 + len));
      } else if (String(data).includes("Path:turn.end")) done();
    });
    // 403 con la hora del servidor: se corrige el desfase del reloj para la próxima frase.
    ws.on("unexpected-response", (req, res) => {
      const server = Date.parse(res.headers.date || "");
      if (res.statusCode === 403 && Number.isFinite(server)) clockSkew = (server - Date.now()) / 1000;
      done(new Error(`tts_http_${res.statusCode}`));
    });
    ws.on("error", (e) => done(e));
    ws.on("close", () => done());
  });
}

// Caché en disco + cola (de a una frase) para no abrir muchas conexiones a la vez.
export function createVoice({ dir, log = console, synth = synthesize }) {
  // La carpeta se crea al guardar la primera frase (no al arrancar: en las pruebas no hay MEDIA_DIR con permisos).
  let chain = Promise.resolve();
  let failures = 0;
  let pausedUntil = 0;
  const status = { ok: 0, fail: 0, lastError: null, lastErrorAt: 0, lastOkAt: 0 };
  return {
    dir,
    status,
    // Devuelve la ruta pública del mp3 o null si no se pudo (el show sigue sin voz).
    // mood = { rate, pitch } (tono de la frase, ver moodFor); entra en el nombre del archivo.
    say(text, mood = null) {
      const rate = mood?.rate || "+8%";
      const pitch = mood?.pitch || "+0Hz";
      const name = `${createHash("sha256").update(`${VOICE}|${rate}|${pitch}|${text}`).digest("hex").slice(0, 24)}.mp3`;
      const path = join(dir, name);
      if (existsSync(path)) return Promise.resolve(`/api/dance/voice/${name}`);
      if (Date.now() < pausedUntil) return Promise.resolve(null);
      const job = chain.then(async () => {
        if (existsSync(path)) return `/api/dance/voice/${name}`;
        try {
          const mp3 = await synth(text, { rate, pitch });
          mkdirSync(dir, { recursive: true });
          writeFileSync(path, mp3);
          failures = 0;
          status.ok++; status.lastOkAt = Date.now();
          return `/api/dance/voice/${name}`;
        } catch (e) {
          // Tras 3 fallos seguidos se descansa 2 min (servicio caído o cambió): sin voz, sin trabar el show.
          if (++failures >= 3) { pausedUntil = Date.now() + 120_000; failures = 0; }
          log.warn("[dance] voz:", e.message);
          status.fail++; status.lastError = e.message; status.lastErrorAt = Date.now();
          return null;
        }
      });
      chain = job.catch(() => null);
      return job;
    },
    file(name) {
      if (!/^[a-f0-9]{24}\.mp3$/.test(name)) return null;
      const path = join(dir, name);
      return existsSync(path) ? readFileSync(path) : null;
    },
  };
}

// ---------- Qué dice el narrador ----------
const pick = (list) => list[Math.floor(Math.random() * list.length)];
// Nombres de usuario legibles en voz: sin guiones bajos y separando números ("dani_2010" → "dani 2010").
export const spoken = (name) => String(name || "").replace(/[_@]+/g, " ").replace(/([a-zA-Z])(\d)/g, "$1 $2").replace(/\s+/g, " ").trim().slice(0, 30);

// Nombres de TikTok: pueden tener groserías o símbolos raros. Si el nombre no es seguro o no se puede
// leer, el narrador no lo dice (saludo o agradecimiento genérico). Los nombres de Roblox no pasan por aquí:
// Roblox ya los modera. Se normaliza (minúsculas, sin acentos, 4→a, 3→e, 1→i, 0→o, 5→s, @→a, $→s, letras
// repetidas) y se busca cada palabra como parte del nombre.
const BAD = `puta puto putas putos pendej verga vrga mierda coño culo culero chinga chingada joto marica maricon cabron
zorra polla mamada mamon perra follar coger cogida pinga pija concha conchatu malparid hijueput gonorrea
idiota estupid imbecil retrasad mongol subnormal nazi hitler kkk violad rapist rape porno porn xxx sexo sexy nude
desnud tetas boobs hentai onlyfans fuck fck fuk shit bitch dick cock pussy nigg niga negrata fag retard whore slut
cum semen orgasm droga drogas coca weed marihuana suicid kill matar asesin muerte nsfw horny cachond caliente`.split(/\s+/);
function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/4|@/g, "a").replace(/3/g, "e").replace(/1|!/g, "i").replace(/0/g, "o").replace(/5|\$/g, "s").replace(/7/g, "t")
    .replace(/[^a-zñ_]/g, "").replace(/(.)\1+/g, "$1");
}
export function safeNick(nick) {
  const n = norm(nick);
  if (BAD.some((w) => n.includes(norm(w)))) return null;
  // Legible: solo letras/números/espacios después de quitar emojis y símbolos, y al menos 3 letras.
  const clean = String(nick || "").normalize("NFKC").replace(/[^\p{L}\p{N} _.-]/gu, "").replace(/[_.-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 24);
  if ((clean.match(/\p{L}/gu) || []).length < 3) return null;
  return spoken(clean);
}

// Frases por evento. Nunca piden regalos ni prometen nada a cambio (políticas de TikTok): anuncian,
// celebran, agradecen y explican cómo jugar. Escritas como habla una persona (muletillas, pausas con
// comas y puntos suspensivos) y con muchas variantes: `fresh` evita repetir las últimas de cada tipo.
const recent = new Map();   // tipo → últimas frases usadas
function fresh(kind, list) {
  const used = recent.get(kind) || [];
  const pool = list.filter((l) => !used.includes(l));
  const line = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))];
  used.push(line);
  while (used.length > Math.min(8, Math.max(0, list.length - 2))) used.shift();
  recent.set(kind, used);
  return line;
}

// Tono de cada tipo de frase (SSML prosody): emocionado para celebrar, tranquilo para explicar.
const MOODS = {
  hype: { rate: "+12%", pitch: "+3Hz" },
  warm: { rate: "+6%", pitch: "+1Hz" },
  calm: { rate: "+2%", pitch: "+0Hz" },
};
export function moodFor(type) {
  if (["winner", "clear", "round_start", "spot", "hype"].includes(type)) return MOODS.hype;
  if (["prompt", "repeat", "repeat_many", "djhow"].includes(type)) return MOODS.calm;
  return MOODS.warm;
}

const PROMPT = [
  "Oigan, si quieren bailar, solo escriban su usuario de Roblox en el chat. Así de fácil.",
  "¿Quieres salir bailando? Escribe tu usuario de Roblox en el chat y te meto en la fila.",
  "Para entrar a la pista, escribe tu usuario de Roblox, tal cual, sin espacios ni arroba.",
  "Ojo, que es el nombre de usuario, no el nombre visible. Ese que sale con arroba en tu perfil.",
  "Escribe solo tu usuario en el chat, nada más, y tu personaje aparece aquí bailando.",
  "Si no te agregué, revisa que tu usuario esté bien escrito, letra por letra. Pasa mucho, tranquilo.",
  "La pista sigue abierta, eh. Escribe tu usuario de Roblox y te sumo a la fila.",
  "¿Te animas? Tu usuario de Roblox en el chat, y en un ratito te toca bailar.",
  "Bueno, recordatorio rápido: usuario de Roblox en el chat, y entras a la fila. Sin arroba.",
  "Si ves tu nombre en la fila, ya estás. Solo espera tu turno, que ya llega.",
  "Los que acaban de llegar: escriban su usuario de Roblox y su personaje sale a bailar.",
  "Mira, es facilito: copias tu usuario de Roblox, lo pegas en el chat, y listo.",
];
const DJHOW = [
  "Por cierto, ¿quieres ser el DJ? El DJ es quien más ha apoyado el show en este live. Y ojo, necesita tener su usuario de Roblox escrito para salir en la cabina.",
  "¿Ven la cabina del DJ? Ahí sale la persona que más ha apoyado el live, con su avatar de Roblox. Si quieres estar ahí, escribe tu usuario primero.",
  "Dato: el DJ cambia solo. Sale quien más ha apoyado el show hoy, siempre que haya escrito su usuario de Roblox.",
  "Si alguna vez quisiste ser DJ… aquí puedes. La cabina es para quien más apoya el live. Escribe tu usuario para que salga tu personaje.",
];

// Nombres de los regalos de TikTok dichos en español: [singular, plural]. Los que no están se dicen tal cual.
const GIFTS_ES = {
  "rose": ["una rosa", "rosas"], "rosa": ["una rosa", "rosas"], "ice cream cone": ["un helado", "helados"], "gg": ["un GG", "GG"],
  "tiktok": ["un TikTok", "TikToks"], "thumbs up": ["un pulgar arriba", "pulgares arriba"], "finger heart": ["un corazón con los dedos", "corazones con los dedos"],
  "hand heart": ["un corazón con las manos", "corazones con las manos"], "hand hearts": ["unos corazones con las manos", "corazones con las manos"],
  "heart me": ["un corazón", "corazones"], "hearts": ["unos corazones", "corazones"], "capybara": ["un capibara", "capibaras"], "doughnut": ["una dona", "donas"],
  "perfume": ["un perfume", "perfumes"], "lion": ["un león", "leones"], "universe": ["un universo", "universos"], "galaxy": ["una galaxia", "galaxias"],
  "love you": ["un te quiero", "te quieros"], "sunglasses": ["unas gafas de sol", "gafas de sol"], "money gun": ["una pistola de dinero", "pistolas de dinero"],
  "hat and mustache": ["un sombrero y bigote", "sombreros y bigotes"], "cap": ["una gorra", "gorras"], "hi": ["un hola", "holas"], "mic": ["un micrófono", "micrófonos"],
  "swan": ["un cisne", "cisnes"], "train": ["un tren", "trenes"], "confetti": ["confeti", "confetis"], "butterfly": ["una mariposa", "mariposas"],
  "paper crane": ["una grulla de papel", "grullas de papel"], "little crown": ["una coronita", "coronitas"], "gold mine": ["una mina de oro", "minas de oro"],
  "disco ball": ["una bola de disco", "bolas de disco"], "fireworks": ["unos fuegos artificiales", "fuegos artificiales"], "rainbow": ["un arcoíris", "arcoíris"],
  "cotton candy": ["un algodón de azúcar", "algodones de azúcar"], "lollipop": ["una paleta", "paletas"], "teddy bear": ["un osito", "ositos"],
  "panda": ["un panda", "pandas"], "corgi": ["un corgi", "corgis"], "rocket": ["un cohete", "cohetes"], "airplane": ["un avión", "aviones"],
  "sports car": ["un auto deportivo", "autos deportivos"], "yacht": ["un yate", "yates"], "castle": ["un castillo", "castillos"], "unicorn": ["un unicornio", "unicornios"],
  "dragon": ["un dragón", "dragones"], "crown": ["una corona", "coronas"], "diamond": ["un diamante", "diamantes"], "star": ["una estrella", "estrellas"],
  "gift box": ["una caja de regalo", "cajas de regalo"], "coffee": ["un café", "cafés"], "cake": ["un pastel", "pasteles"], "pizza": ["una pizza", "pizzas"],
  "flower": ["una flor", "flores"], "flowers": ["unas flores", "flores"], "heart": ["un corazón", "corazones"], "kiss": ["un beso", "besos"],
  "ice cream": ["un helado", "helados"], "balloon": ["un globo", "globos"], "balloons": ["unos globos", "globos"], "watermelon": ["una sandía", "sandías"],
};
// "una rosa" / "3 rosas" / "el regalo".
export function giftEs(name, count = 1) {
  const g = GIFTS_ES[String(name || "").trim().toLowerCase()];
  if (!g) return count > 1 ? `${count} ${name}` : String(name || "el regalo");
  return count > 1 ? `${count} ${g[1]}` : g[0];
}

export function lineFor(e) {
  switch (e.type) {
    case "join": {
      const n = spoken(e.entry?.display || e.entry?.name);
      if (e.where === "dancer") return fresh("join_dancer", [
        `¡${n} entra a la pista de baile!`, `¡Atención, atención! ${n} sube al escenario.`, `¡Llegó ${n}! A ver qué pasos trae.`, `¡Bienvenido a la pista, ${n}!`,
        `¡Abran paso, que viene ${n}!`, `¡${n} ya está en la pista! Uy, esto se pone bueno.`, `Y ahora… directo a la pista… ¡${n}!`, `¡${n} está listo para bailar!`,
        `¡Un aplauso para ${n}, que acaba de entrar!`, `¡Entra ${n}! Vamos a ver de qué es capaz.`, `Miren quién llegó… ¡${n}! Bienvenido.`, `¡${n} a la pista! Dale con todo.`,
        `¡Ahí está ${n}! Con ese estilo, cuidado los demás.`, `¡Ya era hora, ${n}! Te toca bailar.`]);
      return fresh("join_queue", [
        `¡${n} ya está en la fila!`, `${n}, ya estás en la fila. Vas en el puesto ${e.position}.`, `¡Bienvenido, ${n}! Ya tienes tu turno.`,
        `¡Anotado, ${n}! Puesto ${e.position}.`, `Listo, ${n}, ya te tengo. Prepárate, que pronto te toca.`, `${n} se suma a la fila. ¡Ve calentando!`,
        `¡Perfecto, ${n}! Ya estás en la lista.`, `Ok, ${n}, quedaste en la fila, puesto ${e.position}. Tranqui, ya te llamo.`, `¡Hecho! ${n} entra a la fila.`,
        `${n}, te apunté. Número ${e.position} en la fila.`]);
    }
    // Ya estaba en la fila y lo vuelve a escribir (o pregunta su puesto): tranquilizarlo, sin regañar.
    case "repeat": {
      // Siempre con su usuario delante: escriben muchos a la vez y así queda claro a quién se le habla.
      const n = spoken(e.entry?.name || e.entry?.display);
      if (e.where === "dancer") return fresh("repeat_dancer", [`${n}, ¡si ya estás bailando! Mírate ahí en la pista.`, `${n}, tranquilo, ya estás en la pista. ¡Disfruta!`,
        `${n}, tú ya estás bailando, eh. Ese de ahí eres tú.`, `${n}, ya estás arriba, en la pista. ¡Dale!`]);
      const p = e.position;
      return fresh("repeat_queue", [
        `${n}, tranquilo, ya estás en la fila. Vas en el puesto ${p}.`, `${n}, sí, ya te tengo anotado. Puesto ${p}.`, `${n}, ya estás, no te preocupes. Eres el número ${p}.`,
        `${n}, ya estabas en la fila. Puesto ${p}, ya casi.`, `${n}, no te me pierdes, eh. Estás en el puesto ${p}.`, `${n}, calma, que no se me olvida. Vas en el ${p}.`,
        `${n}, ya estás en la lista. Te toca cuando pasen ${Math.max(0, p - 1)} más.`, `${n}, sí, sí, ya estás. Puesto ${p}. Paciencia, que ya llega.`,
        `${n}, todo bien, ya estás dentro. Número ${p} en la fila.`, `${n}, te veo, eh. Vas en el puesto ${p}.`]);
    }
    // Varios preguntan a la vez: una sola frase con cada usuario y su puesto.
    case "repeat_many": {
      const parts = (e.items || []).slice(0, 4).map((x) => (x.where === "dancer" ? `${spoken(x.name)}, ya estás bailando` : `${spoken(x.name)}, puesto ${x.position}`));
      if (!parts.length) return null;
      const intro = fresh("repeat_many", ["Ok, a ver, les digo a todos.", "Vamos por partes.", "Tranquilos, que ya están. Les cuento.", "Bueno, muchos preguntan, así que les digo:", "A ver, la fila va así."]);
      return `${intro} ${parts.join(". ")}.`;
    }
    case "gifts": {
      const n = safeNick(e.nick);
      const what = giftEs(e.gift, e.count);
      if (!n) return fresh("gifts_anon", [`¡Muchas gracias por ${what}!`, "¡Gracias por el apoyo!", "¡Mil gracias!", `¡Qué buena onda, gracias por ${what}!`, "¡Gracias, de verdad!", "Uy, ¡gracias!"]);
      return fresh("gifts", [
        `¡Gracias, ${n}, por ${what}!`, `¡Muchas gracias, ${n}! ¡Qué detallazo!`, `¡${n}, gracias por el apoyo!`, `¡Gracias por ${what}, ${n}!`,
        `¡Mil gracias, ${n}!`, `¡${n}, eres lo máximo! Gracias.`, `¡Qué buena onda, ${n}! Gracias.`, `¡Se agradece, ${n}!`, `Ay, ${n}, ¡gracias!`,
        `¡${n}! Gracias, de verdad.`, `Gracias, ${n}, se nota el cariño.`, `¡Eso, ${n}! Gracias por ${what}.`]);
    }
    // Saludo a quien entra al live (uno o dos nombres ya filtrados).
    case "welcome": {
      const [a, b] = e.names || [];
      if (!a) return null;
      if (b) return fresh("welcome2", [`¡Bienvenidos al live, ${a} y ${b}!`, `¡Hola, ${a} y ${b}! Bienvenidos a la pista de baile.`, `¡Qué gusto verlos, ${a} y ${b}!`,
        `¡Llegaron ${a} y ${b}! Pasen, pasen.`, `¡Hola a los dos, ${a} y ${b}! Bienvenidos.`, `¡${a} y ${b}, bienvenidos! Pónganse cómodos.`]);
      return fresh("welcome1", [`¡Bienvenido al live, ${a}!`, `¡Hola, ${a}! Bienvenido a la pista de baile.`, `¡Qué tal, ${a}! Bienvenido.`, `¡Hola, hola, ${a}!`,
        `¡${a} llegó al live! Bienvenido.`, `¡Qué gusto verte, ${a}!`, `Ey, ${a}, ¡bienvenido! Ponte cómodo.`, `Hola, ${a}. Llegas justo a tiempo.`]);
    }
    // Recordatorio: cómo escribir bien el usuario, y de vez en cuando cómo se llega a ser DJ.
    case "prompt": return Math.random() < 0.3 ? fresh("djhow", DJHOW) : fresh("prompt", PROMPT);
    case "djhow": return fresh("djhow", DJHOW);
    case "dj": {
      const n = spoken(e.name);
      return fresh("dj", [`¡Tenemos nuevo DJ! ¡${n} toma la cabina!`, `¡${n} es el nuevo DJ!`, `¡La música ahora la pone ${n}!`, `¡Cambio de DJ! Adelante, ${n}.`,
        `¡${n} se adueña de la cabina!`, `Ojo, que hay DJ nuevo… ¡${n}!`, `¡${n} sube a la cabina! Gracias por tanto apoyo.`, `¡Saluden al DJ, ${n}!`]);
    }
    case "round_start": {
      const champ = e.champion ? spoken(e.champion) : null;
      if (champ && Math.random() < 0.6) return fresh("round_champ", [
        `¡Empieza la ronda! ${champ} sigue en la pista y va a defender su victoria.`, `¡Ronda nueva! El ganador, ${champ}, se queda bailando. ¿Alguien lo puede bajar?`,
        `¡Arrancamos! ${champ} ganó la anterior, así que sigue aquí. A ver si repite.`, `${champ} sigue en la pista, eh. ¡A ver quién le gana esta vez!`,
        `¡Vamos con otra! ${champ} defiende su corona.`]);
      return e.n > 1
        ? fresh("round_n", [`¡Ronda ${e.n}! ¡A bailar!`, `¡Empieza la ronda ${e.n}!`, `¡Ronda ${e.n}, a darlo todo!`, `¡Arranca la ronda ${e.n}! Suban esa energía.`,
          `Bueno, bueno… ¡ronda ${e.n}! Vamos.`, `¡Ronda ${e.n}! Que se mueva esa pista.`])
        : fresh("round_1", ["¡Empieza la ronda! ¡A bailar!", "¡Que empiece la batalla de baile!", "¡Arrancamos! A mover el esqueleto.", "¡Se abre la pista! A bailar.",
          `¡${e.slots === 5 ? "Cinco" : "Tres"} bailarines, una pista! Comenzamos.`, "¡Vamos, vamos! Arranca la ronda.", "Muy bien… ¡que empiece el baile!"]);
    }
    case "winner": {
      if (e.entry) {
        const n = spoken(e.entry.display || e.entry.name);
        if (e.wins > 1) return fresh("winner_streak", [`¡${n} gana otra vez! Lleva ${e.wins} rondas seguidas.`, `¡Imparable! ${n} suma ${e.wins} victorias seguidas.`,
          `¡${n} no se deja! Van ${e.wins} rondas ganadas.`, `¡Racha de ${e.wins} para ${n}! ¿Quién lo detiene?`, `¡Otra más para ${n}! Ya van ${e.wins}. Y sigue en la pista.`,
          `¡${n}, ${e.wins} seguidas! Esto ya es leyenda.`]);
        return fresh("winner", [`¡${n} gana la ronda! Y se queda bailando.`, `¡Y el ganador es… ${n}!`, `¡Felicidades, ${n}! Ganaste la ronda.`, `¡Victoria para ${n}!`,
          `¡Qué manera de bailar, ${n}! Ganaste, y sigues en la pista.`, `¡${n} se lleva la ronda! Bravo.`, `¡Enhorabuena, ${n}! La pista es tuya.`,
          `¡${n} gana! Se queda para la próxima ronda.`, `¡Lo hiciste, ${n}! El ganador sigue bailando.`, `Y la ronda es para… ¡${n}! Felicidades.`]);
      }
      return e.points > 0 ? fresh("tie", ["¡Empate! Qué ronda tan reñida.", "¡Empate total! Nadie se dejó ganar.", "¡Quedaron iguales! Qué batalla.", "¡Empate! Estuvo durísimo.",
        "Uff… ¡empate! No se pudo decidir.", "¡Nadie gana esta vez! Empate."]) : null;
    }
    // Empate largo: un bailarín se tira el paso del trend. Sutil: cuenta lo que pasa en la pista, sin pedir nada.
    case "spot": {
      const n = spoken(e.entry?.display || e.entry?.name);
      return fresh("spot", [`¡Momento de ${n}! A ver ese paso del trend.`, `¡${n} se luce con el trend!`, `¡Miren a ${n} tirándose el paso!`, `¡Turno de ${n}! Ese paso está buenísimo.`,
        `¡${n} saca el trend! El que va arriba lo baila toda la ronda.`, `¡Qué paso, ${n}! Quien se ponga adelante se queda con el trend.`, `¡Sigue el empate! ${n} prueba el paso del trend.`,
        `¡Empate total! ¿Quién se quedará con el trend? Por ahora lo intenta ${n}.`, `¡${n} calienta la pista con el trend!`, `Ojo con ${n}… ¡se sabe el trend!`]);
    }
    // Alguien donó el regalo de vaciar la fila.
    case "clear": {
      const n = safeNick(e.nick);
      if (!e.removed) return n ? `¡${n} vacía la fila! Bueno… ya estaba vacía.` : null;
      return n ? fresh("clear", [`¡${n} vació toda la fila! Empezamos de cero.`, `¡Fila vacía! ${n} se la llevó completa.`, `¡Bum! ${n} borró la fila entera.`,
        `¡${n} limpió la fila! Escriban su usuario otra vez.`, `Uy… ¡${n} vació la fila! A escribir de nuevo.`])
        : fresh("clear_anon", ["¡Se vació toda la fila! Empezamos de cero.", "¡Fila vacía! Escriban su usuario otra vez."]);
    }
    // Muchos regalos en la ronda: se hace de noche y el que va ganando tiene foco.
    case "hype": return fresh("hype", ["¡Uff, cuánto apoyo! ¡Se hizo de noche en la pista!", "¡Se apagan las luces! ¡Esto está que arde!", "¡Modo noche! ¡Qué ronda tan intensa!",
      "¡Wow! ¡La pista se pone de noche y el foco es para el que va ganando!", "¡Qué locura de ronda! ¡Luces fuera!"]);
    case "narrate": return e.text;
    default: return null;
  }
}
