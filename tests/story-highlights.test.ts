// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import { storyHighlightForms } from "../src/lib/story-highlights";

test("a noun is found with or without its article, never as a verb", () => {
  assert.deepEqual(storyHighlightForms("un salaire"), ["un salaire", "salaire"]);
  assert.deepEqual(storyHighlightForms("les horaires"), ["les horaires", "horaires"]);
  assert.deepEqual(storyHighlightForms("une expérience"), ["une expérience", "expérience"]);
  assert.ok(!storyHighlightForms("le dîner").includes("dîné"));
});

test("a bare -er verb is found in its regular forms, such as « postulé »", () => {
  const forms = storyHighlightForms("postuler");
  for (const form of ["postuler", "postulé", "postule", "postulons", "postulait"]) assert.ok(forms.includes(form), form);
});

test("a reflexive verb is found whole and in its forms", () => {
  const forms = storyHighlightForms("se former");
  for (const form of ["se former", "former", "forme", "formé"]) assert.ok(forms.includes(form), form);
});

test("a regular -ir verb gets its -iss- forms", () => {
  assert.ok(storyHighlightForms("réussir").includes("réussissons"));
});
