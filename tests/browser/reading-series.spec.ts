// The reading series screen (12.4, "keep layout, restyle"): the start panel, the player with the text
// beside its question, an answer chosen and corrected, the question map, the result's training cards
// and actions, and « Mes tentatives », under the shared design rules, in light and dark, at every width
// the language checks, with text contrast of at least 4.5 and no sideways scroll. The bilan itself
// (ExamResults) belongs to the quiz-results chunk and is left out of the scope here.
import { db } from "../../src/lib/db";
import { test, expect, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { createReadingSet, readingConfig, readingUnits } from "../fixtures/exam-session";

const config = readingConfig();
const SCREEN = "[data-reading-series]";
const WIDTHS = [1440, 1024, 768, 664, 390] as const;

async function contrastIn(page: Page, scope: string[]) {
  const low = (await measureTextContrast(page, scope)).filter((r) => r.ratio < r.needs);
  expect(low, JSON.stringify(low)).toEqual([]);
}

async function noSidewaysScroll(page: Page) {
  const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(scroll).toBeLessThanOrEqual(width);
}

async function useTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
}

for (const theme of ["light", "dark"] as const) {
  test(`the start panel and attempts follow the language at every width, in ${theme}`, async ({ page }) => {
    await useTheme(page, theme);
    const lessonId = await createReadingSet(db, config, readingUnits(config));
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/study/${lessonId}?mode=reading`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("button", { name: "Commencer ou reprendre" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Mes tentatives" })).toBeVisible();
      await expectConformance(page, [SCREEN], [{ name: `start at ${width}` }]);
      await contrastIn(page, [SCREEN]);
      await noSidewaysScroll(page);
    }
  });

  test(`the player, a corrected answer and the result follow the language, in ${theme}`, async ({ page }) => {
    await useTheme(page, theme);
    const lessonId = await createReadingSet(db, config, readingUnits(config));
    await page.goto(`/study/${lessonId}?mode=reading`);
    await page.getByRole("button", { name: "Commencer ou reprendre" }).click();
    const options = page.getByRole("radiogroup", { name: "Choisir une réponse" }).getByRole("radio");
    await expect(options).toHaveCount(4);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await expectConformance(page, [SCREEN], [{ name: `player at ${width}` }]);
      await contrastIn(page, [SCREEN]);
      await noSidewaysScroll(page);
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // Chosen: the reading colour, never charcoal.
    await options.nth(1).click();
    await expect(options.nth(1)).toHaveAttribute("aria-checked", "true");
    await expect(options.nth(1)).toHaveAttribute("data-state", "picked");

    // Corrected at once: the verdict, the expected answer and its proof.
    await page.getByRole("button", { name: "Correction immédiate" }).click();
    await expect(page.getByText(/Bonne réponse|À revoir/).first()).toBeVisible();
    await expectConformance(page, [SCREEN], [{ name: "corrected" }]);
    await contrastIn(page, [SCREEN]);

    // Flag and the map.
    await page.getByRole("button", { name: "À revoir" }).click();
    await expect(page.getByRole("button", { name: "Signalée", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("tab", { name: /Signalées/ }).click();
    await expect(page.getByRole("button", { name: /Question 1, signalée/ })).toBeVisible();

    // The clock and the actions beside it share one height.
    const heights = await page.locator("[data-exam-timer]").evaluate((timer) =>
      [...timer.parentElement!.children].map((el) => Math.round(el.getBoundingClientRect().height)),
    );
    expect(new Set(heights).size, JSON.stringify(heights)).toBe(1);

    // Finished: the shared confirmation, then the training cards, actions and attempts.
    await page.getByRole("button", { name: "Terminer l’épreuve" }).click();
    await page.getByRole("button", { name: "Valider mes réponses" }).click();
    await expect(page.getByText("Votre épreuve est terminée")).toBeVisible();
    await expect(page.getByRole("button", { name: "Refaire cette épreuve" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Mes tentatives" })).toBeVisible();
    const resultScope = ["[data-reading-results]", "[aria-label='Navigation des questions']"];
    await expectConformance(page, resultScope, [{ name: "result" }]);
    await contrastIn(page, resultScope);
    await page.setViewportSize({ width: 390, height: 900 });
    await noSidewaysScroll(page);
  });
}

test("reduced motion: the answers and the map still look finished, with nothing moving", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const lessonId = await createReadingSet(db, config, readingUnits(config));
  await page.goto(`/study/${lessonId}?mode=reading`);
  await page.getByRole("button", { name: "Commencer ou reprendre" }).click();
  const option = page.getByRole("radiogroup", { name: "Choisir une réponse" }).getByRole("radio").first();
  await expect(option).toBeVisible();
  // The language's reduced motion keeps a short fade on arrival, then everything is in place.
  await expect.poll(() => option.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  const transition = await option.evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(transition.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
});
