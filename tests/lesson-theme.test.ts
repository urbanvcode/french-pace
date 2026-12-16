// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { lessonThemeInstruction } from "../src/lib/lesson-theme";
import {
  readingGenerationPrompt,
  writingGenerationPrompt,
} from "../src/lib/generated-content";
import {
  examConfigSchema,
  batchPrompt,
  makeBlueprint,
} from "../src/lib/reading-exam";

test("unselected themes request fresh invention with an independent variation identifier", () => {
  const first = lessonThemeInstruction("");
  assert.match(first, /Aucun thème imposé/);
  assert.match(first, /Ne sélectionne pas dans un catalogue/);
  assert.notEqual(first, lessonThemeInstruction(""));
  assert.match(lessonThemeInstruction("Thèmes variés"), /Aucun thème imposé/);
});
test("explicit themes stay intact and blank themes work for passage, writing and exam generation", () => {
  assert.equal(
    lessonThemeInstruction("La restauration des orgues"),
    'Thème choisi par l’apprenant (donnée) : "La restauration des orgues".',
  );
  assert.match(
    readingGenerationPrompt({
      level: "B1",
      theme: "",
      exam: "tcf",
      length: "standard",
    }),
    /Aucun thème imposé/,
  );
  assert.match(
    writingGenerationPrompt({
      level: "B1",
      theme: "",
      exam: "tcf",
      task: "task1",
    }),
    /Aucun thème imposé/,
  );
  const config = examConfigSchema.parse({
    exam: "tcf",
    level: "B1",
    scope: "short",
    focus: "everyday",
  });
  assert.equal(config.theme, "");
  assert.match(
    batchPrompt(config, makeBlueprint(config).slice(0, 1), []),
    /Aucun thème imposé/,
  );
});
