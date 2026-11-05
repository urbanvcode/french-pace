import { test as base, expect } from "@playwright/test";
import { db } from "../../src/lib/db";

export type { Locator, Page } from "@playwright/test";

/**
 * Every browser test starts with an empty AI queue in the isolated database, so jobs
 * left by an earlier test cannot keep the generations dock open over later pages.
 */
export const test = base.extend<{
  cleanAIQueue: void;
  readingStyle: "focus" | "classic";
}>({
  cleanAIQueue: [
    async ({}, use) => {
      await db.practiceSession.deleteMany({
        where: { kind: "ai_request_queue" },
      });
      await db.generationJob.deleteMany({});
      await use();
    },
    { auto: true },
  ],
  // Older layout tests describe the « Classique » reading aids; tests of the
  // « Épuré » style opt in with test.use({ readingStyle: "focus" }).
  readingStyle: ["classic", { option: true }],
  page: async ({ page, readingStyle }, use) => {
    await page.addInitScript((style) => {
      try {
        if (!localStorage.getItem("frenchprep:word-hover-style"))
          localStorage.setItem("frenchprep:word-hover-style", style);
      } catch {}
    }, readingStyle);
    await use(page);
  },
});
export { expect };
