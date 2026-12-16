// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  heldOutCases,
  tuningCases,
} from "./fixtures/writing-suggestion-accuracy";
import {
  matches,
  runCase,
  summarize,
  type CaseResult,
} from "./fixtures/writing-suggestion-scoring";

// Floors sit a little under the scores measured when chunk W.1 landed, so a real regression fails
// here but ordinary vocabulary growth does not. See private/docs/overhaul/PROGRESS.md for the numbers.
let tuning: CaseResult[] | undefined, held: CaseResult[] | undefined;
async function run(cases: typeof tuningCases) {
  const results = [];
  for (const item of cases) results.push(await runCase(item));
  return results;
}
test("the accuracy set covers every error kind with enough realistic beginnings", () => {
  assert.ok(tuningCases.length + heldOutCases.length >= 150);
  assert.ok(heldOutCases.length >= 30);
  for (const kind of [1, 2, 3, 4] as const) {
    assert.ok(tuningCases.filter((item) => item.kind === kind).length >= 30);
    assert.ok(heldOutCases.filter((item) => item.kind === kind).length >= 8);
  }
  const ids = new Set([...tuningCases, ...heldOutCases].map((item) => item.id));
  assert.equal(ids.size, tuningCases.length + heldOutCases.length);
});
test("the user's example: 'demandé' first, no feminine form after avoir, no unrelated saved phrase", async () => {
  const result = await runCase({
    id: "example",
    kind: 1,
    before: "Salut Morris, Tu m'as demande",
    ok: ["demandé"],
    saved: ["demander au pharmacien"],
  });
  assert.deepEqual(result.shown, ["demandé"]);
});
test("a participle conjugated with être agrees; with avoir it does not, unless an object comes before", async () => {
  const shown = async (before: string) =>
    (await runCase({ id: before, kind: 2, before, ok: [] })).shown;
  assert.equal((await shown("Elle est all"))[0], "allée");
  assert.equal((await shown("Ils sont all"))[0], "allés");
  assert.equal((await shown("Nous avons mang"))[0], "mangé");
  assert.ok(!(await shown("Elle a termin")).some((text) => /terminée|terminés/.test(text)));
  assert.ok((await shown("Je les ai vu")).includes("vus"));
  assert.ok(!(await shown("Je les ai vu")).includes("vu"));
  // The gender of "je" is unknown: both forms are offered, masculine first.
  assert.deepEqual((await shown("Je suis desole")).slice(0, 2), ["désolé", "désolée"]);
});
test("a finished word that fits gets nothing added, and an unfinished word is never made into another one", async () => {
  const shown = async (before: string) =>
    (await runCase({ id: before, kind: 1, before, ok: [] })).shown;
  assert.deepEqual(await shown("Hier, j'ai pris"), []);
  assert.deepEqual(await shown("Elle a visité"), []);
  assert.deepEqual(await shown("Mon ami m'a dit qu'il"), []);
  assert.deepEqual(await shown("Je suis très content de"), []);
});
test("pronouns after a preposition are objects, so the next word is an infinitive", async () => {
  const shown = async (before: string) =>
    (await runCase({ id: before, kind: 2, before, ok: [] })).shown;
  assert.ok((await shown("Je vous écris pour vous dem")).includes("demander"));
  assert.ok(!(await shown("Je vous écris pour vous dem")).includes("demandez"));
  assert.ok((await shown("Je suis désolé de vous déran")).includes("déranger"));
});
test("typing slips and missing accents still reach the intended word", async () => {
  const shown = async (before: string) =>
    (await runCase({ id: before, kind: 3, before, ok: [] })).shown;
  assert.equal((await shown("Malheureusment"))[0], "Malheureusement");
  assert.equal((await shown("Il a deja"))[0], "déjà");
  assert.equal((await shown("Mon pere"))[0], "père");
  assert.ok((await shown("Mon frère est medecin")).includes("médecin"));
  assert.ok((await shown("Je vous remercie pour votre accuiel")).includes("accueil"));
  // "soeur" and "coeur" are how learners type the ligature words.
  assert.ok(!(await shown("Ma soeur est très gentil")).includes("gentil"));
});
test("accuracy on the tuning sentences stays high for every error kind", async () => {
  tuning ??= await run(tuningCases);
  const summary = summarize(tuning);
  assert.ok(summary.all.first / summary.all.n >= 0.85, JSON.stringify(summary.all));
  assert.ok(summary.all.wrongCases <= 14, JSON.stringify(summary.all));
  for (const kind of ["kind1", "kind2", "kind3", "kind4"]) {
    assert.ok(summary[kind].first / summary[kind].n >= 0.75, `${kind} ${JSON.stringify(summary[kind])}`);
    assert.ok(summary[kind].top5 / summary[kind].n >= 0.85, `${kind} ${JSON.stringify(summary[kind])}`);
  }
});
test("accuracy on the held-back sentences stays above the level measured at W.1", async () => {
  held ??= await run(heldOutCases);
  const summary = summarize(held);
  assert.ok(summary.all.first / summary.all.n >= 0.55, JSON.stringify(summary.all));
  assert.ok(summary.all.wrongCases <= 5, JSON.stringify(summary.all));
});
test("the matching helper is accent-sensitive and word-bounded", () => {
  assert.ok(matches("demandé", "demandé"));
  assert.ok(!matches("demande", "demandé"));
  assert.ok(matches("besoin de", "besoin"));
  assert.ok(!matches("besoins", "besoin"));
});
test("suggestions stay fast enough for typing", async () => {
  await runCase(tuningCases[0]);
  const times: number[] = [];
  for (const item of tuningCases.filter((x) => !x.saved).slice(0, 60))
    times.push((await runCase(item)).ms);
  times.sort((a, b) => a - b);
  // Generous bound: the measured median is a few milliseconds, p95 under ten.
  assert.ok(times[Math.floor(times.length * 0.5)] < 40, String(times));
  assert.ok(times[Math.floor(times.length * 0.95)] < 200, String(times));
});
