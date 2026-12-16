// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { db } from "../../src/lib/db";

// Chunk 7.2: records what every saved lesson shows, so one database can be compared across code
// versions. Off unless FRENCHPREP_LESSON_CAPTURE_OUT names a folder, and meant only for a copy of a
// real database. It is a measuring tool and has no expectations about content.
const out = process.env.FRENCHPREP_LESSON_CAPTURE_OUT;
test.skip(!out, "Capture only: set FRENCHPREP_LESSON_CAPTURE_OUT.");

function record(name: string, value: unknown) {
  mkdirSync(out!, { recursive: true });
  writeFileSync(path.join(out!, `${name}.json`), JSON.stringify(value, null, 2));
}

async function read(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  return {
    text: await page.locator("main").innerText(),
    sentenceIds: await page.locator('[id^="sentence-"]').evaluateAll((all) => all.map((e) => e.id)),
    words: await page.locator(".interactive-word").count(),
  };
}

async function hoverFirstWord(page: Page) {
  const word = page.locator(".interactive-word").first();
  if (!(await word.count())) return null;
  await word.scrollIntoViewIfNeeded();
  await word.hover();
  const tip = page.locator(".interactive-word-hover-tooltip").first();
  await tip.waitFor({ timeout: 8000 }).catch(() => {});
  return { word: await word.innerText(), tipShown: await tip.isVisible().catch(() => false) };
}

test("every saved lesson", async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  // Saving a word asks for its full card; no AI runs here.
  await page.route("**/api/vocabulary/enrich", (route) => route.fulfill({ json: { reused: true } }));
  const lessons = await db.lesson.findMany({ orderBy: { id: "asc" } });
  record("_lessons", lessons.map((l) => ({ id: l.id, status: l.analysisStatus, type: l.sourceType })));
  for (const lesson of lessons) {
    const urls = [`/study/${lesson.id}`];
    if (lesson.sourceType === "generated-reading-exam") {
      urls.push(`/study/${lesson.id}?view=overview`);
      const attempts = await db.practiceSession.findMany({
        where: { reference: lesson.id, NOT: { kind: "reading_exam_set" } },
        orderBy: { id: "asc" },
      });
      for (const attempt of attempts) urls.push(`/study/${lesson.id}?attempt=${attempt.id}`);
    } else {
      urls.push(`/study/${lesson.id}?mode=reading`, `/study/${lesson.id}?mode=listening`);
    }
    const screens = [];
    for (const url of urls) {
      const response = await page.goto(url);
      screens.push({ url, status: response?.status(), ...(await read(page)), hover: await hoverFirstWord(page) });
    }
    // The reading screen with translations on, then the first saveable word saved and reloaded.
    let interaction: unknown = null;
    if (lesson.sourceType !== "generated-reading-exam") {
      await page.goto(`/study/${lesson.id}?mode=reading`);
      await page.waitForLoadState("networkidle").catch(() => {});
      const toggle = page.getByRole("button", { name: /traduction/i }).first();
      if (await toggle.count()) await toggle.click();
      const translations = await page.locator(".translation").allInnerTexts();
      await page.getByRole("button", { name: "Mots de la leçon", exact: true }).click();
      const retain = page.getByRole("button", { name: /^Retenir / }).locator("visible=true").first();
      let saved: string | null = null;
      if (await retain.count()) {
        saved = await retain.getAttribute("aria-label");
        // The real data holds a stopped job whose bar can cover this button at this window size.
        await retain.dispatchEvent("click");
        await expect
          .poll(() => db.vocabularyItem.count({ where: { lessonId: lesson.id, saved: true } }), { timeout: 15000 })
          .toBeGreaterThan(0);
      }
      await page.reload();
      const after = await read(page);
      interaction = {
        translations,
        saved,
        savedCount: await db.vocabularyItem.count({ where: { lessonId: lesson.id, saved: true } }),
        wordsAfter: after.words,
      };
    }
    record(lesson.id, { screens, interaction });
  }
  for (const list of ["/lessons", "/reading", "/listening"]) {
    await page.goto(list);
    record(`list${list.replace("/", "-")}`, await read(page));
  }
  record("_errors", errors);
});
