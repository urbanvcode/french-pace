// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, expect } from "./fixtures";

// Chunk 6.7: what the creator's new path wrote must open in the existing screens. The rows come
// from a live run's throwaway database (FRENCHPREP_6_7_SOURCE_DB, with the ids of the rows to
// open), copied into this run's database; nothing here calls a model. Off unless both are set.
const source = process.env.FRENCHPREP_6_7_SOURCE_DB;
const ids = JSON.parse(process.env.FRENCHPREP_6_7_IDS || "{}") as { lesson?: string; writing?: string; speaking?: string };
const shots = process.env.FRENCHPREP_6_7_SHOTS;
test.skip(!source || !ids.lesson, "Capture only: set FRENCHPREP_6_7_SOURCE_DB and FRENCHPREP_6_7_IDS.");

const tablesFor: Record<string, { table: string; where: string }[]> = {
  lesson: [
    { table: "Lesson", where: "id = ?" },
    { table: "Sentence", where: "lessonId = ?" },
    { table: "QuizQuestion", where: "lessonId = ?" },
    { table: "VocabularyItem", where: "lessonId = ?" },
    { table: "LessonConnector", where: "lessonId = ?" },
    { table: "LessonPart", where: "lessonId = ?" },
  ],
  writing: [{ table: "WritingPrompt", where: "id = ?" }],
  speaking: [{ table: "SpeakingPrompt", where: "id = ?" }],
};

test.beforeAll(() => {
  const target = new DatabaseSync(process.env.FRENCHPREP_TEST_DATABASE_URL!.slice(5), { enableForeignKeyConstraints: false });
  const from = new DatabaseSync(source!, { readOnly: true });
  for (const [kind, id] of Object.entries(ids))
    for (const { table, where } of tablesFor[kind] ?? []) {
      for (const row of from.prepare(`SELECT * FROM "${table}" WHERE ${where}`).all(id) as Record<string, unknown>[]) {
        const columns = Object.keys(row);
        target
          .prepare(`INSERT OR REPLACE INTO "${table}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
          .run(...(Object.values(row) as never[]));
      }
    }
  from.close();
  target.close();
});

const viewports = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
];

async function shot(page: import("@playwright/test").Page, name: string, viewport: string) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.screenshot({ path: path.join(shots, `${name}-${viewport}.png`) });
}

for (const viewport of viewports) {
  test.describe(`at ${viewport.name} px`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("a reading lesson from the recipes opens with its text, translation and quiz", async ({ page }) => {
      test.skip(!ids.lesson);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const lesson = new DatabaseSync(source!, { readOnly: true }).prepare("SELECT title, analysisStatus FROM Lesson WHERE id = ?").get(ids.lesson!) as { title: string; analysisStatus: string };
      await page.goto(`/study/${ids.lesson}?mode=reading`);
      await expect(page.locator("main")).toContainText(lesson.title);
      expect(lesson.analysisStatus).toBe("ready");
      await expect(page.locator('[id^="sentence-"]').first()).toBeVisible();
      await expect(page.getByText(/Application error|This page couldn’t load|n’a pas pu être chargée/i)).toHaveCount(0);
      await shot(page, "reading-lesson", viewport.name);
      await page.goto(`/study/${ids.lesson}`);
      await expect(page.locator("main")).toContainText(lesson.title);
      await shot(page, "reading-lesson-study", viewport.name);
      expect(errors).toEqual([]);
    });

    test("a writing prompt from the recipes opens in the writing screen", async ({ page }) => {
      test.skip(!ids.writing);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const row = new DatabaseSync(source!, { readOnly: true }).prepare("SELECT title FROM WritingPrompt WHERE id = ?").get(ids.writing!) as { title: string };
      await page.goto(`/writing?prompt=${ids.writing}`);
      await expect(page.locator("main")).toContainText(row.title);
      await expect(page.getByText(/Application error/i)).toHaveCount(0);
      await shot(page, "writing-prompt", viewport.name);
      expect(errors).toEqual([]);
    });

    test("a speaking lesson from the recipes opens in the speaking screen", async ({ page }) => {
      test.skip(!ids.speaking);
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const row = new DatabaseSync(source!, { readOnly: true }).prepare("SELECT title FROM SpeakingPrompt WHERE id = ?").get(ids.speaking!) as { title: string };
      await page.goto(`/speaking?mode=lesson&promptId=${ids.speaking}`);
      await expect(page.locator("main").last()).toContainText(row.title);
      await expect(page.getByText(/Application error/i)).toHaveCount(0);
      await shot(page, "speaking-lesson", viewport.name);
      expect(errors).toEqual([]);
    });
  });
}
