// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { readQuizMeta } from "../../src/lib/quiz-attempts";
import { generatedGrammarSchema } from "../../src/lib/generated-content";
import real from "../fixtures/real-practice-questions.json";
import { settle } from "./capture-helpers";
import { expectControlRowsMatch } from "./control-rows";
import { test, expect, whenHydrated, type Page, type Locator } from "./fixtures";

/**
 * The practice runner on the quiz shell, in its two real homes: the grammar lesson's dialog (through
 * /api/practice) and the Studio (through its own routes), on a real test database with real stored
 * questions (tests/fixtures/real-practice-questions.json: questions only). No AI, and no sound is
 * ever fetched. Shots only with FRENCHPREP_PRACTICE_SHOTS_DIR.
 */
const shots = process.env.FRENCHPREP_PRACTICE_SHOTS_DIR;

type Stored = {
  id: string;
  question: string;
  options?: string[];
  correctIndex?: number;
  tokens?: string[];
  expectedAnswer?: string;
  audioText?: string;
  pairs?: { left: string; right: string }[];
  gaps?: { id: string; options: string[]; correctIndex: number }[];
};
const pool = real as unknown as Record<"choice" | "tiles" | "matching" | "conversation" | "repeat" | "text", Stored[]>;
const set = [pool.choice[0], pool.tiles[0], pool.matching[0], pool.conversation[0], pool.repeat[0], pool.text[0], pool.choice[1]].map(
  (question, index) => ({ ...question, id: `real-${index}` }),
);
const [choice, tiles, matching, conversation, repeat, typed, lastChoice] = set;

const lessonBody = {
  titleFrench: "Comprendre les temps du récit",
  titleEnglish: "Narrative tenses",
  level: "B1",
  tags: ["temps"],
  summaryFrench: "Comprendre une action passée.",
  summaryEnglish: "Understand a past event.",
  ruleFrench: "Pour comprendre un récit, comparez les actions terminées et les habitudes passées.",
  ruleEnglish: "Compare completed actions and past habits.",
  examples: [
    { french: "Je suis parti hier.", english: "I left yesterday." },
    { french: "Je marchais chaque jour.", english: "I walked every day." },
    { french: "Nous avons compris le texte.", english: "We understood the text." },
  ],
  pitfalls: [{ french: "Comparez le contexte avant de choisir le temps.", english: "Compare the context first." }],
  questions: Array.from({ length: 4 }, (_, i) => ({
    id: `q${i}`,
    question: "Quel temps convient à une action terminée ?",
    options: ["passé composé", "présent", "futur", "impératif"],
    correctIndex: 0,
    explanation: "Le passé composé présente une action terminée.",
  })),
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("grammar-lesson-view", "full"));
});

async function seedLesson(questions: object[] = set) {
  const lesson = await db.grammarLesson.create({
    data: {
      concept: `Flow ${Math.random()}`,
      titleFrench: lessonBody.titleFrench,
      level: "B1",
      summaryFrench: lessonBody.summaryFrench,
      lessonJson: JSON.stringify(generatedGrammarSchema.parse(lessonBody)),
    },
  });
  const exerciseSet = await db.grammarExerciseSet.create({
    data: {
      lessonId: lesson.id,
      titleFrench: "Série réelle",
      instructionsFrench: "Répondez à chaque question en cliquant.",
      format: "mixed",
      questionsJson: JSON.stringify(questions),
    },
  });
  return { lessonId: lesson.id, setId: exerciseSet.id };
}

const storageKey = (ids: { lessonId: string; setId: string }) => `frenchprep.quiz.v1:grammar:${ids.lessonId}:${ids.setId}`;

async function openDialog(page: Page, ids: { lessonId: string }) {
  await page.goto(`/grammar/${ids.lessonId}`);
  const open = page.locator(".grammar-v3-start-set").first();
  await whenHydrated(open);
  await open.click();
  return page.locator("dialog[open]");
}

async function startInDialog(page: Page, ids: { lessonId: string }) {
  const dialog = await openDialog(page, ids);
  await dialog.getByRole("button", { name: "Commencer la série", exact: true }).click();
  await expect(dialog.locator("[data-quiz-question]")).toBeVisible();
  return dialog;
}

const check = (scope: Locator) => scope.locator('[data-quiz-primary="check"]');
const rows = (scope: Locator) => scope.locator("[data-choice-rows] [role=radio]");
const verdict = (scope: Locator) => scope.locator("[data-quiz-feedback]");

async function answerChoice(scope: Locator, index: number) {
  await rows(scope).nth(index).click();
  await expect(verdict(scope)).toBeVisible();
}
const next = (scope: Locator) => scope.locator('[data-quiz-primary="next"]').click();

/** Places each tile, reading the words of the answer in order. */
async function answerBuild(scope: Locator, sentence: string) {
  for (const word of sentence.split(/\s+/u))
    await scope.locator("[data-build-pool]").getByRole("button", { name: word, exact: true }).first().click();
}
async function answerMatch(scope: Locator, pairs: { left: string; right: string }[]) {
  for (const [index, pair] of pairs.entries()) {
    await scope.locator(`[data-clue="${index + 1}"] button`).first().click();
    await scope.locator("[data-word]").filter({ hasText: pair.right }).locator("button").first().click();
  }
}

const shot = async (page: Page, name: string, width: number, theme: "light" | "dark") => {
  if (!shots) return;
  await settle(page, theme);
  await page.screenshot({ path: path.join(shots, `${name}-${width}-${theme}.png`) });
};

test.describe("grammar dialog, through /api/practice", () => {
  for (const width of [1440, 390])
    test(`keeps its width and place at ${width} px, with nothing typed and nothing sideways`, async ({ page }) => {
      const ids = await seedLesson();
      await page.setViewportSize({ width, height: 900 });
      const dialog = await startInDialog(page, ids);
      // It grows a little as it opens.
      await expect.poll(async () => (await dialog.boundingBox())!.width).toBe(width === 390 ? 390 : 920);
      const box = (await dialog.boundingBox())!;
      // The numbers it had before this mount: 920 px, centred, and the whole screen on a phone.
      expect(box.width).toBe(width === 390 ? 390 : 920);
      expect(Math.abs(box.x - (width - box.width) / 2)).toBeLessThanOrEqual(1);
      // Centred, unless the shelf would sit on it: the dialog is then held clear of every shelf piece.
      const clearOfShelf = await page.evaluate((dialogBox) => {
        return [...document.querySelectorAll("[data-floating-layer] [data-floating-piece]")].every((piece) => {
          const r = piece.getBoundingClientRect();
          return r.right <= dialogBox.x || r.left >= dialogBox.x + dialogBox.width || r.bottom <= dialogBox.y || r.top >= dialogBox.y + dialogBox.height;
        });
      }, box);
      expect(Math.abs(box.y - (900 - box.height) / 2) <= 1 || clearOfShelf).toBe(true);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(900);
      if (width === 390) expect(box.height).toBe(900);
      await expect(dialog.locator("h3#grammar-quiz-dialog-title")).toHaveText("Série réelle");
      await expect(dialog.getByRole("button", { name: "Fermer la série", exact: true })).toBeVisible();
      for (let index = 0; index < set.length; index++) {
        await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question ${index + 1} sur ${set.length}`);
        await expect(dialog.locator("[data-quiz-question] textarea, [data-quiz-question] input")).toHaveCount(0);
        expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.keyboard.press("ArrowRight");
      }
    });

  test("a whole quiz, saved through the real route, ends on the shared results", async ({ page }) => {
    const ids = await seedLesson();
    const answers: { questionId: string; answer?: number; responseText?: string }[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/practice") && request.method() === "POST" && request.postDataJSON().action === "answer")
        answers.push(request.postDataJSON());
    });
    const dialog = await startInDialog(page, ids);
    const session = await db.practiceSession.findFirstOrThrow({ where: { grammarExerciseSetId: ids.setId } });

    // Choice: a pick is graded at once. The first try is wrong, and a second one is offered.
    const wrongIndex = (choice.correctIndex! + 1) % choice.options!.length;
    await rows(dialog).nth(wrongIndex).click();
    await expect(verdict(dialog)).toContainText("Faux");
    await expect(check(dialog)).toHaveCount(0);
    await expect(rows(dialog).nth(choice.correctIndex!)).toHaveAttribute("data-state", "right");
    await expect(rows(dialog).nth(wrongIndex)).toHaveAttribute("data-state", "wrong");
    await dialog.getByRole("button", { name: "Réessayer", exact: true }).click();
    await expect(verdict(dialog)).toHaveCount(0);
    await rows(dialog).nth(choice.correctIndex!).click();
    await expect(verdict(dialog)).toContainText("Juste");
    await next(dialog);

    // Build: the sentence to hear isn't written out before the answer.
    await expect(dialog.locator("[data-quiz-question]")).not.toContainText(tiles.expectedAnswer!);
    await answerBuild(dialog, tiles.expectedAnswer!);
    await check(dialog).click();
    await expect(verdict(dialog)).toContainText("Juste");
    await next(dialog);

    // Match, gap text, repeat: each through its own clicks.
    await answerMatch(dialog, matching.pairs!);
    await check(dialog).click();
    await expect(verdict(dialog)).toContainText("Juste");
    await next(dialog);
    for (const [index, gap] of conversation.gaps!.entries()) {
      await dialog.getByRole("button", { name: new RegExp(`^Lacune ${index + 1}`) }).click();
      await dialog.locator("[data-gap-panel]").getByRole("radio").filter({ hasText: gap.options[gap.correctIndex] }).first().click();
    }
    await check(dialog).click();
    await expect(verdict(dialog)).toContainText("Juste");
    await next(dialog);
    await dialog.locator('[data-format="repeat"]').getByRole("button", { pressed: false }).last().click();
    await check(dialog).click();
    await expect(verdict(dialog)).toContainText("Juste");
    await next(dialog);

    // An old typed question can only be read, and it doesn't hold the quiz up.
    await expect(dialog.locator('[data-format="legacyTyped"]')).toContainText("Question à réponse écrite");
    await expect(check(dialog)).toHaveCount(0);
    await next(dialog);

    await answerChoice(dialog, lastChoice.correctIndex!);
    await dialog.locator('[data-quiz-primary="finish"]').click();

    const results = dialog.locator("[data-quiz-results]");
    await expect(results.getByRole("heading", { name: "Résultats" })).toBeVisible();
    await expect(results.locator("[data-results-score]")).toContainText("6 sur 6");
    await expect(results.locator("[data-practice-first-try]")).toContainText("5 au premier essai");
    await expect(results.locator("[data-results-headline]")).toContainText("1 question sans choix enregistré");
    // The session is complete on the server, so its page of answers opens, with the typed one left out.
    await expect(results.locator("[data-results-analysis]")).toBeVisible();

    // What the server holds is what was shown: the typed question stays out of what counts.
    const stored = await db.practiceSession.findUniqueOrThrow({ where: { id: session.id }, include: { answers: true } });
    expect(stored.status).toBe("completed");
    expect(stored.questionCount).toBe(6);
    expect(stored.score).toBe(6);
    expect(stored.answers.map((row) => row.questionId).sort()).toEqual(set.filter((q) => q !== typed).map((q) => q.id).sort());
    const log = JSON.parse(stored.metaJson!).quizAttempts as { questionId: string }[];
    expect(log.filter((event) => event.questionId === choice.id)).toHaveLength(2);
    expect(answers.find((body) => body.questionId === choice.id)).toMatchObject({ answer: wrongIndex });
    expect(answers.find((body) => body.questionId === matching.id)?.responseText).toContain('"left"');
    expect(answers.find((body) => body.questionId === repeat.id)?.responseText).toBe("repeated");

    // The results' list, its review, and back.
    await results.locator('[data-results-filter="all"]').click();
    await expect(results.locator("[data-quiz-result-question]")).toHaveCount(set.length);
    await expect(results.locator(`[data-quiz-result-question="${typed.id}"]`)).toHaveAttribute("data-verdict", "not_recorded");
    await results.getByRole("button", { name: "Revoir la question 1", exact: true }).click();
    await expect(dialog.locator('[data-quiz-phase="reviewing"]')).toBeVisible();
    await expect(rows(dialog).nth(choice.correctIndex!)).toHaveAttribute("data-state", "right");
    await dialog.locator("[data-quiz-back-to-results]").click();
    await expect(results.locator(`[data-quiz-result-question="${choice.id}"]`)).toBeFocused();

    // To the page of answers and back: the dialog and its results are still there.
    await page.goto(`/analyser?source=practice&id=${encodeURIComponent(session.id)}`);
    await expect(page.locator("main")).toContainText(typed.question.slice(0, 20));
    await page.goBack();
    await expect(page.locator("dialog[open] [data-results-score]")).toContainText("6 sur 6");

    // A closed quiz reopens on its results, and replaying starts a new session.
    await page.reload();
    const reopened = page.locator("dialog[open]");
    await expect(reopened.locator("[data-results-score]")).toContainText("6 sur 6");
    await reopened.locator("[data-practice-replay]").click();
    await expect(reopened.locator("[data-quiz-count]")).toHaveText(`Question 1 sur ${set.length}`);
    await expect.poll(() => db.practiceSession.count({ where: { grammarExerciseSetId: ids.setId } })).toBe(2);
  });

  test("closing, reopening and reloading keep answers, retries and the place", async ({ page }) => {
    const ids = await seedLesson();
    const dialog = await startInDialog(page, ids);
    await answerChoice(dialog, 0);
    await next(dialog);
    const firstWord = tiles.expectedAnswer!.split(/\s+/u)[0];
    await answerBuild(dialog, firstWord);
    await dialog.getByRole("button", { name: "Fermer la série", exact: true }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await page.locator(".grammar-v3-start-set").first().click();
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 2 sur ${set.length}`);
    await expect(dialog.locator("[data-build-sentence]")).toContainText(firstWord);
    await page.reload();
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 2 sur ${set.length}`);
    await expect(dialog.locator("[data-build-sentence]")).toContainText(firstWord);
    // An unfinished answer stays with its question, wherever the learner was when they left.
    await dialog.getByRole("button", { name: "Question suivante", exact: true }).click();
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 3 sur ${set.length}`);
    await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).index, storageKey(ids))).toBe(2);
    await page.reload();
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 3 sur ${set.length}`);
    await dialog.getByRole("button", { name: "Question précédente", exact: true }).click();
    await expect(dialog.locator("[data-build-sentence]")).toContainText(firstWord);
    await dialog.getByRole("button", { name: "Question précédente", exact: true }).click();
    await expect(verdict(dialog)).toBeVisible();
    // A second try left open comes back open, with its first answer still in the record.
    await dialog.getByRole("button", { name: "Réessayer", exact: true }).click();
    await expect(verdict(dialog)).toHaveCount(0);
    await page.reload();
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 1 sur ${set.length}`);
    await expect(rows(dialog).first()).toBeVisible();
    await expect(verdict(dialog)).toHaveCount(0);
    const session = await db.practiceSession.findFirstOrThrow({ where: { grammarExerciseSetId: ids.setId }, include: { answers: true } });
    expect(session.answers).toHaveLength(1);
  });

  test("a record left by the old screen opens, with its typed answer and the server's verdicts", async ({ page }) => {
    const ids = await seedLesson();
    const started = await (
      await page.request.post("/api/practice", { data: { action: "start", kind: "grammar", reference: ids.lessonId, exerciseSetId: ids.setId } })
    ).json();
    const wrong = await (
      await page.request.post("/api/practice", { data: { action: "answer", sessionId: started.id, questionId: typed.id, responseText: "malgré" } })
    ).json();
    expect(wrong.correct).toBe(false);
    // Answered since on another device: this browser's record doesn't know, and the server wins.
    await page.request.post("/api/practice", { data: { action: "answer", sessionId: started.id, questionId: choice.id, answer: choice.correctIndex } });
    await page.addInitScript(
      ({ key, record }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(record));
      },
      {
        key: storageKey(ids),
        record: {
          savedAt: Date.now(),
          session: { id: started.id, questions: started.questions },
          index: 5,
          responseText: "malgré",
          choice: null,
          feedback: wrong,
          recorded: { [typed.id]: { choice: -1, responseText: "malgré", feedback: wrong } },
          attempts: { [typed.id]: [{ choice: -1, responseText: "malgré", feedback: wrong }] },
          finished: false,
        },
      },
    );
    const dialog = await openDialog(page, ids);
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 6 sur ${set.length}`);
    await expect(dialog.locator('[data-review="legacyTyped"]')).toContainText("malgré");
    await expect(dialog.locator('[data-review="legacyTyped"]')).toContainText(wrong.expectedAnswer);
    await expect(dialog.getByRole("button", { name: "Réessayer", exact: true })).toHaveCount(0);
    await expect(dialog.locator("[data-quiz-question] textarea, [data-quiz-question] input")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Toutes les questions", exact: true }).click();
    await dialog.locator("[data-quiz-grid]").getByRole("button", { name: /^Question 1,/ }).click();
    await expect(verdict(dialog)).toContainText("Juste");
  });

  test("an old finished record opens on its results, and a broken one starts afresh", async ({ page }) => {
    const ids = await seedLesson();
    const started = await (
      await page.request.post("/api/practice", { data: { action: "start", kind: "grammar", reference: ids.lessonId, exerciseSetId: ids.setId } })
    ).json();
    const right = await (
      await page.request.post("/api/practice", { data: { action: "answer", sessionId: started.id, questionId: choice.id, answer: choice.correctIndex } })
    ).json();
    await page.addInitScript(
      ({ key, value }) => {
        if (!localStorage.getItem("__seeded")) {
          localStorage.setItem("__seeded", "1");
          localStorage.setItem(key, JSON.stringify(value));
        }
      },
      {
        key: storageKey(ids),
        value: {
          session: { id: started.id, questions: started.questions },
          index: 0,
          responseText: "",
          choice: choice.correctIndex,
          feedback: right,
          recorded: { [choice.id]: { choice: choice.correctIndex, responseText: "", feedback: right } },
          finished: true,
        },
      },
    );
    const dialog = await openDialog(page, ids);
    await expect(dialog.locator("[data-results-score]")).toContainText("1 sur 1");
    await expect(dialog.locator("[data-results-headline]")).toContainText("6 questions sans choix enregistré");

    await page.evaluate((key) => localStorage.setItem(key, "{not json"), storageKey(ids));
    await page.reload();
    await expect(page.locator("dialog[open]").getByRole("button", { name: "Commencer la série", exact: true })).toBeVisible();
  });

  test("a double press checks once, a refused check keeps the answer, and the keys work", async ({ page }) => {
    const ids = await seedLesson();
    let posts = 0;
    let fail = true;
    await page.route("**/api/practice", async (route) => {
      const body = route.request().postDataJSON();
      if (body?.action === "answer") {
        posts++;
        if (fail) return route.fulfill({ status: 500, json: { error: "Indisponible" } });
      }
      return route.continue();
    });
    const dialog = await startInDialog(page, ids);
    // Focus inside the dialog, where a click leaves it: the keys still work.
    await dialog.locator("[data-quiz-question]").click({ position: { x: 1, y: 1 } });
    await page.keyboard.press("ArrowRight");
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 2 sur ${set.length}`);
    await expect(dialog.locator("[data-quiz-question]")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 1 sur ${set.length}`);
    await page.keyboard.press("2");
    await expect(rows(dialog).nth(1)).toHaveAttribute("aria-checked", "true");
    await expect(dialog.locator('[data-quiz-alert="grade"]')).toBeVisible();
    await expect(rows(dialog).nth(1)).toHaveAttribute("aria-checked", "true");
    fail = false;
    posts = 0;
    await dialog.locator('[data-quiz-alert="grade"]').getByRole("button", { name: "Réessayer", exact: true }).dblclick();
    await expect(verdict(dialog)).toBeVisible();
    expect(posts).toBe(1);
    // A double press on a row, on the next question with rows, sends one answer too.
    await dialog.getByRole("button", { name: "Toutes les questions", exact: true }).click();
    await dialog.locator("[data-quiz-grid]").getByRole("button", { name: `Question ${set.length}, à faire` }).click();
    posts = 0;
    await rows(dialog).first().dblclick();
    await expect(verdict(dialog)).toBeVisible();
    expect(posts).toBe(1);
  });

  test("a double click, and the same answer arriving twice at the server, store one try", async ({ page }) => {
    const ids = await seedLesson();
    const sent: { questionId: string; answer?: number; attempt?: number }[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/practice") && request.method() === "POST" && request.postDataJSON().action === "answer")
        sent.push(request.postDataJSON());
    });
    // The server gets every answer twice, as after a lost reply: the second copy is the same request.
    let atServer = 0;
    await page.route("**/api/practice", async (route) => {
      if (route.request().method() !== "POST" || route.request().postDataJSON()?.action !== "answer") return route.continue();
      const first = await route.fetch();
      await route.fetch();
      atServer += 2;
      return route.fulfill({ response: first });
    });
    const dialog = await startInDialog(page, ids);
    const session = await db.practiceSession.findFirstOrThrow({ where: { grammarExerciseSetId: ids.setId } });
    const tries = async () => {
      const row = await db.practiceSession.findUniqueOrThrow({ where: { id: session.id } });
      return readQuizMeta(row.metaJson).quizAttempts.filter((event) => event.questionId === choice.id);
    };
    const wrongIndex = (choice.correctIndex! + 1) % choice.options!.length;
    await rows(dialog).nth(wrongIndex).dblclick();
    await expect(verdict(dialog)).toContainText("Faux");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ questionId: choice.id, answer: wrongIndex, attempt: 0 });
    expect(atServer).toBe(2);
    expect(await tries()).toHaveLength(1);
    await dialog.getByRole("button", { name: "Réessayer", exact: true }).click();
    await rows(dialog).nth(choice.correctIndex!).dblclick();
    await expect(verdict(dialog)).toContainText("Juste");
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ answer: choice.correctIndex, attempt: 1 });
    const events = await tries();
    expect(events).toHaveLength(2);
    expect(events.map((event) => event.correct)).toEqual([false, true]);
    expect(await db.practiceAnswer.count({ where: { sessionId: session.id } })).toBe(1);
  });

  test("the question list works above the dialog; reduced motion and dark stay usable", async ({ page }) => {
    const ids = await seedLesson();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const dialog = await startInDialog(page, ids);
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
    await dialog.getByRole("button", { name: "Toutes les questions", exact: true }).click();
    const grid = dialog.locator("[data-quiz-grid]");
    await expect(grid).toBeVisible();
    await grid.getByRole("button", { name: /^Question 3,/ }).click();
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question 3 sur ${set.length}`);
    const moved = await dialog.locator("[data-quiz-question]").evaluate((el) => getComputedStyle(el).animationDuration);
    expect(parseFloat(moved)).toBeLessThan(0.2);
    await expectControlRowsMatch(page);
  });
});

test.describe("Studio, through its own routes", () => {
  test.beforeEach(async () => {
    await db.grammarLabSession.deleteMany({ where: { mode: "studio-quiz-attempt" } });
  });

  test("uses the shell, saves its place on the server and leaves /api/practice alone", async ({ page }) => {
    const production: string[] = [];
    const answers: unknown[] = [];
    let cursor: { attemptCount?: number; index?: number } | null = null;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/practice") production.push(request.url());
      if (!request.url().endsWith("/api/grammar-lab/studio/exercises") || request.method() !== "POST") return;
      const body = request.postDataJSON();
      if (body.action === "answer") answers.push(body);
      if (body.action === "progress") cursor = body.cursor;
    });
    await page.goto("/grammar-lab/studio?lesson=past&mode=practice");
    const quiz = page.locator(".practice-runner");
    await expect(quiz.locator("[data-quiz-question]")).toBeVisible();
    await rows(quiz).first().click();
    await expect(verdict(quiz)).toBeVisible();
    expect(answers).toHaveLength(1);
    // The right answer is this same sentence: it isn't written out a second time.
    await expect(verdict(quiz).locator("[data-practice-corrected]")).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => (cursor as { attemptCount?: number } | null)?.attemptCount).toBe(1);

    // No accents bar, no field: the quiz's typed questions can only be read now.
    await next(quiz);
    await expect(quiz.locator('[data-format="legacyTyped"]')).toBeVisible();
    await expect(quiz.locator("textarea, input")).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Caractères accentués" })).toHaveCount(0);
    await expect.poll(() => (cursor as { index?: number } | null)?.index).toBe(1);

    await page.reload();
    await expect(quiz.locator("[data-quiz-count]")).toHaveText("Question 2 sur 6");
    await quiz.getByRole("button", { name: "Question précédente", exact: true }).click();
    await expect(verdict(quiz)).toBeVisible();
    expect(production).toEqual([]);
  });

  test("ends past its typed questions, completes on the server, and reopens on the results", async ({ page }) => {
    await page.goto("/grammar-lab/studio?lesson=pronouns&mode=practice");
    const quiz = page.locator(".practice-runner");
    const question = quiz.locator("[data-quiz-question]");
    await expect(question).toBeVisible();
    const total = Number((await quiz.locator("[data-quiz-count]").innerText()).match(/sur (\d+)/)![1]);
    for (let index = 0; index < total; index++) {
      await expect(quiz.locator("[data-quiz-count]")).toHaveText(`Question ${index + 1} sur ${total}`);
      const format = await question.locator("[data-format]").first().getAttribute("data-format", { timeout: 500 }).catch(() => "choice");
      if (format === "choice" || format === null) await answerChoice(quiz, 0);
      else if (format === "build") {
        const words = question.locator('[data-build-pool] [data-state="idle"]');
        while (await words.count()) await words.first().click();
        await check(quiz).click();
      } else if (format === "match") {
        const clues = question.locator("[data-clue]");
        for (let at = 0; at < (await clues.count()); at++) {
          await clues.nth(at).locator("button").first().click();
          await question.locator("[data-word]").nth(at).locator("button").first().click();
        }
        await check(quiz).click();
      }
      if (index < total - 1) await quiz.getByRole("button", { name: "Question suivante", exact: true }).click();
    }
    await quiz.locator('[data-quiz-primary="finish"]').click();
    // Ending waits for the place to be saved on the server first, so the results can't show before it is:
    // one write that stalls for seconds (this drive does) holds them, and 5 s was too tight.
    await expect(quiz.locator("[data-results-score]")).toBeVisible({ timeout: 20_000 });
    // A Studio attempt has no page of answers to link to.
    await expect(quiz.locator("[data-results-analysis]")).toHaveCount(0);
    const row = await db.grammarLabSession.findFirstOrThrow({ where: { mode: "studio-quiz-attempt" }, orderBy: { updatedAt: "desc" } });
    expect(row.status).toBe("completed");
    await expect
      .poll(async () => JSON.parse((await db.grammarLabSession.findUniqueOrThrow({ where: { id: row.id } })).answersJson).cursor?.finished)
      .toBe(true);
  });
});

test.describe("screenshots", () => {
  test.skip(!shots, "Only when asked for, with FRENCHPREP_PRACTICE_SHOTS_DIR.");
  for (const theme of ["light", "dark"] as const)
    for (const width of [1440, 390])
      test(`${theme} at ${width}`, async ({ page }) => {
        test.setTimeout(240_000);
        fs.mkdirSync(shots!, { recursive: true });
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        const dark = async () => page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
        const ids = await seedLesson();
        const dialog = await startInDialog(page, ids);
        await dark();
        await shot(page, "dialog-question", width, theme);
        await rows(dialog).nth((choice.correctIndex! + 1) % 4).click();
        await expect(verdict(dialog)).toBeVisible();
        await shot(page, "dialog-feedback", width, theme);
        await next(dialog);
        await shot(page, "dialog-build", width, theme);
        await dialog.getByRole("button", { name: "Question suivante", exact: true }).click();
        await shot(page, "dialog-match", width, theme);
        await dialog.getByRole("button", { name: "Question suivante", exact: true }).click();
        await shot(page, "dialog-gaps", width, theme);
        await dialog.getByRole("button", { name: "Question suivante", exact: true }).click();
        await shot(page, "dialog-repeat", width, theme);
        await dialog.getByRole("button", { name: "Question suivante", exact: true }).click();
        await shot(page, "dialog-typed-read-only", width, theme);
        await dialog.getByRole("button", { name: "Question suivante", exact: true }).click();
        await answerChoice(dialog, lastChoice.correctIndex!);
        await verdict(dialog).scrollIntoViewIfNeeded();
        await shot(page, "dialog-correction", width, theme);
        await dialog.getByRole("button", { name: "Toutes les questions", exact: true }).click();
        await shot(page, "dialog-question-list", width, theme);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeVisible();

        // The results: the rest answered through the real route, then the record marked finished.
        const session = await db.practiceSession.findFirstOrThrow({ where: { grammarExerciseSetId: ids.setId } });
        const rest: [Stored, object][] = [
          [tiles, { responseText: tiles.tokens!.join(" ") }],
          [matching, { responseText: JSON.stringify(matching.pairs) }],
          [conversation, { responseText: JSON.stringify(conversation.gaps!.map((gap) => ({ id: gap.id, answer: gap.options[gap.correctIndex] }))) }],
          [repeat, { responseText: "repeated" }],
        ];
        for (const [question, body] of rest)
          await page.request.post("/api/practice", { data: { action: "answer", sessionId: session.id, questionId: question.id, ...body } });
        await page.evaluate((key) => {
          const record = JSON.parse(localStorage.getItem(key)!);
          record.finished = true;
          localStorage.setItem(key, JSON.stringify(record));
        }, storageKey(ids));
        await page.reload();
        const reopened = page.locator("dialog[open]");
        await expect(reopened.locator("[data-results-score]")).toBeVisible();
        await dark();
        await shot(page, "dialog-results", width, theme);
        await reopened.locator("[data-results-list]").scrollIntoViewIfNeeded();
        await shot(page, "dialog-results-list", width, theme);

        await db.grammarLabSession.deleteMany({ where: { mode: "studio-quiz-attempt" } });
        await page.goto("/grammar-lab/studio?lesson=past&mode=practice");
        const quiz = page.locator(".practice-runner");
        await expect(quiz.locator("[data-quiz-question]")).toBeVisible();
        await dark();
        await quiz.scrollIntoViewIfNeeded();
        await shot(page, "studio-question", width, theme);
        await rows(quiz).first().click();
        await expect(verdict(quiz)).toBeVisible();
        await verdict(quiz).scrollIntoViewIfNeeded();
        await shot(page, "studio-feedback", width, theme);
      });
});
