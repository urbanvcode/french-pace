// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { ESSENTIAL_TOPICS } from "../../src/lib/vocabulary-essentials";
import { settle } from "./capture-helpers";
import { expectControlRowsMatch } from "./control-rows";
import { test, expect, type Page } from "./fixtures";

/**
 * Chunk 10.9: the word exercise studio and the Essentials practice on the quiz shell. The studio
 * goes through its real route: only the model's reply is replaced, by the route's own manual reply,
 * so the route's validation of an exercise and of a correction really runs. Essentials goes through
 * its real routes and database with the real curated questions. No sound is ever fetched.
 * Shots only with FRENCHPREP_EXERCISE_SHOTS_DIR.
 */
const shots = process.env.FRENCHPREP_EXERCISE_SHOTS_DIR;

type Exercise = Record<string, unknown> & { type: string; answer: string; explanation: string };
const common = {
  questionEnglish: "",
  answerEnglish: "",
  explanationEnglish: "That is why.",
  targetWord: "campagne",
  hint: "",
  audioText: "",
};
const exercises: Record<string, Exercise> = {
  blank: {
    ...common,
    type: "blank",
    title: "Choisir le mot",
    question: "Nous habitons à la ___ depuis dix ans.",
    questionEnglish: "We have lived in the ___ for ten years.",
    choices: [
      { french: "campagne", english: "countryside" },
      { french: "montagne", english: "mountain" },
      { french: "plage", english: "beach" },
      { french: "forêt", english: "forest" },
    ],
    answer: "campagne",
    explanation: "Habiter à la campagne, c’est vivre hors de la ville.",
    hint: "Pense à la vie hors de la ville.",
  },
  order: {
    ...common,
    type: "order",
    title: "Construire la phrase",
    question: "Remettez les mots dans l’ordre.",
    questionEnglish: "We love the countryside.",
    choices: ["campagne", "Nous", "la", "aimons"].map((french) => ({ french, english: "" })),
    answer: "Nous aimons la campagne",
    explanation: "Le sujet vient d’abord, puis le verbe.",
    hint: "Le sujet commence la phrase.",
  },
  matching: {
    ...common,
    type: "matching",
    title: "Associer les paires",
    question: "Associez chaque mot à son sens.",
    choices: [],
    pairs: [
      { left: "la campagne", right: "countryside" },
      { left: "la ville", right: "city" },
      { left: "le village", right: "village" },
    ],
    matchLeftLanguage: "fr",
    matchRightLanguage: "en",
    answer: "la campagne → countryside ; la ville → city ; le village → village",
    explanation: "Chaque mot a son équivalent.",
  },
  conversation_gaps: {
    ...common,
    type: "conversation_gaps",
    title: "Construire la conversation",
    question: "Deux amis parlent de leur logement.",
    choices: [],
    turns: [
      { speaker: "A", french: "Tu habites en {{g1}} ?", english: "Do you live in the {{g1}}?" },
      { speaker: "B", french: "Non, je vis à la {{g2}}.", english: "No, I live in the {{g2}}." },
      { speaker: "A", french: "C’est {{g3}} ?", english: "Is it {{g3}}?" },
      { speaker: "B", french: "Oui, très calme.", english: "Yes, very quiet." },
    ],
    gaps: [
      { id: "g1", options: ["ville", "mer"], correctIndex: 0 },
      { id: "g2", options: ["campagne", "plage"], correctIndex: 0 },
      { id: "g3", options: ["calme", "bruyant"], correctIndex: 0 },
    ],
    answer: "ville ; campagne ; calme",
    explanation: "Chaque réponse suit la conversation.",
  },
  listen_repeat: {
    ...common,
    type: "listen_repeat",
    title: "Écouter et répéter",
    question: "Écoutez la phrase et répétez-la à haute voix.",
    questionEnglish: "In my opinion, it is an excuse.",
    choices: [],
    audioText: "À mon avis, c’est une excuse.",
    answer: "À mon avis, c’est une excuse.",
    explanation: "Répétez à voix haute.",
  },
};
const typedOld: Exercise = {
  ...common,
  type: "translation",
  title: "Traduire",
  question: "Traduisez : We live in the countryside.",
  questionEnglish: "We live in the countryside.",
  choices: [],
  answer: "Nous habitons à la campagne.",
  explanation: "Habiter se construit avec la préposition à.",
};

const correctionFor = (body: { answer: string }, verdict: "correct" | "partial" | "incorrect") => ({
  verdict,
  corrected: "campagne",
  correctedEnglish: "countryside",
  explanation: "Voici pourquoi cette réponse convient ou non.",
  explanationEnglish: "Here is why this answer works or not.",
  mistakes:
    verdict === "incorrect"
      ? [{ original: body.answer.slice(0, 20), corrected: "campagne", reason: "Ce mot ne convient pas ici.", reasonEnglish: "That word does not fit here." }]
      : [],
  naturalAlternative: verdict === "incorrect" ? "" : "Nous vivons à la campagne.",
  naturalAlternativeEnglish: verdict === "incorrect" ? "" : "We live in the countryside.",
});

type Seen = { action: string; type?: string; answer?: string; exercise?: Exercise; targetWord?: string };
async function openStudio(page: Page, options: { library?: Exercise[]; verdicts?: ("correct" | "partial" | "incorrect")[]; failCorrections?: number; theme?: string } = {}) {
  const seen: Seen[] = [];
  let failures = options.failCorrections ?? 0;
  const verdicts = [...(options.verdicts ?? [])];
  await page.addInitScript(
    ([library, theme]) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      if (library && !localStorage.getItem("frenchprep-exercise-library")) localStorage.setItem("frenchprep-exercise-library", library);
    },
    [options.library ? JSON.stringify(options.library) : "", options.theme ?? "light"],
  );
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.route(/\/api\/vocabulary\/audio/, (route) => route.fulfill({ status: 503, json: { error: "Pas de son dans ces tests." } }));
  await page.route("**/api/vocabulary/exercise", async (route) => {
    const body = route.request().postDataJSON();
    seen.push({ action: body.action, type: body.type ?? body.exercise?.type, answer: body.answer, exercise: body.exercise, targetWord: body.targetWord });
    if (body.action === "generate")
      return route.continue({ postData: JSON.stringify({ ...body, provider: "manual", response: JSON.stringify(exercises[body.type]) }) });
    if (failures > 0 && body.exercise.type !== "listen_repeat") {
      failures--;
      return route.fulfill({ status: 500, json: { error: "Le service est occupé." } });
    }
    const verdict = verdicts.shift() ?? "incorrect";
    return route.continue({ postData: JSON.stringify({ ...body, provider: "manual", response: JSON.stringify(correctionFor(body, verdict)) }) });
  });
  await page.goto("/vocabulary?mode=shortcuts");
  await expect(page.getByRole("button", { name: /^(Créer un|Nouvel) exercice IA$/ })).toBeVisible();
  return seen;
}
const shell = (page: Page) => page.locator("[data-quiz-mode]");
const primary = (page: Page) => page.locator("[data-quiz-primary]");
const feedback = (page: Page) => page.locator("[data-quiz-feedback]");
const create = (page: Page) => page.getByRole("button", { name: /^(Créer un|Nouvel) exercice IA$/ });
const retry = (page: Page) => page.getByRole("button", { name: "Réessayer", exact: true });
async function optionOf(page: Page, text: string) {
  await expect(shell(page).getByRole("radio").first()).toBeVisible();
  const shown = await page.locator("[data-choice-option-text]").allInnerTexts();
  const at = shown.findIndex((value) => value.trim() === text);
  if (at < 0) throw new Error(`No option reads: ${text} (${shown.join(" | ")})`);
  return shell(page).getByRole("radio").nth(at);
}
const stored = (page: Page, key: string) => page.evaluate((name) => JSON.parse(localStorage.getItem(name) || "null"), key);

test("a choice exercise: made by the route, chosen, checked by the AI route, tried again, then the shared results", async ({ page }) => {
  const seen = await openStudio(page, { verdicts: ["incorrect", "correct"] });
  await create(page).click();
  await expect(shell(page)).toHaveAttribute("data-quiz-mode", "practice-immediate");
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 1 sur 1");
  await expect(page.getByRole("heading", { name: /Nous habitons à la/ })).toBeVisible();
  // No explanation and no marked answer before the AI has read the answer.
  const before = await shell(page).innerText();
  expect(before).not.toContain("hors de la ville");
  await expect(page.locator('[data-state="right"], [data-state="wrong"]')).toHaveCount(0);
  // Nothing is sent by choosing.
  await (await optionOf(page, "plage")).click();
  // Nothing is saved between answers here, so the header doesn't say it is.
  await expect(page.locator("[data-quiz-save-status]")).toHaveCount(0);
  expect(seen.filter((entry) => entry.action === "correct")).toHaveLength(0);
  await primary(page).click();
  await expect(feedback(page)).toBeVisible();
  const first = seen.find((entry) => entry.action === "correct")!;
  expect(first.answer).toBe("plage");
  expect(first.exercise?.type).toBe("blank");
  await expect(feedback(page)).toContainText("Voici pourquoi cette réponse convient ou non.");
  await expect(page.locator('[data-exercise-mistake]')).toContainText("Ce mot ne convient pas ici.");
  await expect(page.locator('[data-state="right"]')).toContainText("campagne");
  await expect(page.locator('[data-state="wrong"]')).toContainText("plage");
  // The tally: stored as before.
  await expect(page.locator("main").getByText("1", { exact: true }).first()).toBeVisible();
  await expect.poll(async () => ((await stored(page, "frenchprep-exercise-history")) as unknown[]).length).toBe(1);
  // Change it.
  await retry(page).click();
  await expect(feedback(page)).toHaveCount(0);
  await (await optionOf(page, "campagne")).click();
  await primary(page).click();
  await expect(feedback(page)).toContainText("Nous vivons à la campagne.");
  expect(seen.filter((entry) => entry.action === "correct")).toHaveLength(2);
  await expect.poll(async () => ((await stored(page, "frenchprep-exercise-history")) as { verdict: string }[]).map((entry) => entry.verdict)).toEqual(["incorrect", "correct"]);
  // The shared results, once, with this one question.
  await primary(page).click();
  const results = page.locator("[data-quiz-results]");
  await expect(results.locator("[data-results-score]")).toContainText("1 sur 1");
  // The last answer was right, so nothing is left to review: it opens on everything.
  await expect(results.locator("[data-quiz-result-question]")).toHaveCount(1);
  await expect(results).toContainText("Nous habitons à la");
});

test("a similar exercise asks the route for the same kind and the same word, and starts clean", async ({ page }) => {
  const seen = await openStudio(page, { verdicts: ["correct"] });
  await create(page).click();
  await (await optionOf(page, "campagne")).click();
  await primary(page).click();
  await expect(feedback(page)).toBeVisible();
  await page.locator("[data-exercise-similar]").click();
  await expect(page.locator("[data-quiz-count]")).toHaveText("Question 1 sur 1");
  await expect(feedback(page)).toHaveCount(0);
  await expect(shell(page).getByRole("radio", { checked: true })).toHaveCount(0);
  const generated = seen.filter((entry) => entry.action === "generate");
  expect(generated.map((entry) => entry.type)).toEqual(["blank", "blank"]);
  expect(generated[1].targetWord).toBe("campagne");
  // The library keeps the last exercises, as before.
  await expect.poll(async () => ((await stored(page, "frenchprep-exercise-library")) as unknown[]).length).toBeGreaterThan(0);
});

test("the keyboard and the double press: a number picks, Enter checks, a double press sends once", async ({ page }) => {
  const seen = await openStudio(page, { verdicts: ["correct"] });
  await create(page).click();
  await expect(shell(page).getByRole("radio").first()).toBeVisible();
  await page.keyboard.press("1");
  await expect(shell(page).getByRole("radio").first()).toHaveAttribute("aria-checked", "true");
  await primary(page).dblclick();
  await expect(feedback(page)).toBeVisible();
  expect(seen.filter((entry) => entry.action === "correct")).toHaveLength(1);
});

test("a hint stays on offer: the hint button of a choice question, and the instruction of the other formats", async ({ page }) => {
  await openStudio(page, { library: [exercises.blank, exercises.order] });
  await page.getByRole("button", { name: "Reprendre le dernier exercice sauvegardé" }).click();
  await expect(page.locator('[data-format="build"]')).toBeVisible();
  await expect(shell(page)).toContainText("Indice : Le sujet commence la phrase.");
});

test("a choice question's hint shows on its own button", async ({ page }) => {
  await openStudio(page, { library: [exercises.blank] });
  await page.getByRole("button", { name: "Reprendre le dernier exercice sauvegardé" }).click();
  await expect(shell(page)).not.toContainText("Pense à la vie hors de la ville.");
  await page.getByRole("button", { name: "Afficher l’indice" }).click();
  await expect(shell(page)).toContainText("Pense à la vie hors de la ville.");
});

test("a failed check keeps the answer and offers another try", async ({ page }) => {
  const seen = await openStudio(page, { verdicts: ["correct"], failCorrections: 1 });
  await create(page).click();
  await (await optionOf(page, "campagne")).click();
  await primary(page).click();
  await expect(page.locator('[data-quiz-alert="grade"]')).toBeVisible();
  await expect(shell(page).getByRole("radio", { checked: true })).toHaveCount(1);
  await page.locator('[data-quiz-alert="grade"]').getByRole("button", { name: "Réessayer" }).click();
  await expect(feedback(page)).toBeVisible();
  expect(seen.filter((entry) => entry.action === "correct")).toHaveLength(2);
});

test("a failed generation says so and leaves the screen as it was", async ({ page }) => {
  await openStudio(page);
  await page.route("**/api/vocabulary/exercise", (route) => route.fulfill({ status: 500, json: { error: "Le service est occupé." } }));
  await create(page).click();
  await expect(page.locator('div.error[role="alert"]')).toBeVisible();
  await expect(shell(page)).toHaveCount(0);
});

for (const type of ["order", "matching", "conversation_gaps", "listen_repeat"] as const) {
  test(`an old saved ${type} exercise opens, is answered by clicking and is sent as the route always took it`, async ({ page }) => {
    const seen = await openStudio(page, { library: [exercises[type]], verdicts: ["correct"] });
    await page.getByRole("button", { name: "Reprendre le dernier exercice sauvegardé" }).click();
    await expect(shell(page)).toHaveAttribute("data-quiz-mode", "practice-immediate");
    // Nothing to type.
    await expect(shell(page).locator("textarea, input[type=text], [contenteditable=true]")).toHaveCount(0);
    const item = exercises[type];
    if (type === "order") for (const word of ["Nous", "aimons", "la", "campagne"]) await page.locator("[data-pool-index]").filter({ hasText: new RegExp(`^${word}$`) }).click();
    if (type === "matching") {
      const pairs = item.pairs as { left: string; right: string }[];
      for (const [index, pair] of pairs.entries()) {
        await page.locator(`[data-clue="${index + 1}"] button`).first().click();
        await page.getByRole("button", { name: new RegExp(`^Mot [A-H] : ${pair.right}`) }).click();
      }
    }
    if (type === "conversation_gaps") for (let gap = 0; gap < 3; gap++) await page.locator("[data-gap-panel]").getByRole("radio").first().click();
    if (type === "listen_repeat") await page.locator("[data-repeat-done]").click();
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
    const sent = seen.find((entry) => entry.action === "correct")!;
    expect(sent.exercise?.type).toBe(type);
    if (type === "order") expect(sent.answer).toBe("Nous aimons la campagne");
    if (type === "matching") expect(JSON.parse(sent.answer!)).toEqual((item.pairs as unknown[]));
    if (type === "conversation_gaps") expect(JSON.parse(sent.answer!)).toEqual([{ id: "g1", answer: "ville" }, { id: "g2", answer: "campagne" }, { id: "g3", answer: "calme" }]);
    if (type === "listen_repeat") expect(sent.answer).toBe("repeated");
    // The route's grade carries this format's key, and its review line reaches the shared results.
    await primary(page).click();
    const results = page.locator("[data-quiz-results]");
    await expect(results.locator("[data-results-score]")).toContainText("1 sur 1");
    await results.locator('[data-results-filter="all"]').click();
    await expect(results.locator(`[data-review-kind="${{ order: "sentence", matching: "pairs", conversation_gaps: "gaps", listen_repeat: "repeat" }[type]}"]`)).toBeVisible();
  });
}

test("an old typed exercise opens to be read, with its model answer, and offers a new one", async ({ page }) => {
  await openStudio(page, { library: [typedOld] });
  await page.getByRole("button", { name: "Reprendre le dernier exercice sauvegardé" }).click();
  await expect(shell(page)).toHaveAttribute("data-quiz-mode", "review");
  await expect(page.locator("[data-exercise-legacy]")).toContainText("We live in the countryside.");
  await expect(page.locator("[data-exercise-legacy]")).toContainText("Nous habitons à la campagne.");
  await expect(shell(page).locator("textarea, input, [contenteditable=true]")).toHaveCount(0);
  await expect(primary(page)).toHaveCount(0);
  await expect(page.locator("[data-exercise-legacy]").getByRole("button", { name: "Nouvel exercice", exact: true })).toBeVisible();
});

test("the route no longer makes or reads typed exercises", async ({ request }) => {
  for (const type of ["typed", "translation", "repair"]) {
    const refused = await request.post("/api/vocabulary/exercise", { data: { action: "generate", provider: "manual", source: "expression", type } });
    expect(refused.ok(), type).toBeFalsy();
  }
});

test("both widths: nothing runs past the page, and controls in one row share one height", async ({ page }) => {
  await openStudio(page, { library: [exercises.blank] });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Reprendre le dernier exercice sauvegardé" }).click();
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await expect(shell(page)).toBeVisible();
    await expectControlRowsMatch(page, 0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

/* ---------------------------------- Essentials ---------------------------------- */

const topic = (id: string) => ESSENTIAL_TOPICS.find((entry) => entry.id === id)!;
async function resetEssentials() {
  await db.practiceSession.deleteMany({ where: { kind: "essentials" } });
  await db.vocabularyEssentialProgress.deleteMany({});
}
async function openEssentials(page: Page, theme = "light") {
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.route(/\/api\/vocabulary\/essentials\/images/, (route) => route.fulfill({ json: { images: [] } }));
  await page.route(/\/api\/vocabulary\/audio/, (route) => route.fulfill({ status: 503, json: { error: "Pas de son dans ces tests." } }));
  await page.goto("/vocabulary?mode=essentials");
}
async function startGuided(page: Page, id: string) {
  // 12.9: Essentials on a side list; a notion opens from the address as from its row.
  await page.goto(`/vocabulary?mode=essentials&topic=${id}`);
  await expect(page.getByRole("heading", { name: topic(id).title })).toBeVisible();
  await page.getByRole("button", { name: /Pratique guidée/ }).click();
  await expect(shell(page)).toBeVisible();
}
async function startedSession() {
  return db.practiceSession.findFirstOrThrow({ where: { kind: "essentials", status: "in_progress" }, include: { answers: true } });
}
type Stored = { id: string; correctIndex: number; options: string[] };
const questionsOf = (json: string) => JSON.parse(json) as Stored[];
async function pickAt(page: Page, index: number) {
  await expect(shell(page).getByRole("radio").first()).toBeVisible();
  await shell(page).getByRole("radio").nth(index).click();
}

test.describe("Essentials", () => {
  test.beforeEach(async () => {
    await resetEssentials();
  });
  // A session left open would make the next spec's Repères page open on a quiz.
  test.afterEach(async () => {
    await resetEssentials();
  });

  test("a guided practice from the lesson page to the shared results, each answer kept by the server as it is checked", async ({ page }) => {
    await openEssentials(page);
    await startGuided(page, "nombres-cardinaux");
    const session = await startedSession();
    const questions = questionsOf(session.questionsJson);
    const total = questions.length;
    await expect(page.locator("[data-quiz-count]")).toHaveText(`Question 1 sur ${total}`);
    await expect(shell(page)).toHaveAttribute("data-quiz-mode", "practice-immediate");
    // Nothing is marked, and nothing is saved, before a check.
    await expect(page.locator('[data-state="right"], [data-state="wrong"]')).toHaveCount(0);
    await pickAt(page, (questions[0].correctIndex + 1) % 4);
    expect(await db.practiceAnswer.count({ where: { sessionId: session.id } })).toBe(0);
    await expect(page.locator("[data-quiz-save-status]")).toHaveCount(0);
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
    await expect(page.locator('[data-state="right"]')).toBeVisible();
    await expect.poll(() => db.practiceAnswer.findMany({ where: { sessionId: session.id } }).then((rows) => rows.map((row) => row.correct))).toEqual([false]);
    // Change it: the server's row changes with it.
    await retry(page).click();
    await expect(feedback(page)).toHaveCount(0);
    await pickAt(page, questions[0].correctIndex);
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
    await expect.poll(() => db.practiceAnswer.findMany({ where: { sessionId: session.id } }).then((rows) => rows.map((row) => row.correct))).toEqual([true]);
    // The others, first wrong then right, to make one wrong answer in the results.
    for (let index = 1; index < total; index++) {
      await page.getByRole("button", { name: "Question suivante", exact: true }).click();
      await expect(page.locator("[data-quiz-count]")).toHaveText(`Question ${index + 1} sur ${total}`);
      await pickAt(page, index === 1 ? (questions[index].correctIndex + 1) % 4 : questions[index].correctIndex);
      await primary(page).click();
      await expect(feedback(page)).toBeVisible();
    }
    await expect(primary(page)).toHaveAttribute("data-quiz-primary", "finish");
    await primary(page).dblclick();
    const results = page.locator("[data-quiz-results]");
    await expect(results.locator("[data-results-score]")).toContainText(`${total - 1} sur ${total}`);
    await expect(results.locator("[data-results-analysis]")).toBeVisible();
    await expect.poll(() => db.practiceSession.findUniqueOrThrow({ where: { id: session.id } }).then((row) => row.status)).toBe("completed");
    const progress = await db.vocabularyEssentialProgress.findUniqueOrThrow({ where: { topicId: "nombres-cardinaux" } });
    expect(progress.lastScore).toBe(total - 1);
    expect(progress.lastQuestionCount).toBe(total);
    // The one wrong answer, with the right one beside it.
    await expect(results.locator("[data-quiz-result-question]")).toHaveCount(1);
    await expect(results.locator("[data-review-verdict]")).toHaveText("Faux");
    await page.getByRole("button", { name: "Retour aux repères" }).click();
    await expect(page.locator('[data-essentials-view="topic"]')).toBeVisible();
    await expect(page.locator("[data-topic-head]")).toContainText(`Dernier résultat : ${total - 1}/${total}`);
  });

  test("reloading in the middle opens where the learner was, with what they answered still marked", async ({ page }) => {
    await openEssentials(page);
    await startGuided(page, "nombres-cardinaux");
    const questions = questionsOf((await startedSession()).questionsJson);
    await pickAt(page, (questions[0].correctIndex + 1) % 4);
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
    await page.getByRole("button", { name: "Question suivante", exact: true }).click();
    await pickAt(page, questions[1].correctIndex);
    await primary(page).click();
    await expect(feedback(page)).toBeVisible();
    await page.reload();
    await expect(shell(page)).toBeVisible();
    await expect(page.locator("[data-quiz-count]")).toHaveText(`Question 3 sur ${questions.length}`);
    await expect(page.locator("main")).toContainText("Une séance est en cours").catch(() => undefined);
    await page.getByRole("button", { name: "Question précédente", exact: true }).click();
    await expect(feedback(page)).toBeVisible();
    await expect(page.locator('[data-state="right"]')).toBeVisible();
    await page.getByRole("button", { name: "Question précédente", exact: true }).click();
    await expect(page.locator('[data-state="wrong"]')).toBeVisible();
    await expect(page.locator('[data-state="right"]')).toBeVisible();
  });

  test("a question not yet answered reaches the page without its key", async ({ page, request }) => {
    await openEssentials(page);
    await startGuided(page, "nombres-cardinaux");
    const reply = await request.get("/api/vocabulary/essentials");
    const active = (await reply.json()).activeSession;
    expect(active.questions.length).toBeGreaterThan(3);
    for (const item of active.questions) {
      expect(item).not.toHaveProperty("correctIndex");
      expect(item).not.toHaveProperty("expectedAnswer");
      expect(item).not.toHaveProperty("explanation");
    }
    const html = await shell(page).innerText();
    const first = questionsOf((await startedSession()).questionsJson)[0] as unknown as { explanation: string };
    expect(html).not.toContain(first.explanation);
  });

  test("closing the session asks first, and writes nothing to the history", async ({ page }) => {
    await openEssentials(page);
    await startGuided(page, "nombres-cardinaux");
    const session = await startedSession();
    await page.getByRole("button", { name: "Fermer la séance", exact: true }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("Fermer cette séance ?");
    await dialog.getByRole("button", { name: "Continuer la séance" }).click();
    await expect(shell(page)).toBeVisible();
    await page.getByRole("button", { name: "Fermer la séance", exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Fermer sans historique" }).click();
    await expect(page.locator('[data-essentials-view="topic"]')).toBeVisible();
    await expect.poll(() => db.practiceSession.findUniqueOrThrow({ where: { id: session.id } }).then((row) => row.status)).toBe("abandoned");
    expect(await db.vocabularyEssentialProgress.count({ where: { lastScore: { not: null } } })).toBe(0);
  });

  test("a failed check says so, keeps the choice, and works on the second try", async ({ page }) => {
    await openEssentials(page);
    await startGuided(page, "nombres-cardinaux");
    const questions = questionsOf((await startedSession()).questionsJson);
    let failed = false;
    await page.route("**/api/vocabulary/essentials", (route) => {
      if (route.request().method() === "POST" && route.request().postDataJSON().action === "answer" && !failed) {
        failed = true;
        return route.fulfill({ status: 500, json: { error: "Le service est occupé." } });
      }
      return route.continue();
    });
    await pickAt(page, questions[0].correctIndex);
    await primary(page).click();
    await expect(page.locator('[data-quiz-alert="grade"]')).toBeVisible();
    await expect(shell(page).getByRole("radio", { checked: true })).toHaveCount(1);
    await page.locator('[data-quiz-alert="grade"]').getByRole("button", { name: "Réessayer" }).click();
    await expect(feedback(page)).toBeVisible();
  });

  test("the position notion keeps its neighbourhood map beside its questions", async ({ page }) => {
    await openEssentials(page);
    await startGuided(page, "espace-positions");
    await expect(page.locator(".essentials-map-panel")).toBeVisible();
  });

  test("both widths: nothing runs past the page, and controls in one row share one height", async ({ page }) => {
    await openEssentials(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await startGuided(page, "nombres-cardinaux");
    for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(size);
      await expect(shell(page)).toBeVisible();
      // On a phone the capsule takes its own line in the framed card: a row with no pill beside it may be absent.
      await expectControlRowsMatch(page, size.width < 500 ? 0 : 1);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
});

/* ---------------------------------- Shots ---------------------------------- */

test.describe("screenshots", () => {
  test.skip(!shots, "only with FRENCHPREP_EXERCISE_SHOTS_DIR");
  for (const theme of ["light", "dark"] as const)
    for (const [label, width, height] of [["desktop-1440", 1440, 900], ["phone-390", 390, 844]] as const)
      test(`${theme} ${label}`, async ({ page }) => {
        test.setTimeout(240_000);
        fs.mkdirSync(shots!, { recursive: true });
        await resetEssentials();
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        const shoot = async (name: string) => {
          await settle(page, theme);
          await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
          await shell(page).first().evaluate((element) => element.scrollIntoView({ block: "start" }));
          await page.evaluate(() => window.scrollBy(0, -80));
          await page.mouse.move(0, 0);
          await page.waitForTimeout(150);
          await page.screenshot({ path: path.join(shots!, `${name}-${label}-${theme}.png`) });
        };
        // The studio: set-up, a choice exercise checked wrong, its results, a build, and an old typed one.
        await openStudio(page, { verdicts: ["incorrect"], library: [typedOld, exercises.order], theme });
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await settle(page, theme);
        await page.mouse.move(0, 0);
        await page.screenshot({ path: path.join(shots!, `studio-setup-${label}-${theme}.png`) });
        await create(page).click();
        await (await optionOf(page, "plage")).click();
        await shoot("studio-question");
        await primary(page).click();
        await expect(feedback(page)).toBeVisible();
        await shoot("studio-checked-wrong");
        await primary(page).click();
        await expect(page.locator("[data-quiz-results]")).toBeVisible();
        await shoot("studio-results");
        for (const [name, library, wanted] of [
          ["studio-build", [typedOld, exercises.order], '[data-format="build"]'],
          ["studio-typed-read-only", [exercises.order, typedOld], "[data-exercise-legacy]"],
        ] as const) {
          await page.evaluate((value) => localStorage.setItem("frenchprep-exercise-library", value), JSON.stringify(library));
          await page.reload();
          await page.getByRole("button", { name: "Reprendre le dernier exercice sauvegardé" }).click();
          await expect(page.locator(wanted)).toBeVisible();
          await shoot(name);
        }
        // Essentials.
        await page.goto("/vocabulary?mode=essentials");
        await startGuided(page, "espace-positions");
        const questions = questionsOf((await startedSession()).questionsJson);
        await shoot("essentials-question");
        await pickAt(page, (questions[0].correctIndex + 1) % 4);
        await primary(page).click();
        await expect(feedback(page)).toBeVisible();
        await shoot("essentials-checked-wrong");
        for (let index = 1; index < questions.length; index++) {
          await page.getByRole("button", { name: "Question suivante", exact: true }).click();
          await pickAt(page, questions[index].correctIndex);
          await primary(page).click();
          await expect(feedback(page)).toBeVisible();
        }
        await primary(page).click();
        await expect(page.locator("[data-quiz-results]")).toBeVisible();
        await shoot("essentials-results");
      });
});
