// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * Chunk 10.10: an article's comprehension questions on the shared quiz shell, through the article's
 * own progress route and database. The study pack is the only thing replaced, as it is written by a
 * model: here it is a fixed one with three questions.
 */
const prefix = `news-quiz-${randomUUID()}`;
const text =
  "La ville prépare de nouveaux espaces pour les habitants. Les équipes travaillent ensemble pour améliorer les déplacements du quotidien. Les associations participent aux discussions et proposent des idées simples pour les rues, les parcs et les transports. Le projet commencera au printemps, quand les premiers travaux pourront s’organiser avec les riverains.";
const pack = {
  keyVocabulary: [],
  connectors: [],
  keyPhrases: [],
  verbs: [],
  grammarPoints: [],
  questions: [
    {
      questionFrench: "Que prépare la ville ?",
      sourceVersion: "both",
      options: ["De nouveaux espaces", "Une compétition", "Un voyage", "Une émission"],
      correctIndex: 0,
      explanation: "La ville prépare de nouveaux espaces pour les habitants.",
      evidenceQuote: "La ville prépare de nouveaux espaces.",
    },
    {
      questionFrench: "Pourquoi les équipes travaillent-elles ensemble ?",
      sourceVersion: "original",
      options: ["Pour gagner un prix", "Pour améliorer les déplacements", "Pour fermer un musée", "Pour changer de maire"],
      correctIndex: 1,
      explanation: "Les équipes travaillent pour améliorer les déplacements du quotidien.",
      evidenceQuote: "pour améliorer les déplacements du quotidien",
    },
    {
      questionFrench: "Quand le projet commencera-t-il ?",
      sourceVersion: "easy",
      options: ["Au printemps", "En hiver", "Demain", "L’an dernier"],
      correctIndex: 0,
      explanation: "Le texte annonce le début du projet au printemps.",
      evidenceQuote: "Le projet commencera au printemps.",
    },
  ],
};
const stories: string[] = [];
const story = async (progress?: { answers?: Record<string, number>; completed?: boolean; score?: number }) => {
  const row = await db.newsStory.create({
    data: {
      sourceKey: "franceinfo",
      sourceName: "franceinfo",
      sourceUrl: `https://www.franceinfo.fr/${prefix}-${stories.length}.html`,
      title: `La ville prépare la suite ${stories.length}`,
      category: "Société",
      excerpt: text.slice(0, 120),
      rawText: text,
      publishedAt: new Date(),
      ...(progress
        ? {
            progress: {
              create: {
                answersJson: JSON.stringify(progress.answers ?? {}),
                completedAt: progress.completed ? new Date() : null,
                quizScore: progress.score ?? null,
                quizTotal: progress.completed ? pack.questions.length : null,
              },
            },
          }
        : {}),
    },
  });
  stories.push(row.id);
  return row.id;
};
test.afterAll(async () => {
  await db.newsStory.deleteMany({ where: { sourceUrl: { contains: prefix } } });
});
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
  await page.route("**/api/easy-news/*/simplification", (route) => route.fulfill({ json: { text, cached: true } }));
  await page.route("**/api/easy-news/*/study-pack", (route) => route.fulfill({ json: { pack, cached: true } }));
  await page.route("**/api/vocabulary/search?**", (route) => route.fulfill({ json: { word: null, matches: [], formAnalysis: null } }));
});

const shell = (page: Page) => page.locator("[data-quiz-mode]");
const count = (page: Page) => page.locator("[data-quiz-count]");
const progress = async (id: string) => db.newsProgress.findUniqueOrThrow({ where: { storyId: id } });
async function open(page: Page, id: string) {
  await page.goto(`/easy-news/${id}`);
  const tabs = page.getByRole("toolbar", { name: "Outils de l’article" });
  await expect(tabs).toBeVisible();
  await tabs.getByRole("button", { name: /Questions/ }).click();
  await expect(shell(page)).toBeVisible();
  await expect(shell(page)).not.toHaveAttribute("data-quiz-phase", "loading");
  await whenHydrated(shell(page));
}
const radios = (page: Page) => shell(page).getByRole("radio");

test("a click marks the question at once, saves it, and the quiz ends on the shared results with the score saved", async ({ page }) => {
  const id = await story();
  await open(page, id);
  await expect(count(page)).toHaveText("Question 1 sur 3");
  await expect(shell(page).locator("textarea, input[type=text], input:not([type])")).toHaveCount(0);
  // The kind of source the question is about stays, as the old card showed it.
  await expect(shell(page)).toContainText("Les deux versions");

  // A wrong click is marked and its reason and proof shown; there is no « Vérifier » and no second try.
  await radios(page).nth(1).click();
  await expect(page.locator("[data-quiz-feedback]")).toContainText("Preuve");
  await expect(page.locator("[data-quiz-feedback]")).toContainText("La ville prépare de nouveaux espaces");
  await expect(shell(page).locator('[data-state="right"]')).toHaveCount(1);
  await expect(shell(page).getByRole("button", { name: "Réessayer" })).toHaveCount(0);
  await expect.poll(async () => (await progress(id)).answersJson).toBe('{"0":1}');
  expect((await progress(id)).completedAt).toBeNull();

  await page.locator('[data-quiz-primary="next"]').click();
  await expect(count(page)).toHaveText("Question 2 sur 3");
  await radios(page).nth(1).click();
  await expect.poll(async () => (await progress(id)).answersJson).toBe('{"0":1,"1":1}');
  await page.locator('[data-quiz-primary="next"]').click();
  await radios(page).nth(0).click();
  await expect.poll(async () => (await progress(id)).answersJson).toBe('{"0":1,"1":1,"2":0}');
  await page.locator('[data-quiz-primary="finish"]').click();

  await expect(page.locator("[data-quiz-results]")).toContainText("2 sur 3");
  const done = await progress(id);
  expect(done.completedAt).not.toBeNull();
  expect([done.quizScore, done.quizTotal]).toEqual([2, 3]);
  // Back on the page later, a finished article opens on its results.
  await page.reload();
  await page.getByRole("toolbar", { name: "Outils de l’article" }).getByRole("button", { name: /Questions/ }).click();
  await expect(page.locator("[data-quiz-results]")).toContainText("2 sur 3");
});

test("an article left half answered opens where it was, with its answers marked", async ({ page }) => {
  const id = await story({ answers: { "0": 0 } });
  await open(page, id);
  await expect(count(page)).toHaveText("Question 2 sur 3");
  await page.getByRole("button", { name: "Question précédente" }).click();
  await expect(count(page)).toHaveText("Question 1 sur 3");
  await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
  await expect(radios(page).nth(0)).toHaveAttribute("aria-checked", "true");
});

test("a finished article opens on its results, and the questions can be read again", async ({ page }) => {
  const id = await story({ answers: { "0": 0, "1": 1, "2": 1 }, completed: true, score: 2 });
  await open(page, id);
  await expect(page.locator("[data-quiz-results]")).toContainText("2 sur 3");
  await expect(page.locator("[data-quiz-results]")).toContainText("Preuve");
  await page.getByRole("button", { name: "Revoir les questions" }).click();
  await expect(count(page)).toHaveText("Question 1 sur 3");
});

test("a save that fails keeps the choice and can be tried again", async ({ page }) => {
  const id = await story();
  let fail = true;
  await page.route("**/api/easy-news/*/progress", (route) => {
    if (route.request().method() === "PATCH" && fail) {
      fail = false;
      return route.fulfill({ status: 503, json: { error: "Enregistrement indisponible." } });
    }
    return route.continue();
  });
  await open(page, id);
  await radios(page).nth(0).click();
  await expect(page.locator('[data-quiz-alert="grade"]')).toBeVisible();
  await expect(radios(page).nth(0)).toHaveAttribute("aria-checked", "true");
  expect((await progress(id).catch(() => null))?.answersJson ?? "{}").toBe("{}");
  await page.locator('[data-quiz-alert="grade"]').getByRole("button", { name: "Réessayer" }).click();
  await expect.poll(async () => (await progress(id)).answersJson).toBe('{"0":0}');
  await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
});

for (const [width, theme] of [
  [390, "light"],
  [390, "dark"],
] as const) {
  test(`the quiz fits at ${width} px in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), theme);
    const id = await story();
    await open(page, id);
    await radios(page).nth(1).click();
    await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("screenshots", async ({ page }) => {
  const dir = process.env.FRENCHPREP_NEWS_SHOTS_DIR;
  test.skip(!dir, "capture run");
  test.setTimeout(180000);
  for (const [width, theme] of [
    [1440, "light"],
    [1440, "dark"],
    [390, "light"],
    [390, "dark"],
  ] as const) {
    const size = `${width}-${theme}`;
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), theme);
    const shoot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      // Let the step and fade animations finish, so the shot shows what a learner settles on.
      await page.waitForTimeout(900);
      await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
      await page.screenshot({ path: `${dir}/${name}-${size}.png` });
    };
    const id = await story();
    await open(page, id);
    await shoot("question");
    await radios(page).nth(1).click();
    await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    await shoot("question-wrong");
    await page.locator('[data-quiz-primary="next"]').click();
    await radios(page).nth(1).click();
    await page.locator('[data-quiz-primary="next"]').click();
    await radios(page).nth(0).click();
    await page.locator('[data-quiz-primary="finish"]').click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
    await shoot("results");
  }
});
