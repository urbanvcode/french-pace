// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { vocabularyDraftFor, vocabularyLaunchLink } from "../src/lib/schedule/vocabulary-draft";
test("legacy titles become clean topics with explicit sensible defaults", () => {
  assert.deepEqual(vocabularyDraftFor({ title: "Flashcards : Environnement & Société", minutes: 65 }), { theme: "Environnement & Société", focus: "balanced", count: 10 });
});
test("planned vocabulary settings and exact words survive navigation", () => {
  const url = new URL(vocabularyLaunchLink({ title: "Vocabulaire · Travail", minutes: 65, focusItems: ["négocier", "postuler"], vocabularyDraft: { theme: "Entretien professionnel", focus: "verbs", count: 6 } }), "http://localhost");
  assert.equal(url.searchParams.get("focus"), "verbs");
  assert.equal(url.searchParams.get("count"), "6");
  assert.equal(url.searchParams.get("theme"), "Entretien professionnel");
  assert.match(url.searchParams.get("instructions")!, /négocier, postuler/);
});
