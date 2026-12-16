// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  preparePlannerLesson,
  plannerWritingTask,
} from "../src/lib/schedule/lesson-draft";
test("planned municipal letter retains its assignment, deliverable and targets", () => {
  const draft = preparePlannerLesson(
    {
      skill: "writing",
      exam: "tcf",
      theme: "Expression écrite: Proposition de projet écologique municipal",
      instructions:
        "Écrivez une lettre formelle à Monsieur le Maire. Utilisez un ton persuasif.",
    },
    {
      deliverable:
        "Lettre formelle de proposition de 120 mots adressée à la mairie",
      focusItems: ["Monsieur le Maire", "sensibilisation"],
    },
  );
  assert.equal(draft.task, "task1");
  assert.equal(draft.theme, "Proposition de projet écologique municipal");
  assert.match(draft.instructions, /120 mots/);
  assert.match(draft.instructions, /sensibilisation/);
});
test("writing goals select task 2, task 3 or TEF section B rather than a shared default", () => {
  assert.equal(
    plannerWritingTask("tcf", "Racontez une expérience lors d’une sortie."),
    "task2",
  );
  assert.equal(
    plannerWritingTask(
      "tcf",
      "Comparez deux points de vue puis exprimez votre opinion.",
    ),
    "task3",
  );
  assert.equal(
    plannerWritingTask("tef", "Écrivez une lettre pour convaincre le journal."),
    "sectionB",
  );
  assert.equal(
    plannerWritingTask("tef", "Écrivez la suite d’un fait divers."),
    "sectionA",
  );
  assert.equal(
    plannerWritingTask("general", "Envoyez un courriel au maire."),
    "email",
  );
});
test("explicit task selections remain intact", () => {
  assert.equal(
    preparePlannerLesson({
      skill: "writing",
      exam: "tcf",
      task: "task2",
      instructions: "Une lettre.",
    }).task,
    "task2",
  );
});

test("planner oral activities choose tasks from their communicative goal", () => {
  const opinion = preparePlannerLesson(
    {
      skill: "speaking",
      exam: "tef",
      instructions: "Dissuadez votre ami d’acheter un smartphone.",
    },
    { title: "Un téléphone durable", deliverable: "Dialogue argumenté" },
  );
  assert.equal(opinion.origin, "planner");
  assert.equal(opinion.activityTitle, "Un téléphone durable");
  assert.equal(opinion.task, "sectionB");
  assert.equal(
    preparePlannerLesson({
      skill: "speaking",
      exam: "tcf",
      instructions: "Présentez votre parcours personnel.",
    }).task,
    "task1",
  );
  assert.equal(
    preparePlannerLesson({
      skill: "speaking",
      exam: "tcf",
      instructions: "Obtenez des renseignements sur un cours.",
    }).task,
    "task2",
  );
});
