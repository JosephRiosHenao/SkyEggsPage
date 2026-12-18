import { test } from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../src/db.js";
import { DanceShow, parseUsername, cleanSettings } from "../src/dance.js";
import { createTiktokLink } from "../src/danceTiktok.js";

const silent = { info() {}, warn() {}, error() {} };
const USERS = { alice_1: 101, bob: 102, carla: 103, dani: 104, eva: 105, fito: 106, gabi: 107 };

function make() {
  const db = openDb(":memory:");
  let t = 1_000_000;
  const prizes = [];
  const show = new DanceShow({
    db, log: silent, now: () => t,
    lookupUser: async (n) => { const id = USERS[n.toLowerCase()]; return id ? { userId: id, name: n, displayName: n } : null; },
    onPrize: (w) => { prizes.push(w); return "r1"; },
  });
  show.updateSettings({ roundSeconds: 60, resultSeconds: 5 });
  return { db, show, prizes, at: (ms) => { t = ms; }, adv: (ms) => { t += ms; }, now: () => t };
}
const chat = (show, id, text) => show.onChat({ tiktokId: id, nick: id, text });
const ready = (show) => show.state.dancers.forEach((d) => d && show.gameLoaded({ rid: d.rid, ok: true }));

test("solo un usuario de Roblox en el comentario cuenta", () => {
  assert.equal(parseUsername("alice_1"), "alice_1");
  assert.equal(parseUsername("@Bob"), "Bob");
  assert.equal(parseUsername("hola soy bob"), null);
  assert.equal(parseUsername("ab"), null);
  assert.equal(parseUsername("_bad"), null);
  assert.equal(parseUsername("a__b_c"), null);
  for (const w of ["si", "No", "hola", "jajaja", "JAJAJ", "xddd", "gracias", "ok", "1234", "aaaa", "kkkk", "lol"]) assert.equal(parseUsername(w), null, w);
  assert.equal(parseUsername("Electro2306"), "Electro2306");
});

test("se equivocó de usuario: en la fila se corrige y conserva el puesto; en el escenario no", async () => {
  const { show } = make();
  for (const [i, n] of ["alice_1", "bob", "carla", "dani", "eva"].entries()) await chat(show, `t${i}`, n);
  assert.deepEqual(show.state.queue.map((e) => e.name), ["dani", "eva"]);
  const r = await chat(show, "t3", "fito");
  assert.equal(r.renamed, true);
  assert.deepEqual(show.state.queue.map((e) => e.name), ["fito", "eva"]);
  assert.equal((await chat(show, "t0", "fito")).reason, "already_in", "bailando: no cambia");
  assert.equal((await chat(show, "t4", "fito")).reason, "taken", "otra persona ya usa esa cuenta");
  assert.equal(show.state.dancers[0].name, "alice_1");
});

test("fotos: la de TikTok primero; si no tiene, la de Roblox (donadores y DJ)", async () => {
  const db = openDb(":memory:");
  const show = new DanceShow({ db, log: silent, lookupUser: async (n) => ({ userId: n.length * 7, name: n, displayName: n, avatar: `https://tr.rbxcdn.com/${n}` }) });
  for (const n of ["alice_1", "bob", "carla"]) await show.onChat({ tiktokId: n, nick: n, text: n });
  show.action("start"); show.state.dancers.forEach((d) => show.gameLoaded({ rid: d.rid, ok: true }));
  await show.onChat({ tiktokId: "fan", nick: "Fan", text: "dani" });                 // fan escribió su usuario de Roblox
  show.onGift({ tiktokId: "fan", nick: "Fan", giftName: "Rose", diamonds: 1, count: 3 });     // sin foto de TikTok
  show.onGift({ tiktokId: "pic", nick: "Pic", avatar: "https://p16.tiktokcdn.com/a.jpg", giftName: "Rose", diamonds: 1, count: 1 });
  const top = show.publicEntry(show.state.dancers[0]).top;
  assert.equal(top[0].avatar, "https://tr.rbxcdn.com/dani");
  assert.equal(top[1].avatar, "https://p16.tiktokcdn.com/a.jpg");
  assert.equal(show.state.dj.name, "dani");
  assert.equal(show.state.dj.avatar, "https://tr.rbxcdn.com/dani");
});

test("música: solo en la ronda; canción del líder si alguien gana, la de empate si van iguales; nuevo líder = desde el inicio", async () => {
  const { show, adv, now } = make();
  show.updateSettings({ music: { url: "/api/dance/music/aaaaaaaaaaaaaaaaaaaaaaaa.mp3", durationMs: 8000 }, tieMusic: { url: "/api/dance/music/bbbbbbbbbbbbbbbbbbbbbbbb.mp3", durationMs: 4000 } });
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  assert.equal(show.snapshot().music.mode, null, "sin ronda no suena");
  show.action("start"); ready(show);
  let m = show.snapshot().music;
  assert.equal(m.mode, "tie"); assert.equal(m.loopMs, 4000); assert.match(m.url, /bbbb/);
  adv(1500);
  show.onGift({ tiktokId: "f", giftName: "Rose", diamonds: 1, count: 2 });
  m = show.snapshot().music;
  assert.equal(m.mode, "lead"); assert.equal(m.loopMs, 8000); assert.equal(m.epoch, now(), "la canción del líder empieza ya");
  adv(1500);
  show.onGift({ tiktokId: "f", giftName: "Rose", diamonds: 1, count: 1 });   // el mismo líder sube: no se reinicia
  assert.equal(show.snapshot().music.epoch, now() - 1500);
  show.onGift({ tiktokId: "g", giftName: "GG", diamonds: 1, count: 3 });     // empate 3-3
  assert.equal(show.snapshot().music.mode, "tie");
});

test("coreografía: tramos válidos, ordenados y con límites; llegan al juego en el estado", () => {
  const { show } = make();
  show.updateSettings({ music: { url: "/api/dance/music/aaaaaaaaaaaaaaaaaaaaaaaa.mp3", durationMs: 8000, choreo: [
    { from: 4, to: 8, anim: "507777268", offset: 0.5, speed: 1.2, label: "estribillo" },
    { from: 0, to: 4, anim: "rbxassetid://507771019", offset: -3, speed: 9 },
    { from: 5, to: 2, anim: "1" },            // al revés: se descarta
    { from: 1, to: 2, anim: "" },             // sin emote: se descarta
  ] } });
  const c = show.snapshot().choreo.lead;
  assert.equal(c.length, 2);
  assert.deepEqual(c.map((g) => [g.from, g.to, g.anim]), [[0, 4, "507771019"], [4, 8, "507777268"]]);
  assert.equal(c[0].offset, 0); assert.equal(c[0].speed, 3);
  assert.equal(c[1].label, "estribillo");
  assert.equal(show.snapshot().choreo.fade, 0.15);
});

test("anti-AFK: el juego reporta la inactividad del dueño y el control la ve", () => {
  const { show, adv } = make();
  show.gamePoll({ jobId: "j", idleSec: 0, rejoinAt: 840 });
  assert.equal(show.idleNow().sec, 0);
  show.gamePoll({ jobId: "j", idleSec: 400, rejoinAt: 840 });
  adv(10_000);
  assert.equal(show.idleNow().sec, 410);
  assert.equal(show.idleNow().rejoinAt, 840);
  show.gamePoll({ jobId: "j" });                      // segunda llamada del long-poll: no borra el dato
  assert.equal(show.idleNow().sec, 410);
});

test("intervenciones del dueño: donación falsa (no cuenta para el DJ) y agregar usuario a mano", async () => {
  const { show } = make();
  assert.equal((await show.action("addUser", { name: "alice_1" })).ok, true);
  for (const [i, n] of ["bob", "carla"].entries()) await chat(show, `t${i}`, n);
  assert.equal((await show.action("addUser", { name: "bob" })).ok, false);
  show.action("start"); ready(show);
  show.action("fakeGift", { slot: 2, count: 50, nick: "Joseph" });
  assert.equal(show.state.dancers[2].score, 50);
  assert.equal(show.publicEntry(show.state.dancers[2]).top[0].nick, "Joseph");
  assert.equal(show.state.dj.isDefault, true);
});

test("registro: inválidos y repetidos se ignoran; 3 bailan y el resto hace fila", async () => {
  const { show } = make();
  assert.equal((await chat(show, "t0", "noexiste")).reason, "invalid");
  assert.equal((await chat(show, "t1", "alice_1")).where, "dancer");
  assert.equal((await chat(show, "t1", "bob")).reason, "already_in");      // mismo TikTok
  assert.equal((await chat(show, "t9", "ALICE_1")).reason, "taken");       // misma cuenta de Roblox
  await chat(show, "t2", "bob"); await chat(show, "t3", "carla"); await chat(show, "t4", "dani");
  assert.deepEqual(show.state.dancers.map((d) => d.name), ["alice_1", "bob", "carla"]);
  assert.deepEqual(show.state.queue.map((e) => e.name), ["dani"]);
  assert.equal((await chat(show, "t4", "dani")).reason, "already_in");     // ya en la fila con ese usuario
});

test("ronda: arranca con 3 listos, puntos por regalo de cada bailarín, gana el que más tiene", async () => {
  const { show, prizes, adv } = make();
  for (const [i, n] of ["alice_1", "bob", "carla", "dani", "eva"].entries()) await chat(show, `t${i}`, n);
  show.action("start");
  assert.equal(show.state.phase, "waiting");                 // aún cargando avatares
  ready(show);
  assert.equal(show.state.phase, "round");
  show.onGift({ tiktokId: "v1", giftName: "Rose", diamonds: 1, count: 3 });        // Dancer1 +3
  show.onGift({ tiktokId: "v2", giftName: "gg", diamonds: 1, count: 5 });          // Dancer2 +5 (sin mayúsculas)
  assert.deepEqual(show.poses(), ["back", "lead", "back"]);
  adv(1000);
  show.onGift({ tiktokId: "v3", giftName: "Rose", diamonds: 1, count: 2 });        // empate 5-5 arriba
  assert.deepEqual(show.poses(), ["dance", "dance", "back"], "los 2 empatados bailan; el tercero, triste");
  show.onGift({ tiktokId: "v4", giftName: "GG", diamonds: 1, count: 1 });          // bob 6: gana
  adv(61_000); show.tick();
  assert.equal(show.state.phase, "result");
  assert.equal(show.state.result.winnerSlot, 1);
  assert.equal(prizes[0].rid, 102); assert.equal(prizes[0].rolls, 5);
  adv(6_000); show.tick();
  // Salen los perdedores, entran los siguientes (cargando), el ganador sigue. Pausa antes de la siguiente.
  assert.deepEqual(show.state.dancers.map((d) => d.name).sort(), ["bob", "dani", "eva"]);
  assert.equal(show.state.phase, "waiting");
  ready(show);
  assert.equal(show.state.phase, "waiting", "no arranca de golpe: pausa entre rondas");
  adv(6_000); show.tick();
  assert.equal(show.state.phase, "round");
  assert.equal(show.state.round.n, 2);
});

test("empate al final: sin ganador ni premio; sale el último; los empatados salen solo si hay fila", async () => {
  const { show, prizes, adv } = make();
  for (const [i, n] of ["alice_1", "bob", "carla", "dani"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  show.onGift({ tiktokId: "a", giftName: "Rose", diamonds: 1, count: 4 });
  show.onGift({ tiktokId: "b", giftName: "GG", diamonds: 1, count: 4 });
  show.onGift({ tiktokId: "c", giftName: "Ice Cream Cone", diamonds: 1, count: 1 });
  adv(61_000); show.tick();
  assert.equal(show.state.result.winnerSlot, null);
  assert.deepEqual(show.state.result.tied, [0, 1]);
  assert.deepEqual(show.poses(), ["dance", "dance", "lose"]);
  assert.equal(prizes.length, 0);
  adv(6_000); show.tick();
  // 1 en la fila: sale carla (la última); los empatados siguen porque ya no queda nadie.
  assert.deepEqual(show.state.dancers.map((d) => d.name), ["alice_1", "bob", "dani"]);
});

test("sin donaciones no hay ganador ni premio; sin fila los perdedores se quedan", async () => {
  const { show, prizes, adv } = make();
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  adv(61_000); show.tick();
  assert.equal(show.state.result.winnerSlot, null);
  assert.equal(prizes.length, 0);
  adv(6_000); show.tick(); adv(6_000); show.tick();
  assert.equal(show.state.dancers.filter(Boolean).length, 3);
  assert.equal(show.state.phase, "round");
});

test("regalos de fila: barato sube 1 puesto, caro pasa al inicio; el DJ es quien más donó con Roblox", async () => {
  const { show } = make();
  for (const [i, n] of ["alice_1", "bob", "carla", "dani", "eva", "fito"].entries()) await chat(show, `t${i}`, n);
  assert.deepEqual(show.state.queue.map((e) => e.name), ["dani", "eva", "fito"]);
  // Finger Heart = prioridad: delante de todos los que no donaron (detrás de otros con prioridad).
  show.onGift({ tiktokId: "t5", giftName: "Finger Heart", diamonds: 1, count: 1 });
  assert.deepEqual(show.state.queue.map((e) => e.name), ["fito", "dani", "eva"]);
  show.onGift({ tiktokId: "t4", giftName: "Finger Heart", diamonds: 1, count: 1 });
  assert.deepEqual(show.state.queue.map((e) => e.name), ["fito", "eva", "dani"]);
  show.updateSettings({ frontGift: { name: "Doughnut" } });   // Hand Heart es el de DJ
  show.onGift({ tiktokId: "t4", giftName: "Doughnut", diamonds: 30, count: 1 });
  assert.deepEqual(show.state.queue.map((e) => e.name), ["eva", "fito", "dani"]);
  // Donó antes de escribir su usuario: entra con prioridad.
  show.onGift({ tiktokId: "t9", giftName: "Finger Heart", diamonds: 1, count: 1 });
  await chat(show, "t9", "gabi");
  assert.deepEqual(show.state.queue.map((e) => e.name), ["eva", "fito", "gabi", "dani"]);
  assert.equal(show.state.dj.name, "eva");
  show.onGift({ tiktokId: "nadie", giftName: "Lion", diamonds: 29999, count: 1 }); // sin usuario de Roblox: no puede ser DJ
  assert.equal(show.state.dj.name, "eva");
  show.action("resetDj");
  assert.equal(show.state.dj.name, "Electro2306");
});

test("ronda = racha del campeón: sube mientras defiende, vuelve a 1 al derrocarlo; conserva sus donadores", async () => {
  const { show, adv } = make();
  for (const [i, n] of ["alice_1", "bob", "carla", "dani", "eva", "fito"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  assert.equal(show.state.round.n, 1);
  for (const [who, c] of [["f1", 3], ["f2", 2], ["f3", 1], ["f4", 9]]) { show.onGift({ tiktokId: who, nick: who, giftName: "Rose", diamonds: 1, count: c }); adv(10); }
  assert.deepEqual(show.publicEntry(show.state.dancers[0]).top.map((d) => d.id), ["f4", "f1", "f2"], "top 3 por monedas");
  adv(61_000); show.tick();                       // gana alice_1 (campeona, 1 victoria)
  adv(6_000); show.tick(); ready(show); adv(6_000); show.tick();
  assert.equal(show.state.round.n, 2);
  assert.equal(show.state.dancers[1].name, "alice_1", "la ganadora pasa al centro (puesto 2)");
  assert.equal(show.state.dancers[1].score, 0, "solo se reinicia el puntaje");
  assert.equal(show.publicEntry(show.state.dancers[1]).top.length, 3, "la campeona conserva sus donadores");
  show.onGift({ tiktokId: "f5", giftName: "GG", diamonds: 1, count: 1 });
  adv(61_000); show.tick(); adv(6_000); show.tick(); ready(show); adv(6_000); show.tick();
  assert.equal(show.state.round.n, 3);
  assert.equal(show.state.champion.wins, 2);
  const challenger = show.state.dancers.findIndex((d) => d.name !== "alice_1");
  show.onGift({ tiktokId: "f6", giftName: ["Rose", "GG", "Ice Cream Cone"][challenger], diamonds: 1, count: 4 });
  adv(61_000); show.tick();
  assert.equal(show.state.result.dethroned.name, "alice_1");
  adv(6_000); show.tick(); ready(show); adv(6_000); show.tick();
  assert.equal(show.state.round.n, 1, "derrocada: vuelve a 1");
});

test("avatar que no carga se descarta y entra el siguiente; pausa congela la ronda", async () => {
  const { show, adv } = make();
  for (const [i, n] of ["alice_1", "bob", "carla", "dani"].entries()) await chat(show, `t${i}`, n);
  show.gamePoll({ jobId: "j" });
  show.gameLoaded({ rid: 102, ok: false, reason: "no avatar" });
  assert.equal(show.state.dancers[1].name, "dani");
  show.action("start"); ready(show);
  adv(20_000);
  show.action("pause");
  adv(100_000); show.tick();
  assert.equal(show.state.phase, "paused");
  show.action("resume");
  assert.equal(show.state.round.endsAt - show.now(), 40_000);
});

test("rachas de TikTok: solo se cuenta lo nuevo de cada actualización", () => {
  const link = createTiktokLink({ show: { settings: {}, setTiktok() {} }, cfg: {}, log: silent });
  const ev = (repeatCount, repeatEnd = 0) => ({ user: { id: "u" }, giftId: "5655", groupId: "g", repeatCount, repeatEnd, gift: { type: 1 } });
  assert.equal(link.giftUnits(ev(1)), 1);
  assert.equal(link.giftUnits(ev(4)), 3);
  assert.equal(link.giftUnits(ev(6, 1)), 2);
  assert.equal(link.giftUnits({ ...ev(3), gift: { type: 2 } }), 3);
});

test("ajustes: valores fuera de rango se corrigen y la clave del overlay se conserva", () => {
  const s = cleanSettings({ roundSeconds: 5, prizeRolls: 99, dances: { leader: "abc" }, music: { url: "javascript:alert(1)" } });
  assert.equal(s.roundSeconds, 20);
  assert.equal(s.prizeRolls, 10);
  assert.equal(s.dances.leader, "507777268");
  assert.equal(s.music.url, "");
  assert.match(s.overlayKey, /^[a-f0-9]{32}$/);
});

test("trends: cada ronda elige uno al azar; suena solo si alguien va ganando (empate = música de empate) y vuelve a empezar al cambiar el líder", async () => {
  const { show, adv } = make();
  show.updateSettings({ resultSeconds: 3, breakSeconds: 0, trends: [
    { id: "a", title: "Trend A", url: "/api/dance/music/a.mp3", durationMs: 15_000, anim: "111" },
    { id: "b", title: "Trend B", url: "/api/dance/music/b.mp3", durationMs: 12_000, choreo: [{ from: 0, to: 6, anim: "222" }, { from: 6, to: 12, anim: "333" }] },
    { id: "c", title: "Sin emote", url: "/api/dance/music/c.mp3" },
  ] });
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  const first = show.state.trend;
  assert.ok(["a", "b"].includes(first), "el que no tiene emote no se usa");
  let snap = show.snapshot();
  assert.equal(snap.music.mode, "tie", "nadie va ganando todavía: suena la de empate");
  assert.equal(snap.choreo.trend.length, first === "a" ? 1 : 2);
  if (first === "a") assert.deepEqual(snap.choreo.trend[0], { from: 0, to: 15, anim: "111", offset: 0, speed: 1, label: "Trend A" });
  adv(1000);
  show.onGift({ tiktokId: "x", nick: "x", giftName: "Rose", diamonds: 1, count: 1 });   // alice va ganando
  assert.deepEqual(show.poses(), ["lead", "back", "back"]);
  snap = show.snapshot();
  assert.equal(snap.music.mode, "trend", "alguien va ganando: suena el trend");
  assert.equal(snap.camCue.type, "leader");
  const epoch = show.state.loopEpoch;
  adv(1000);
  show.onGift({ tiktokId: "y", nick: "y", giftName: "GG", diamonds: 1, count: 2 });   // bob pasa adelante
  assert.deepEqual(show.poses(), ["back", "lead", "back"]);
  assert.ok(show.state.loopEpoch > epoch, "cambia el líder: el trend empieza desde el principio");
  show.onGift({ tiktokId: "x", nick: "x", giftName: "Rose", diamonds: 1, count: 1 });   // 2-2: empate
  assert.equal(show.snapshot().music.mode, "tie", "en empate no suena el trend");
  assert.deepEqual(show.poses(), ["dance", "dance", "back"]);
  show.onGift({ tiktokId: "x", nick: "x", giftName: "Rose", diamonds: 1, count: 1 });
  adv(60_000); show.tick(); adv(3000); show.tick(); ready(show); show.tick();
  assert.equal(show.state.phase, "round");
  assert.notEqual(show.state.trend, first, "la ronda siguiente cambia de trend");
  // Con uno solo se queda ese.
  show.updateSettings({ trends: [{ id: "a", title: "A", url: "/api/dance/music/a.mp3", anim: "111" }] });
  show.action("setTrend", { id: "" });
  assert.equal(show.state.trend, "a");
  // Sin trends vuelven las canciones normales.
  show.updateSettings({ trends: [] });
  assert.notEqual(show.snapshot().music.mode, "trend");
});

test("recordatorio 'cómo jugar': solo si hace rato que nadie nuevo entra, nunca menos de 120 s", async () => {
  const { show, adv } = make();
  show.updateSettings({ promptSeconds: 30 });
  assert.equal(show.settings.promptSeconds, 120, "mínimo 120 s");
  const prompts = [];
  show.on((kind, e) => { if (e?.type === "prompt") prompts.push(e); });
  show.action("start");
  adv(80_000); show.tick();
  await chat(show, "t0", "alice_1");
  adv(80_000); show.tick();
  assert.equal(prompts.length, 0);
  adv(41_000); show.tick();
  assert.equal(prompts.length, 1);
  adv(20_000); show.tick();
  assert.equal(prompts.length, 1, "no se repite antes de tiempo");
  adv(120_000); show.tick();
  assert.equal(prompts.length, 2);
  show.updateSettings({ promptSeconds: 0 });
  adv(400_000); show.tick();
  assert.equal(prompts.length, 2);
});

test("racha: desde la victoria seguida nº streakSpinFrom el premio trae 1 tirada de Spin Rewards", async () => {
  const { show, prizes, adv } = make();
  show.updateSettings({ resultSeconds: 3, breakSeconds: 0, streakSpinFrom: 3, keepLosersIfNoQueue: true });
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  for (let r = 1; r <= 4; r++) {
    // alice_1 gana siempre (desde la 2.ª ronda está en el centro: regalo GG).
    show.onGift({ tiktokId: "f", giftName: ["Rose", "GG", "Ice Cream Cone"][show.state.dancers.findIndex((d) => d.name === "alice_1")], diamonds: 1, count: 1 });
    adv(60_000); show.tick(); adv(3000); show.tick(); show.tick();
  }
  assert.deepEqual(prizes.map((p) => [p.streak, p.spins]), [[1, 0], [2, 0], [3, 1], [4, 1]]);
  assert.equal(show.grantPrize({ rid: 101, rolls: 5, spins: 1, streak: 7, roundId: "x" }).length, 24);
  assert.equal(show.db.prepare("SELECT pack FROM rewards ORDER BY created_at DESC LIMIT 1").get().pack, "win5s1t7");
});

test("donación falsa bloqueada con el live de TikTok conectado", async () => {
  const { show } = make();
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  show.setTiktok({ state: "live" });
  assert.equal(show.action("fakeGift", { slot: 0, count: 5 }).error, "live_on");
  show.setTiktok({ state: "off" });
  assert.equal(show.action("fakeGift", { slot: 0, count: 5 }).ok, true);
});

test("entre rondas no hay silencio: suena la de empate mientras el show está encendido", async () => {
  const { show, adv } = make();
  show.updateSettings({ resultSeconds: 3, breakSeconds: 5, tieMusic: { url: "/api/dance/music/bbbbbbbbbbbbbbbbbbbbbbbb.mp3", durationMs: 4000 } });
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start");
  assert.equal(show.snapshot().music.mode, "tie", "esperando bailarines");
  ready(show);
  show.action("endRound");
  assert.equal(show.snapshot().music.mode, "tie", "anuncio sin ganador");
  adv(3000); show.tick();
  assert.equal(show.state.phase, "waiting");
  const m = show.snapshot().music;
  assert.equal(m.mode, "tie"); assert.equal(m.playing, true, "la pausa entre rondas también suena");
  show.action("stop");
  assert.equal(show.snapshot().music.mode, null);
});

test("cámara: ajustes limpios, planos momentáneos y reacciones automáticas (DJ nuevo, ganador)", async () => {
  const { show, adv } = make();
  assert.equal(show.snapshot().camera.mode, "calm", "por defecto, el director suave");
  assert.equal(show.action("camera", { camera: { mode: "nada" } }).camera.mode, "calm");
  let r = show.action("camera", { camera: { mode: "manual", shot: "orbit", fov: 500, yaw: 45, bad: 1 } });
  assert.equal(r.camera.mode, "manual"); assert.equal(r.camera.shot, "orbit"); assert.equal(r.camera.fov, 100); assert.equal(r.camera.yaw, 45);
  assert.equal(show.action("camera", { camera: { shot: "nada" } }).camera.shot, "orbit", "plano inválido no cambia");
  assert.equal(show.action("camCue", { type: "volar" }).ok, false);
  show.action("camCue", { type: "shake", ms: 1500 });
  assert.equal(show.snapshot().camCue.type, "shake");
  // DJ nuevo: plano del DJ.
  for (const [i, n] of ["alice_1", "bob", "carla", "dani"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  show.onGift({ tiktokId: "t3", nick: "t3", giftName: "Galaxy", diamonds: 1000, count: 1 });
  assert.equal(show.snapshot().camCue.type, "dj");
  // Sin reacciones: no cambia solo.
  show.action("camera", { camera: { reactive: false } });
  const id = show.snapshot().camCue.id;
  show.onGift({ tiktokId: "f", giftName: "Rose", diamonds: 1, count: 3 });
  assert.equal(show.snapshot().camCue.id, id);
  show.action("camera", { camera: { reactive: true } });
  adv(60_000); show.tick();
  assert.equal(show.snapshot().camCue.type, "winner"); assert.equal(show.snapshot().camCue.slot, 0);
});

test("métricas: se guardan para siempre (ganadores, donadores, regalos, lives) y no se borran al reiniciar el DJ", async () => {
  const { show, adv } = make();
  show.updateSettings({ resultSeconds: 3, breakSeconds: 0 });
  for (const [i, n] of ["alice_1", "bob", "carla", "dani"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  show.onGift({ tiktokId: "f", nick: "Fan", giftName: "Rose", diamonds: 1, count: 5 });
  show.onGift({ tiktokId: "g", nick: "Gaby", giftName: "GG", diamonds: 1, count: 2 });
  show.action("fakeGift", { slot: 2, count: 100 });
  await chat(show, "f", "hola a todos");
  adv(60_000); show.tick();
  show.action("resetDj");
  const st = show.stats({ days: 0 });
  assert.equal(st.totals.rounds, 1); assert.equal(st.totals.sessions, 1);
  assert.equal(st.totals.coins, 7, "las donaciones falsas no cuentan");
  assert.equal(st.winners[0].name, "carla", "la falsa sí mueve la ronda");
  assert.equal(st.donors[0].nick, "Fan"); assert.equal(st.donors[0].coins, 5);
  assert.ok(st.chatters.find((c) => c.id === "f").comments >= 1);
  assert.equal(st.gifts[0].name, "Rose");
  const alice = st.dancers.find((d) => d.name === "alice_1");
  assert.equal(alice.points, 5); assert.equal(alice.rounds, 1);
  show.action("stop");
  assert.ok(show.stats().sessions[0].endedAt);
});

test("modo maniquí: sin fila, el ganador se queda y los otros dos salen; la ronda espera a los 3", async () => {
  const { show, adv } = make();
  show.updateSettings({ resultSeconds: 3, breakSeconds: 0, vacateMode: "mannequin" });
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  show.onGift({ tiktokId: "f", giftName: "GG", diamonds: 1, count: 2 });   // bob gana
  adv(60_000); show.tick(); adv(3000); show.tick(); show.tick();
  assert.deepEqual(show.state.dancers.map((d) => d?.name || null), [null, "bob", null]);
  assert.equal(show.state.phase, "waiting", "no empieza con puestos vacíos");
  await chat(show, "t3", "dani"); await chat(show, "t4", "eva"); ready(show); show.tick();
  assert.equal(show.state.phase, "round");
  // Ronda sin donaciones en modo maniquí: salen los 3.
  show.action("endRound"); adv(3000); show.tick();
  assert.deepEqual(show.state.dancers, [null, null, null]);
  await chat(show, "t5", "fito"); await chat(show, "t0b", "alice_1"); await chat(show, "t1b", "bob"); ready(show); show.tick();
  // Modo normal: sin fila se quedan todos.
  show.updateSettings({ vacateMode: "keep" });
  show.onGift({ tiktokId: "f", giftName: "GG", diamonds: 1, count: 2 });
  adv(60_000); show.tick(); adv(3000); show.tick();
  assert.equal(show.state.dancers.filter(Boolean).length, 3);
});

test("golpes de la música: se limpian, ordenan y llegan con la canción que suena", async () => {
  const { show } = make();
  show.updateSettings({ tieMusic: { url: "/api/dance/music/b.mp3", durationMs: 4000, beats: [[1.234, 2], [0.5, 0.3], ["x", 1], [700, 1]] } });
  assert.deepEqual(show.settings.tieMusic.beats, [[0.5, 0.3], [1.23, 1]]);
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start");
  assert.deepEqual(show.snapshot().music.beats, [[0.5, 0.3], [1.23, 1]]);
});

test("narrador: frases sin pedir regalos y firma Sec-MS-GEC v2 de Edge-TTS", async () => {
  const { lineFor, spoken, secMsGec } = await import("../src/danceVoice.js");
  assert.equal(secMsGec(1791888000), "492D7694A183A45E-56E821F95D4579C5B7C7E33DC7303FF379EC36D510213555BBBB9EB17EF15876");
  assert.equal(spoken("dani_2010"), "dani 2010");
  const lines = [];
  for (let i = 0; i < 30; i++) {
    lines.push(lineFor({ type: "join", where: "dancer", entry: { name: "bob" } }), lineFor({ type: "gifts", nick: "Fan", gift: "Rose", count: 2 }), lineFor({ type: "prompt" }));
  }
  assert.ok(lines.every((l) => l && !/dona|regala|manda|env[ií]a|like|s[ií]gue(me|nos)/i.test(l)), "nunca pide regalos ni likes");
  assert.match(lineFor({ type: "winner", entry: { name: "bob" }, wins: 3 }), /3 |3./);
});

test("narrador: nombres de TikTok con groserías o ilegibles no se dicen; saludo con 1 o 2 nombres", async () => {
  const { safeNick, lineFor } = await import("../src/danceVoice.js");
  assert.equal(safeNick("pUt0_boss"), null);
  assert.equal(safeNick("xX_Fuckboy_Xx"), null);
  assert.equal(safeNick("💀💀"), null);
  assert.equal(safeNick("StarGod ✨"), "StarGod");
  assert.equal(safeNick("Analía"), "Analía");
  assert.match(lineFor({ type: "welcome", names: ["Pochi", "StarGod"] }), /Pochi y StarGod/);
  assert.equal(lineFor({ type: "welcome", names: [] }), null);
  assert.doesNotMatch(lineFor({ type: "gifts", nick: "pUt0_boss", gift: "Rose", count: 1 }), /put/i);
});

test("relleno: con 1 o 2 esperando 30 s entra alguien que ya bailó (favoritos primero), cede a la fila y sin premio", async () => {
  const { show, adv, prizes } = make();
  show.updateSettings({ breakSeconds: 0, autoFill: { favorites: "eva, nadie_x" } });
  show.playerStat({ rid: 106, name: "fito" }, { joins: 1 });
  show.action("start");
  await chat(show, "t0", "alice_1"); await chat(show, "t1", "bob"); ready(show); show.tick();
  adv(29_000); show.tick();
  assert.equal(show.state.dancers[2], null, "antes de 30 s no");
  adv(2000); show.tick(); show.tick(); await new Promise((r) => setTimeout(r, 5));
  const filler = show.state.dancers[2];
  assert.ok(filler?.auto && ["eva", "fito"].includes(filler.name));
  assert.equal(show.snapshot().dancers[2].auto, true);
  // Alguien escribe: el de relleno le cede el puesto.
  await chat(show, "t3", "carla");
  assert.equal(show.state.dancers[2].name, "carla");
  // Si la cuenta de relleno es de alguien del live, pasa a ser suya.
  show.state.dancers[2] = { ...filler, state: "ready" };
  assert.equal((await chat(show, "t9", filler.name)).where, "dancer");
  assert.equal(show.state.dancers[2].auto, undefined);
  // Ganador de relleno: sin premio.
  show.state.dancers[2].auto = true; show.maybeStartRound();
  show.onGift({ tiktokId: "f", giftName: "Ice Cream Cone", diamonds: 1, count: 3 });
  adv(60_000); show.tick();
  assert.equal(show.state.result.winnerSlot, 2);
  assert.equal(prizes.length, 0);
});

test("empate largo: un bailarín a la vez se tira el trend (pose spot) y rota", async () => {
  const { show, adv } = make();
  const events = [];
  show.on((k, e) => e?.type === "spot" && events.push(e.slot));
  show.updateSettings({ roundSeconds: 120, spotlight: { every: 20, seconds: 5 } });
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  adv(19_000); show.tick();
  assert.equal(events.length, 0);
  adv(1000); show.tick();
  assert.deepEqual(show.poses(), ["spot", "dance", "dance"]);
  adv(5000); show.tick();
  assert.deepEqual(show.poses(), ["dance", "dance", "dance"], "vuelve con los demás");
  adv(20_000); show.tick();
  assert.deepEqual(events, [0, 1], "rota");
  // Si alguien va ganando, no hay momento del trend.
  adv(5000); show.tick();
  show.onGift({ tiktokId: "f", giftName: "Rose", diamonds: 1, count: 1 });
  adv(30_000); show.tick();
  assert.equal(events.length, 2);
  const { lineFor } = await import("../src/danceVoice.js");
  assert.ok(lineFor({ type: "spot", entry: { name: "bob" } }).includes("bob"));
});

test("momento del trend: suena el trend, una vez por bailarín; puntos del dueño también en live", async () => {
  const { show, adv } = make();
  show.updateSettings({ roundSeconds: 200, spotlight: { every: 10, seconds: 5 },
    trends: [{ id: "t1", title: "T", url: "/api/dance/music/t.mp3", durationMs: 6000, anim: "507770677" }] });
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  const slots = [];
  for (let k = 0; k < 12; k++) {
    adv(10_000); show.tick();
    if (show.state.spot) { slots.push(show.state.spot.slot); assert.match(show.state.musicKey, /^trend:/); }
    adv(6000); show.tick();
    assert.equal(show.state.musicKey, "tie");
  }
  assert.deepEqual(slots, [0, 1, 2], "una vez cada uno");
  show.setTiktok({ state: "live" });
  assert.equal(show.action("fakeGift", { slot: 1, count: 5 }).error, "live_on");
  assert.equal(show.action("addPoints", { slot: 1, points: 10 }).score, 10);
  assert.deepEqual(show.poses(), ["back", "lead", "back"]);
});

test("capibara: vacía la fila (quien lo dona, si estaba, se queda) y el narrador lo dice", async () => {
  const { show } = make();
  const events = [];
  show.on((k, e) => e?.type === "gift" && events.push(e));
  for (const [i, n] of ["alice_1", "bob", "carla", "dani", "eva", "fito"].entries()) await chat(show, `t${i}`, n);
  show.onGift({ tiktokId: "t4", giftName: "Capybara", diamonds: 30, count: 1 });
  assert.deepEqual(show.state.queue.map((e) => e.name), ["eva"]);
  assert.deepEqual(events.at(-1).effect, { type: "clear", removed: 2, keep: 105 });
  show.onGift({ tiktokId: "otro", giftName: "Capybara", diamonds: 30, count: 1 });
  assert.equal(show.state.queue.length, 0);
  assert.equal(show.snapshot().gifts.clear.name, "Capybara");
  const { lineFor } = await import("../src/danceVoice.js");
  assert.match(lineFor({ type: "clear", nick: "Pedro", removed: 3 }), /Pedro/);
});

test("narrador: quien ya está y repite su usuario o pregunta su puesto recibe aviso (evento repeat)", async () => {
  const { show } = make();
  const reps = [];
  show.on((k, e) => k === "repeat" && reps.push(e));
  for (const [i, n] of ["alice_1", "bob", "carla", "dani", "eva"].entries()) await chat(show, `t${i}`, n);
  await chat(show, "t4", "eva");
  await chat(show, "t4", "¿en qué puesto voy?");
  await chat(show, "t0", "alice_1");
  assert.deepEqual(reps.map((r) => [r.where, r.position, r.ask]), [["queue", 2, false], ["queue", 2, true], ["dancer", null, false]]);
  await chat(show, "t9", "¿cuándo me toca?");
  assert.equal(reps.length, 3, "no está en la fila: nada");
  const { lineFor, moodFor } = await import("../src/danceVoice.js");
  assert.match(lineFor(reps[0]), /eva/);

  assert.equal(moodFor("winner").rate, "+12%");
});

test("5 bailarines: automático con más de autoFiveAt en la fila, manual desde el control; vuelve a 3 entre rondas", async () => {
  const { show, adv } = make();
  show.updateSettings({ autoFiveAt: 5, breakSeconds: 0, resultSeconds: 3 });
  const names = ["alice_1", "bob", "carla", "dani", "eva", "fito", "gabi"];
  for (const [i, n] of names.entries()) await chat(show, `t${i}`, n);
  for (let i = 0; i < 6; i++) show.state.queue.push({ rid: 900 + i, name: `extra${i}`, display: `extra${i}`, tt: { id: `x${i}` }, joinedAt: 0, score: 0 });
  show.action("start"); show.tick();
  assert.equal(show.state.slots, 5, "fila de 10 > 5: modo 5");
  assert.equal(show.snapshot().dancers.length, 5);
  assert.equal(show.snapshot().gifts.slots.length, 5);
  ready(show); show.tick();
  assert.equal(show.state.phase, "round");
  show.onGift({ tiktokId: "f", giftName: "Thumbs Up", diamonds: 1, count: 3 });
  assert.equal(show.state.dancers[4].score, 3, "regalo propio del bailarín 5");
  adv(60_000); show.tick();
  assert.equal(show.state.result.winnerSlot, 4);
  const champ = show.state.dancers[4].name;
  show.updateSettings({ dancerMode: "3" });
  adv(3000); show.tick();
  assert.equal(show.state.slots, 3);
  assert.equal(show.state.dancers.length, 3);
  assert.equal(show.state.dancers[1].name, champ, "el ganador pasa al centro");
});

test("narrador: muchas formas de preguntar el puesto; la respuesta lleva el usuario y se juntan varias", async () => {
  const { show } = make();
  const reps = [];
  show.on((k, e) => k === "repeat" && reps.push(e));
  for (const [i, n] of ["alice_1", "bob", "carla", "dani", "eva"].entries()) await chat(show, `t${i}`, n);
  for (const q of ["y yo", "numero?", "posicion?", "en q voy", "cuando me toca", "ya estoy?", "me anotaste?", "cuantos faltan", "y yo?", "my spot?"]) await chat(show, "t4", q);
  await chat(show, "t4", "hola a todos");
  assert.equal(reps.length, 10);
  const { lineFor } = await import("../src/danceVoice.js");
  for (let i = 0; i < 20; i++) assert.match(lineFor(reps[0]), /^eva,/);
  assert.match(lineFor({ type: "repeat_many", items: [{ name: "eva", position: 2 }, { name: "dani", position: 1 }, { name: "bob", where: "dancer" }] }), /eva, puesto 2\. dani, puesto 1\. bob, ya estás bailando\./);
});

test("llenar puestos libres desde el control: favoritos primero, solo antes de la ronda", async () => {
  const { show } = make();
  show.updateSettings({ autoFill: { favorites: "eva, fito" } });
  show.playerStat({ rid: 103, name: "carla" }, { joins: 1 });
  await chat(show, "t0", "alice_1");
  const r = await show.action("fillRandom");
  assert.equal(r.ok, true);
  assert.equal(r.added, 2);
  assert.ok(show.state.dancers.every(Boolean));
  assert.ok(show.state.dancers.slice(1).every((d) => d.auto));
  show.action("start"); ready(show); show.tick();
  assert.equal((await show.action("fillRandom")).error, "round_running");
});

test("narrador: regalos en español y el trend de la próxima ronda se precarga", async () => {
  const { giftEs, lineFor } = await import("../src/danceVoice.js");
  assert.equal(giftEs("Rose", 1), "una rosa");
  assert.equal(giftEs("Ice Cream Cone", 3), "3 helados");
  assert.equal(giftEs("Galaxia rara", 2), "2 Galaxia rara");
  for (let i = 0; i < 10; i++) assert.doesNotMatch(lineFor({ type: "gifts", nick: "Pedro", gift: "Rose", count: 2 }), /Rose/);
  const { show } = make();
  show.updateSettings({ trends: [
    { id: "a", title: "A", url: "/api/dance/music/a.mp3", durationMs: 8000, anim: "111" },
    { id: "b", title: "B", url: "/api/dance/music/b.mp3", durationMs: 8000, anim: "222" },
  ] });
  for (const [i, n] of ["alice_1", "bob", "carla"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  const next = show.state.nextTrend;
  assert.ok(next && next !== show.state.trend, "ya eligió el siguiente (distinto)");
  assert.ok(show.snapshot().music.preload.includes(`/api/dance/music/${next}.mp3`));
});

test("regalo de DJ, puntos del que baila con otro regalo y modo noche con 50 regalos", async () => {
  const { show } = make();
  show.updateSettings({ djGift: { name: "Galaxy" }, hypeAt: 4 });
  for (const [i, n] of ["alice_1", "bob", "carla", "dani"].entries()) await chat(show, `t${i}`, n);
  show.action("start"); ready(show);
  // alice (t0) baila y manda un regalo cualquiera: le suma a ella.
  show.onGift({ tiktokId: "t0", giftName: "Lion", diamonds: 100, count: 1 });
  assert.equal(show.state.dancers[0].score, 100);
  // alice manda el regalo de bob: le suma a bob.
  show.onGift({ tiktokId: "t0", giftName: "GG", diamonds: 1, count: 1 });
  assert.equal(show.state.dancers[1].score, 1);
  // Alguien de fuera manda un regalo cualquiera: no suma.
  show.onGift({ tiktokId: "zz", giftName: "Lion", diamonds: 100, count: 1 });
  assert.equal(show.state.dancers.reduce((a, d) => a + d.score, 0), 101);
  // Regalo de DJ: dani (en la fila, con usuario) pasa a ser DJ aunque alice donó más.
  const fx = show.state.djFx || 0;
  show.onGift({ tiktokId: "t3", giftName: "Galaxy", diamonds: 1000, count: 1 });
  assert.equal(show.state.dj.name, "dani");
  assert.equal(show.state.djFx, fx + 1);
  // 4 regalos en la ronda (hypeAt): noche y rayo con cada voto.
  assert.equal(show.snapshot().hype, true);
  show.onGift({ tiktokId: "q", giftName: "Rose", diamonds: 1, count: 1 });
  assert.deepEqual(show.snapshot().strike, { id: 1, slot: 0 });
  show.action("endRound"); show.state.result.endsAt = 0; show.tick();
  assert.equal(show.snapshot().hype, false, "se apaga al terminar");
});

test("métricas por día y hora: minutos del live, espectadores, regalos y cuándo donan los mejores", async () => {
  const { show, at } = make();
  at(Date.UTC(2026, 11, 18, 23, 30));   // viernes 23:30 UTC = viernes 18:30 en Bogotá
  show.setTiktok({ state: "live", viewers: 40 });
  show.action("start");
  show.tick();
  show.onMember({ tiktokId: "m1", nick: "m1" });
  await show.onChat({ tiktokId: "c1", nick: "c1", text: "hola" });
  show.onGift({ tiktokId: "rico", nick: "Rico", giftName: "Lion", diamonds: 500, count: 1 });
  const t = show.timeStats({ tz: "America/Bogota", days: 30 });
  const cell = t.grid[4][18];   // viernes (0 = lunes), 18 h
  assert.equal(cell.liveMin, 1);
  assert.equal(cell.viewersAvg, 40);
  assert.equal(cell.coins, 500);
  assert.equal(cell.donors, 1);
  assert.equal(cell.members, 1);
  assert.equal(cell.comments, 1);
  assert.deepEqual(t.topDonors[0].best[0], { day: 4, hour: 18, coins: 500 });
});
