// Arranque de la API de Sky Eggs.
import { createServer } from "node:http";
import { config, validateConfig } from "./config.js";
import { openDb } from "./db.js";
import { createApp, startViewsTracker, startLifecycle } from "./app.js";

const problems = validateConfig();
if (problems.length) {
  for (const p of problems) console.error(`[config] ${p}`);
  process.exit(1);
}

const db = openDb(config.dbPath);
const app = createApp({ db, cfg: config });
const server = createServer(app);
server.headersTimeout = 10_000;
server.requestTimeout = 15_000;
server.listen(config.port, () => console.log(`[api] escuchando en :${config.port}`));
const stopTracker = startViewsTracker({ db, cfg: config });
const stopLifecycle = startLifecycle({ db, cfg: config });

// Dance Zone: si el dueño dejó "conectar solo", se engancha al live de TikTok al arrancar.
app.dance.link.boot();
// Íconos y precios de los regalos de TikTok (lista pública; se refresca sola cada 12 h al pedirla).
app.dance.gifts.refresh().then(() => app.dance.show.changed());
setInterval(() => app.dance.gifts.refresh(), 12 * 3_600_000).unref();

const stop = () => { stopTracker(); stopLifecycle(); app.dance.stop(); server.close(() => { db.close(); process.exit(0); }); };
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
