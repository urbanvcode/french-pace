// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { card } from "../fixtures/vocabulary-card";

/**
 * Review-gate evidence for the home page (Chunk 12.12). Runs only when FRENCHPREP_HOME_SHOTS_DIR
 * is set, and writes outside the repository:
 *   FRENCHPREP_HOME_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/home-capture.spec.ts
 * Each state is shot on glass and on white cards, in light and dark, at 1440 and 390 px.
 */
const dir = process.env.FRENCHPREP_HOME_SHOTS_DIR;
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

const surfaces = [
  { name: "glass", pageGlass: true },
  { name: "cards", pageGlass: false },
] as const;

async function open(
  page: Page,
  theme: (typeof themes)[number],
  size: (typeof sizes)[number],
  pageGlass = true,
) {
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.addInitScript(
    ([theme, pageGlass]) => {
      localStorage.setItem(
        "frenchprep:appearance",
        JSON.stringify({ theme, accent: "green", pageGlass }),
      );
    },
    [theme, pageGlass] as const,
  );
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator(".home-dashboard")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content: "[data-tutor-launcher] { display: none !important; }",
  });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1500);
}

const shot = async (page: Page, name: string) => {
  // The wash is fixed to the window; a shot of the whole page has to stretch it.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.addStyleTag({
    content: `.page-wash { position: absolute !important; height: ${height}px !important; }`,
  });
  await page.screenshot({
    path: path.join(dir!, `${name}.png`),
    fullPage: true,
    animations: "disabled",
  });
};

async function seedMore() {
  const day = await db.scheduleDay.findFirstOrThrow({});
  const items = JSON.parse(day.activitiesJson);
  const more = Array.from({ length: 5 }, (_, index) => ({
    ...items[index % items.length],
    id: `home-capture-more-${index}`,
    title: ["Raconter votre week-end", "Dix mots pour parler du travail", "Comprendre une petite annonce", "Un message sur un répondeur", "Les pronoms y et en"][index],
    checked: false,
  }));
  await db.scheduleDay.update({
    where: { id: day.id },
    data: { activitiesJson: JSON.stringify([...items, ...more]) },
  });
}

test.beforeAll(() => fs.mkdirSync(dir!, { recursive: true }));
test.beforeEach(clear);
test.afterAll(clear);

const quietNews = (page: Page) =>
  page.route("**/api/easy-news", (route) => route.fulfill({ status: 200, json: {} }));

for (const surface of surfaces)
  for (const theme of themes)
    for (const size of sizes) {
      const name = (state: string) => `${surface.name}-${state}-${theme}-${size.name}`;
      const go = (page: Page) => open(page, theme, size, surface.pageGlass);

      test(`${surface.name} full ${theme} ${size.name}`, async ({ page }) => {
        await seedWords();
        await seedPlan(2);
        await seedNews();
        await seedActivity();
        await go(page);
        await page.screenshot({ path: path.join(dir!, `${name("first")}.png`) });
        await shot(page, name("full"));
      });

      test(`${surface.name} progress open ${theme} ${size.name}`, async ({ page }) => {
        await seedWords();
        await seedPlan(2);
        await seedNews();
        await seedActivity();
        await go(page);
        await page.getByRole("region", { name: "Statistiques d’apprentissage" }).locator("summary").click();
        await page.waitForTimeout(300);
        await shot(page, name("progress-open"));
      });

      test(`${surface.name} empty ${theme} ${size.name}`, async ({ page }) => {
        await quietNews(page);
        await go(page);
        await shot(page, name("empty"));
      });

      test(`${surface.name} many ${theme} ${size.name}`, async ({ page }) => {
        await seedWords();
        await seedPlan(2);
        await seedMore();
        await seedNews();
        await seedActivity();
        await go(page);
        await shot(page, name("many"));
      });

      test(`${surface.name} finished ${theme} ${size.name}`, async ({ page }) => {
        await seedWords();
        await seedPlan(4);
        await seedNews();
        await go(page);
        await shot(page, name("finished"));
      });

      test(`${surface.name} no word ${theme} ${size.name}`, async ({ page }) => {
        await seedPlan(2);
        await seedNews();
        await go(page);
        await shot(page, name("no-word"));
      });

      test(`${surface.name} no news ${theme} ${size.name}`, async ({ page }) => {
        await seedWords();
        await seedPlan(2);
        await quietNews(page);
        await go(page);
        await shot(page, name("no-news"));
      });

      test(`${surface.name} first wait ${theme} ${size.name}`, async ({ page }) => {
        await seedWords();
        await seedPlan(1);
        // No edition at all and a request that never answers: the news panel shows its waiting row.
        await page.route("**/api/easy-news", () => new Promise(() => {}));
        await go(page);
        await shot(page, name("loading"));
      });

      test(`${surface.name} errors ${theme} ${size.name}`, async ({ page }) => {
        await seedWords();
        await seedPlan(0);
        await page.route("**/api/easy-news", (route) => route.fulfill({ status: 500, body: "{}" }));
        await page.route("**/api/schedule/*/day", (route) => route.fulfill({ status: 500, body: "{}" }));
        await go(page);
        await page.getByRole("button", { name: /^Terminer :/ }).first().click();
        await expect(page.getByText("Impossible d’enregistrer")).toBeVisible();
        await page.waitForTimeout(300);
        await shot(page, name("errors"));
      });
    }

/** About 14 seconds of the page: it opens, the word is heard, the day moves on and finishes. */
test("home video", async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  await seedWords();
  await seedPlan(2);
  await seedNews();
  await seedActivity();
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: path.join(dir!, "raw"), size: { width: 1440, height: 900 } },
  });
  await context.addInitScript(() => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green" }));
  });
  const page = await context.newPage();
  await page.route("**/api/schedule/*/day", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
  // Sound is out of the picture here: a short, silent answer.
  await page.route("**/api/tts**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "audio/wav",
      body: Buffer.concat([
        Buffer.from("RIFF", "ascii"),
        Buffer.from([36, 0x7d, 0, 0]),
        Buffer.from("WAVEfmt ", "ascii"),
        Buffer.from([16, 0, 0, 0, 1, 0, 1, 0, 0x40, 0x1f, 0, 0, 0x40, 0x1f, 0, 0, 1, 0, 8, 0]),
        Buffer.from("data", "ascii"),
        Buffer.from([0, 0x7d, 0, 0]),
        Buffer.alloc(32000, 128),
      ]),
    }),
  );
  await page.goto("/");
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.waitForTimeout(2600);
  const plan = page.getByRole("region", { name: "Programme du jour" });
  await page.getByRole("button", { name: /^Écouter/ }).click();
  await page.waitForTimeout(2600);
  await plan.getByRole("button", { name: /^Terminer :/ }).first().click();
  await page.waitForTimeout(2800);
  await plan.getByRole("button", { name: /^Terminer :/ }).first().click();
  await page.waitForTimeout(3600);
  await page.getByRole("region", { name: "Statistiques d’apprentissage" }).locator("summary").click();
  await page.waitForTimeout(1600);
  const video = page.video();
  await context.close();
  await video?.saveAs(path.join(dir!, "home.webm"));
  await video?.delete();
});

test("home moments", async ({ page }) => {
  await seedWords();
  await seedPlan(2);
  await seedNews();
  await page.route("**/api/schedule/*/day", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
  await open(page, "light", sizes[0]);
  const plan = page.getByRole("region", { name: "Programme du jour" });
  const frame = (name: string) =>
    page.screenshot({ path: path.join(dir!, `moment-${name}.png`), animations: "allow" });
  await plan.getByRole("button", { name: /^Terminer :/ }).first().click();
  await page.waitForTimeout(350);
  await frame("tick-early");
  await page.waitForTimeout(500);
  await frame("tick-late");
  await page.waitForTimeout(2200);
  await plan.getByRole("button", { name: /^Terminer :/ }).first().click();
  await page.waitForTimeout(500);
  await frame("finish-early");
  await page.waitForTimeout(800);
  await frame("finish-late");
});

test("home create menu and the setting", async ({ page }) => {
  await seedWords();
  await seedPlan(1);
  await open(page, "light", sizes[0]);
  await page.getByRole("button", { name: "Créer une activité ou une leçon" }).hover();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(dir!, "glass-create-menu-light-1440.png"), animations: "disabled" });
  await page.goto("/settings");
  await page.locator("[data-frost-setting]").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(dir!, "setting-light-1440.png"), animations: "disabled" });
});
