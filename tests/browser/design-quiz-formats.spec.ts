// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";
import { arrangeOrder, buildSentence, check, classifyAll, feedback, fillGaps, matchAll, open, rightTiles, sample } from "./formats-helpers";

/**
 * Screenshots of the 10.3 renderers on /design/quiz/formats, with real stored questions. They run
 * only with FRENCHPREP_FORMATS_SHOTS_DIR:
 *   FRENCHPREP_FORMATS_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-quiz-formats.spec.ts
 * The behaviour tests are in design-quiz-formats-behaviour.spec.ts.
 */
const dir = process.env.FRENCHPREP_FORMATS_SHOTS_DIR;

test.describe("screenshots", () => {
  test.skip(!dir, "capture only, with FRENCHPREP_FORMATS_SHOTS_DIR");
  test.setTimeout(900_000);

  const stages: { name: string; mode: string; only: string | string[]; extra?: string; set?: string; feedback?: boolean; act?: (page: Page) => Promise<void> }[] = [
    { name: "order-start", mode: "practice-immediate", only: "order-4" },
    {
      name: "order-wrong",
      mode: "practice-immediate",
      only: "order-4",
      feedback: true,
      act: async (page) => {
        await arrangeOrder(page, "order-4", true);
        await check(page);
      },
    },
    { name: "classify-answered", mode: "practice-batch", only: "classify-2", act: (page) => classifyAll(page, "classify-2") },
    {
      name: "classify-wrong",
      mode: "practice-immediate",
      only: "classify-2",
      feedback: true,
      act: async (page) => {
        await classifyAll(page, "classify-2", true);
        await check(page);
      },
    },
    {
      name: "match-half",
      mode: "practice-batch",
      only: "match-3",
      act: async (page) => {
        await page.locator('[data-clue="1"] button').first().click();
        await page.locator("[data-word] button").first().click();
      },
    },
    {
      name: "match-wrong",
      mode: "practice-immediate",
      only: "match-5",
      feedback: true,
      act: async (page) => {
        await matchAll(page, "match-5", true);
        await check(page);
      },
    },
    { name: "match-fr-en", mode: "practice-batch", only: "match-fr-en" },
    { name: "gap-conversation", mode: "practice-batch", only: "gap-conversation-named", act: async (page) => page.locator("[data-gap-panel]").getByRole("radio").first().click() },
    { name: "gap-conversation-english", mode: "practice-batch", only: "gap-conversation-plain", extra: "&english=1" },
    { name: "gap-message", mode: "practice-batch", only: "gap-message" },
    { name: "gap-text", mode: "practice-batch", only: "gap-text-title" },
    {
      name: "gap-wrong",
      mode: "practice-immediate",
      only: "gap-conversation-named",
      feedback: true,
      act: async (page) => {
        await fillGaps(page, "gap-conversation-named", true);
        await check(page);
      },
    },
    { name: "build-start", mode: "practice-batch", only: "build-longest" },
    {
      name: "build-half",
      mode: "practice-batch",
      only: "build-punctuation",
      act: async (page) => {
        const order = rightTiles(sample("build-punctuation").tokens, sample("build-punctuation").expectedAnswer);
        for (const index of order.slice(0, 4)) await page.locator(`[data-pool-index="${index}"]`).click();
      },
    },
    {
      name: "build-wrong",
      mode: "practice-immediate",
      only: "build-plain",
      feedback: true,
      act: async (page) => {
        await buildSentence(page, "build-plain", true);
        await check(page);
      },
    },
    { name: "build-listen", mode: "practice-batch", only: "build-listen" },
    { name: "repeat", mode: "practice-immediate", only: "repeat" },
    { name: "repeat-done", mode: "practice-immediate", only: "repeat", act: (page) => page.locator("[data-repeat-done]").click() },
    { name: "legacy-gaps", mode: "review", only: "legacy-gaps", set: "legacy" },
    { name: "legacy-repair", mode: "review", only: "legacy-repair", set: "legacy" },
    { name: "review-order", mode: "review", only: ["order-4", "classify-2"] },
    { name: "review-match", mode: "review", only: ["match-3", "gap-message"] },
    {
      name: "results-views",
      mode: "practice-batch",
      only: "order-4",
      act: async (page) => {
        await arrangeOrder(page, "order-4", true);
        await page.locator("[data-quiz-primary]").click();
        await expect(page.locator('[data-review="order"]')).toBeVisible();
      },
    },
  ];

  for (const theme of ["light", "dark"])
    for (const [label, width, height] of [["desktop", 1440, 900], ["phone", 390, 844]] as const)
      test(`screenshots: ${theme} ${label}`, async ({ page }) => {
        fs.mkdirSync(dir!, { recursive: true });
        await page.setViewportSize({ width, height });
        for (const stage of stages) {
          await open(page, stage.mode, stage.only, stage.extra ?? "", theme, stage.set ?? "all");
          await stage.act?.(page);
          await settle(page, theme);
          await page.mouse.move(0, 0);
          await page.waitForTimeout(400);
          await page.locator("[data-quiz-mode]").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 16));
          await page.waitForTimeout(100);
          if (stage.feedback) await feedback(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
          await page.waitForTimeout(100);
          await page.screenshot({ path: path.join(dir!, `${stage.name}-${theme}-${label}.png`) });
          expect.soft(await lowContrast(page), stage.name).toEqual([]);
        }
      });
});
