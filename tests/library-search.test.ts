// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalExamFormat,
  examFormatFromTags,
  examFormatLabels,
  matchesLibrarySearch,
  normalizeLibrarySearch,
} from "../src/lib/library-search";

test("library search normalizes oral task aliases and lets terms appear in any order", () => {
  const task = "TCF Canada · Tâche 3 · Opinion argumentée · B2";

  assert.equal(normalizeLibrarySearch("task3"), "tache 3");
  assert.equal(matchesLibrarySearch("Task 3", task), true);
  assert.equal(matchesLibrarySearch("TCF task 3", task), true);
  assert.equal(matchesLibrarySearch("task 3 things", task), true);
});

test("library search recognizes exam tracks, TEF sections, and CEFR aliases", () => {
  assert.equal(
    matchesLibrarySearch("TEF sectionb", "Section B · Convaincre · TEF Canada"),
    true,
  );
  assert.equal(
    matchesLibrarySearch(
      "section A TEF",
      "TEF Canada · Section A · Renseignements",
    ),
    true,
  );
  assert.equal(
    matchesLibrarySearch("French general", "Français général · Dialogue"),
    true,
  );
  assert.equal(
    matchesLibrarySearch("level b2", "TCF Canada · Tâche 3 · B2"),
    true,
  );
});

test("exam filters canonicalize persisted TCF, TEF, and general-French tags", () => {
  assert.deepEqual(examFormatLabels, [
    "TCF Canada",
    "TEF Canada",
    "Français général",
  ]);
  assert.equal(canonicalExamFormat("TCF"), "TCF Canada");
  assert.equal(canonicalExamFormat("tef canada"), "TEF Canada");
  assert.equal(canonicalExamFormat("French general"), "Français général");
  assert.equal(
    examFormatFromTags('["Compréhension orale","TCF Canada"]'),
    "TCF Canada",
  );
  assert.equal(examFormatFromTags("invalid json"), undefined);
  assert.equal(examFormatFromTags('["RFI","B2"]'), undefined);
});
