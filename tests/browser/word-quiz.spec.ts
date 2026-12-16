// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";

/**
 * Chunk 10.10: a word card's contextual question on the shared quiz shell. The question comes from
 * the card's own route, here replaced by fixed ones, as a model writes them.
 */
const quizzes = [
  {
    questionType: "phrase_completion",
    question: "Je vais ___ mon ami à la gare demain matin.",
    options: ["accompagner", "accomplir", "accorder", "accuser"],
    correctIndex: 0,
    explanation: "Accompagner veut dire aller quelque part avec quelqu’un.",
  },
  {
    questionType: "collocation",
    question: "Quelle expression est naturelle ?",
    options: ["accompagner un projet", "accompagner un orage", "accompagner un mur", "accompagner un four"],
    correctIndex: 0,
    explanation: "On accompagne une personne ou un projet.",
  },
];
let served = 0;
test.beforeEach(async ({ page }) => {
  served = 0;
  await page.addInitScript(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.route("**/api/vocabulary/quiz", (route) => route.fulfill({ json: { quiz: quizzes[served++ % quizzes.length] } }));
});

const card = (page: Page) => page.locator(".word-card-modern");
const solo = (page: Page) => card(page).locator("[data-quiz-mode]");
async function openQuiz(page: Page) {
  await page.goto("/vocabulary?q=accompagner");
  const tile = page.locator(".word-tile-modern").filter({ has: page.getByRole("heading", { name: "accompagner", exact: true }) }).first();
  await tile.click({ position: { x: 12, y: 100 } });
  await card(page).getByRole("tab", { name: "Pratiquer", exact: true }).click();
  // A stored exercise, or none: either way the first question is one the card's route wrote.
  const make = card(page).getByRole("button", { name: /Générer un (nouveau quiz|quiz contextuel) IA/ });
  await make.click();
  await expect(solo(page)).toBeVisible();
  await expect(solo(page)).toContainText("mon ami à la gare");
  await whenHydrated(solo(page));
}
const rows = (page: Page) => solo(page).getByRole("radio");

test("one question: a click marks it with its reason, it can be tried again, and nothing counts or ends", async ({ page }) => {
  await openQuiz(page);
  // One question has no count, no progress, no way on and no results.
  await expect(solo(page).locator("[data-quiz-count], [role=progressbar]")).toHaveCount(0);
  // A click answers at once: there is no « Vérifier », only what to do.
  await expect(solo(page).getByRole("button", { name: "Vérifier" })).toHaveCount(0);
  await expect(solo(page).locator("[data-quiz-primary]")).toHaveText("Choisissez une réponse");
  await expect(solo(page).getByRole("button", { name: /Question (précédente|suivante)/ })).toHaveCount(0);
  await expect(solo(page)).toContainText("Phrase à compléter");

  await rows(page).nth(2).click();
  await expect(solo(page).locator("[data-quiz-feedback]")).toContainText("Accompagner veut dire");
  await expect(solo(page).locator('[data-state="right"]')).toHaveCount(1);
  await expect(solo(page).locator('[data-state="wrong"]')).toHaveCount(1);
  // Nothing can end the quiz: no « Terminer », and Enter does nothing.
  await expect(solo(page).locator("[data-quiz-primary]")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(solo(page).locator("[data-quiz-results]")).toHaveCount(0);
  await expect(solo(page).locator("[data-quiz-feedback]")).toBeVisible();

  await solo(page).getByRole("button", { name: "Réessayer" }).click();
  await expect(solo(page).locator("[data-quiz-feedback]")).toHaveCount(0);
  await rows(page).nth(0).click();
  await expect(solo(page).locator("[data-quiz-feedback]")).toBeVisible();
  await expect(solo(page).locator('[data-state="wrong"]')).toHaveCount(0);
});

test("the number keys answer, and a new question starts clean even when the model repeats the old one", async ({ page }) => {
  await openQuiz(page);
  await page.keyboard.press("1");
  await expect(solo(page).locator("[data-quiz-feedback]")).toBeVisible();
  const make = card(page).getByRole("button", { name: "Générer un nouveau quiz IA" });
  await make.click();
  await expect(solo(page)).toContainText("Quelle expression est naturelle ?");
  await expect(solo(page).locator("[data-quiz-feedback]")).toHaveCount(0);
  await expect(solo(page).getByRole("radio", { checked: true })).toHaveCount(0);
  // The route answers with the first question again: still a fresh, unanswered one.
  await page.unroute("**/api/vocabulary/quiz");
  await page.route("**/api/vocabulary/quiz", (route) => route.fulfill({ json: { quiz: quizzes[1] } }));
  await rows(page).nth(1).click();
  await expect(solo(page).locator("[data-quiz-feedback]")).toBeVisible();
  await make.click();
  await expect(solo(page).locator("[data-quiz-feedback]")).toHaveCount(0);
});

test("a question that can't be written leaves the current one and says so", async ({ page }) => {
  await openQuiz(page);
  await page.unroute("**/api/vocabulary/quiz");
  await page.route("**/api/vocabulary/quiz", (route) => route.fulfill({ status: 503, json: { error: "Quiz indisponible." } }));
  await card(page).getByRole("button", { name: "Générer un nouveau quiz IA" }).click();
  await expect(card(page).getByText("Quiz indisponible.")).toBeVisible();
  await expect(solo(page)).toContainText("mon ami à la gare");
});

test("the card keeps its width and its place, and the quiz fits a phone in both themes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openQuiz(page);
  const before = (await card(page).boundingBox())!;
  await rows(page).nth(2).click();
  await expect(solo(page).locator("[data-quiz-feedback]")).toBeVisible();
  const after = (await card(page).boundingBox())!;
  expect(Math.round(after.width)).toBe(Math.round(before.width));
  expect(Math.round(after.x)).toBe(Math.round(before.x));
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    await page.setViewportSize({ width: 390, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const box = (await solo(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
});

test("screenshots", async ({ page }) => {
  const dir = process.env.FRENCHPREP_WORD_SHOTS_DIR;
  test.skip(!dir, "capture run");
  test.setTimeout(180000);
  for (const [width, theme] of [
    [1440, "light"],
    [1440, "dark"],
    [390, "light"],
    [390, "dark"],
  ] as const) {
    const size = `${width}-${theme}`;
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), theme);
    served = 0;
    await openQuiz(page);
    const shoot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      // Let the step and fade animations finish, so the shot shows what a learner settles on.
      await page.waitForTimeout(900);
      await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
      await solo(page).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${dir}/${name}-${size}.png` });
    };
    await shoot("question");
    await rows(page).nth(2).click();
    await expect(solo(page).locator("[data-quiz-feedback]")).toBeVisible();
    await shoot("question-wrong");
    await solo(page).getByRole("button", { name: "Réessayer" }).click();
    await rows(page).nth(0).click();
    await shoot("question-right");
  }
});
