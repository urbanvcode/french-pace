// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { settle } from "./capture-helpers";
import { expectControlRowsMatch } from "./control-rows";
import { shelfCovers, shelfCoversAnyInReach, showJob, showSound } from "./shelf-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * A revision session on the quiz shell, through its real routes and database. Sessions are stored as
 * the generator stores them, so no AI runs, and cards start from the real setup screen. No sound is
 * ever fetched. Shots only with FRENCHPREP_REVISION_SHOTS_DIR.
 */
const shots = process.env.FRENCHPREP_REVISION_SHOTS_DIR;

const choice = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: "vocabulary",
  responseType: "choice",
  questionType: "word_choice",
  title: "un logement",
  wordId: undefined,
  cefrLevel: "B1",
  question: `Quel mot complète la phrase « Ils cherchent ___ près du centre » ? (${id})`,
  questionEnglish: `Which word completes the sentence? (${id})`,
  options: ["un logement", "une logique", "un loisir", "une longueur"],
  optionsEnglish: ["housing", "a logic", "a hobby", "a length"],
  correctIndex: 0,
  explanation: "On cherche un logement, c’est-à-dire un endroit où habiter.",
  ...extra,
});
const tiles = (id: string) => ({
  ...choice(id),
  responseType: "tiles",
  questionType: "sentence_order",
  question: "Remettez les mots dans l’ordre.",
  options: [],
  optionsEnglish: [],
  tokens: ["ne", "vivrai", "plus", "je", "ici"],
  expectedAnswer: "je ne vivrai plus ici",
  correctIndex: 0,
});
const matching = (id: string) => ({
  ...choice(id),
  responseType: "matching",
  question: "Associez chaque mot à sa traduction.",
  options: [],
  optionsEnglish: [],
  pairs: [
    { left: "un chat", right: "a cat" },
    { left: "un chien", right: "a dog" },
    { left: "un loup", right: "a wolf" },
  ],
});
const conversation = (id: string) => ({
  ...choice(id),
  responseType: "conversation",
  question: "Complétez le dialogue.",
  options: [],
  optionsEnglish: [],
  turns: [
    { speaker: "A", french: "Tu viens {{g1}} ?", english: "Are you coming {{g1}}?" },
    { speaker: "B", french: "Oui, j’arrive.", english: "Yes, I am coming." },
  ],
  gaps: [{ id: "g1", options: ["demain", "hier", "jamais"], correctIndex: 0 }],
});
const repeat = (id: string) => ({
  ...choice(id),
  responseType: "repeat",
  question: "Écoutez puis répétez la phrase.",
  options: [],
  optionsEnglish: [],
  audioText: "Je cherche un logement.",
});
const typed = (id: string) => ({
  ...choice(id),
  responseType: "text",
  question: "Reformulez la phrase : il pleut.",
  options: [],
  optionsEnglish: [],
  expectedAnswer: "Il tombe de la pluie.",
});
const grammar = (id: string) => ({
  ...choice(id),
  kind: "grammar",
  title: "Le subjonctif",
  topicTitle: "Le subjonctif",
  topicId: "subjonctif",
  gradingPolicy: "grammar_strict",
  question: `Il faut que tu ___ à l’heure. (${id})`,
  options: ["viennes", "viens", "viendras", "venais"],
  optionsEnglish: ["come", "come", "will come", "came"],
  explanation: "« Il faut que » demande le subjonctif.",
});

type Row = { answer: number; correct?: boolean; responseText?: string; revealed?: boolean };

async function seedSession(
  kind: string,
  questions: { id: string; [key: string]: unknown }[],
  options: { status?: string; answers?: Record<string, Row>; meta?: Record<string, unknown>; score?: number } = {},
) {
  // One session runs at a time, as on the real screen.
  await db.practiceSession.updateMany({ where: { reference: "revision", status: "in_progress" }, data: { status: "abandoned" } });
  const status = options.status ?? "in_progress";
  const answers = Object.entries(options.answers ?? {});
  return db.practiceSession.create({
    data: {
      kind,
      reference: "revision",
      status,
      questionsJson: JSON.stringify(questions),
      metaJson: JSON.stringify({ mode: kind, targetMode: "count", targetValue: 5, topicTitles: [], wordTitles: ["un logement"], ...options.meta }),
      questionCount: questions.length,
      score: options.score ?? answers.filter(([, row]) => row.correct).length,
      searchText: "un logement",
      ...(status === "completed" ? { completedAt: new Date(), durationSeconds: 95 } : {}),
      answers: {
        create: answers.map(([questionId, row]) => ({
          questionId,
          answer: row.answer,
          correct: !!row.correct,
          responseText: row.responseText ?? null,
          revealed: !!row.revealed,
        })),
      },
    },
  });
}
const stored = (id: string) => db.practiceSession.findUniqueOrThrow({ where: { id }, include: { answers: true } });

async function noSound(page: Page) {
  await page.route("**/api/vocabulary/audio**", (route) => route.fulfill({ status: 503, body: "No sound in tests" }));
}
async function openSession(page: Page, id: string, tab = "revision") {
  await noSound(page);
  await page.goto(`/flashcards?tab=${tab}&session=${id}`);
}
async function resumeActive(page: Page) {
  await noSound(page);
  await page.goto("/flashcards?tab=revision");
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect(page.locator("[data-quiz-question]")).toBeVisible();
}
const quiz = (page: Page) => page.locator("[data-quiz-mode]");
const question = (page: Page) => page.locator("[data-quiz-question]");
const answerRow = (page: Page, name: string) => question(page).getByRole("radio", { name: new RegExp(name) });
const primary = (page: Page) => page.locator("[data-quiz-primary]");
const posts = (page: Page, action: string) => {
  const seen: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !request.url().includes("/api/practice")) return;
    const body = request.postDataJSON();
    if (body?.action === action) seen.push(body);
  });
  return seen;
};

test.beforeEach(async () => {
  await db.practiceSession.deleteMany({ where: { reference: "revision" } });
});

for (const [label, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const) {
  test(`the shelf covers neither the main button nor a question at ${label}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seedSession("vocabulary", [choice("q1"), choice("q2")]);
    await resumeActive(page);
    await showJob(page);
    await showSound(page);
    await page.waitForTimeout(300);
    const { touching, seen } = await (label === "phone" ? shelfCoversAnyInReach : shelfCovers)(page, "[data-quiz-primary], [data-quiz-question] [role=radio]");
    expect(seen).toBeGreaterThan(0);
    expect(touching).toEqual([]);
  });
}

test("a pick grades at once, shows the key only then, and the score stored is the score shown", async ({ page }) => {
  const session = await seedSession("vocabulary", [choice("q1"), choice("q2")]);
  const answers = posts(page, "answerRevision");
  const opened = page.waitForResponse((response) => response.url().includes(`sessionId=${session.id}`));
  await resumeActive(page);
  const before = JSON.stringify(await (await opened).json());
  expect(before).not.toContain("correctIndex");
  expect(before).not.toContain("explanation");
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 1 sur 2");
  await expect(page.locator("[data-revision-clock]")).toBeVisible();
  await expect(question(page)).toContainText("Vocabulaire en contexte · B1 · Choisir le mot juste");

  // No separate check: the pick is the answer, as on the old screen.
  await answerRow(page, "une logique").click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Faux");
  await expect(page.locator("[data-quiz-feedback]")).toContainText("un endroit où habiter");
  await expect(answerRow(page, "un logement")).toHaveAttribute("data-state", "right");
  await expect(answerRow(page, "une logique")).toHaveAttribute("data-state", "wrong");
  expect(answers).toEqual([{ action: "answerRevision", sessionId: session.id, questionId: "q1", answer: 1, attempt: 0 }]);

  // Trying again replaces the stored answer: the old "Modifier ma réponse".
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(page.locator("[data-quiz-feedback]")).toHaveCount(0);
  await answerRow(page, "un logement").click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Juste");
  expect((await stored(session.id)).answers.find((row) => row.questionId === "q1")).toMatchObject({ answer: 0, correct: true });

  await primary(page).click();
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 2 sur 2");
  await answerRow(page, "un loisir").click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Faux");
  await expect(primary(page)).toHaveText("Terminer la séance");
  await primary(page).click();

  await expect(page.locator("[data-results-score]")).toContainText("1 sur 2");
  await expect(page.locator("[data-revision-results-head]")).toContainText("Durée");
  const row = await stored(session.id);
  expect(row.status).toBe("completed");
  expect(row.score).toBe(1);
  expect(row.questionCount).toBe(2);
  expect(new URL(page.url()).searchParams.get("session")).toBe(session.id);
  // The history counts it.
  await page.getByRole("tab", { name: /Historique/ }).click();
  await page.getByRole("tab", { name: "Historique" }).click();
  await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(1);
});

test("a word's stored grade still follows the answer when the session ends", async ({ page }) => {
  const word = await db.vocabularyItem.create({
    data: { french: "un logement", english: "housing", saved: true, nextReviewDate: new Date("2026-01-01") },
  });
  const session = await seedSession("vocabulary", [choice("q1", { wordId: word.id })]);
  await resumeActive(page);
  await answerRow(page, "une logique").click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Faux");
  await primary(page).click();
  await expect(page.locator("[data-results-score]")).toContainText("0 sur 1");
  const logs = await db.reviewLog.findMany({ where: { vocabularyId: word.id } });
  expect(logs.map((log) => log.grade)).toEqual(["again"]);
  expect((await stored(session.id)).status).toBe("completed");
  await db.reviewLog.deleteMany({ where: { vocabularyId: word.id } });
  await db.vocabularyItem.delete({ where: { id: word.id } });
});

test("« Je ne sais pas » shows the answer and counts as wrong, as stored", async ({ page }) => {
  const session = await seedSession("vocabulary", [choice("q1"), choice("q2")], { answers: { q2: { answer: 0, correct: true } } });
  const answers = posts(page, "answerRevision");
  await resumeActive(page);
  await page.locator("[data-revision-reveal]").click();
  await expect(answerRow(page, "un logement")).toHaveAttribute("data-state", "right");
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Sans réponse");
  expect(answers).toEqual([{ action: "answerRevision", sessionId: session.id, questionId: "q1", reveal: true, attempt: 0 }]);
  await expect(page.locator("[data-revision-reveal]")).toHaveCount(0);
  await primary(page).click();
  await expect(page.locator("[data-results-score]")).toContainText("1 sur 2");
  await expect(page.locator('[data-quiz-result-question="q1"]')).toContainText("Réponse révélée");
  const row = await stored(session.id);
  expect(row.score).toBe(1);
  expect(row.answers.find((answer) => answer.questionId === "q1")).toMatchObject({ revealed: true, answer: -1, correct: false });
});

test("every click format is answered on the server's grader", async ({ page }) => {
  const session = await seedSession("vocabulary", [tiles("t"), matching("m"), conversation("c"), repeat("r")]);
  const answers = posts(page, "answerRevision");
  await resumeActive(page);
  await noSound(page);
  const check = primary(page);

  // Build: these wait for "Vérifier", as a click isn't the whole answer.
  await expect(check).toHaveText("Vérifier");
  for (const word of ["je", "ne", "vivrai", "plus", "ici"])
    await question(page).getByRole("button", { name: word, exact: true }).first().click();
  expect(answers).toEqual([]);
  await check.click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Juste");
  expect(answers[0]).toMatchObject({ questionId: "t", responseText: "je ne vivrai plus ici" });
  await check.click();

  // Match: right cards first, with the server's stable mix.
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 2 sur 4");
  const body = await page.evaluate(async (id) => {
    const reply = await fetch(`/api/practice?sessionId=${id}`);
    return (await reply.json()).session.questions[1].matchRight;
  }, session.id);
  const again = await page.evaluate(async (id) => {
    const reply = await fetch(`/api/practice?sessionId=${id}`);
    return (await reply.json()).session.questions[1].matchRight;
  }, session.id);
  expect(again).toEqual(body);
  for (const [left, right] of [["un chat", "a cat"], ["un chien", "a dog"], ["un loup", "a wolf"]]) {
    await question(page).getByRole("button", { name: new RegExp(`^Indice .*${left}`) }).click();
    await question(page).getByRole("button", { name: new RegExp(`^Mot .*${right}`) }).click();
  }
  await check.click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Juste");
  await check.click();

  // Gaps.
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 3 sur 4");
  await question(page).getByRole("radio", { name: /hier/ }).first().click();
  await check.click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Faux");
  await check.click();

  // Repeat.
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 4 sur 4");
  await question(page).getByRole("button", { name: /J’ai répété/ }).click();
  await check.click();
  await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
  await expect(check).toHaveText("Terminer la séance");
  expect(answers[3]).toMatchObject({ questionId: "r", responseText: "repeated" });
  await check.click();
  await expect(page.locator("[data-results-score]")).toContainText("3 sur 4");
  expect((await stored(session.id)).score).toBe(3);

  // No typed field anywhere in the flow, nor a text box in the results.
  await expect(page.locator("[data-quiz-results] input[type=text], [data-quiz-results] textarea")).toHaveCount(0);
});

test.describe("cards", () => {
  async function saveWords(count: number) {
    const words = [];
    for (let index = 0; index < count; index++)
      words.push(
        await db.vocabularyItem.create({
          data: {
            french: `mot-carte-${index}`,
            english: `card word ${index}`,
            contextSentence: `Une phrase avec mot-carte-${index}.`,
            saved: true,
            nextReviewDate: new Date("2026-01-01"),
          },
        }),
      );
    return words;
  }
  test.afterEach(async () => {
    const words = await db.vocabularyItem.findMany({ where: { french: { startsWith: "mot-carte-" } } });
    await db.reviewLog.deleteMany({ where: { vocabularyId: { in: words.map((word) => word.id) } } });
    await db.vocabularyItem.deleteMany({ where: { id: { in: words.map((word) => word.id) } } });
  });

  for (const [label, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const) {
    test(`the shelf covers none of a card's four ratings at ${label}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await saveWords(5);
      await noSound(page);
      await page.goto("/flashcards?tab=revision");
      await page.getByRole("button", { name: /^Cartes mémoire/ }).click();
      const include = page.getByRole("checkbox", { name: /Inclure toutes les cartes/ });
      if (await include.count()) await include.check();
      await page.getByRole("button", { name: "Commencer les cartes" }).click();
      await primary(page).click();
      await expect(page.locator("[data-flashcard-ratings]").getByRole("radio")).toHaveCount(4);
      await showJob(page);
      await showSound(page);
      await page.waitForTimeout(300);
      const { touching, seen } = await (label === "phone" ? shelfCoversAnyInReach : shelfCovers)(page, "[data-quiz-primary], [data-flashcard-ratings] [role=radio]");
      expect(seen).toBe(5);
      expect(touching).toEqual([]);
    });
  }

  test("from the real setup: turn over, see the meaning, rate, and the word's schedule follows", async ({ page }) => {
    const words = await saveWords(5);
    await noSound(page);
    await page.goto("/flashcards?tab=revision");
    await page.getByRole("button", { name: /^Cartes mémoire/ }).click();
    const include = page.getByRole("checkbox", { name: /Inclure toutes les cartes/ });
    if (await include.count()) await include.check();
    await page.getByRole("button", { name: "Commencer les cartes" }).click();
    await expect(page.locator("[data-flashcard]")).toHaveAttribute("data-flashcard", "closed");
    await expect(page.locator("[data-quiz-count]")).toHaveText("Carte 1 sur 5");
    // Nothing is rated yet and numbers do nothing until the card is turned over.
    await page.keyboard.press("3");
    await expect(page.locator("[data-flashcard-ratings]")).toHaveCount(0);
    await expect(primary(page)).toHaveText("Retourner la carte");

    await primary(page).click();
    // The real route used to hold the back until after the rating: the card turned over to nothing.
    await expect(page.locator("[data-flashcard-back]")).toContainText("card word");
    await expect(page.locator("[data-flashcard-context]")).toContainText("Une phrase avec");
    const ratings = page.locator("[data-flashcard-ratings]").getByRole("radio");
    await expect(ratings).toHaveCount(4);
    await expect(primary(page)).toHaveText("Notez votre rappel");
    await expect(primary(page)).toHaveAttribute("aria-disabled", "true");
    await ratings.nth(2).click();
    await expect(page.locator("[data-quiz-feedback]")).toContainText("Carte évaluée · Bien");
    await expect(page.getByRole("button", { name: "Réessayer", exact: true })).toHaveCount(0);

    // Keys: Enter moves on, Enter turns over, a number rates at once.
    for (const key of ["1", "2", "3", "4"]) {
      await page.keyboard.press("Enter");
      await expect(page.locator("[data-flashcard]")).toHaveAttribute("data-flashcard", "closed");
      await page.keyboard.press("Enter");
      await expect(page.locator("[data-flashcard]")).toHaveAttribute("data-flashcard", "open");
      await page.keyboard.press(key);
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    }
    await expect(primary(page)).toHaveText("Terminer la séance");
    await primary(page).click();

    await expect(page.locator("[data-results-score]")).toContainText("3 sur 5");
    await expect(page.locator("[data-results-score]")).toContainText("cartes bien rappelées");
    await expect(page.locator("[data-results-headline]")).toContainText("2 cartes à revoir.");
    await expect(page.locator("[data-results-filter=review]")).toBeVisible();
    await expect(page.locator("[data-results-list]")).toContainText("Carte");
    await expect(page.locator("[data-results-list]")).toContainText("Votre rappel");
    await expect(page.locator("[data-results-list]")).toContainText("À revoir");
    await expect(page.locator("[data-review-kind=flashcard]").first()).toContainText("card word");
    // Nothing to analyse or take again on a rating.
    await expect(page.locator("[data-results-analysis]")).toHaveCount(0);
    await expect(page.locator("[data-revision-retry]")).toHaveCount(0);

    const logs = await db.reviewLog.findMany({ where: { vocabularyId: { in: words.map((word) => word.id) } } });
    expect(logs.map((log) => log.grade).sort()).toEqual(["again", "easy", "good", "good", "hard"]);
    const row = await db.practiceSession.findFirstOrThrow({ where: { reference: "revision", kind: "flashcards" } });
    expect(row.score).toBe(3);

    // Reading a card again: turned over, rated, and it can't be rated anew.
    await expect(page.locator("[data-results-open]")).toHaveText("Revoir les cartes");
    await page.locator("[data-results-open]").click();
    await expect(page.locator("[data-flashcard]")).toHaveAttribute("data-flashcard", "open");
    await expect(page.locator("[data-flashcard-ratings]").getByRole("radio", { checked: true })).toHaveCount(1);
    await expect(page.locator("[data-flashcard-ratings]").getByRole("radio").first()).toHaveAttribute("aria-disabled", "true");
  });

  test("an old card keeps its rating when reopened from the history", async ({ page }) => {
    const card = {
      id: "card-1",
      kind: "flashcards",
      responseType: "flashcard",
      title: "aller",
      question: "aller",
      front: "aller",
      back: "to go",
      options: [],
      correctIndex: -1,
      expectedAnswer: "to go",
      explanation: "",
      contextSentence: "Nous allons partir.",
      notes: "Verbe irrégulier.",
    };
    const session = await seedSession("flashcards", [card], { status: "completed", answers: { "card-1": { answer: 1, correct: false } } });
    await openSession(page, session.id, "history");
    await expect(page.locator("[data-review-verdict]").first()).toContainText("Difficile");
    await expect(page.locator("[data-review-kind=flashcard]")).toContainText("to go");
    await expect(page.locator("[data-review-kind=flashcard]")).toContainText("Verbe irrégulier.");
    await expect(page.getByRole("button", { name: "Retour à l’historique" })).toBeVisible();
  });
});

test("leaving and resuming keeps checked answers, unchecked work and flags", async ({ page }) => {
  await seedSession("vocabulary", [tiles("t"), choice("q2"), choice("q3")]);
  await resumeActive(page);
  await question(page).getByRole("button", { name: "je", exact: true }).first().click();
  await page.getByRole("button", { name: "Marquer pour y revenir" }).click();
  await expect(page.locator("[data-quiz-save-status]")).toContainText("Enregistré");
  await page.getByRole("button", { name: "Question suivante" }).click();
  await answerRow(page, "un logement").click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Juste");

  await page.getByRole("button", { name: "Quitter la séance" }).click();
  await expect(page.getByText("Une séance est en cours", { exact: true })).toBeVisible();
  await expect(page.getByText(/3 questions · 1 déjà traitée ·/)).toBeVisible();

  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  // Back at the first question still open, with its built words and its flag.
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 1 sur 3");
  await expect(page.getByRole("button", { name: "Retirer le repère" })).toBeVisible();
  await expect(page.locator("[data-quiz-save-status]")).toBeAttached();
  await page.getByRole("button", { name: "Toutes les questions" }).click();
  await expect(page.getByRole("button", { name: "Question 2, réponse juste" })).toBeVisible();
  await page.getByRole("button", { name: "Question 2, réponse juste" }).click();
  await expect(answerRow(page, "un logement")).toHaveAttribute("data-state", "right");

  // A reload is the same thing.
  await page.reload();
  await page.getByRole("button", { name: "Reprendre", exact: true }).click();
  await expect(page.getByRole("button", { name: "Retirer le repère" })).toBeVisible();
});

test("a grade that fails keeps the answer and can be tried again", async ({ page }) => {
  const session = await seedSession("vocabulary", [choice("q1")]);
  await resumeActive(page);
  let refuse = true;
  await page.route("**/api/practice", async (route) => {
    if (refuse && route.request().method() === "POST" && route.request().postDataJSON()?.action === "answerRevision")
      return route.fulfill({ status: 500, json: { error: "Panne simulée." } });
    return route.continue();
  });
  await answerRow(page, "un logement").click();
  await expect(page.locator('[data-quiz-alert="grade"]')).toBeVisible();
  await expect(answerRow(page, "un logement")).toHaveAttribute("data-state", "picked");
  expect((await stored(session.id)).answers).toHaveLength(0);
  refuse = false;
  await page.locator('[data-quiz-alert="grade"]').getByRole("button", { name: "Réessayer" }).click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Juste");
  expect((await stored(session.id)).answers).toHaveLength(1);
});

test("a double click, and the same answer arriving twice at the server, store one answer", async ({ page }) => {
  const session = await seedSession("vocabulary", [choice("q1"), choice("q2")]);
  await resumeActive(page);
  const sent = posts(page, "answerRevision");
  // The server gets every answer twice, as after a lost reply: the second copy is the same request.
  let atServer = 0;
  await page.route("**/api/practice", async (route) => {
    if (route.request().method() !== "POST" || route.request().postDataJSON()?.action !== "answerRevision") return route.continue();
    const first = await route.fetch();
    await route.fetch();
    atServer += 2;
    return route.fulfill({ response: first });
  });
  await answerRow(page, "une logique").dblclick();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Faux");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ questionId: "q1", answer: 1, attempt: 0 });
  expect(atServer).toBe(2);
  let row = await stored(session.id);
  expect(row.answers).toHaveLength(1);
  expect(row.answers[0]).toMatchObject({ questionId: "q1", answer: 1, correct: false });
  // A retry carries the count of earlier tries, and is stored once as well.
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await answerRow(page, "un logement").dblclick();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Juste");
  expect(sent).toHaveLength(2);
  expect(sent[1]).toMatchObject({ questionId: "q1", answer: 0, attempt: 1 });
  row = await stored(session.id);
  expect(row.answers).toHaveLength(1);
  expect(row.answers[0]).toMatchObject({ answer: 0, correct: true });
});

test("a finish that fails stays on the question and says so", async ({ page }) => {
  const session = await seedSession("vocabulary", [choice("q1")], { answers: { q1: { answer: 0, correct: true } } });
  await resumeActive(page);
  await page.route("**/api/practice", async (route) => {
    if (route.request().method() === "POST" && route.request().postDataJSON()?.action === "finishRevision")
      return route.fulfill({ status: 500, json: { error: "Panne simulée." } });
    return route.continue();
  });
  await primary(page).click();
  await expect(page.locator('[data-quiz-alert="finish"]')).toBeVisible();
  expect((await stored(session.id)).status).toBe("in_progress");
});

test("missed questions can be taken again, in a new session that really exists", async ({ page }) => {
  const session = await seedSession("grammar", [grammar("g1"), grammar("g2")], {
    status: "completed",
    answers: { g1: { answer: 1, correct: false }, g2: { answer: 0, correct: true } },
  });
  await openSession(page, session.id);
  await expect(page.locator("[data-revision-retry]")).toHaveText("Reprendre la question manquée");
  await page.locator("[data-revision-retry]").click();
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 1 sur 1");
  await expect(question(page)).toContainText("g1");
  await expect(question(page)).toContainText("Le subjonctif");
  await expect(answerRow(page, "viens")).toHaveAttribute("data-state", "idle");
  const fresh = await db.practiceSession.findFirstOrThrow({ where: { reference: "revision", status: "in_progress" } });
  expect(JSON.parse(fresh.metaJson!).retryOf).toBe(session.id);
  expect(new URL(page.url()).searchParams.get("session")).toBeNull();
});

test("the history deletes a session through the shared confirmation", async ({ page }) => {
  const session = await seedSession("vocabulary", [choice("d1")], { status: "completed", answers: { d1: { answer: 0, correct: true } } });
  await noSound(page);
  await page.goto("/flashcards?tab=history");
  await page.getByRole("button", { name: "Supprimer cette révision" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Supprimer cette révision ?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await db.practiceSession.count({ where: { id: session.id } })).toBe(1);
  await page.getByRole("button", { name: "Supprimer cette révision" }).click();
  await dialog.getByRole("button", { name: "Supprimer" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => db.practiceSession.count({ where: { id: session.id } })).toBe(0);
  await expect(page.getByRole("row", { name: /Ouvrir la révision/ })).toHaveCount(0);
});

test.describe("old stored sessions still open", () => {
  test("a finished session of every old shape, with its score as stored", async ({ page }) => {
    const noType = choice("old-choice");
    delete (noType as Record<string, unknown>).responseType;
    delete (noType as Record<string, unknown>).questionEnglish;
    delete (noType as Record<string, unknown>).optionsEnglish;
    const session = await seedSession(
      "mixed",
      [noType, typed("old-typed"), typed("old-near"), grammar("old-g"), matching("old-m"), tiles("old-t"), choice("old-revealed"), choice("old-missing")],
      {
        status: "completed",
        answers: {
          "old-choice": { answer: 2, correct: false },
          "old-typed": { answer: -1, correct: false, responseText: "Il fait de la pluie." },
          "old-near": { answer: -1, correct: true, responseText: "Il tombe de la pluié." },
          "old-g": { answer: 0, correct: true },
          "old-m": { answer: -1, correct: true, responseText: JSON.stringify([{ left: "un chat", right: "a cat" }, { left: "un chien", right: "a dog" }, { left: "un loup", right: "a wolf" }]) },
          "old-t": { answer: -1, correct: false, responseText: "je ne plus vivrai ici" },
          "old-revealed": { answer: -1, correct: false, revealed: true },
        },
      },
    );
    await openSession(page, session.id, "history");
    await expect(page.locator("[data-results-score]")).toContainText("3 sur 7");
    await expect(page.locator("[data-results-headline]")).toContainText("1 question sans choix enregistré");
    await page.locator("[data-results-filter=all]").click();
    await expect(page.locator("[data-quiz-result-question]")).toHaveCount(8);
    await expect(page.locator('[data-quiz-result-question="old-typed"]')).toContainText("Il tombe de la pluie.");
    await expect(page.locator('[data-quiz-result-question="old-near"]')).toContainText("Tous les points sont accordés");
    await expect(page.locator('[data-quiz-result-question="old-revealed"]')).toContainText("Réponse révélée");
    await expect(page.locator('[data-quiz-result-question="old-missing"]')).toContainText("Choix non enregistré");
    await expect(page.locator("[data-results-section=Vocabulaire]")).toBeVisible();
    await expect(page.locator("[data-results-section=Grammaire]")).toBeVisible();

    // Each opens as a question to read, with no way to change it.
    for (const id of ["old-typed", "old-m", "old-t", "old-choice"]) {
      await page.locator(`[data-quiz-result-question="${id}"]`).getByRole("button", { name: /Revoir la question/ }).click();
      await expect(page.locator(`[data-quiz-question="${id}"]`)).toBeVisible();
      await expect(page.locator(`[data-quiz-question="${id}"]`).locator("textarea, input[type=text]")).toHaveCount(0);
      await page.locator("[data-quiz-back-to-results]").click();
    }
  });

  test("an open session with a typed question: read it, see the answer, and it stays out of the score", async ({ page }) => {
    const word = await db.vocabularyItem.create({ data: { french: "reformuler", english: "to rephrase", saved: true, nextReviewDate: new Date("2026-01-01") } });
    const session = await seedSession("vocabulary", [typed("x"), choice("q2")].map((q, index) => (index === 0 ? { ...q, wordId: word.id } : q)), {
      answers: { q2: { answer: 0, correct: true } },
    });
    await resumeActive(page);
    await expect(question(page).locator("textarea, input[type=text]")).toHaveCount(0);
    await expect(page.locator("[data-revision-reveal]")).toHaveCount(0);
    await expect(primary(page)).toHaveText("Voir la réponse");
    await primary(page).click();
    await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    await expect(question(page)).toContainText("Il tombe de la pluie.");
    // Trying again could only lose it.
    await expect(page.getByRole("button", { name: "Réessayer", exact: true })).toHaveCount(0);
    await primary(page).click();
    await expect(page.locator("[data-results-score]")).toContainText("1 sur 1");
    const row = await stored(session.id);
    expect(row.score).toBe(1);
    expect(row.questionCount).toBe(1);
    expect(await db.reviewLog.count({ where: { vocabularyId: word.id } })).toBe(0);
    await db.vocabularyItem.delete({ where: { id: word.id } });
  });

  test("the oldest open sessions are still offered the new format", async ({ page }) => {
    await seedSession("vocabulary", [{ ...choice("r"), responseType: "recall", options: [] }]);
    await noSound(page);
    await page.goto("/flashcards?tab=revision");
    await expect(page.getByText("Une ancienne séance doit être mise à niveau")).toBeVisible();
    await expect(page.getByRole("button", { name: "Passer au nouveau format" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reprendre", exact: true })).toHaveCount(0);
  });

  test("a session that no longer exists says so, and the setup still works", async ({ page }) => {
    await noSound(page);
    await page.goto("/flashcards?tab=revision&session=gone");
    await expect(page.getByText("Cette révision est introuvable.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Que voulez-vous revoir ?" })).toBeVisible();
  });
});

test.describe("Analyser and back", () => {
  async function finished() {
    return seedSession("vocabulary", [choice("a1"), choice("a2"), choice("a3")], {
      status: "completed",
      answers: { a1: { answer: 1, correct: false }, a2: { answer: 0, correct: true }, a3: { answer: 2, correct: false } },
    });
  }
  async function endOnRealFlow(page: Page) {
    const session = await seedSession("vocabulary", [choice("a1"), choice("a2")]);
    await resumeActive(page);
    await answerRow(page, "une logique").click();
    await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    await primary(page).click();
    await answerRow(page, "un logement").click();
    await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    await primary(page).click();
    await expect(page.locator("[data-results-score]")).toContainText("1 sur 2");
    return session;
  }

  test("right after finishing: the page's Retour comes back to the same results, not the setup", async ({ page }) => {
    const session = await endOnRealFlow(page);
    await page.locator("[data-results-filter=all]").click();
    await expect(page.locator("[data-quiz-result-question]")).toHaveCount(2);
    await page.locator("[data-results-analysis]").getByRole("link", { name: "Analyser mes réponses" }).click();
    await expect(page).toHaveURL(new RegExp(`/analyser\\?source=practice&id=${session.id}`));
    await page.getByRole("button", { name: "Retour", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`session=${session.id}`));
    await expect(page.locator("[data-results-score]")).toContainText("1 sur 2");
    await expect(page.locator("[data-quiz-result-question]")).toHaveCount(2);
    await expect(page.locator("[data-results-filter=all]")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Préparer une séance" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Que voulez-vous revoir ?" })).toHaveCount(0);
  });

  test("the browser's own back does the same, and so does a reload", async ({ page }) => {
    const session = await endOnRealFlow(page);
    await page.locator("[data-results-analysis]").getByRole("link", { name: "Analyser mes réponses" }).click();
    await expect(page).toHaveURL(/\/analyser/);
    await page.goBack();
    await expect(page.locator("[data-results-score]")).toContainText("1 sur 2");
    await expect(page.locator("[data-quiz-question]")).toHaveCount(0);
    await page.reload();
    await expect(page.locator("[data-results-score]")).toContainText("1 sur 2");
    expect((await stored(session.id)).score).toBe(1);
  });

  test("from one question: back returns to that question in the results", async ({ page }) => {
    const session = await finished();
    await page.setViewportSize({ width: 1440, height: 500 });
    await openSession(page, session.id);
    await page.locator('[data-results-question-analyse="a3"]').click();
    await expect(page).toHaveURL(/question=a3/);
    await page.getByRole("button", { name: "Retour", exact: true }).click();
    const row = page.locator('[data-quiz-result-question="a3"]');
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport();
  });

  test("from the history: back returns to the session, and its own back to the list", async ({ page }) => {
    const session = await finished();
    await noSound(page);
    await page.goto("/flashcards?tab=history");
    await page.getByRole("row", { name: /Ouvrir la révision/ }).first().click();
    await expect(page.locator("[data-results-score]")).toContainText("1 sur 3");
    await expect(page).toHaveURL(new RegExp(`tab=history&session=${session.id}`));
    await page.locator("[data-results-analysis]").getByRole("link", { name: "Analyser mes réponses" }).click();
    await expect(page).toHaveURL(/\/analyser/);
    await page.getByRole("button", { name: "Retour", exact: true }).click();
    await expect(page.locator("[data-results-score]")).toContainText("1 sur 3");
    await page.getByRole("button", { name: "Retour à l’historique" }).click();
    await expect(page.getByRole("heading", { name: "Vos séances passées" })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("session")).toBeNull();
  });

  test("a mixed session opens on the analysis page", async ({ page }) => {
    const session = await seedSession("mixed", [choice("m1"), grammar("m2")], {
      status: "completed",
      answers: { m1: { answer: 0, correct: true }, m2: { answer: 1, correct: false } },
    });
    await openSession(page, session.id);
    await page.locator("[data-results-analysis]").getByRole("link", { name: "Analyser mes réponses" }).click();
    await expect(page.getByText("Cette tentative n’existe plus.")).toHaveCount(0);
    await expect(page.getByText(/subjonctif/).first()).toBeVisible();
  });
});

test("keys, focus, row heights and no sideways scroll, on a phone too", async ({ page }) => {
  await seedSession("vocabulary", [choice("q1"), choice("q2")], { meta: { targetMode: "time", targetValue: 10 } });
  await resumeActive(page);
  await page.keyboard.press("2");
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Faux");
  await expect(page.locator("[data-quiz-feedback]")).toBeFocused();
  await expectControlRowsMatch(page);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 2 sur 2");
  await expect(question(page)).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // The capsule holds the clock too: nothing in the header may stick out.
  const box = await page.locator("[data-revision-clock]").boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  // A wide capsule used to widen the whole quiz, which then lost its right edge to the shell's clip.
  await expect
    .poll(async () => {
      const shell = await quiz(page).boundingBox();
      const row = await answerRow(page, "un logement").boundingBox();
      return row!.x + row!.width - (shell!.x + shell!.width);
    })
    .toBeLessThanOrEqual(0.5);
  // Polled: a new question slides in, and is briefly wider until it settles.
  await expect.poll(() => quiz(page).evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("reduced motion: a card turns over with nothing moving", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const card = { ...choice("c"), kind: "flashcards", responseType: "flashcard", front: "aller", back: "to go", options: [] };
  await seedSession("flashcards", [card]);
  await resumeActive(page);
  await primary(page).click();
  await expect(page.locator("[data-flashcard-back]")).toBeVisible();
  const moving = await page.locator("[data-flashcard-ratings]").evaluate((node) => {
    const style = getComputedStyle(node);
    return style.animationName === "none" || parseFloat(style.animationDuration) <= 0.01;
  });
  expect(moving).toBe(true);
});

test("screenshots", async ({ page }) => {
  test.skip(!shots, "Only with FRENCHPREP_REVISION_SHOTS_DIR.");
  test.setTimeout(420_000);
  fs.mkdirSync(shots!, { recursive: true });
  await noSound(page);
  const card = {
    ...choice("c1"),
    kind: "flashcards",
    responseType: "flashcard",
    question: "un logement",
    front: "un logement",
    back: "housing, a place to live",
    contextSentence: "Ils cherchent un logement près du centre.",
    notes: "Masculin. Souvent avec « chercher » ou « trouver ».",
    options: [],
  };
  const card2 = { ...card, id: "c2", front: "se débrouiller", back: "to manage, to get by", contextSentence: "Elle se débrouille très bien en français.", notes: null };
  for (const [width, height] of [[1440, 900], [390, 844]] as const)
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width, height });
      await page.addInitScript((t) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: t, accent: "green" })), theme);
      const snap = async (name: string) => {
        await settle(page, theme);
        await page.mouse.move(0, 0);
        await page.screenshot({ path: path.join(shots!, `${name}-${width}-${theme}.png`) });
      };
      const quizSession = await seedSession("vocabulary", [choice("s1"), choice("s2"), choice("s3"), tiles("s4"), matching("s5"), conversation("s6")], {
        meta: { targetMode: "time", targetValue: 10 },
      });
      await resumeActive(page);
      await snap("choice-open");
      await answerRow(page, "une logique").click();
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
      await snap("choice-wrong");
      await primary(page).click();
      await answerRow(page, "un logement").click();
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
      await snap("choice-right");
      await primary(page).click();
      await page.locator("[data-revision-reveal]").click();
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
      await snap("choice-revealed");
      await primary(page).click();
      await snap("build-open");
      await page.locator("[data-revision-reveal]").click();
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
      await snap("build-revealed");
      await primary(page).click();
      await snap("match-open");
      await page.locator("[data-revision-reveal]").click();
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
      await primary(page).click();
      await page.locator("[data-revision-reveal]").click();
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
      await snap("gaps-revealed");
      await primary(page).click();
      await expect(page.locator("[data-results-score]")).toBeVisible();
      await snap("results");
      await page.locator("[data-results-filter=all]").click();
      await page.locator('[data-quiz-result-question="s1"]').scrollIntoViewIfNeeded();
      await snap("results-list");
      await page.locator("[data-results-open]").scrollIntoViewIfNeeded();
      await page.locator("[data-results-analysis]").getByRole("link").click();
      await expect(page).toHaveURL(/\/analyser/);
      await page.getByRole("button", { name: "Retour", exact: true }).click();
      await expect(page.locator("[data-results-score]")).toBeVisible();
      await snap("results-back-from-analyser");
      expect((await stored(quizSession.id)).status).toBe("completed");

      await seedSession("flashcards", [card, card2]);
      await resumeActive(page);
      await snap("card-closed");
      await primary(page).click();
      await expect(page.locator("[data-flashcard-back]")).toBeVisible();
      await snap("card-open");
      await page.locator("[data-flashcard-ratings]").getByRole("radio").nth(1).click();
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
      await snap("card-rated");
      await primary(page).click();
      await primary(page).click();
      await page.keyboard.press("3");
      await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
      await primary(page).click();
      await expect(page.locator("[data-results-score]")).toBeVisible();
      await snap("card-results");

      const typedSession = await seedSession("vocabulary", [typed("t1")]);
      await resumeActive(page);
      await snap("typed-read-only");
      await page.goto("/flashcards?tab=revision");
      await expect(page.getByText("Une séance est en cours", { exact: true })).toBeVisible();
      await snap("setup-resume");
      await db.practiceSession.update({ where: { id: typedSession.id }, data: { status: "abandoned" } });
      await page.goto("/flashcards?tab=revision");
      await expect(page.getByRole("heading", { name: "Que voulez-vous revoir ?" })).toBeVisible();
      await page.getByRole("heading", { name: "Que voulez-vous revoir ?" }).scrollIntoViewIfNeeded();
      await snap("setup");
      await page.getByRole("button", { name: "Préparer ma révision" }).scrollIntoViewIfNeeded();
      await snap("setup-start");
      await seedSession("vocabulary", [choice("h1")], { status: "completed", answers: { h1: { answer: 0, correct: true } } });
      await page.goto("/flashcards?tab=history");
      await expect(page.getByRole("heading", { name: "Vos séances passées" })).toBeVisible();
      await snap("history");
    }
});
