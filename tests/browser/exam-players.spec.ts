// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The rebuilt exam players (13.7, 13.8): reading and listening on the shared quiz in exam mode, writing
// on the activity's writing page, speaking as a conversation. The review gate's runs are here: a
// keyboard-only attempt and a timer that runs out, plus listening's pacing, a failed marking that can
// be retried with what was already marked shown, and the shared design check on every state.
import { db } from "../../src/lib/db";
import type { Unit } from "../../src/lib/competency-exam";
import { test, expect, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import {
  competencyConfig,
  createCompetencySet,
  createReadingSet,
  expressionUnits,
  readingConfig,
  readingUnits,
} from "../fixtures/exam-session";

const NOW = () => Date.now();
const shortReading = readingConfig();
const SCOPE = ["[data-exam-player]"];

/** A silent mono WAV of `seconds`, for the listening exam's audio (no voice, no paid audio). */
function silentWav(seconds: number) {
  const rate = 8000;
  const samples = rate * seconds;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  return buffer;
}

/** Moves the focus with Tab only, up to the element, as a keyboard user would. */
async function tabTo(page: Page, selector: string) {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) return;
  }
  throw new Error(`Tab never reached ${selector}`);
}

/** The same, up to a button whose words contain `text`. */
async function tabToText(page: Page, text: string) {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    const reached = await page.evaluate((t) => {
      const el = document.activeElement;
      return el?.tagName === "BUTTON" && `${el.textContent ?? ""} ${el.getAttribute("aria-label") ?? ""}`.includes(t);
    }, text);
    if (reached) return;
  }
  throw new Error(`Tab never reached « ${text} »`);
}

/** Two short audio tasks with written answers: 2 s to read the choices, 2 s of audio, time to answer. */
function shortListening(): Unit[] {
  const unit = (id: string): Unit =>
    ({
      id,
      title: `Audio ${id}`,
      instructions: "Écoutez",
      documents: [],
      turns: [{ speaker: "a", text: "Bonjour" }],
      spokenPrompt: "",
      visualOptions: [],
      opening: "",
      facts: [],
      plan: { id, type: "conversation", level: "B1", count: 1, prep: 0, seconds: 0, min: null, max: null, preview: 2, response: 60, presentation: "written" },
      audio: { url: `/api/exams/assets/${id}.wav`, duration: 2, segments: [{ text: "Il est juste là, près de la porte.", start: 0, end: 2 }] },
      questions: [
        {
          id: `${id}q1`,
          prompt: `Où est le carton ? (${id})`,
          options: ["Dans la cuisine.", "Près de la porte.", "Sous la table.", "Au garage."],
          answer: 1,
          evidence: "près de la porte",
          explanation: "Le dialogue le dit.",
          distractors: ["Non.", "Oui.", "Non.", "Non."],
          difficultyLevel: "B1",
        },
      ],
    }) as unknown as Unit;
  return [unit("u1"), unit("u2")];
}

test("reading, keyboard only: start, answer with 1 to 4, go on with Enter, finish, and read the evidence", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  await page.goto(`/study/${lessonId}?mode=reading`);
  await tabTo(page, "[data-exam-begin]");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-quiz-question]")).toBeVisible();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("2");
    await page.keyboard.press("Enter");
    if (await page.getByRole("alertdialog").isVisible()) break;
    await expect(page.locator("[data-quiz-note]")).toBeAttached();
  }
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await tabTo(page, "[role=alertdialog] button[aria-label='Terminer l’épreuve']");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-exam-outcome]")).toBeVisible();
  // Every right answer is B: all answers are right.
  await expect(page.getByText("Votre résultat")).toBeVisible();
  // Each answer in the bilan's list opens again in the player (13.9's bilan, 13.7's review).
  await tabToText(page, "Revoir la question 1");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-exam-evidence]")).toBeVisible();
});

test("reading simulation, timer runs out: the attempt ends on its own and opens on its results", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  const attempt = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference: lessonId,
      questionsJson: JSON.stringify({ u1q1: "B" }),
      metaJson: JSON.stringify({ mode: "simulation", startedAt: NOW() - 60000, deadlineAt: NOW() + 4000, flags: [], index: 0 }),
      questionCount: 12,
    },
  });
  await page.goto(`/study/${lessonId}?attempt=${attempt.id}`);
  await expect(page.locator("[data-quiz-question]")).toBeVisible();
  await expect(page.locator("[data-exam-outcome]")).toBeVisible({ timeout: 20000 });
  const stored = await db.practiceSession.findUniqueOrThrow({ where: { id: attempt.id } });
  expect(stored.status).toBe("completed");
  expect(stored.score).toBe(1);
});

test("reading: practice correction shows the evidence in the document; the design holds in every state", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  await page.goto(`/study/${lessonId}?mode=reading`);
  await expectConformance(page, SCOPE, [{ name: "start" }]);
  await page.locator("[data-exam-begin]").click();
  await expect(page.locator("[data-quiz-question]")).toBeVisible();
  await page.locator("[data-exam-immediate]").click();
  await expect(page.locator('[data-quiz-mode="practice-immediate"][data-quiz-phase="active"]')).toBeVisible();
  await page.getByRole("radio").nth(1).click();
  await page.locator("[data-quiz-primary]").click();
  await expect(page.locator("[data-exam-evidence]")).toBeVisible();
  await expectConformance(page, SCOPE, [
    { name: "corrected question" },
    {
      name: "question list",
      open: async (p) => p.getByRole("button", { name: "Toutes les questions" }).click(),
      close: async (p) => p.keyboard.press("Escape"),
    },
    {
      name: "finish dialog",
      open: async (p) => p.locator("[data-quiz-finish-tool]").click(),
      close: async (p) => p.keyboard.press("Escape"),
    },
  ]);
  await page.locator("[data-quiz-finish-tool]").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Terminer l’épreuve" }).click();
  await expect(page.locator("[data-exam-outcome]")).toBeVisible();
  await expectConformance(page, SCOPE, [{ name: "results" }]);
});

test("listening: answers wait for the audio, the attempt only moves forward, and the review shows the transcript", async ({ page }) => {
  await page.route("**/api/exams/assets/*.wav", (route) => route.fulfill({ status: 200, contentType: "audio/wav", body: silentWav(2) }));
  const set = await createCompetencySet(db, competencyConfig({ exam: "tcf", skill: "listening" }), shortListening());
  await page.goto(`/exams/${set.id}`);
  await page.locator("[data-exam-begin]:not([disabled])").click();
  const stage = page.locator("[data-exam-stage]");
  await expect(stage).toHaveAttribute("data-phase", "ready");
  // Nothing can be answered before the audio.
  await page.keyboard.press("2");
  await expect(page.getByRole("radio").nth(1)).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("[data-quiz-primary]")).toHaveCount(0);
  await expectConformance(page, SCOPE, [{ name: "listening ready" }]);
  await page.locator("[data-exam-listen]").click();
  await expect(stage).toHaveAttribute("data-phase", "preview");
  await expect(stage).toHaveAttribute("data-phase", "audio", { timeout: 10000 });
  await expect(stage).toHaveAttribute("data-phase", "response", { timeout: 10000 });
  await page.keyboard.press("2");
  await expect(page.getByRole("radio").nth(1)).toHaveAttribute("aria-checked", "true");
  // No way back and no jump: only « Suivant ».
  await expect(page.getByRole("button", { name: "Question précédente" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Toutes les questions" })).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-quiz-count]")).toHaveText(/Question 2 sur 2/);
  await expect(stage).toHaveAttribute("data-phase", "audio", { timeout: 10000 });
  await expect(stage).toHaveAttribute("data-phase", "response", { timeout: 10000 });
  await page.keyboard.press("2");
  await page.locator("[data-quiz-primary]").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Terminer l’épreuve" }).click();
  await expect(page.locator("[data-exam-outcome]")).toBeVisible();
  await page.getByRole("button", { name: "Revoir la question 1" }).click();
  await expect(page.locator("[data-exam-transcript]")).toContainText("près de la porte");
  await expectConformance(page, SCOPE, [{ name: "listening review" }]);
});

test("writing: the activity's writing page, saved as you type, read back with word hover", async ({ page }) => {
  const config = competencyConfig({ exam: "tcf", skill: "writing" });
  const set = await createCompetencySet(db, config, expressionUnits(config));
  await page.goto(`/exams/${set.id}`);
  await expectConformance(page, SCOPE, [{ name: "writing start" }]);
  await page.locator("[data-exam-begin]").click();
  const editor = page.getByRole("textbox", { name: "Votre réponse" });
  await editor.fill("Bonjour, je vous écris car je voudrais participer à l’atelier.");
  await expect(page.getByText("Enregistré")).toBeVisible();
  await expect(page.getByRole("button", { name: "1 lien", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: /Relire/ }).click();
  await expect(page.locator("[data-exam-reread]")).toContainText("je voudrais participer");
  await expectConformance(page, SCOPE, [{ name: "writing reread" }]);
  await page.getByRole("tab", { name: "Écrire" }).click();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Votre réponse" })).toHaveValue(/je voudrais participer/);
});

test("writing: a failed marking keeps the tasks already marked and offers « Réessayer »", async ({ page }) => {
  const config = competencyConfig({ exam: "tcf", skill: "writing" });
  const units = expressionUnits(config);
  const set = await createCompetencySet(db, config, units);
  const attempt = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      reference: set.id,
      status: "completed",
      questionsJson: "{}",
      durationSeconds: 600,
      metaJson: JSON.stringify({
        stateVersion: 1,
        mode: "practice",
        startedAt: NOW() - 600000,
        deadlineAt: null,
        index: 2,
        phase: "finished",
        phaseDeadline: null,
        consumed: [],
        interrupted: false,
        flags: [],
        drafts: { [units[0].id]: "Premier texte.\n\nDeuxième paragraphe.", [units[1].id]: "Second texte." },
        answers: {},
        turns: {},
        recordings: {},
        evaluationProgress: {
          tasks: [
            {
              id: units[0].id,
              cefr: "B1",
              criteria: [{ label: "Réalisation de la tâche", band: "B1", feedback: "La tâche est faite.", evidence: "Premier texte." }],
              summary: "Un bon début.",
            },
          ],
        },
      }),
    },
  });
  let calls = 0;
  await page.route("**/api/exams/evaluate", (route) => {
    calls += 1;
    return route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Le service est occupé.",
        code: "busy",
        retryable: true,
        kept: "Vos réponses sont conservées.",
        evaluatedTasks: [units[0].id],
      }),
    });
  });
  await page.goto(`/exams/${set.id}?attempt=${attempt.id}`);
  const first = page.locator(`[data-exam-task="${units[0].id}"]`);
  await expect(first.getByText("B1 · évaluée")).toBeVisible();
  await expect(first.getByText("La tâche est faite.")).toBeVisible();
  // Real paragraph breaks.
  await expect(first.locator("p").filter({ hasText: "Deuxième paragraphe." })).toBeVisible();
  await page.locator("[data-exam-evaluate]").click();
  await expect(page.getByRole("alert").filter({ hasText: "Le service est occupé." })).toBeVisible();
  await expect(page.locator(`[data-exam-task="${units[1].id}"]`).getByText("À réessayer")).toBeVisible();
  await expectConformance(page, SCOPE, [{ name: "marking failed" }]);
  await page.locator("[data-exam-retry]").click();
  await expect.poll(() => calls).toBe(2);
});

test("speaking: preparation on its own stage, then the exchange with the recorder; a failed turn can be retried", async ({ page, context, browserName }) => {
  test.skip(browserName === "webkit", "Playwright's WebKit for Windows has no microphone (14.2b).");
  // Firefox's fake microphone is allowed by its project's settings; it has no permission to grant.
  if (browserName === "chromium") await context.grantPermissions(["microphone"]);
  const config = competencyConfig({ exam: "tcf", skill: "speaking" });
  const units = expressionUnits(config).map((u, i) => ({ ...u, title: `Tâche ${i + 1}`, opening: "Bonjour, présentez-vous.", plan: { ...u.plan, prep: i === 0 ? 60 : u.plan.prep } }));
  const set = await createCompetencySet(db, config, units);
  await page.route("**/api/exams/turn", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "L’examinateur ne répond pas.", code: "busy", retryable: true, kept: "Vos enregistrements sont gardés." }) }),
  );
  await page.goto(`/exams/${set.id}`);
  await page.locator("[data-exam-begin]").click();
  await expect(page.locator("[data-exam-prep]")).toBeVisible();
  await expectConformance(page, SCOPE, [{ name: "speaking prep" }]);
  await page.locator("[data-exam-begin-talk]").click();
  await expect(page.locator("[data-exam-recorder]")).toBeVisible();
  await expect(page.getByText("Bonjour, présentez-vous.")).toBeVisible();
  await expectConformance(page, SCOPE, [
    { name: "speaking exchange" },
    { name: "instructions open", open: async (p) => p.getByRole("button", { name: "La consigne" }).click() },
  ]);
  // A turn needs something said first; with a stored answer, the failure is offered again.
  const attemptId = await page.evaluate((id) => localStorage.getItem(`exam-attempt:${id}`), set.id);
  const row = await db.practiceSession.findUniqueOrThrow({ where: { id: attemptId! } });
  const state = JSON.parse(row.metaJson!);
  state.turns = { [units[0].id]: [{ role: "candidate", text: "Je m’appelle Sam.", at: NOW() }] };
  await db.practiceSession.update({ where: { id: row.id }, data: { metaJson: JSON.stringify(state) } });
  await page.reload();
  await page.locator("[data-exam-turn]").click();
  await expect(page.getByRole("alert").filter({ hasText: "L’examinateur ne répond pas." })).toBeVisible();
  await expect(page.locator("[data-exam-retry]")).toBeVisible();
});
