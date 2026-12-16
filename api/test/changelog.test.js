// Changelog: versiones del juego, PR de la web, mensaje de Discord y botones de idioma.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/db.js";
import {
  receiveGameVersion, receiveWebRelease, listChangelog, handleChangelogButton, editChangelog, notesFromPr,
  buildChangelogMessage, bumpVersion, getEntry,
} from "../src/changelog.js";

const cfg = () => ({ siteUrl: "https://skyeggs.pro", discord: { botToken: "bot-token", guildId: "g1", changelogChannel: "1560770243155202080" } });
const silent = { info() {}, warn() {}, error() {} };
const freshDb = () => openDb(join(mkdtempSync(join(tmpdir(), "se-cl-")), "t.db"));
function fakeDiscord() {
  const calls = [];
  let n = 500;
  const fetchImpl = async (url, init = {}) => {
    const method = init.method || "GET";
    calls.push({ method, url: String(url), body: init.body ? JSON.parse(init.body) : null });
    const j = (status, body) => ({ ok: status < 300, status, json: async () => body });
    if (method === "POST") return j(200, { id: String(n++) });
    if (method === "PATCH") return j(200, { id: "x" });
    return { ok: true, status: 204, json: async () => null };
  };
  return { calls, fetchImpl };
}
const NOTES = {
  Id: "2026-12-11-islas", Version: "1.4.0",
  Title: { en: "Island prices", es: "Precios de islas" },
  Summary: { en: "Islands are cheaper.", es: "Las islas son más baratas." },
  Reason: { en: "Players got stuck.", es: "Los jugadores se atascaban." },
  New: [{ en: "Double jump guide", es: "Guía al doble salto" }],
  Balance: [{ en: "Sakura costs 5M", es: "Sakura cuesta 5M" }],
  Fixed: {},
};

test("semver: sube major, minor y patch", () => {
  assert.equal(bumpVersion("1.2.3", "patch"), "1.2.4");
  assert.equal(bumpVersion("1.2.3", "minor"), "1.3.0");
  assert.equal(bumpVersion("1.2.3", "major"), "2.0.0");
  assert.equal(bumpVersion(null, "minor"), "1.1.0");
});

test("juego: base silenciosa, versión nueva con notas se anuncia y otro place se junta", async () => {
  const db = freshDb(), d = fakeDiscord();
  let r = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 3259 }, d.fetchImpl, silent);
  assert.equal(r.baseline, true);
  assert.equal(d.calls.length, 0);
  r = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 3259, notes: NOTES }, d.fetchImpl, silent);
  assert.equal(r.known, true);
  r = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 3260, notes: NOTES }, d.fetchImpl, silent);
  assert.equal(r.generic, false);
  assert.equal(r.discord, true);
  const post = d.calls.find((c) => c.method === "POST");
  assert.match(post.url, /channels\/1560770243155202080\/messages$/);
  const embed = post.body.embeds[0];
  assert.match(embed.title, /v1\.4\.0 — Island prices/);
  assert.ok(embed.fields.some((f) => f.name === "⚖️ Adjustments"));
  assert.ok(embed.fields.some((f) => f.value.includes("`v3260`")));
  assert.deepEqual(post.body.components[0].components.slice(0, 2).map((b) => b.custom_id), [`cl:es:${r.id}`, `cl:en:${r.id}`]);
  // La Plaza publicada con las mismas notas: misma entrada, mensaje editado.
  await receiveGameVersion(db, cfg(), { placeId: 133190285552303, placeVersion: 300 }, d.fetchImpl, silent);
  const m = await receiveGameVersion(db, cfg(), { placeId: 133190285552303, placeVersion: 301, notes: NOTES }, d.fetchImpl, silent);
  assert.equal(m.merged, true);
  assert.equal(m.id, r.id);
  assert.equal(getEntry(db, r.id).servers.length, 2);
  assert.ok(d.calls.some((c) => c.method === "PATCH"));
  // Place desconocido y Studio: nada.
  assert.equal((await receiveGameVersion(db, cfg(), { placeId: 1, placeVersion: 5 }, d.fetchImpl, silent)).ok, false);
  assert.equal((await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 9999, studio: true }, d.fetchImpl, silent)).skipped, "studio");
});

test("juego: sin notas nuevas queda una entrada genérica que también se anuncia; el Admin la completa y se edita", async () => {
  const db = freshDb(), d = fakeDiscord();
  await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 10 }, d.fetchImpl, silent);
  const r = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 11, notes: { Id: "", Title: "x" } }, d.fetchImpl, silent);
  assert.equal(r.generic, true);
  assert.equal(r.discord, true);
  assert.equal(d.calls.filter((c) => c.method === "POST").length, 1);
  assert.equal(getEntry(db, r.id).version, "1.0.1");
  const e = await editChangelog(db, cfg(), { id: r.id, notes: NOTES, announce: true }, d.fetchImpl, silent);
  assert.equal(e.ok, true);
  assert.equal(e.entry.generic, false);
  assert.equal(e.discord.sent, true);
  assert.ok(d.calls.some((c) => c.method === "PATCH"));
  // Ocultar borra el mensaje y la saca de la lista pública.
  await editChangelog(db, cfg(), { id: r.id, hidden: true }, d.fetchImpl, silent);
  assert.ok(d.calls.some((c) => c.method === "DELETE"));
  assert.equal(listChangelog(db).entries.length, 0);
});

test("web: el primer despliegue solo anuncia su PR; luego deduplica por número", async () => {
  const db = freshDb(), d = fakeDiscord();
  const pr = (number, at, extra = {}) => ({ number, title: `PR ${number}`, body: "", merged_at: at, merge_commit_sha: `sha${number}`, head_ref: "feat/x", ...extra });
  const block = '<!-- changelog {"title":{"es":"Página de changelog","en":"Changelog page"},"new":[{"es":"Nueva sección","en":"New section"}],"bump":"minor"} -->';
  let r = await receiveWebRelease(db, cfg(), { sha: "sha28", prs: [pr(27, "2026-12-10T10:00:00Z"), pr(28, "2026-12-11T10:00:00Z", { body: block })] }, d.fetchImpl, silent);
  assert.deepEqual(r.created.map((c) => c.pr), [28]);
  const e = getEntry(db, r.created[0].id);
  assert.equal(e.version, "1.1.0");
  assert.equal(e.notes.title.en, "Changelog page");
  assert.equal(e.servers[0].version, "#28 · sha28");
  r = await receiveWebRelease(db, cfg(), { sha: "sha29", prs: [pr(28, "2026-12-11T10:00:00Z"), pr(29, "2026-12-11T12:00:00Z", { head_ref: "fix/y" })] }, d.fetchImpl, silent);
  assert.deepEqual(r.created.map((c) => c.pr), [29]);
  assert.equal(getEntry(db, r.created[0].id).version, "1.1.1");
  assert.equal(listChangelog(db, { track: "web" }).entries.length, 2);
});

test("PR sin bloque: título y viñetas del cuerpo", () => {
  const n = notesFromPr({ title: "Arreglo del panel", body: "Corrige el panel.\n\n- Botón que no respondía\n- Texto cortado\n\n🤖 Generated" });
  assert.equal(n.title.es, "Arreglo del panel");
  assert.equal(n.summary.es, "Corrige el panel.");
  assert.equal(n.sections[0].items.length, 2);
});

test("botones de idioma: respuesta privada en español o inglés", async () => {
  const db = freshDb(), d = fakeDiscord();
  await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 1 }, d.fetchImpl, silent);
  const { id } = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 2, notes: NOTES }, d.fetchImpl, silent);
  const es = await handleChangelogButton(db, cfg(), { data: { custom_id: `cl:es:${id}` }, locale: "en-US" });
  assert.equal(es.data.flags, 64);
  assert.match(es.data.embeds[0].title, /Precios de islas/);
  assert.ok(es.data.embeds[0].fields.some((f) => f.name === "💡 Por qué este cambio" || f.name.includes("Novedades")));
  const en = await handleChangelogButton(db, cfg(), { data: { custom_id: `cl:en:${id}` }, locale: "es-ES" });
  assert.match(en.data.embeds[0].title, /Island prices/);
  // Mensaje grande: ningún campo pasa de 1024 caracteres.
  const many = { ...NOTES, Id: "big", New: Array.from({ length: 25 }, (_, i) => ({ en: `Item ${i} `.repeat(20), es: `Cosa ${i}` })) };
  const msg = buildChangelogMessage(cfg(), { id: 9, track: "game", version: "2.0.0", servers: [], createdAt: Date.now(), notes: { title: { en: "t", es: "t" }, sections: [{ key: "new", items: many.New }] } }, "en");
  assert.ok(msg.embed.fields.every((f) => f.value.length <= 1024));
});

test("historial: se importa una vez, ordena por fecha, siembra los places y Discord lo publica en orden", async () => {
  const { importHistory, drainChangelogQueue } = await import("../src/changelog.js");
  const { readFileSync } = await import("node:fs");
  const db = freshDb(), d = fakeDiscord();
  const data = JSON.parse(readFileSync(new URL("../src/changelog-history.json", import.meta.url), "utf8"));
  const total = data.game.length + data.web.length;
  assert.equal(importHistory(db, data).inserted, total);
  assert.equal(importHistory(db, data).inserted, 0);
  // Todas las entradas válidas, bilingües y con versión única por pista.
  const all = listChangelog(db, { limit: 50 }).entries.concat(listChangelog(db, { limit: 50, offset: 50 }).entries);
  assert.equal(all.length, total);
  for (const e of all) {
    assert.ok(e.notes.title.en && e.notes.title.es, e.notesId);
    for (const s of e.notes.sections) for (const it of s.items) assert.ok(it.en && it.es, e.notesId);
  }
  for (const t of ["game", "web"]) {
    const v = all.filter((e) => e.track === t).map((e) => e.version);
    assert.equal(new Set(v).size, v.length, t);
  }
  // Más nueva primero por fecha, aunque el id sea menor.
  assert.ok(all.every((e, i) => i === 0 || all[i - 1].createdAt >= e.createdAt));
  // Places sembrados: la próxima versión del principal ya es una entrada (no la base).
  const r = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 3260, notes: NOTES }, d.fetchImpl, silent);
  assert.equal(r.generic, false);
  assert.equal(r.discord, false); // en cola detrás del historial
  // La cola sale del más viejo al más nuevo y la entrada nueva va al final.
  const order = [];
  for (let i = 0; i < total + 3; i++) { const o = await drainChangelogQueue(db, cfg(), d.fetchImpl, silent); if (o.id) order.push(o.id); }
  assert.equal(order.length, total + 1);
  assert.equal(order[order.length - 1], r.id);
  const dates = order.map((id) => getEntry(db, id).createdAt);
  assert.ok(dates.every((t, i) => i === 0 || dates[i - 1] <= t));
  // El primer despliegue web ya no repite los PR del historial.
  const w = await receiveWebRelease(db, cfg(), { sha: "s28", prs: [{ number: 27, title: "x", body: "", merged_at: "2026-12-11T18:00:00Z" }, { number: 28, title: "Changelog", body: "", merged_at: "2026-12-12T18:00:00Z", head_ref: "feat/changelog" }] }, d.fetchImpl, silent);
  assert.deepEqual(w.created.map((c) => c.pr), [28]);
  assert.equal(getEntry(db, w.created[0].id).version, "1.7.0");
});

test("juego: mismo Id con cambios nuevos en el mismo place crea una entrada nueva solo con lo nuevo y la anuncia", async () => {
  const db = freshDb(), d = fakeDiscord();
  await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 20 }, d.fetchImpl, silent);
  const a = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 21, notes: NOTES }, d.fetchImpl, silent);
  const more = { ...NOTES, New: [...NOTES.New, { en: "13 new eggs", es: "13 huevos nuevos" }] };
  const b = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 22, notes: more }, d.fetchImpl, silent);
  assert.equal(b.extended, true);
  assert.notEqual(b.id, a.id);
  assert.equal(b.discord, true);
  const e = getEntry(db, b.id);
  assert.deepEqual(e.notes.sections.map((s) => s.items.map((i) => i.en)), [["13 new eggs"]]);
  // Sin cambios nuevos (republicar igual): se suma a la última entrada, no crea otra.
  const c = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 23, notes: more }, d.fetchImpl, silent);
  assert.equal(c.merged, true);
  assert.equal(c.id, b.id);
});

test("juego: otro place con el mismo Id suma sus ítems nuevos a la entrada y edita el mensaje", async () => {
  const db = freshDb(), d = fakeDiscord();
  await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 30 }, d.fetchImpl, silent);
  await receiveGameVersion(db, cfg(), { placeId: 133190285552303, placeVersion: 300 }, d.fetchImpl, silent);
  const a = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 31, notes: NOTES }, d.fetchImpl, silent);
  const plaza = { Id: NOTES.Id, Title: NOTES.Title, New: [{ en: "New pets in the Plaza", es: "Mascotas nuevas en la Plaza" }] };
  const b = await receiveGameVersion(db, cfg(), { placeId: 133190285552303, placeVersion: 301, notes: plaza }, d.fetchImpl, silent);
  assert.equal(b.merged, true);
  assert.equal(b.id, a.id);
  assert.equal(b.added, 1);
  const e = getEntry(db, a.id);
  assert.equal(e.servers.length, 2);
  assert.ok(e.notes.sections.find((s) => s.key === "new").items.some((i) => i.en === "New pets in the Plaza"));
  assert.ok(d.calls.some((c) => c.method === "PATCH"));
});

test("PR sin viñetas ni bloque: usa sus commits y cambia el título que es el nombre de la rama", () => {
  const n = notesFromPr({ title: "Feat/dance zone v2", body: "", commits: ["Dance Zone: aviso anti-AFK", "Merge branch 'main'", "Dance Zone: ajustes del primer live"] });
  assert.equal(n.title.es, "Dance Zone: aviso anti-AFK");
  assert.deepEqual(n.sections[0].items.map((i) => i.es), ["Dance Zone: aviso anti-AFK", "Dance Zone: ajustes del primer live"]);
});

test("correcciones: se aplican una vez, completan notas y juntan genéricas en su entrada", async () => {
  const { applyChangelogFixes } = await import("../src/changelog.js");
  const db = freshDb(), d = fakeDiscord();
  await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 40 }, d.fetchImpl, silent);
  await receiveGameVersion(db, cfg(), { placeId: 76115974028314, placeVersion: 230 }, d.fetchImpl, silent);
  const main = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 41, notes: NOTES }, d.fetchImpl, silent);
  const gen = await receiveGameVersion(db, cfg(), { placeId: 76115974028314, placeVersion: 234, notes: null }, d.fetchImpl, silent, Date.now() + 3_600_000);
  assert.equal(gen.generic, true);
  const data = { fixes: [
    { key: "k1", genericPlace: "76115974028314", genericVersion: "v234", mergeInto: NOTES.Id },
    { key: "k2", notesId: NOTES.Id, notes: { ...NOTES, Title: { en: "Fixed title", es: "Título corregido" } } },
  ] };
  assert.equal(applyChangelogFixes(db, data).applied, 2);
  assert.equal(applyChangelogFixes(db, data).applied, 0);
  const e = getEntry(db, main.id);
  assert.equal(e.notes.title.es, "Título corregido");
  assert.ok(e.servers.some((s) => s.key === "76115974028314" && s.version === "v234"));
  assert.equal(getEntry(db, gen.id).hidden, true);
});

test("changelog-fixes.json es válido", async () => {
  const { readFileSync } = await import("node:fs");
  const data = JSON.parse(readFileSync(new URL("../src/changelog-fixes.json", import.meta.url), "utf8"));
  const { normalizeNotes } = await import("../src/changelog.js");
  for (const f of data.fixes) {
    assert.ok(f.key);
    if (f.notes) assert.ok(normalizeNotes(f.notes)?.sections.length, f.key);
    else assert.ok(f.genericPlace && f.mergeInto, f.key);
  }
});
