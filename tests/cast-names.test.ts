// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { CAST_NAMES, castFor, castNamesIn, castPrompt } from "../src/lib/schedule/cast-names";

test("the name list is large and has no duplicates", () => {
  assert.ok(CAST_NAMES.length >= 150);
  assert.equal(new Set(CAST_NAMES.map((n) => n.name)).size, CAST_NAMES.length);
});

test("an activity gets fresh names, half women and half men, never a recent one", () => {
  const avoid = new Set(["Alice", "Adrien", "Nadia"]);
  const cast = castFor("attempt-1", avoid);
  assert.equal(cast.people.length, 4);
  assert.equal(cast.people.filter((p) => p.gender === "f").length, 2);
  assert.ok(cast.people.every((p) => !avoid.has(p.name)));
  assert.deepEqual(castFor("attempt-1", avoid), cast);
  assert.notDeepEqual(castFor("attempt-2", avoid).people, cast.people);
});

test("names are found in saved activities, including the old favourites", () => {
  const found = castNamesIn('{"text":"Nadia : Bonjour Julien. Adèle arrive."}');
  assert.deepEqual([...found].sort(), ["Adèle", "Julien", "Nadia"]);
  assert.ok(!castNamesIn("Une semaine en Normandie").has("Noé"));
});

test("the prompt lists the names and bans recent ones", () => {
  const avoid = new Set(["Nadia"]);
  const line = castPrompt(castFor("x", avoid), avoid);
  assert.match(line, /PERSONNES DE CETTE ACTIVITÉ/);
  assert.match(line, /Nadia/);
});
