// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

// An exam attempt stored before 13.1 and 13.4 keeps the score, level and NCLC it was scored with.
// 3/20 on the TCF writing test was A1 under the old grid and is A2 on the official one: the screen
// shows the stored A1 and says what the grid reads now, and the exams page shows the stored label.
const unit = {
  id: "u1",
  title: "Tâche 1",
  instructions: "Écrivez un message à un ami.",
  documents: [],
  turns: [],
  spokenPrompt: "",
  visualOptions: [],
  questions: [],
  opening: "",
  facts: [],
  plan: {
    id: "u1",
    type: "task1",
    level: "B1",
    count: 0,
    prep: 0,
    seconds: 0,
    min: 60,
    max: 120,
    preview: 0,
    response: 0,
    presentation: "written",
  },
};
const stored = (over: Record<string, unknown>) => ({
  status: "provisional",
  cefr: "A1",
  nclc: "<4",
  centralScore: 3,
  scoreRange: [1, 5],
  scale: "/20",
  explanation:
    "Projection indicative de la grille CECR. Évaluation IA formative, sans calibration officielle.",
  version: "practice-ability-v2",
  ...over,
});

async function seed(estimate: Record<string, unknown>) {
  const set = await db.practiceSession.create({
    data: {
      kind: "competency_exam_set",
      questionsJson: JSON.stringify([unit]),
      metaJson: JSON.stringify({
        title: "Expression écrite test",
        config: {
          exam: "tcf",
          skill: "writing",
          scope: "full",
          level: "B1",
          theme: "",
          instructions: "",
        },
      }),
    },
  });
  const attempt = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      reference: set.id,
      status: "completed",
      completedAt: new Date(),
      questionsJson: "{}",
      metaJson: JSON.stringify({
        mode: "practice",
        startedAt: Date.now() - 3600_000,
        completedDurationSeconds: 1800,
        deadlineAt: null,
        index: 0,
        phase: "finished",
        phaseDeadline: null,
        consumed: ["u1"],
        interrupted: false,
        flags: [],
        drafts: { u1: "Bonjour, je vous écris pour…" },
        answers: {},
        turns: {},
        recordings: {},
        result: {
          score: 0,
          total: 1,
          unanswered: 0,
          estimate,
          breakdown: {},
          corrections: [],
        },
      }),
    },
  });
  return { set, attempt };
}

test("an old attempt shows its stored level and says what the grid reads now", async ({
  page,
}) => {
  const { set, attempt } = await seed(stored({}));
  await page.goto(`/exams/${set.id}?attempt=${attempt.id}`);
  const cefr = page.locator("[data-results-cefr]").first();
  await expect(cefr).toContainText("A1");
  await expect(cefr).not.toContainText("A2");
  await expect(page.getByText("NCLC estimé")).toBeVisible();
  await expect(
    page.getByText(
      /Le niveau affiché est celui calculé lors de cette tentative/,
    ),
  ).toContainText("A2 (NCLC <4)");
  // The score range is the stored one.
  await page.getByText("Comprendre cette estimation").click();
  await expect(page.getByText(/est de 1–5 \/20/)).toBeVisible();
});

test("an attempt whose labels agree with today's grid shows no note", async ({
  page,
}) => {
  const { set, attempt } = await seed(
    stored({
      cefr: "A2",
      nclc: "4",
      centralScore: 4,
      scoreRange: [2, 6],
      version: "practice-ability-v3",
    }),
  );
  await page.goto(`/exams/${set.id}?attempt=${attempt.id}`);
  await expect(page.getByText("CECR estimé")).toBeVisible();
  await expect(
    page.getByText(/Le niveau affiché est celui calculé/),
  ).toHaveCount(0);
});

test("the exams page shows the stored label, not a new one", async ({
  page,
}) => {
  const { attempt } = await seed(stored({ cefr: "A1", centralScore: 3 }));
  await page.goto("/exams?view=attempts");
  // 13.9: every attempt is a row of « Tentatives », with the level it was scored with.
  const row = page.locator(`[data-exams-attempt="${attempt.id}"]`);
  await expect(row).toContainText("A1 · NCLC <4");
  await expect(row).not.toContainText("A2");
});
