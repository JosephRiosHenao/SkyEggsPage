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

test("juego: republicar sin notas nuevas deja una entrada genérica solo en la web; el Admin la completa y anuncia", async () => {
  const db = freshDb(), d = fakeDiscord();
  await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 10 }, d.fetchImpl, silent);
  const r = await receiveGameVersion(db, cfg(), { placeId: 77372347150746, placeVersion: 11, notes: { Id: "", Title: "x" } }, d.fetchImpl, silent);
  assert.equal(r.generic, true);
  assert.equal(d.calls.length, 0);
  assert.equal(getEntry(db, r.id).version, "1.0.1");
  const e = await editChangelog(db, cfg(), { id: r.id, notes: NOTES, announce: true }, d.fetchImpl, silent);
  assert.equal(e.ok, true);
  assert.equal(e.entry.generic, false);
  assert.equal(e.discord.sent, true);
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
