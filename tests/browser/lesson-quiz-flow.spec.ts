// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { sampleAnalysis, sampleText } from "../../src/lib/sample";
import { settle } from "./capture-helpers";
import { expectControlRowsMatch } from "./control-rows";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { shelfCovers, shelfCoversAnyInReach, showJob, showSound } from "./shelf-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * A lesson's quiz on the quiz shell, through its real routes and database, with the sample lesson's
 * own questions. Nothing calls an AI: the one route that would (a new series) is answered with a
 * series that exists in the database, and no sound is ever fetched.
 * Shots only with FRENCHPREP_LESSON_QUIZ_SHOTS_DIR.
 */
const shots = process.env.FRENCHPREP_LESSON_QUIZ_SHOTS_DIR;
const letters = ["A", "B", "C", "D"] as const;
type Row = { id: string; questionFrench: string; optionA: string; optionB: string; optionC: string; optionD: string; correctOption: string; explanation: string };

const created: string[] = [];
test.afterAll(async () => {
  for (const id of created) {
    await db.quizAttempt.deleteMany({ where: { lessonId: id } });
    await db.practiceSession.deleteMany({ where: { kind: "lesson_quiz", reference: id } });
    await db.lesson.delete({ where: { id } }).catch(() => {});
  }
  await db.$disconnect();
});

async function seedLesson() {
  const lesson = await db.lesson.create({
    data: {
      title: "Le samedi sans voiture",
      sourceType: "text",
      rawText: sampleText,
      cefrLevel: "B1",
      analysisStatus: "ready",
      quizQuestions: {
        create: sampleAnalysis.quizQuestions.map(({ evidence: _evidence, distractorNotes, ...question }) => ({
          ...question,
          questionEnglish: question.questionEnglish || null,
          distractorNotes: JSON.stringify(distractorNotes),
        })),
      },
    },
    include: { quizQuestions: true },
  });
  created.push(lesson.id);
  return { id: lesson.id, rows: lesson.quizQuestions as Row[] };
}

/** A series that `/api/quiz/generate` would have made: stored as a practice session, with its keys. */
async function seedSeries(lessonId: string) {
  const rows = [0, 1, 2].map((index) => ({
    id: `serie-${lessonId}-${index}`,
    questionFrench: `Question de la nouvelle série numéro ${index + 1} ?`,
    optionA: "Première possibilité.",
    optionB: "Deuxième possibilité.",
    optionC: "Troisième possibilité.",
    optionD: "Quatrième possibilité.",
    correctOption: letters[index],
    targetSkill: "detail",
    cefrLevel: "B1",
    explanation: `La bonne réponse est ${letters[index]}, d’après le texte.`,
    distractorNotes: "{}",
  }));
  const session = await db.practiceSession.create({
    data: { kind: "lesson_quiz", reference: lessonId, status: "in_progress", questionsJson: JSON.stringify(rows), questionCount: rows.length },
  });
  const publicRows = rows.map(({ correctOption: _key, explanation: _why, distractorNotes: _notes, ...rest }) => rest);
  return { sessionId: session.id, rows, publicRows };
}

/** The page sets its French spaces as it likes; the question is the same words. */
const squash = (text: string) => text.replace(/\s+/gu, " ").trim();
/**
 * Anything of the quiz, or the page, that reaches past the window's edge. The page's colour wash
 * (PageWash, 12.4) parks its blobs past the edge on purpose and clips them: it is checked to stay
 * clipped, fixed and out of reach, then left out, as activites-sweep does.
 */
const overflowing = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) found.push(`page ${document.documentElement.scrollWidth} > ${innerWidth}`);
    for (const wash of document.querySelectorAll<HTMLElement>(".page-wash")) {
      const style = getComputedStyle(wash);
      if (style.position !== "fixed" || style.overflow !== "hidden" || style.pointerEvents !== "none")
        found.push(`page-wash not clipped: ${style.position} ${style.overflow} ${style.pointerEvents}`);
    }
    for (const element of document.querySelectorAll("main *")) {
      if (element.closest(".page-wash")) continue;
      const box = element.getBoundingClientRect();
      if (box.width && box.right > innerWidth + 1) found.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 50)} right ${Math.round(box.right)}`);
    }
    return found.slice(0, 12);
  });
const quiz = (page: Page) => page.locator("[data-lesson-quiz]");
const count = (page: Page) => page.locator("[data-quiz-count]");
const rowsOf = (page: Page) => page.locator('[data-choice-rows] [role="radio"]');
const heading = (page: Page) => page.locator("[data-choice-question] h2").first();
const feedback = (page: Page) => page.locator("[data-quiz-feedback]");
const check = (page: Page) => page.locator('[data-quiz-primary="check"]');
const finish = (page: Page) => page.locator('[data-quiz-primary="finish"]');
const next = (page: Page) => page.getByRole("button", { name: "Question suivante" });
const saved = (page: Page) => expect(page.locator("[data-quiz-save-status]")).toContainText("Enregistré");

async function open(page: Page, id: string, theme: "light" | "dark" = "light") {
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.route(/\/api\/(vocabulary\/audio|scheduled-activities\/audio)/, (route) => route.fulfill({ status: 503, json: { error: "Pas de son dans ces tests." } }));
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
  }, theme);
  await page.goto(`/study/${id}`);
  await expect(count(page).or(page.locator("[data-quiz-results]"))).toBeVisible();
  await page.addStyleTag({ content: ".smart-tutor { display: none !important; }" });
}

/** Chooses the letter on the question on screen, found by its text, and checks it. */
async function answerCurrent(page: Page, rows: Row[], pick: "right" | "wrong" | number) {
  const text = squash(await heading(page).innerText());
  const row = rows.find((item) => squash(item.questionFrench) === text);
  if (!row) throw new Error(`Unknown question: ${text}`);
  const key = letters.indexOf(row.correctOption as (typeof letters)[number]);
  const index = pick === "right" ? key : pick === "wrong" ? (key + 1) % 4 : pick;
  await rowsOf(page).nth(index).click();
  await check(page).click();
  await expect(feedback(page)).toBeVisible();
  return row;
}

/** Answers every question in turn, the right way or the wrong way. */
async function answerAll(page: Page, rows: Row[], plan: ("right" | "wrong")[]) {
  for (const [at, pick] of plan.entries()) {
    await answerCurrent(page, rows, pick);
    if (at < plan.length - 1) await next(page).click();
  }
  await expect(finish(page)).toBeVisible();
}

test.describe("answering", () => {
  test("each answer is checked as it is given, and the attempt is written once, at the end", async ({ page }) => {
    const { id, rows } = await seedLesson();
    const posts: { questionId?: string; interrupted?: boolean }[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/quiz") posts.push(request.postDataJSON());
    });
    await open(page, id);
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await expect(quiz(page).getByRole("heading", { name: "Testez votre compréhension" })).toBeVisible();

    // Keys 1 to 4 choose, Enter checks. Nothing is told before then.
    await expect(feedback(page)).toHaveCount(0);
    await page.keyboard.press("2");
    await expect(rowsOf(page).nth(1)).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Enter");
    await expect(feedback(page)).toBeVisible();
    expect(posts.filter((post) => post.questionId)).toHaveLength(1);
    expect(posts.filter((post) => !post.questionId)).toHaveLength(0);
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(0);
    await expect(page.locator('[data-choice-rows] [data-state="right"]')).toHaveCount(1);

    // The same question can be answered again, as "Modifier ma réponse" did.
    await page.getByRole("button", { name: "Réessayer" }).click();
    await expect(feedback(page)).toHaveCount(0);
    await expect(rowsOf(page).nth(1)).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-quiz-note]")).toContainText("Choisissez d’abord une réponse");

    // Finishing waits until every question is done.
    await answerAll(page, rows, ["right", "right", "right", "right", "wrong"]);
    await finish(page).click();
    await expect(page.locator("[data-results-score]")).toContainText("4 sur 5");
    const attempts = await db.quizAttempt.findMany({ where: { lessonId: id } });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ score: 4, total: 5 });
    const stored = JSON.parse(attempts[0].answersJson) as Record<string, string>;
    expect(Object.keys(stored).sort()).toEqual(rows.map((row) => row.id).sort());
    expect(Object.values(stored).every((letter) => letters.includes(letter as never))).toBe(true);
    expect(posts.filter((post) => !post.questionId && !post.interrupted)).toHaveLength(1);

    // The history gains the attempt without a reload.
    await expect(page.locator("[data-quiz-history]")).toContainText("1 essai");
  });

  test("the results show the review, the wrong one first, and the answer next to the right one", async ({ page }) => {
    const { id, rows } = await seedLesson();
    await open(page, id);
    await answerAll(page, rows, ["right", "wrong", "right", "right", "right"]);
    await finish(page).click();
    await expect(page.locator("[data-results-score]")).toContainText("4 sur 5");
    await expect(page.locator("[data-results-list] > li")).toHaveCount(1);
    await expect(page.locator('[data-results-filter="all"]')).toContainText("5");
    await page.locator('[data-results-filter="all"]').click();
    await expect(page.locator("[data-results-list] > li")).toHaveCount(5);
    const wrong = page.locator('[data-verdict="incorrect"]');
    await expect(wrong).toHaveCount(1);
    await expect(wrong.locator("[data-review-why]")).not.toBeEmpty();
    await expect(page.locator("[data-results-analysis] a")).toHaveAttribute("href", /\/analyser\?source=quiz&id=/);
    // Reading a question from the results, then back.
    await wrong.getByRole("button", { name: /Revoir la question/ }).click();
    await expect(page.locator('[data-quiz-phase="reviewing"]')).toBeVisible();
    await expect(feedback(page)).toBeVisible();
    await page.locator("[data-quiz-back-to-results]").click();
    await expect(page.locator("[data-results-score]")).toBeVisible();
  });

  test("opening the page again shows the same results, and starting again leaves nothing behind", async ({ page }) => {
    const { id, rows } = await seedLesson();
    await open(page, id);
    await answerAll(page, rows, ["right", "right", "wrong", "wrong", "right"]);
    await finish(page).click();
    await expect(page.locator("[data-results-score]")).toContainText("3 sur 5");
    await page.reload();
    await expect(page.locator("[data-results-score]")).toContainText("3 sur 5");
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(1);

    await page.getByRole("button", { name: "Recommencer le test" }).click();
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await expect(feedback(page)).toHaveCount(0);
    await expect(rowsOf(page).first()).toHaveAttribute("aria-checked", "false");
    await page.reload();
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await expect(page.locator("[data-quiz-results]")).toHaveCount(0);
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(1);
  });

  test("a failed check or a failed correction keeps every answer and can be tried again", async ({ page }) => {
    const { id, rows } = await seedLesson();
    let failChecks = 1;
    let failFinish = 1;
    await page.route("**/api/quiz", async (route) => {
      const request = route.request();
      if (request.method() !== "POST") return route.continue();
      const body = request.postDataJSON() as { questionId?: string; interrupted?: boolean };
      if (body.questionId && failChecks > 0) {
        failChecks--;
        return route.fulfill({ status: 500, json: { error: "Panne passagère." } });
      }
      if (!body.questionId && !body.interrupted && failFinish > 0) {
        failFinish--;
        return route.fulfill({ status: 500, json: { error: "Panne passagère." } });
      }
      return route.continue();
    });
    await open(page, id);
    await rowsOf(page).nth(0).click();
    await check(page).click();
    await expect(page.locator('[data-quiz-alert="grade"]')).toBeVisible();
    await expect(rowsOf(page).nth(0)).toHaveAttribute("aria-checked", "true");
    await page.locator('[data-quiz-alert="grade"]').getByRole("button", { name: "Réessayer" }).click();
    await expect(feedback(page)).toBeVisible();
    await next(page).click();
    await answerAll(page, rows, ["right", "right", "right", "right"]);
    await finish(page).click();
    await expect(page.locator('[data-quiz-alert="finish"]')).toBeVisible();
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(0);
    await page.locator('[data-quiz-alert="finish"]').getByRole("button", { name: "Réessayer" }).click();
    await expect(page.locator("[data-results-score]")).toBeVisible();
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(1);
  });

  test("a double press on the end writes one attempt", async ({ page }) => {
    const { id, rows } = await seedLesson();
    await open(page, id);
    await answerAll(page, rows, ["right", "right", "right", "right", "right"]);
    await finish(page).dblclick();
    await expect(page.locator("[data-results-score]")).toContainText("5 sur 5");
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(1);
  });
});

/** Puts a draft in this browser's storage once, before the page's own code runs. */
async function placeDraft(page: Page, id: string, value: string) {
  await page.addInitScript(
    ([key, text]) => {
      if (!sessionStorage.getItem("draft-placed")) {
        sessionStorage.setItem("draft-placed", "1");
        localStorage.setItem(key, text);
      }
    },
    [`frenchprep:quiz:${id}`, value],
  );
}

test.describe("what the browser kept, and what the server holds", () => {
  test("a half-done test kept by the old screen opens where it was, already checked", async ({ page }) => {
    const { id, rows } = await seedLesson();
    const old = {
      answers: { [rows[0].id]: "B", [rows[1].id]: "A" },
      flags: [rows[2].id],
      index: 2,
      sessionId: null,
      elapsedSeconds: 125,
      stopped: false,
    };
    await placeDraft(page, id, JSON.stringify(old));
    await open(page, id);
    await expect(count(page)).toHaveText("Question 3 sur 5");
    await expect(page.getByRole("button", { name: "Retirer le repère" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-quiz-clock]")).toHaveAttribute("aria-label", /^2 min \d+ s écoulées$/u);
    await page.getByRole("button", { name: "Question précédente" }).click();
    await page.getByRole("button", { name: "Question précédente" }).click();
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await expect(rowsOf(page).nth(1)).toHaveAttribute("aria-checked", "true");
    await expect(feedback(page)).toBeVisible();
    // What it holds stays in the shape the old screen read.
    await expect
      .poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "{}"), `frenchprep:quiz:${id}`))
      .toMatchObject({ answers: old.answers, flags: old.flags });
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(0);
  });

  test("a finished test the old screen left in the browser opens a clean quiz: the attempt is in the history", async ({ page }) => {
    const { id, rows } = await seedLesson();
    const answers = Object.fromEntries(rows.map((row) => [row.id, "A"]));
    await placeDraft(
      page,
      id,
      JSON.stringify({ answers, flags: [], index: 4, sessionId: null, elapsedSeconds: 300, stopped: false, result: { score: 1, total: 5, questions: rows } }),
    );
    await open(page, id);
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await expect(rowsOf(page).first()).toHaveAttribute("aria-checked", "false");
    await expect(page.locator("[data-quiz-results]")).toHaveCount(0);
  });

  test("an unreadable draft is ignored", async ({ page }) => {
    const { id } = await seedLesson();
    await placeDraft(page, id, "{pas du json");
    await open(page, id);
    await expect(count(page)).toHaveText("Question 1 sur 5");
  });

  test("the page and its data carry no answer key before an answer is given", async ({ page, request }) => {
    const { id, rows } = await seedLesson();
    const html = await (await request.get(`/study/${id}`)).text();
    for (const row of rows) expect(html, row.id).not.toContain(row.explanation);
    expect(html).not.toContain("correctOption");
    expect(html).not.toContain("distractorNotes");
    // Nor does the browser see one until it asks.
    const seen: string[] = [];
    page.on("response", async (response) => {
      if (response.url().includes("/api/quiz") && response.request().method() === "POST") seen.push(await response.text());
    });
    await open(page, id);
    expect(seen).toEqual([]);
  });

  test("old attempts in every stored shape open, and each links to its answers", async ({ page, request }) => {
    const { id, rows } = await seedLesson();
    const series = await seedSeries(id);
    const plain = Object.fromEntries(rows.map((row, index) => [row.id, index === 0 ? "A" : row.correctOption]));
    const plainScore = rows.length - (rows[0].correctOption === "A" ? 0 : 1);
    const plainRow = await db.quizAttempt.create({ data: { lessonId: id, answersJson: JSON.stringify(plain), score: plainScore, total: rows.length } });
    const envelopeAnswers = { [series.rows[0].id]: "A", [series.rows[1].id]: "B", [series.rows[2].id]: "A" };
    const envelope = await db.quizAttempt.create({
      data: { lessonId: id, answersJson: JSON.stringify({ answers: envelopeAnswers, questions: series.rows }), score: 2, total: 3 },
    });
    const replaced = await db.quizAttempt.create({
      data: {
        lessonId: id,
        answersJson: JSON.stringify({ answers: { [series.rows[0].id]: "A" }, questions: series.rows, interrupted: true, elapsedSeconds: 95 }),
        score: 1,
        total: 3,
      },
    });
    await open(page, id);
    const history = page.locator("[data-quiz-history]");
    await expect(history).toContainText("3 essais");
    for (const attempt of [plainRow, envelope, replaced]) await history.locator(`[data-quiz-attempt="${attempt.id}"] summary`).click();
    const plainBox = history.locator(`[data-quiz-attempt="${plainRow.id}"]`);
    await expect(plainBox.locator("[data-attempt-question]")).toHaveCount(rows.length);
    const firstRow = plainBox.locator("[data-attempt-question]").first();
    await expect(firstRow.locator('[data-attempt-answer="answered"]')).toContainText(`Votre réponse : 1 ${rows[0].optionA}`);
    await expect(firstRow).not.toContainText("Votre réponse : A");
    const envelopeBox = history.locator(`[data-quiz-attempt="${envelope.id}"]`);
    await expect(envelopeBox).toContainText("2 sur 3 questions correctes");
    await expect(envelopeBox.locator("[data-attempt-question]").first()).toContainText("Question de la nouvelle série numéro 1");
    const replacedBox = history.locator(`[data-quiz-attempt="${replaced.id}"]`);
    await expect(replacedBox).toContainText("Remplacé · 1/3 réponses");
    await expect(replacedBox).toContainText("Durée avant l’interruption : 1 min 35 s écoulées");
    for (const attempt of [plainRow, envelope, replaced])
      await expect(history.locator(`[data-quiz-attempt="${attempt.id}"] a`)).toHaveAttribute("href", `/analyser?source=quiz&id=${attempt.id}`);

    // The route that gives results back opens the two finished shapes and refuses the replaced one.
    const first = await request.get(`/api/quiz?attemptId=${plainRow.id}`);
    expect(first.status()).toBe(200);
    expect((await first.json()).results.review).toHaveLength(rows.length);
    const second = await request.get(`/api/quiz?attemptId=${envelope.id}`);
    expect((await second.json()).results.review).toHaveLength(3);
    expect((await request.get(`/api/quiz?attemptId=${replaced.id}`)).status()).toBe(404);
    expect((await request.get("/api/quiz?attemptId=nope")).status()).toBe(404);
    // And the page of answers opens for each.
    for (const attempt of [plainRow, envelope]) {
      const response = await page.goto(`/analyser?source=quiz&id=${attempt.id}`);
      expect(response?.status()).toBe(200);
      await expect(page.getByText("Quiz de la leçon").first()).toBeVisible();
    }
  });
});

test.describe("the history in words, and one attempt per finish", () => {
  test("each answer is shown as its number and words, and what can't be matched says so", async ({ page }) => {
    const { id, rows } = await seedLesson();
    const answers = { [rows[0].id]: "C", [rows[1].id]: "Z", gone: "B" };
    const attempt = await db.quizAttempt.create({ data: { lessonId: id, answersJson: JSON.stringify(answers), score: 0, total: rows.length } });
    await open(page, id);
    const box = page.locator(`[data-quiz-attempt="${attempt.id}"]`);
    await box.locator("summary").click();
    const list = box.locator("[data-attempt-question]");
    await expect(list).toHaveCount(rows.length + 1);
    await expect(list.nth(0).locator("[data-attempt-answer]")).toHaveAttribute("data-attempt-answer", "answered");
    await expect(list.nth(0)).toContainText(`3 ${rows[0].optionC}`);
    await expect(list.nth(1).locator("[data-attempt-answer]")).toHaveAttribute("data-attempt-answer", "unmatched");
    await expect(list.nth(1)).toContainText("illisible");
    await expect(list.nth(2).locator("[data-attempt-answer]")).toHaveAttribute("data-attempt-answer", "blank");
    await expect(list.nth(2)).toContainText("Non répondu");
    await expect(list.last().locator("[data-attempt-answer]")).toHaveAttribute("data-attempt-answer", "unmatched");
    await expect(list.last()).toContainText("la question a changé");
    await expect(list.last()).toContainText("Cette question n’est plus dans le quiz.");
    // No row shows a bare letter to match against the numbers 1 to 4.
    await expect(box.locator("[data-attempt-answer]").filter({ hasText: /Votre réponse : [A-D]\b/ })).toHaveCount(0);
  });

  test("two identical finish posts over the real route save one attempt and answer the same", async ({ request }) => {
    const { id, rows } = await seedLesson();
    const key = `req-${Date.now()}.browser`;
    const body = { lessonId: id, answers: Object.fromEntries(rows.map((row) => [row.id, row.correctOption])), requestId: key };
    const [first, second] = await Promise.all([request.post("/api/quiz", { data: body }), request.post("/api/quiz", { data: body })]);
    expect(first.status()).toBe(200);
    expect(second.status()).toBe(200);
    const [a, b] = [await first.json(), await second.json()];
    expect(a.attempt.id).toBe(b.attempt.id);
    expect(a.score).toBe(rows.length);
    expect(b.score).toBe(rows.length);
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(1);
  });

  test("a lost reply on the finish, then Réessayer, leaves one attempt in the history", async ({ page }) => {
    const { id, rows } = await seedLesson();
    let lose = true;
    await page.route("**/api/quiz", async (route) => {
      const request = route.request();
      const body = request.method() === "POST" ? (request.postDataJSON() as { questionId?: string; interrupted?: boolean }) : {};
      if (request.method() !== "POST" || body.questionId || body.interrupted || !lose) return route.continue();
      lose = false;
      // The server gets it and saves it; only the reply is lost.
      await route.fetch();
      return route.abort("connectionreset");
    });
    await open(page, id);
    await answerAll(page, rows, ["right", "right", "right", "right", "right"]);
    await finish(page).click();
    await expect(page.locator('[data-quiz-alert="finish"]')).toBeVisible();
    await expect.poll(() => db.quizAttempt.count({ where: { lessonId: id } })).toBe(1);
    await page.locator('[data-quiz-alert="finish"]').getByRole("button", { name: "Réessayer" }).click();
    await expect(page.locator("[data-results-score]")).toContainText("5 sur 5");
    expect(await db.quizAttempt.count({ where: { lessonId: id } })).toBe(1);
    await expect(page.locator("[data-quiz-history]")).toContainText("1 essai");
  });
});

test.describe("pause, clock and a new series", () => {
  test("stopping hides the questions and keeps the time; resuming and starting again work", async ({ page }) => {
    const { id, rows } = await seedLesson();
    await open(page, id);
    await answerCurrent(page, rows, "right");
    await next(page).click();
    await expect(count(page)).toHaveText("Question 2 sur 5");
    await page.getByRole("button", { name: "Arrêter le test" }).click();
    await expect(page.locator("[data-quiz-paused]")).toBeVisible();
    await expect(page.locator("[data-quiz-paused]")).toContainText("Votre progression est enregistrée.");
    await expect(page.locator("[data-quiz-mode]")).toBeHidden();
    // Keys do nothing while it is stopped: the open question stays unanswered.
    await page.keyboard.press("3");
    await page.reload();
    await expect(page.locator("[data-quiz-paused]")).toBeVisible();
    await expect(page.locator("[data-quiz-clock]")).toHaveCount(0);
    await page.keyboard.press("3");
    await page.getByRole("button", { name: "Reprendre le test" }).click();
    await expect(page.locator("[data-quiz-paused]")).toHaveCount(0);
    await expect(count(page)).toHaveText("Question 2 sur 5");
    await expect(rowsOf(page).nth(2)).toHaveAttribute("aria-checked", "false");
    await page.getByRole("button", { name: "Question précédente" }).click();
    await expect(feedback(page)).toBeVisible();
    // The clock counts while it runs.
    const clock = page.locator("[data-quiz-clock]");
    const before = await clock.getAttribute("aria-label");
    await expect.poll(() => clock.getAttribute("aria-label")).not.toBe(before);

    // Starting again asks first, and only then clears.
    await page.getByRole("button", { name: "Arrêter le test" }).click();
    await page.locator("[data-quiz-paused]").getByRole("button", { name: "Recommencer" }).click();
    await page.getByRole("button", { name: "Continuer le test" }).click();
    await expect(page.locator("[data-quiz-paused]")).toBeVisible();
    await page.locator("[data-quiz-paused]").getByRole("button", { name: "Recommencer" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Recommencer" }).click();
    await expect(page.locator("[data-quiz-paused]")).toHaveCount(0);
    await expect(count(page)).toHaveText("Question 1 sur 5");
    await expect(feedback(page)).toHaveCount(0);
  });

  test("a new series replaces the questions, keeps the old try in the history, and reopens on reload", async ({ page }) => {
    const { id, rows } = await seedLesson();
    const series = await seedSeries(id);
    let generated = 0;
    await page.route("**/api/quiz/generate", (route) => {
      generated++;
      return route.fulfill({ json: { sessionId: series.sessionId, questions: series.publicRows } });
    });
    const replaceBodies: { interrupted?: boolean; requestId?: string }[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/quiz" && request.postDataJSON().interrupted) replaceBodies.push(request.postDataJSON());
    });
    await open(page, id);
    await answerCurrent(page, rows, "right");
    await next(page).click();
    await answerCurrent(page, rows, "wrong");
    await page.getByRole("button", { name: "Générer de nouvelles questions" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("Créer une nouvelle série ?");
    await page.getByRole("alertdialog").getByRole("button", { name: "Créer une nouvelle série" }).click();
    await expect(count(page)).toHaveText("Question 1 sur 3");
    expect(generated).toBe(1);
    expect(replaceBodies).toHaveLength(1);
    expect(replaceBodies[0].requestId).toMatch(/^[\w.-]{8,80}$/u);
    await expect(page.locator("[data-quiz-history]")).toContainText("1 essai");
    await expect(page.locator("[data-quiz-history]")).toContainText("Remplacé · 2/5 réponses · 1 correcte");
    const [interrupted] = await db.quizAttempt.findMany({ where: { lessonId: id } });
    expect(JSON.parse(interrupted.answersJson)).toMatchObject({ interrupted: true });
    expect(Object.keys(JSON.parse(interrupted.answersJson).answers)).toHaveLength(2);

    // The series is checked on the server from its session, and survives a reload.
    await expect(heading(page)).toContainText("nouvelle série numéro 1");
    await rowsOf(page).nth(0).click();
    await check(page).click();
    await expect(page.locator('[data-choice-rows] [data-state="right"]')).toHaveCount(1);
    await page.reload();
    await expect(count(page)).toHaveText("Question 1 sur 3");
    await expect(heading(page)).toContainText("nouvelle série numéro 1");
    await expect(feedback(page)).toBeVisible();

    // Finish it: the attempt keeps its questions, and the results reopen.
    await next(page).click();
    await rowsOf(page).nth(1).click();
    await check(page).click();
    await next(page).click();
    await rowsOf(page).nth(0).click();
    await check(page).click();
    await finish(page).click();
    await expect(page.locator("[data-results-score]")).toContainText("2 sur 3");
    const attempts = await db.quizAttempt.findMany({ where: { lessonId: id }, orderBy: { createdAt: "asc" } });
    expect(attempts).toHaveLength(2);
    expect(JSON.parse(attempts[1].answersJson).questions).toHaveLength(3);
    await page.reload();
    await expect(page.locator("[data-results-score]")).toContainText("2 sur 3");
  });
});

test.describe("layout", () => {
  for (const [label, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const)
    test(`the shelf covers none of the quiz's buttons or its foot at ${label}`, async ({ page }) => {
      const { id, rows } = await seedLesson();
      await page.setViewportSize({ width, height });
      await open(page, id);
      await showJob(page);
      await showSound(page);
      const clear = async () => {
        await page.waitForTimeout(300);
        await page.evaluate(() => window.scrollTo(0, 0));
        const rest = await shelfCovers(page, ".main button, .main a[href]");
        if (width > 780) expect(rest.touching).toEqual([]);
        const { touching, seen } = await shelfCoversAnyInReach(page, ".main button, .main a[href]");
        expect(seen).toBeGreaterThan(0);
        expect(touching).toEqual([]);
      };
      await clear();
      await answerAll(page, rows, ["right", "wrong", "right", "wrong", "right"]);
      await clear();
      await finish(page).click();
      await expect(page.locator("[data-results-score]")).toBeVisible();
      await clear();
    });

  for (const [label, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const)
    test(`no sideways scroll and one control height at ${label}`, async ({ page }) => {
      const { id, rows } = await seedLesson();
      await page.setViewportSize({ width, height });
      await open(page, id);
      await expect(count(page)).toHaveText("Question 1 sur 5");
      expect(await overflowing(page)).toEqual([]);
      await expectControlRowsMatch(page, 0);
      await answerAll(page, rows, ["right", "wrong", "right", "wrong", "right"]);
      await finish(page).click();
      await expect(page.locator("[data-results-score]")).toBeVisible();
      expect(await overflowing(page)).toEqual([]);
      await expectControlRowsMatch(page, 0);
    });
});

/* Quiz results catch-up (10 Nov): the quiz, its results and its history on the design language, light
 * and dark, at every width the standard names, with contrast measured on the real page. */
test.describe("design language", () => {
  const SCOPE = ["[data-lesson-quiz]", "[data-quiz-history]"];
  const lowContrast = async (page: Page) => (await measureTextContrast(page, SCOPE)).filter((r) => r.ratio < r.needs);
  for (const theme of ["light", "dark"] as const)
    for (const width of [1440, 1024, 768, 664, 390])
      test(`${theme} ${width}: conformance, contrast, no sideways scroll`, async ({ page }) => {
        test.setTimeout(120_000);
        const { id, rows } = await seedLesson();
        await db.quizAttempt.create({
          data: { lessonId: id, answersJson: JSON.stringify(Object.fromEntries(rows.map((row) => [row.id, row.correctOption]))), score: rows.length, total: rows.length },
        });
        await page.setViewportSize({ width, height: 900 });
        await open(page, id, theme);
        await expect(count(page)).toHaveText("Question 1 sur 5");
        await expect(quiz(page).locator("[class*=eyebrow]")).toHaveCount(0);
        await expectConformance(page, SCOPE, [{ name: "a question" }]);
        await answerAll(page, rows, ["right", "wrong", "right", "wrong", "right"]);
        await finish(page).click();
        await expect(page.locator("[data-results-score]")).toContainText("3 sur 5");
        await expect(page.locator('[data-results-score] [data-part="ring-meter"]')).toBeVisible();
        // The results stand on the page: the quiz's own box steps aside, so no card holds a card.
        const quizBox = await quiz(page).evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(quizBox).toBe("rgba(0, 0, 0, 0)");
        await page.waitForTimeout(1500);
        expect(await lowContrast(page)).toEqual([]);
        expect(await overflowing(page)).toEqual([]);
        await expectConformance(page, SCOPE, [
          { name: "results" },
          { name: "every answer", open: async (p) => p.locator('[data-results-filter="all"]').click() },
          { name: "a try opened", open: async (p) => p.locator("[data-quiz-attempt] summary").first().click() },
        ]);
        expect(await lowContrast(page)).toEqual([]);
        // Each try carries its score as a ring.
        await expect(page.locator('[data-quiz-history] [data-part="ring-meter"]')).toHaveCount(2);
      });
});

test.describe("screenshots", () => {
  test.skip(!shots, "only with FRENCHPREP_LESSON_QUIZ_SHOTS_DIR");
  for (const theme of ["light", "dark"] as const)
    for (const [label, width, height] of [["desktop-1440", 1440, 900], ["phone-390", 390, 844]] as const)
      test(`${theme} ${label}`, async ({ page }) => {
        test.setTimeout(240_000);
        fs.mkdirSync(shots!, { recursive: true });
        const { id, rows } = await seedLesson();
        const series = await seedSeries(id);
        await db.quizAttempt.create({
          data: { lessonId: id, answersJson: JSON.stringify(Object.fromEntries(rows.map((row) => [row.id, row.correctOption]))), score: rows.length, total: rows.length },
        });
        await db.quizAttempt.create({
          data: {
            lessonId: id,
            answersJson: JSON.stringify({ answers: { [series.rows[0].id]: "A" }, questions: series.rows, interrupted: true, elapsedSeconds: 95 }),
            score: 1,
            total: 3,
          },
        });
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        const shoot = async (name: string, focus = "[data-lesson-quiz]") => {
          await settle(page, theme);
          await page.locator(focus).first().evaluate((element) => element.scrollIntoView({ block: "start" }));
          await page.evaluate(() => window.scrollBy(0, -80));
          await page.mouse.move(0, 0);
          await page.waitForTimeout(150);
          await page.screenshot({ path: path.join(shots!, `${name}-${label}-${theme}.png`) });
        };
        await open(page, id, theme);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await shoot("question");
        await answerCurrent(page, rows, "wrong");
        await shoot("checked-wrong");
        await next(page).click();
        await page.getByRole("button", { name: "Marquer pour y revenir" }).click();
        await answerCurrent(page, rows, "right");
        await shoot("checked-right");
        await page.getByRole("button", { name: "Arrêter le test" }).click();
        await shoot("paused");
        await page.getByRole("button", { name: "Reprendre le test" }).click();
        await next(page).click();
        await answerAll(page, rows, ["right", "wrong", "right"]);
        await finish(page).click();
        await expect(page.locator("[data-results-score]")).toBeVisible();
        await shoot("results", "[data-quiz-results]");
        await page.locator('[data-results-filter="all"]').click();
        await shoot("results-all", "[data-results-list]");
        await shoot("history", "[data-quiz-history]");
        const history = page.locator("[data-quiz-history]");
        for (const row of await history.locator("summary").all()) await row.click();
        await shoot("history-open", "[data-quiz-history]");
      });
});
