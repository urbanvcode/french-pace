import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { card } from "../fixtures/vocabulary-card";

/**
 * Review-gate evidence for the home page (Chunk 12.12). Runs only when FRENCHPREP_HOME_SHOTS_DIR
 * is set, and writes outside the repository:
 *   FRENCHPREP_HOME_SHOTS_DIR=... FRENCHPREP_HOME_LABEL=before|after \
 *     node scripts/run-isolated-tests.mjs browser tests/browser/home-capture.spec.ts
 * Each state is shot in light and dark, at 1440 and 390 px.
 */
const dir = process.env.FRENCHPREP_HOME_SHOTS_DIR;
const label = process.env.FRENCHPREP_HOME_LABEL || "after";
test.skip(!dir, "Set FRENCHPREP_HOME_SHOTS_DIR to capture the home page.");

const themes = ["light", "dark"] as const;
const sizes = [
  { name: "1440", width: 1440, height: 1000 },
  { name: "390", width: 390, height: 844 },
] as const;

const wordNames = ["un échange", "la réussite", "s’épanouir", "un défi"];

async function clear() {
  await db.scheduleDay.deleteMany({});
  await db.studySchedule.deleteMany({});
  await db.vocabularyItem.deleteMany({});
  await db.newsEdition.deleteMany({});
  await db.newsStory.deleteMany({});
  await db.practiceAnswer.deleteMany({});
  await db.practiceSession.deleteMany({});
  await db.writingSubmission.deleteMany({});
  await db.writingPrompt.deleteMany({});
}

async function seedWords() {
  const past = new Date(Date.now() - 86_400_000);
  for (const [index, french] of wordNames.entries()) {
    const detail = card(french, "nom");
    await db.vocabularyItem.create({
      data: {
        french,
        english: ["an exchange", "success", "to flourish", "a challenge"][index],
        definitionFrench: detail.definitionFrench,
        partOfSpeech: "nom",
        cefrLevel: "B2",
        contextSentence: "Cette réussite change tout pour nous.",
        saved: true,
        normalizedKey: `home-${index}`,
        detailsJson: JSON.stringify({
          ...detail,
          synonyms: [
            { form: "amélioration", partOfSpeech: "nom", english: "improvement", distinction: "Plus général." },
            { form: "progrès", partOfSpeech: "nom", english: "progress", distinction: "Plus abstrait." },
          ],
          antonyms: [
            { form: "recul", partOfSpeech: "nom", english: "setback", distinction: "Le contraire." },
          ],
        }),
        nextReviewDate: past,
      },
    });
  }
}

async function seedPlan(checked = 1) {
  const dateKey = localDate(new Date());
  const items = [
    ["reading", "Lire un article sur la mobilité", 20],
    ["listening", "Écouter une conversation au marché", 15],
    ["grammar", "Réviser le passé composé", 10],
    ["writing", "Écrire un message à un voisin", 25],
  ] as const;
  await db.studySchedule.create({
    data: {
      title: "Parcours de la semaine",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: dateKey,
      endDate: dateKey,
      profileJson: "{}",
      summaryJson: "{}",
      active: true,
      days: {
        create: {
          dateKey,
          weekNumber: 1,
          dayLabel: "Séance",
          totalMinutes: 70,
          activitiesJson: JSON.stringify(
            items.map(([skill, title, minutes], index) => ({
              id: `home-capture-${index}`,
              skill,
              title,
              minutes,
              cefrLevel: "B1",
              guidance: "Une courte séance pour garder le rythme.",
              checked: index < checked,
            })),
          ),
        },
      },
    },
  });
}

async function seedNews(dateKey = localDate(new Date())) {
  const stories = [
    ["Les trains reprennent leur rythme", "franceinfo", "Société"],
    ["Un festival de cinéma s’ouvre à Lyon", "RFI", "Culture"],
    ["La météo change pour le week-end", "franceinfo", "Météo"],
  ];
  const edition = await db.newsEdition.create({ data: { dateKey } });
  for (const [index, [title, sourceName, category]] of stories.entries()) {
    const story = await db.newsStory.create({
      data: {
        sourceKey: sourceName.toLowerCase(),
        sourceName,
        sourceUrl: `https://example.test/home-capture/${dateKey}/${index}`,
        title,
        category,
        // A tiny neutral picture on the lead story only; the others show the fallback tile.
        imageUrl:
          index === 0
            ? "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><rect width='160' height='160' fill='%23b8b9c9'/></svg>"
            : null,
      },
    });
    await db.newsEditionStory.create({
      data: { editionId: edition.id, storyId: story.id, position: index },
    });
  }
}

async function seedActivity() {
  await db.practiceSession.create({
    data: {
      kind: "vocabulary",
      reference: "revision",
      questionsJson: "[]",
      questionCount: 12,
      status: "in_progress",
      metaJson: JSON.stringify({ topicTitles: ["Le travail"] }),
    },
  });
  await db.practiceSession.create({
    data: {
      kind: "grammar",
      reference: "revision",
      questionsJson: "[]",
      questionCount: 10,
      score: 8,
      status: "completed",
      completedAt: new Date(Date.now() - 3_600_000),
      metaJson: JSON.stringify({ topicTitles: ["Le passé composé"] }),
    },
  });
  const prompt = await db.writingPrompt.create({
    data: {
      promptType: "tcf_task1",
      title: "Un message à un voisin",
      instructions: "Écrivez un court message.",
    },
  });
  await db.writingSubmission.create({
    data: {
      promptId: prompt.id,
      userText: "Bonjour, je vous écris pour vous prévenir.",
      wordCount: 8,
      estimatedCefr: "B1",
      estimatedNclc: 6,
      scoreGrammar: 70,
      scoreVocabulary: 68,
      scoreCoherence: 72,
      feedbackJson: "{}",
      submittedAt: new Date(Date.now() - 86_400_000),
    },
  });
}

async function open(page: Page, theme: (typeof themes)[number], size: (typeof sizes)[number]) {
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.addInitScript((theme) => {
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme, accent: "green" }),
    );
  }, theme);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator(".home-dashboard")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content: "[data-tutor-launcher] { display: none !important; }",
  });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
}

const shot = (page: Page, state: string, theme: string, size: string) =>
  page.screenshot({
    path: path.join(dir!, `${label}-${state}-${theme}-${size}.png`),
    fullPage: true,
    animations: "disabled",
  });

test.beforeAll(() => fs.mkdirSync(dir!, { recursive: true }));
test.beforeEach(clear);
test.afterAll(clear);

for (const theme of themes)
  for (const size of sizes) {
    test(`home full ${theme} ${size.name}`, async ({ page }) => {
      await seedWords();
      await seedPlan(2);
      await seedNews();
      await seedActivity();
      await open(page, theme, size);
      await shot(page, "full", theme, size.name);
    });

    test(`home empty ${theme} ${size.name}`, async ({ page }) => {
      await page.route("**/api/easy-news", (route) =>
        route.fulfill({ status: 500, body: "{}" }),
      );
      await open(page, theme, size);
      await shot(page, "empty", theme, size.name);
    });

    test(`home loading ${theme} ${size.name}`, async ({ page }) => {
      await seedWords();
      await seedPlan(0);
      await seedNews("2020-01-01");
      // The headlines request never answers, so the page stays in its waiting state.
      await page.route("**/api/easy-news", () => new Promise(() => {}));
      await open(page, theme, size);
      await shot(page, "loading", theme, size.name);
    });

    test(`home first wait ${theme} ${size.name}`, async ({ page }) => {
      await seedWords();
      await seedPlan(1);
      // No edition at all and a request that never answers: the news panel shows its waiting row.
      await page.route("**/api/easy-news", () => new Promise(() => {}));
      await open(page, theme, size);
      await shot(page, "first-wait", theme, size.name);
    });

    test(`home errors ${theme} ${size.name}`, async ({ page }) => {
      await seedWords();
      await seedPlan(0);
      await page.route("**/api/easy-news", (route) =>
        route.fulfill({ status: 500, body: "{}" }),
      );
      await page.route("**/api/schedule/*/day", (route) =>
        route.fulfill({ status: 500, body: "{}" }),
      );
      await open(page, theme, size);
      await page.getByRole("button", { name: /^Terminer :/ }).first().click();
      await expect(page.getByText("Impossible d’enregistrer")).toBeVisible();
      await page.waitForTimeout(300);
      await shot(page, "errors", theme, size.name);
    });
  }

test("home create menu", async ({ page }) => {
  await seedWords();
  await seedPlan(1);
  await open(page, "light", sizes[0]);
  await page.getByRole("button", { name: "Créer une activité ou une leçon" }).hover();
  await page.waitForTimeout(400);
  await page.screenshot({
    path: path.join(dir!, `${label}-create-menu-light-1440.png`),
    animations: "disabled",
  });
});
