// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";

/** The lesson dialog's quiz with its route answered by hand, for corrections the seed set doesn't hold. */
const lesson = "/grammar/cmuwi4oma000pk6v45gpakjby";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("grammar-lesson-view", "full"));
});

async function open(page: Page) {
  await page.goto(lesson);
  await page.locator(".grammar-v3-start-set").first().click();
  await page.getByRole("button", { name: "Commencer la série", exact: true }).click();
  return page.locator("dialog[open]");
}

test("a listening build keeps its answer back and has one way to hear it", async ({ page }) => {
  const answer = "Il faut que vous soyez ponctuels.";
  const question = {
    id: "listen-tiles",
    responseType: "tiles",
    question: `Réorganisez les mots pour exprimer une volonté en écoutant la consigne : '${answer}'`,
    questionEnglish: "Reorder the words to express a necessity while listening to the audio.",
    audioText: answer,
    tokens: ["vous", "que", "ponctuels.", "Il", "soyez", "faut"],
    options: [],
  };
  await page.route("**/api/practice**", (route) =>
    route.fulfill({ json: { id: "mock-listen-tiles", questions: [question] } }),
  );
  const dialog = await open(page);
  const body = dialog.locator("[data-quiz-question]");
  await expect(body).toContainText("Réorganisez les mots");
  await expect(body).not.toContainText(answer);
  await expect(dialog.locator("[data-format-sentence]")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Écouter la phrase", exact: true })).toHaveCount(1);
  await expect(dialog.getByText(question.questionEnglish)).toHaveCount(0);
  await dialog.getByRole("button", { name: "Afficher la traduction", exact: true }).click();
  await expect(dialog.getByText(question.questionEnglish)).toBeVisible();
});

test("an old typed question can only be read: no field, no check, and the next one is free", async ({ page }) => {
  const questions = [
    { id: "typed-gap", responseType: "text", question: "Il faut que nous ____ (prendre) le train de 8h pour arriver à l'heure.", options: [] },
    { id: "typed-long", responseType: "text", questionType: "transformation", question: "Transformez cette phrase en utilisant 'si bien que' : Il a travaillé énormément.", options: [] },
    { id: "listen", responseType: "listening_gaps", question: "Écoutez et remplissez les trous.", sentenceTemplate: "{{b1}} il a plu.", blanks: [{ id: "b1" }], options: [], audioText: "Puisqu’il a plu." },
  ];
  const posts: unknown[] = [];
  await page.route("**/api/practice**", (route) => {
    const body = route.request().method() === "POST" ? route.request().postDataJSON() : {};
    if (body.action === "answer") posts.push(body);
    return route.fulfill({ json: { id: "mock-typed", questions } });
  });
  const dialog = await open(page);
  for (const [index] of questions.entries()) {
    await expect(dialog.locator("[data-quiz-count]")).toHaveText(`Question ${index + 1} sur 3`);
    await expect(dialog.locator('[data-format="legacyTyped"]')).toContainText("Question à réponse écrite");
    await expect(dialog.locator("[data-quiz-question] textarea, [data-quiz-question] input")).toHaveCount(0);
    await expect(dialog.locator('[data-quiz-primary="check"]')).toHaveCount(0);
    if (index < questions.length - 1) await dialog.getByRole("button", { name: "Question suivante", exact: true }).click();
  }
  await dialog.locator('[data-quiz-primary="finish"]').click();
  await expect(dialog.locator('[data-results-score="none"]')).toContainText("Score indisponible");
  expect(posts).toEqual([]);
});

test("a correction shows the mistake, the right sentence and its translation inside the dialog", async ({ page }) => {
  const question = {
    id: "fix",
    responseType: "tiles",
    question: "Construisez la phrase avec les mots.",
    tokens: ["Il", "est", "que", "il", "fatigué"],
    options: [],
    questionEnglish: "Hidden English question",
  };
  await page.route("**/api/practice**", (route) => {
    const body = route.request().method() === "POST" ? route.request().postDataJSON() : {};
    return route.fulfill({
      json:
        body.action === "answer"
          ? {
              correct: false,
              verdict: "incorrect",
              correctIndex: 0,
              mistakeText: "que il",
              expectedAnswer: "Il est fatigué.",
              correctedSentence: "Il est si fatigué qu’il dort.",
              correctionNote: "Une note de correction.",
              explanation: "Devant il, l’élision est obligatoire : qu’il.",
              explanationEnglish: "Hidden English explanation",
              score: 0,
              answered: 1,
              total: 1,
            }
          : { id: "mock-fix", questions: [question] },
    });
  });
  const dialog = await open(page);
  for (const word of ["Il", "est", "que", "il", "fatigué"])
    await dialog.locator("[data-build-pool]").getByRole("button", { name: word, exact: true }).first().click();
  await dialog.locator('[data-quiz-primary="check"]').click();
  const feedback = dialog.locator("[data-quiz-feedback]");
  await expect(feedback).toContainText("Faux");
  await expect(feedback).toContainText("élision est obligatoire");
  await expect(feedback.locator("mark")).toHaveText("que il");
  await expect(feedback.locator("[data-practice-corrected]")).toContainText("Il est si fatigué qu’il dort.");
  await expect(feedback.getByRole("button", { name: "Écouter la phrase correcte", exact: true })).toBeVisible();
  await expect(feedback).toContainText("Une note de correction.");
  await expect(dialog.getByText("Hidden English explanation", { exact: true })).toHaveCount(0);
  await feedback.getByRole("button", { name: "Afficher la traduction", exact: true }).click();
  await expect(feedback.getByText("Hidden English explanation", { exact: true })).toBeVisible();
});

test("a wrong match marks each pair, the record comes back, and starting over asks the route again", async ({ page }) => {
  const question = {
    id: "match",
    responseType: "matching",
    question: "Associez les situations aux connecteurs.",
    matchLeft: ["Cause évidente", "Événement négatif"],
    matchRight: ["puisque", "à cause de"],
    options: [],
  };
  const second = { ...question, id: "match-2", question: "Associez encore." };
  let starts = 0;
  await page.route("**/api/practice**", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { id: "mock", questions: [question, second] } });
    const body = route.request().postDataJSON();
    if (body.action === "start") {
      starts++;
      return route.fulfill({ json: { id: "mock", questions: [question, second] } });
    }
    return route.fulfill({
      json: {
        correct: false,
        verdict: "incorrect",
        correctIndex: 0,
        correctedQuestion: {
          ...question,
          pairs: [
            { left: "Cause évidente", right: "puisque" },
            { left: "Événement négatif", right: "à cause de" },
          ],
        },
        explanation: "Une cause explique le résultat.",
        score: 0,
        answered: 1,
        total: 2,
      },
    });
  });
  const dialog = await open(page);
  await dialog.locator('[data-clue="1"] button').first().click();
  await dialog.locator("[data-word]").filter({ hasText: "à cause de" }).locator("button").first().click();
  await dialog.locator('[data-clue="2"] button').first().click();
  await dialog.locator("[data-word]").filter({ hasText: "puisque" }).locator("button").first().click();
  await dialog.locator('[data-quiz-primary="check"]').click();
  await expect(dialog.locator("[data-clue-expected]")).toHaveText(["Bonne association : puisque", "Bonne association : à cause de"]);
  await expect(dialog).toContainText("Vos associations");
  await page.reload();
  await expect(page.locator("dialog[open] [data-clue-expected]")).toHaveCount(2);
  const reopened = page.locator("dialog[open]");
  await reopened.getByRole("button", { name: "Fermer la série", exact: true }).click();
  await page.locator(".grammar-v3-redo-set").first().click();
  await expect(reopened.locator("[data-clue-expected]")).toHaveCount(0);
  await expect(reopened.locator("[data-quiz-count]")).toHaveText("Question 1 sur 2");
  expect(starts).toBe(2);
});
