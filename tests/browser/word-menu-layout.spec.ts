// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  installGrammarFixture,
  grammarFixtureId,
} from "./isolated-grammar-fixture";
import { test, expect } from "./fixtures";
installGrammarFixture();

test("word menu fits short and mobile viewports after content grows", async ({
  page,
}) => {
  await page.route("**/api/vocabulary/search?**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 150));
    return route.fulfill({
      json: {
        word: {
          id: "layout-test",
          french: "comprendre",
          english: "understand",
          cefrLevel: "B1",
          definitionFrench: "Une explication complète et utile. ".repeat(35),
          partOfSpeech: "verbe",
          detailsJson: null,
        },
        matches: [],
      },
    });
  });
  await page.goto(`/grammar/${grammarFixtureId}`);
  await expect(
    page.getByRole("tab", { name: "La règle", exact: true }),
  ).toBeEnabled();
  for (const viewport of [
    { width: 1100, height: 500 },
    { width: 390, height: 600 },
    { width: 390, height: 340 },
  ]) {
    await page.setViewportSize(viewport);
    await page.locator("#regle .interactive-word").first().click();
    const menu = page.locator(".global-word-menu");
    await expect(menu).toContainText("Une explication complète et utile.");
    await expect
      .poll(async () =>
        menu.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return (
            rect.left >= 11 &&
            rect.top >= 11 &&
            rect.right <= innerWidth - 11 &&
            rect.bottom <= innerHeight - 11
          );
        }),
      )
      .toBe(true);
    await menu
      .getByRole("button", { name: "Demander au tuteur", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      menu.getByRole("button", { name: "Demander au tuteur", exact: true }),
    ).toBeInViewport();
    await page.screenshot({
      path: `test-results/word-menu-${viewport.width}-${viewport.height}.png`,
    });
    await page.mouse.click(viewport.width - 2, 2);
    await expect(menu).toHaveCount(0);
  }
});

test("rule translation and help buttons share a centered header row", async ({
  page,
}) => {
  await page.goto(`/grammar/${grammarFixtureId}`);
  const header = page.locator("#regle .grammar-v3-heading-actions");
  const translation = header.getByRole("button", {
    name: "Voir la traduction anglaise",
    exact: true,
  });
  await expect(translation).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const difference = await header.evaluate((element) => {
      const buttons = Array.from(element.querySelectorAll("button"));
      const positions = buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        return rect.top + rect.height / 2;
      });
      return Math.max(...positions) - Math.min(...positions);
    });
    expect(difference).toBeLessThan(1);
  }
});
