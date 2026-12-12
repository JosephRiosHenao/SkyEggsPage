// Manda los PR fusionados al changelog desde dentro del contenedor de la API (lo usa deploy.yml):
//   echo '{"sha":"…","prs":[…]}' | docker exec -i skyeggs-api node src/changelog-post.js
// Llama a la API local con GAME_KEY del propio contenedor: la clave nunca sale del servidor.
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const body = Buffer.concat(chunks).toString("utf8");
try { JSON.parse(body); } catch { console.error("[changelog] entrada sin JSON válido"); process.exit(1); }
const res = await fetch(`http://127.0.0.1:${process.env.PORT || 8080}/api/game/web-release`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-game-key": process.env.GAME_KEY || "" },
  body,
  signal: AbortSignal.timeout(60_000),
}).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
const text = await res.text();
console.log(`[changelog] ${res.status} ${text.slice(0, 500)}`);
process.exit(res.ok ? 0 : 1);
