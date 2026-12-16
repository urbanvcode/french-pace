// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  studentActivityCopy,
  instructionParagraphs,
} from "../src/lib/schedule/student-copy";
import type { Activity } from "../src/lib/schedule/planner";

test("student headings separate curriculum metadata without changing the assignment", () => {
  const a = {
    id: "test",
    skill: "reading",
    title:
      "Mise en pratique · Distinguer faits et opinions · Vie quotidienne et logement — en séparant les faits vérifiables des suppositions · négocier une solution",
    objective: "Distinguer faits et opinions",
    minutes: 33,
    guidance: "Lisez le texte. Relevez trois faits.",
  } as Activity;
  const before = JSON.stringify(a);
  assert.deepEqual(studentActivityCopy(a), {
    heading: "Distinguer faits et opinions",
    context: "Vie quotidienne et logement",
    objective: "",
  });
  assert.equal(JSON.stringify(a), before);
  assert.equal(
    studentActivityCopy({
      ...a,
      skill: "grammar",
      title:
        "Découverte · Découvrir la règle · Choisir avoir ou être — en comparant deux situations",
    }).heading,
    "Choisir avoir ou être",
  );
  assert.equal(
    studentActivityCopy({ ...a, title: "Les avantages du télétravail" })
      .heading,
    "Les avantages du télétravail",
  );
});

test("mission paragraphs preserve the complete wording and French punctuation", () => {
  assert.deepEqual(
    instructionParagraphs(
      "Sans notes, rédigez cinq phrases. Analysez vos structures !\nVérifiez ensuite vos réponses.",
    ),
    [
      "Sans notes, rédigez cinq phrases.",
      "Analysez vos structures !",
      "Vérifiez ensuite vos réponses.",
    ],
  );
});
