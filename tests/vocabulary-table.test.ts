// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { sortVocabularyRows } from "../src/lib/vocabulary-table";
import { vocabularyStatusPatch } from "../src/lib/vocabulary-status";
const row = (id: string, french: string, status: string | null, createdAt: string) => ({
  id, french, status, createdAt, english: french, partOfSpeech: "nom", cefrLevel: "B1", favorite: false,
});
test("table sorting uses French collation, logical progression and dates with stable ties", () => {
  const rows = [row("c", "Zèbre", "mastered", "2026-01-03"), row("b", "école", "learning", "2026-01-02"), row("a", "abricot", null, "2026-01-01")];
  assert.deepEqual(sortVocabularyRows(rows, "french", "asc").map((word) => word.id), ["a", "b", "c"]);
  assert.deepEqual(sortVocabularyRows(rows, "status", "desc").map((word) => word.id), ["c", "b", "a"]);
  assert.deepEqual(sortVocabularyRows(rows, "createdAt", "asc").map((word) => word.id), ["a", "b", "c"]);
  assert.deepEqual(rows.map((word) => word.id), ["c", "b", "a"]);
});
test("single and bulk status changes share learning semantics without touching review fields", () => {
  const date = new Date("2026-10-13T00:00:00Z");
  assert.deepEqual(vocabularyStatusPatch({ status: "mastered", favorite: true }, date), { status: "mastered", learnedAt: date, favorite: true });
  assert.deepEqual(vocabularyStatusPatch({ status: "review", difficulty: "hard" }, date), { status: "review", learnedAt: null, difficulty: "hard" });
  assert.deepEqual(vocabularyStatusPatch({ favorite: false }, date), { favorite: false });
});
