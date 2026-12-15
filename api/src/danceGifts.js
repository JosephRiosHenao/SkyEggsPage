// Catálogo de regalos de TikTok para Dance Zone: nombre, id, monedas e ícono real.
// La lista pública de TikTok (webcast gift/list) no necesita estar en vivo; se refresca cada 12 h
// y también aprende de los regalos que llegan en el live. Los íconos se guardan en disco y se sirven
// desde /api/dance/gift/<id> (solo ids del catálogo: no es un proxy abierto).
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const LIST_URL = "https://webcast.tiktok.com/webcast/gift/list/?aid=1988&app_language=en-US&app_name=tiktok_web&browser_language=en-US&device_platform=web_pc";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
const REFRESH_MS = 12 * 3_600_000;
const ICON_HOST = /^https:\/\/[a-z0-9-]+\.(tiktokcdn(-us|-eu)?\.com|ibyteimg\.com)\//;

const firstUrl = (img) => (img?.url_list || img?.urlList || [])[0] || null;

export class GiftCatalog {
  constructor({ dir, fetchImpl = fetch, log = console }) {
    this.dir = join(dir, "gifts");
    this.fetch = fetchImpl;
    this.log = log;
    this.byId = new Map();
    this.byName = new Map();
    this.loadedAt = 0;
    try {
      const saved = JSON.parse(readFileSync(join(this.dir, "catalog.json"), "utf8"));
      for (const g of saved.gifts || []) this.add(g);
      this.loadedAt = saved.at || 0;
    } catch {}
  }

  add(g) {
    const id = String(g?.id ?? "").replace(/\D/g, "");
    const name = String(g?.name || "").trim().slice(0, 60);
    if (!id || !name) return null;
    const prev = this.byId.get(id);
    const entry = { id, name, diamonds: Math.max(0, Math.round(Number(g.diamonds) || 0)), image: ICON_HOST.test(g.image || "") ? g.image : prev?.image || null };
    this.byId.set(id, entry);
    // Varios regalos comparten nombre (p. ej. "Heart"): gana el más barato, que es el que la gente manda.
    const key = name.toLowerCase();
    const other = this.byName.get(key);
    if (!other || other.id === id || entry.diamonds < other.diamonds) this.byName.set(key, entry);
    return entry;
  }

  // Lo que llega en un regalo del live (id, nombre, monedas, imagen).
  learn({ giftId, giftName, diamonds, image }) {
    if (!giftId || !giftName) return;
    const known = this.byId.get(String(giftId));
    if (known && known.image) return;
    this.add({ id: giftId, name: giftName, diamonds, image });
  }

  async refresh(force = false) {
    if (!force && Date.now() - this.loadedAt < REFRESH_MS && this.byId.size) return { ok: true, count: this.byId.size, cached: true };
    try {
      const res = await this.fetch(LIST_URL, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const j = await res.json();
      const list = j?.data?.gifts || [];
      for (const g of list) this.add({ id: g.id, name: g.name, diamonds: g.diamond_count, image: firstUrl(g.image) || firstUrl(g.icon) });
      this.loadedAt = Date.now();
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(join(this.dir, "catalog.json"), JSON.stringify({ at: this.loadedAt, gifts: [...this.byId.values()] }));
      return { ok: true, count: this.byId.size };
    } catch (e) {
      this.log.warn("[dance] lista de regalos de TikTok:", e.message);
      return { ok: false, error: e.message, count: this.byId.size };
    }
  }

  // Regla del control ({ name, id }) → regalo del catálogo.
  find(rule) {
    if (!rule) return null;
    if (rule.id && this.byId.has(String(rule.id))) return this.byId.get(String(rule.id));
    if (rule.name) return this.byName.get(rule.name.toLowerCase()) || null;
    return null;
  }

  // Datos para las pantallas: nombre, monedas e ícono (servido por la API).
  describe(rule) {
    const g = this.find(rule);
    return { name: g?.name || rule?.name || "", id: g?.id || rule?.id || "", diamonds: g?.diamonds ?? null, icon: g?.image ? `/api/dance/gift/${g.id}` : null };
  }
  iconFor(giftId) { const g = this.byId.get(String(giftId)); return g?.image ? `/api/dance/gift/${g.id}` : null; }

  list() {
    return [...this.byName.values()].sort((a, b) => a.diamonds - b.diamonds || a.name.localeCompare(b.name)).map((g) => ({ id: g.id, name: g.name, diamonds: g.diamonds, icon: g.image ? `/api/dance/gift/${g.id}` : null }));
  }

  // Ícono guardado en disco (se baja la primera vez). null si no está en el catálogo.
  async icon(id) {
    const g = this.byId.get(String(id));
    if (!g?.image) return null;
    const file = join(this.dir, `${g.id}.img`);
    if (existsSync(file)) return readFileSync(file);
    const res = await this.fetch(g.image, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100 || buf.length > 2_000_000) return null;
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(file, buf);
    return buf;
  }
}

// Tipo de imagen por los primeros bytes (TikTok sirve webp, png o jpg).
export function imageType(buf) {
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buf[0] === 0x89 && buf[1] === 0x50) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf.subarray(0, 3).toString("ascii") === "GIF") return "image/gif";
  return "application/octet-stream";
}
