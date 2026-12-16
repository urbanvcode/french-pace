// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test as base, expect } from "@playwright/test";
import { db } from "../../src/lib/db";

export type { Locator, Page } from "@playwright/test";
import type { Locator } from "@playwright/test";

/**
 * Waits until React has taken over the element. The server sends the page before its scripts
 * run: a click made in that gap is queued and replayed (unless the page re-renders first), but a
 * hover or a pointer move is simply dropped, and the pointer is already inside the element when
 * the handlers arrive, so no second « enter » is ever sent. Use it before a hover, or a click
 * on a button whose handler matters, as the first step after loading a page.
 */
export async function whenHydrated(locator: Locator) {
  await expect
    .poll(
      () =>
        locator
          .first()
          .evaluate((el) => Object.keys(el).some((key) => key.startsWith("__reactProps$"))),
      { message: "the element is not yet controlled by React" },
    )
    .toBe(true);
}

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
    // The server sends the page before its scripts run, and a hover or a click in that gap is
    // dropped. The app writes the saved preferences onto the page (the text size among them) in
    // its first effects, so once that is there React has taken over: every spec then starts
    // from a page that answers. Bounded and never failing, so a page without the app's layout
    // (or a test that leaves at once) behaves as before.
    const settled = () =>
      page
        .waitForFunction(() => document.documentElement.dataset.textSize !== undefined, undefined, {
          timeout: 15000,
        })
        .catch(() => undefined);
    const goto = page.goto.bind(page);
    page.goto = async (...args: Parameters<typeof goto>) => {
      const response = await goto(...args);
      await settled();
      return response;
    };
    const reload = page.reload.bind(page);
    page.reload = async (...args: Parameters<typeof reload>) => {
      const response = await reload(...args);
      await settled();
      return response;
    };
    await use(page);
  },
});
export { expect };
