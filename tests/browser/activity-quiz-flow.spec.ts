// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { assessInteractiveAnswer } from "../../src/lib/interactive-practice";
import { assessListeningTask } from "../../src/lib/listening-tasks";
import { settle } from "./capture-helpers";
import { expectControlRowsMatch } from "./control-rows";
import real from "../fixtures/real-activity-exercises.json";
import { test, expect, type Page } from "./fixtures";

/**
 * The activities screen on the quiz shell, through its real routes and database, with real stored
 * exercises (questions only, in tests/fixtures/real-activity-exercises.json). Correction goes through
 * the route's manual reply, so nothing calls an AI. No sound is ever fetched.
 * Shots only with FRENCHPREP_ACTIVITY_SHOTS_DIR.
 */
const shots = process.env.FRENCHPREP_ACTIVITY_SHOTS_DIR;

type Question = {
  id: string;
  question: string;
  responseType?: string;
  options: string[];
  correctIndex: number;
  expectedAnswer?: string;
  explanation?: string;
  pairs?: { left: string; right: string }[];
  tokens?: string[];
  gaps?: { id: string; options: string[]; correctIndex?: number }[];
  task?: Parameters<typeof assessListeningTask>[0];
  audioText?: string;
};
type Exercise = { format: string; questions: Question[]; [key: string]: unknown };
type Stored = { activity: Record<string, unknown>; exercise: Exercise };
const fixtures = real as unknown as Record<keyof typeof real, Stored>;

let dayCount = 0;
async function seed(
  fixture: Stored,
  options: {
    exercise?: Exercise;
    responses?: Record<string, string>;
    feedback?: unknown;
    status?: string;
  } = {},
) {
  const activityId = `flow-${++dayCount}`;
  const activity = { ...fixture.activity, id: activityId, checked: false };
  const exercise = options.exercise ?? fixture.exercise;
  const schedule = await db.studySchedule.create({
    data: {
      title: "Parcours réel",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-11-01",
      endDate: "2026-12-01",
      profileJson: "{}",
      summaryJson: "{}",
      days: {
        create: {
          dateKey: "2026-11-07",
          weekNumber: 1,
          dayLabel: "Séance",
          totalMinutes: 20,
          activitiesJson: JSON.stringify([activity]),
        },
      },
    },
  });
  const status = options.status ?? "in_progress";
  const row = await db.scheduledActivityAttempt.create({
    data: {
      requestId: randomUUID(),
      scheduleId: schedule.id,
      activityId,
      activityJson: JSON.stringify(activity),
      format: exercise.format,
      generatedJson: JSON.stringify(exercise),
      responseJson: JSON.stringify(options.responses ?? {}),
      feedbackJson: options.feedback ? JSON.stringify(options.feedback) : "",
      status,
      provider: "gemini",
      completedAt: status === "completed" ? new Date() : null,
    },
  });
  const session = await db.practiceSession.create({
    data: {
      kind: "scheduled_activity",
      reference: row.id,
      status,
      questionsJson: JSON.stringify(exercise.questions),
      questionCount: exercise.questions.length,
    },
  });
  await db.scheduledActivityAttempt.update({ where: { id: row.id }, data: { practiceSessionId: session.id } });
  return { id: row.id, url: `/flashcards?tab=activities&schedule=${schedule.id}&activity=${activityId}` };
}

/** What a correction would say, by the app's own rules, for what is saved now. */
async function correction(id: string) {
  const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } });
  const exercise = JSON.parse(row.generatedJson) as Exercise;
  const responses = JSON.parse(row.responseJson) as Record<string, string>;
  return {
    summary: "Un bilan complet de cette pratique.",
    nextStep: "Relisez les passages où vous avez hésité.",
    answers: exercise.questions.map((question) => {
      const given = responses[question.id];
      const type = question.responseType ?? "choice";
      let verdict = "incorrect";
      let text = question.expectedAnswer ?? "—";
      if (question.task) {
        const assessed = assessListeningTask(question.task, given);
        verdict = assessed.verdict;
        text = assessed.correction;
      } else if (type === "choice") {
        text = question.options[question.correctIndex];
        verdict = given === text ? "correct" : "incorrect";
      } else if (given && ["tiles", "matching", "conversation", "repeat"].includes(type)) {
        verdict = assessInteractiveAnswer(question as never, undefined, given).verdict;
      }
      return { questionId: question.id, verdict, correction: text, explanation: "Le document le dit clairement.", alternatives: [] };
    }),
  };
}

/** Everything but the AI is real: the route gets a manual reply made from what was saved. */
async function realRoutes(page: Page, attemptId: string, evaluations: string[] = []) {
  await page.addInitScript(() => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green" }));
  });
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.route(/\/api\/(vocabulary\/audio|scheduled-activities\/audio)/, (route) => route.fulfill({ status: 503, json: { error: "Pas de son dans ces tests." } }));
  await page.route("**/api/scheduled-activities", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = route.request().postDataJSON();
    if (body.action !== "evaluate") return route.continue();
    evaluations.push(body.attemptId);
    return route.continue({
      postData: JSON.stringify({ ...body, provider: "gemini", response: JSON.stringify(await correction(attemptId)) }),
    });
  });
}
const count = (page: Page) => page.locator("[data-quiz-count]");
const shell = (page: Page) => page.locator("[data-quiz-mode]");
/** Opens a question's correction from the path above the result. */
const openCorrection = (page: Page, number: number) => page.locator("[data-quiz-results] [data-quiz-path]").getByRole("button", { name: new RegExp(`^Question ${number} :`) }).click();
const nextQuestion = (page: Page) => page.getByRole("button", { name: "Question suivante", exact: true }).click();
const primary = (page: Page, action: string) => page.locator(`[data-quiz-primary="${action}"]`);
const stored = async (id: string) =>
  JSON.parse((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).responseJson) as Record<string, string>;
/** The last save has come back. Called right after a change, whose save has already started. */
const saved = async (page: Page) => {
  await expect(shell(page)).not.toHaveAttribute("data-quiz-save", "saving");
  await expect(shell(page)).toHaveAttribute("data-quiz-save", "saved");
};

/** Picks an option by its stored text, right or wrong, whichever the question needs. */
async function chooseRight(page: Page, question: Question) {
  await page.getByRole("radio").nth(await optionIndex(page, question.options[question.correctIndex])).click();
}
async function chooseWrong(page: Page, question: Question) {
  const wrong = question.options.find((_, index) => index !== question.correctIndex)!;
  await page.getByRole("radio").nth(await optionIndex(page, wrong)).click();
}
const normal = (text: string) => text.replace(/['’]/gu, "’").replace(/[«»"\s]+/gu, " ").trim();
async function optionIndex(page: Page, text: string) {
  await expect(page.getByRole("radio").first()).toBeVisible();
  const shown = await page.locator("[data-choice-option-text]").allInnerTexts();
  const at = shown.findIndex((value) => normal(value) === normal(text));
  if (at < 0) throw new Error(`No option reads: ${text} (${shown.join(" | ")})`);
  return at;
}

test("an activity quiz grades built sentences with unused tiles", async ({ page }) => {
  const fixture = fixtures.interactive;
  const questions = fixture.exercise.questions;
  const build = questions.at(-1)!;
  const responses = Object.fromEntries(questions.slice(0, -1).map((question) => [
    question.id,
    question.pairs ? JSON.stringify(question.pairs) : question.options[question.correctIndex],
  ]));
  const { id, url } = await seed(fixture, { responses });
  await realRoutes(page, id);
  await page.goto(url);
  for (let index = 1; index < questions.length; index++) await nextQuestion(page);
  await primary(page, "finish").click();
  await expect(page.locator("[data-quiz-note]")).toHaveText("Il reste 1 question à faire.");
  await page.getByRole("group", { name: "Mots disponibles" })
    .getByRole("button", { name: "Le", exact: true }).click();
  await primary(page, "finish").click();
  const results = page.locator("[data-quiz-results]");
  await expect(results).toBeVisible();
  await openCorrection(page, questions.length);
  await expect(results.locator(`[data-quiz-result-question="${build.id}"] [data-review-verdict]`)).toHaveAttribute("data-review-verdict", "incorrect");
  expect((await stored(id))[build.id]).toBe("Le");
});

test("a reading activity: its texts, saving, a reload, the correction and reopening", async ({ page }) => {
  const fixture = fixtures.reading;
  const { id, url } = await seed(fixture);
  const evaluations: string[] = [];
  await realRoutes(page, id, evaluations);
  await page.goto(url);
  const { questions } = fixture.exercise;
  await expect(count(page)).toHaveText(`Question 1 sur ${questions.length}`);
  await expect(page.locator("[data-reading-page]")).toBeVisible();
  await chooseWrong(page, questions[0]);
  await saved(page);
  // Answers are still the option's text on the server, as every old row is.
  await expect.poll(async () => questions[0].options.includes((await stored(id))[questions[0].id])).toBe(true);
  await nextQuestion(page);
  await chooseRight(page, questions[1]);
  await saved(page);
  await page.reload();
  await expect(count(page)).toHaveText(`Question 2 sur ${questions.length}`);
  await expect(page.getByRole("radio").nth(await optionIndex(page, questions[1].options[questions[1].correctIndex]))).toHaveAttribute("aria-checked", "true");
  for (let index = 2; index < questions.length; index++) {
    await nextQuestion(page);
    await expect(count(page)).toHaveText(`Question ${index + 1} sur ${questions.length}`);
    await chooseRight(page, questions[index]);
    await saved(page);
  }
  await expect(primary(page, "finish")).toHaveText(/Corriger mon quiz/);
  // A double press corrects once.
  await primary(page, "finish").dblclick();
  const results = page.locator("[data-quiz-results]");
  await expect(results.locator("[data-results-score]")).toContainText(`${questions.length - 1} sur ${questions.length}`);
  expect(evaluations).toHaveLength(1);
  // The same quiz carries on to its results, with focus on them; it doesn't start again.
  await expect(results).toBeFocused();
  await expect(results.locator("[data-results-next]")).toContainText("Relisez les passages");
  // The text stays, for the corrections to point into.
  await expect(page.locator("[data-reading-page]")).toBeVisible();
  await expect((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).status).toBe("completed");
  // The analysis is an icon of the result's capsule now.
  await expect(results.getByRole("button", { name: "Analyser mes réponses" })).toBeVisible();
  // Coming back later opens on the same results.
  await page.reload();
  await expect(results.locator("[data-results-score]")).toContainText(`${questions.length - 1} sur ${questions.length}`);
  await openCorrection(page, 1);
  await expect(results.locator("[data-review-comment]")).toContainText("Le document le dit clairement.");
  // Every answer stays in its place, the right one and the learner's own named.
  await expect(results.locator("[data-review-kind] ol li")).toHaveCount(questions[0].options.length);
  await expect(results.locator('[data-review-cell="Bonne réponse"]')).toHaveCount(1);
  await expect(results.locator('[data-review-cell="Votre réponse"]')).toHaveCount(1);
  // « Analyser » and back: the same correction, in view, not the top of the page.
  const shown = results.locator("[data-quiz-result-question]"), left = await shown.getAttribute("data-quiz-result-question");
  await results.locator("[data-results-question-analyse]").click();
  await expect(page).toHaveURL(/\/analyser\?/u);
  await page.getByRole("button", { name: "Retour" }).click();
  await expect(shown).toHaveAttribute("data-quiz-result-question", left!);
  await expect(shown).toBeInViewport({ ratio: 0.3 });
  // An ordinary visit still opens on the result.
  await page.reload();
  await expect(results.locator("[data-results-score]")).toBeVisible();
  await openCorrection(page, 1);
  await page.locator("[data-quiz-back-to-results]").click();
  await expect(results.locator("[data-results-score]")).toBeVisible();
});

test("nothing about the right answer reaches the page before the correction", async ({ page }) => {
  const fixture = fixtures.listening;
  const { id, url } = await seed(fixture);
  await realRoutes(page, id);
  const replies: string[] = [];
  page.on("response", async (response) => {
    if (response.url().includes("/api/scheduled-activities") && !response.url().includes("audio") && response.request().method() === "GET")
      replies.push(await response.text().catch(() => ""));
  });
  await page.goto(url);
  await expect(count(page)).toContainText("Question 1");
  await expect.poll(() => replies.some((reply) => reply.includes('"attempt":{'))).toBe(true);
  // Only the replies that carry the attempt: the page also asks for lists.
  const views = replies.map((reply) => JSON.parse(reply).attempt).filter(Boolean);
  expect(views.length).toBeGreaterThan(0);
  for (const view of views) {
    expect(JSON.stringify(view.exercise.questions)).not.toMatch(/correctIndex|correctOrder|correctCategories|expectedAnswer|acceptedAnswers|"pairs"/u);
    expect(view.results).toBeNull();
    expect(view.feedback).toBeNull();
  }
});

test("a match sends no pairs, and its cards stay in one order however often it opens", async ({ page }) => {
  const { id, url } = await seed(fixtures.interactive);
  await realRoutes(page, id);
  await page.goto(url);
  await expect(page.locator('[data-format="match"]')).toBeVisible();
  const view = async () => {
    const reply = await page.request.get(`/api/scheduled-activities?attempt=${id}`);
    return (await reply.json()).attempt.exercise.questions[0];
  };
  const first = await view();
  expect(JSON.stringify(first)).not.toMatch(/"pairs"|correctIndex/u);
  expect(first.matchRight).toHaveLength(fixtures.interactive.exercise.questions[0].pairs!.length);
  for (let opening = 0; opening < 8; opening++) expect((await view()).matchRight).toEqual(first.matchRight);
});

test("the same attempt with new questions starts its quiz again", async ({ page }) => {
  const fixture = fixtures.listening;
  const { id, url } = await seed(fixture);
  await realRoutes(page, id);
  // What the conversion's route does, with no AI: the typed question comes back as a choice.
  await page.route("**/api/scheduled-activities/audio/versions", async (route) => {
    const row = await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } });
    const exercise = JSON.parse(row.generatedJson) as Exercise;
    const questions = exercise.questions.map((question) =>
      question.responseType === "text" && !question.task
        ? { ...question, responseType: "choice", practiceFormat: "choice", options: ["Première réponse", "Deuxième réponse", "Troisième réponse", "Quatrième réponse"], correctIndex: 0 }
        : question,
    );
    await db.scheduledActivityAttempt.update({ where: { id }, data: { generatedJson: JSON.stringify({ ...exercise, questions }) } });
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto(url);
  await expect(count(page)).toContainText("Question 1");
  for (let index = 0; index < 4; index++) await nextQuestion(page);
  await expect(page.locator('[data-format="legacyTyped"]')).toBeVisible();
  await page.getByRole("button", { name: "Passer les questions à rédiger en QCM" }).click();
  await expect(page.getByRole("button", { name: "Passer les questions à rédiger en QCM" })).toHaveCount(0);
  // Still on this question, which is now a choice.
  await expect(page.getByRole("radio", { name: /Première réponse/ })).toBeVisible();
  await expect(page.locator('[data-format="legacyTyped"]')).toHaveCount(0);
});

test("a listening activity: order, classify and choice by clicking, and an old typed question that can only be read", async ({ page }) => {
  const fixture = fixtures.listening;
  const { id, url } = await seed(fixture);
  await realRoutes(page, id);
  await page.goto(url);
  const { questions } = fixture.exercise;
  await expect(page.locator('[data-format="order"]')).toBeVisible();
  await expect(page.getByText("Touches 1 à 4")).toHaveCount(0);
  // The learner still can't type anywhere.
  await expect(shell(page).locator("input, textarea, [contenteditable=true]")).toHaveCount(0);
  await page.locator('[data-format="order"] [data-move="down"]').first().click();
  await saved(page);
  expect(JSON.parse((await stored(id))[questions[0].id]).order).toHaveLength((questions[0].task as { items: unknown[] }).items.length);
  await nextQuestion(page);
  const groups = page.locator('[data-format="classify"] [data-statement]');
  await expect(groups.first()).toBeVisible();
  for (let index = 0; index < (await groups.count()); index++) {
    await groups.nth(index).locator("button[aria-pressed]").first().click();
    for (let earlier = 0; earlier <= index; earlier++) await expect(groups.nth(earlier).locator("button[aria-pressed]").first()).toHaveAttribute("aria-pressed", "true");
  }
  await expect.poll(async () => Object.keys(JSON.parse((await stored(id))[questions[1].id] || "{}").categories ?? {}).length).toBe((questions[1].task as { items: unknown[] }).items.length);
  await nextQuestion(page);
  await chooseRight(page, questions[2]);
  await nextQuestion(page);
  await chooseRight(page, questions[3]);
  await saved(page);
  await nextQuestion(page);
  await expect(page.locator('[data-format="legacyTyped"]')).toBeVisible();
  await expect(page.getByText("Question à réponse écrite")).toBeVisible();
  await expect(page.getByText("Touches 1 à 4")).toHaveCount(0);
  // Conversion stays on offer for listening, as a real control.
  await expect(page.getByRole("button", { name: "Passer les questions à rédiger en QCM" }).locator("svg")).toBeVisible();
  await expect(shell(page).locator("input, textarea, [contenteditable=true]")).toHaveCount(0);
  // It doesn't hold the correction up.
  await primary(page, "finish").click();
  const results = page.locator("[data-quiz-results]");
  await expect(results.locator("[data-results-score]")).toBeVisible();
  await expect(results.locator('[data-results-count="not_recorded"]')).toBeVisible();
  await openCorrection(page, 5);
  const unread = results.locator(`[data-quiz-result-question="${questions[4].id}"]`);
  await expect(unread).toContainText("Choix non enregistré");
  // Still worth reading: the expected answer sits beside it.
  await expect(unread.locator('[data-review-cell="Bonne réponse"]')).not.toBeEmpty();
});

test("match, build and a gap text save the old strings and come back from them", async ({ page }) => {
  const fixture = fixtures.interactive;
  const { id, url } = await seed(fixture);
  await realRoutes(page, id);
  await page.goto(url);
  const { questions } = fixture.exercise;
  const match = questions.findIndex((question) => question.responseType === "matching");
  expect(match).toBe(0);
  const form = page.locator('[data-format="match"]');
  // The first clue is open: a word from the bank goes straight beside it.
  const bank = form.getByRole("list", { name: "Les mots à placer" }).getByRole("button", { name: /^Mot / });
  await bank.first().click();
  await saved(page);
  const pairs = JSON.parse((await stored(id))[questions[0].id]);
  expect(pairs).toHaveLength(1);
  expect(Object.keys(pairs[0]).sort()).toEqual(["left", "right"]);
  // The cards stay where they were.
  const before = await bank.allInnerTexts();
  await page.reload();
  await expect(form.getByRole("list", { name: "Les indices" }).getByRole("button", { name: /^Indice \d+ : .*, avec / })).toHaveCount(1);
  expect(await bank.allInnerTexts()).toEqual(before);

  const tiles = questions.findIndex((question) => question.responseType === "tiles");
  for (let index = 0; index < tiles; index++) await nextQuestion(page);
  const pool = page.locator("[data-build-pool]");
  await pool.locator('button:not([aria-disabled="true"])').first().click();
  await pool.locator('button:not([aria-disabled="true"])').first().click();
  await expect.poll(async () => ((await stored(id))[questions[tiles].id] ?? "").split(" ").length).toBeGreaterThanOrEqual(2);
  await page.reload();
  await expect(page.locator("[data-build-sentence]").getByRole("button")).toHaveCount(2);

  const other = fixtures.gaps;
  const gapAt = other.exercise.questions.findIndex((question) => question.responseType === "conversation");
  const gapId = other.exercise.questions[gapAt];
  const second = await seed(other);
  await page.goto(second.url);
  await expect(count(page)).toContainText("Question 1");
  for (let index = 0; index < gapAt; index++) await nextQuestion(page);
  const gaps = page.locator('[data-format="gapText"]');
  await expect(gaps).toBeVisible();
  await page.locator("[data-gap-panel]").getByRole("radio").first().click();
  await saved(page);
  const given = JSON.parse((await stored(second.id))[gapId.id]);
  expect(gapId.gaps![0].options).toContain(given[0].answer);
  await page.reload();
  await expect(gaps.getByRole("button", { name: new RegExp(`^Lacune 1 : `) })).toBeVisible();
});

test("a repeated sentence is a press of a button, and nothing judges the speech", async ({ page }) => {
  const fixture = fixtures.interactive;
  const repeat = { ...fixture.exercise.questions[1], id: "repeter", question: "Écoutez puis répétez la phrase.", responseType: "repeat", practiceFormat: "listen_repeat", options: [], audioText: "La bibliothèque reste ouverte le soir." };
  // No stored question has this format yet, so it takes one's place in a real exercise.
  const { id, url } = await seed(fixture, { exercise: { ...fixture.exercise, questions: [repeat as never, ...fixture.exercise.questions.slice(1)] } });
  await realRoutes(page, id);
  await page.goto(url);
  const form = page.locator('[data-format="repeat"]');
  await expect(form).toBeVisible();
  await form.locator("[data-repeat-done]").click();
  await saved(page);
  expect((await stored(id)).repeter).toBe("repeated");
  await page.reload();
  await expect(page.locator("[data-repeat-done]")).toHaveAttribute("aria-pressed", "true");
});

test("a save the server refuses stays in this browser, and arrives when the attempt opens again", async ({ page }) => {
  const fixture = fixtures.reading;
  const { id, url } = await seed(fixture);
  await realRoutes(page, id);
  let refuse = true;
  await page.route("**/api/scheduled-activities", async (route) => {
    if (refuse && route.request().method() === "POST" && route.request().postDataJSON().action === "save")
      return route.fulfill({ status: 503, json: { error: "Service indisponible." } });
    return route.fallback();
  });
  await page.goto(url);
  const question = fixture.exercise.questions[0];
  await chooseRight(page, question);
  await expect(page.locator('[data-quiz-alert="save"]')).toBeVisible();
  expect(await stored(id)).toEqual({});
  refuse = false;
  page.once("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await expect(page.getByText("Copie locale récupérée.")).toBeVisible();
  await expect(page.getByRole("radio").nth(await optionIndex(page, question.options[question.correctIndex]))).toHaveAttribute("aria-checked", "true");
  await expect.poll(async () => (await stored(id))[question.id]).toBe(question.options[question.correctIndex]);
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), `frenchprep:activity-draft:${id}`)).toBeNull();
});

test("another tab's save stops this one, and says what to do", async ({ page }) => {
  const fixture = fixtures.reading;
  const { id, url } = await seed(fixture);
  await realRoutes(page, id);
  await page.goto(url);
  await expect(count(page)).toContainText("Question 1");
  await db.scheduledActivityAttempt.update({ where: { id }, data: { revision: { increment: 1 } } });
  await chooseRight(page, fixture.exercise.questions[0]);
  await expect(page.locator('[data-quiz-alert="conflict"]')).toBeVisible();
  // The answer waits in this browser.
  expect(await page.evaluate((key) => localStorage.getItem(key), `frenchprep:activity-draft:${id}`)).toContain(fixture.exercise.questions[0].id);
});

test("an old attempt with a typed answer reopens, read-only, beside the right one", async ({ page }) => {
  const fixture = fixtures.readingTyped;
  const typed = fixture.exercise.questions[3];
  const responses = Object.fromEntries(
    fixture.exercise.questions.map((question) => [question.id, question.responseType === "text" ? "génie" : question.options[question.correctIndex]]),
  );
  const feedback = {
    summary: "Un bilan complet de cette pratique.",
    nextStep: "Relisez le texte A.",
    answers: fixture.exercise.questions.map((question) => ({
      questionId: question.id,
      verdict: question === typed ? "partial" : "correct",
      correction: question.responseType === "text" ? question.expectedAnswer : question.options[question.correctIndex],
      explanation: "Le document le dit clairement.",
      alternatives: [],
    })),
  };
  const { id, url } = await seed(fixture, { responses, feedback, status: "completed" });
  await realRoutes(page, id);
  await page.goto(url);
  const results = page.locator("[data-quiz-results]");
  const row = results.locator(`[data-quiz-result-question="${typed.id}"]`);
  await openCorrection(page, 4);
  await expect(row.locator("[data-review-verdict]")).toHaveText("En partie juste");
  await expect(row).toContainText("génie");
  await expect(row).toContainText(typed.expectedAnswer!);
  await expect(shell(page).locator("input, textarea, [contenteditable=true]")).toHaveCount(0);
});

test("a correction that fails keeps every answer, and its retry corrects once", async ({ page }) => {
  const fixture = fixtures.readingTyped;
  const { id, url } = await seed(fixture);
  const evaluations: string[] = [];
  await realRoutes(page, id, evaluations);
  let refuse = true;
  await page.route("**/api/scheduled-activities", async (route) => {
    if (refuse && route.request().method() === "POST" && route.request().postDataJSON().action === "evaluate")
      return route.fulfill({ status: 503, json: { error: "Service indisponible." } });
    return route.fallback();
  });
  await page.goto(url);
  const [first] = fixture.exercise.questions;
  for (const each of fixture.exercise.questions.slice(0, 3)) {
    await chooseRight(page, each);
    await saved(page);
    await nextQuestion(page);
  }
  await primary(page, "finish").click();
  await expect(page.locator('[data-quiz-alert="finish"]')).toBeVisible();
  await expect(shell(page)).toHaveAttribute("data-quiz-phase", "active");
  await page.getByRole("button", { name: "Revenir à l’activité" }).click();
  expect((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).status).toBe("in_progress");
  await expect.poll(async () => (await stored(id))[first.id]).toBe(first.options[first.correctIndex]);
  refuse = false;
  await page.locator('[data-quiz-alert="finish"]').getByRole("button", { name: "Réessayer" }).click();
  await expect(page.locator("[data-results-score]")).toContainText("3 sur 3");
  expect(evaluations).toHaveLength(1);
  expect((await db.scheduledActivityAttempt.findUniqueOrThrow({ where: { id } })).status).toBe("completed");
});

test("a correction running when the attempt opens waits for it, then shows its results", async ({ page }) => {
  const fixture = fixtures.readingTyped;
  const { id, url } = await seed(fixture);
  const responses = Object.fromEntries(fixture.exercise.questions.slice(0, 3).map((question) => [question.id, question.options[question.correctIndex]]));
  await db.scheduledActivityAttempt.update({ where: { id }, data: { status: "evaluating", leaseUntil: new Date(Date.now() + 60_000), leaseToken: "another-job", responseJson: JSON.stringify(responses) } });
  await realRoutes(page, id);
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "Votre bilan prend forme" })).toBeVisible();
  await expect(shell(page)).toHaveCount(0);
  await db.scheduledActivityAttempt.update({ where: { id }, data: { status: "completed", leaseUntil: null, leaseToken: null, completedAt: new Date(), feedbackJson: JSON.stringify(await correction(id)) } });
  await expect(page.locator("[data-results-score]")).toContainText("3 sur 3", { timeout: 10_000 });
});

test("the screen's rows hold one height, and nothing runs off a phone", async ({ page }) => {
  const { id, url } = await seed(fixtures.reading);
  await realRoutes(page, id);
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(url);
    await expect(count(page)).toContainText("Question 1");
    // The question card has no capsule of its own any more: what rows there are must match.
    await expectControlRowsMatch(page, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test.describe("screenshots", () => {
  test.skip(!shots, "only with FRENCHPREP_ACTIVITY_SHOTS_DIR");
  for (const theme of ["light", "dark"] as const)
    for (const [label, width, height] of [["desktop-1440", 1440, 900], ["phone-390", 390, 844]] as const)
      test(`${theme} ${label}`, async ({ page }) => {
        test.setTimeout(240_000);
        fs.mkdirSync(shots!, { recursive: true });
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        const shoot = async (name: string, focus?: string) => {
          await settle(page, theme);
          if (focus) await page.locator(focus).first().evaluate((element) => element.scrollIntoView({ block: "start" }));
          else await page.locator("[data-quiz-mode]").first().evaluate((element) => element.scrollIntoView({ block: "start" }));
          await page.evaluate(() => window.scrollBy(0, -80));
          await page.mouse.move(0, 0);
          await page.waitForTimeout(150);
          await page.screenshot({ path: path.join(shots!, `${name}-${label}-${theme}.png`) });
        };
        const open = async (target: { id: string; url: string }) => {
          await realRoutes(page, target.id);
          await page.addInitScript((value) => {
            localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
          }, theme);
          await page.goto(target.url);
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
          await expect(count(page).or(page.locator("[data-quiz-results]"))).toBeVisible();
          await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
        };

        // Reading: the texts, then its question.
        const reading = await seed(fixtures.reading);
        await open(reading);
        await chooseRight(page, fixtures.reading.exercise.questions[0]);
        await saved(page);
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle(page, theme);
        await page.mouse.move(0, 0);
        await page.screenshot({ path: path.join(shots!, `reading-texts-${label}-${theme}.png`) });
        await shoot("reading-question");

        // A draft restored.
        const draftQuestion = fixtures.reading.exercise.questions[1];
        const drafted = await seed(fixtures.reading);
        await page.addInitScript(([key, value]) => {
          if (!sessionStorage.getItem("draft-placed")) {
            sessionStorage.setItem("draft-placed", "1");
            localStorage.setItem(key, value);
          }
        }, [`frenchprep:activity-draft:${drafted.id}`, JSON.stringify({ [draftQuestion.id]: draftQuestion.options[draftQuestion.correctIndex] })]);
        await open(drafted);
        await expect(page.getByText("Copie locale récupérée.")).toBeVisible();
        await nextQuestion(page);
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle(page, theme);
        await page.mouse.move(0, 0);
        await page.screenshot({ path: path.join(shots!, `draft-restored-header-${label}-${theme}.png`) });
        await shoot("draft-restored");

        // Listening: its player, then each click format.
        const listening = await seed(fixtures.listening);
        await open(listening);
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle(page, theme);
        await page.mouse.move(0, 0);
        await page.screenshot({ path: path.join(shots!, `listening-${label}-${theme}.png`) });
        await page.locator('[data-format="order"] [data-move="down"]').first().click();
        await saved(page);
        await shoot("format-order");
        await nextQuestion(page);
        const groups = page.locator('[data-format="classify"] [data-statement]');
        for (let index = 0; index < (await groups.count()); index++) await groups.nth(index).locator("button[aria-pressed]").first().click();
        await saved(page);
        await shoot("format-classify");
        await nextQuestion(page);
        await nextQuestion(page);
        await nextQuestion(page);
        await shoot("format-typed-read-only");

        // Match and build.
        const interactive = await seed(fixtures.interactive);
        await open(interactive);
        const form = page.locator('[data-format="match"]');
        await form.getByRole("button", { name: /^Indice 1 :/ }).click();
        await form.getByRole("button", { name: /^Mot A :/ }).click();
        await saved(page);
        await shoot("format-match");
        const tiles = fixtures.interactive.exercise.questions.findIndex((question) => question.responseType === "tiles");
        for (let index = 0; index < tiles; index++) await nextQuestion(page);
        const pool = page.locator("[data-build-pool]");
        await pool.getByRole("button").first().click();
        await saved(page);
        await shoot("format-build");

        // A gap text.
        const gapAt = fixtures.gaps.exercise.questions.findIndex((question) => question.responseType === "conversation");
        const gaps = await seed(fixtures.gaps);
        await open(gaps);
        for (let index = 0; index < gapAt; index++) await nextQuestion(page);
        await page.locator("[data-gap-panel]").getByRole("radio").first().click();
        await saved(page);
        await shoot("format-gaps");

        // Results of a real exercise: right, wrong and an old typed one.
        const typedExercise = fixtures.readingTyped;
        const responses = Object.fromEntries(
          typedExercise.exercise.questions.map((question, index) => [
            question.id,
            question.responseType === "text" ? "génie" : question.options[index === 1 ? (question.correctIndex + 1) % question.options.length : question.correctIndex],
          ]),
        );
        const feedback = {
          summary: "Un bilan complet de cette pratique.",
          nextStep: "Relisez le texte A avant de reprendre.",
          answers: typedExercise.exercise.questions.map((question, index) => ({
            questionId: question.id,
            verdict: question.responseType === "text" ? "partial" : index === 1 ? "incorrect" : "correct",
            correction: question.responseType === "text" ? question.expectedAnswer : question.options[question.correctIndex],
            explanation: "Le texte le dit clairement dans sa deuxième partie.",
            alternatives: [],
          })),
        };
        const results = await seed(typedExercise, { responses, feedback, status: "completed" });
        await open(results);
        await expect(page.locator("[data-results-score]")).toBeVisible();
        await shoot("results");
        await shoot("results-list", "[data-results-filter]");
        await page.locator("[data-results-open]").click();
        await expect(count(page)).toBeVisible();
        await shoot("results-review-question");
      });
});
