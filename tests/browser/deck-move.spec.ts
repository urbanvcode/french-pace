// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";

/** How a card changes, tried on the sample in Réglages: the same `DeckCard` as in « Mes erreurs » and a quiz's answers. */
const deck = (page: Page) => page.locator("[data-deal]");
const card = (page: Page) => page.locator("[data-deal] > article");
const copy = (page: Page) => page.locator("[data-deck-leaving]");
const open = async (page: Page, move: string) => {
  await page.setViewportSize({ width: 1300, height: 1000 });
  await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", deckMove: value })), move);
  await page.goto("/settings?section=appearance");
  await page.getByRole("button", { name: "Carte suivante" }).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Carte suivante" }).click();
  await expect(copy(page)).toHaveCount(0);
};

for (const move of ["off", "under", "still"] as const)
  test(`cards change ${move}, on and back`, async ({ page }) => {
    await open(page, move);
    await page.evaluate(() => document.documentElement.style.setProperty("--motion-emphasis", "2000ms"));
    for (const button of ["Carte précédente", "Carte suivante"]) {
      const before = await card(page).textContent();
      await page.getByRole("button", { name: button }).click();
      if (move === "still") await expect(copy(page)).toHaveCount(0);
      else {
        // The card that leaves is still seen, as a picture nobody can answer.
        await expect(copy(page)).toHaveCount(1);
        expect(await copy(page).textContent()).toBe(before);
        expect(await copy(page).evaluate((element) => (element as HTMLElement).inert && element.getAttribute("aria-hidden"))).toBe("true");
      }
      // Then only the new card is left, lying flat.
      await expect(copy(page)).toHaveCount(0, { timeout: 4000 });
      await expect.poll(() => card(page).evaluate((element) => [getComputedStyle(element).transform, getComputedStyle(element).opacity].join())).toBe("none,1");
      expect(await card(page).textContent()).not.toBe(before);
    }
  });

test("quick presses leave nothing behind, and cards don't move when motion is reduced", async ({ page }) => {
  await open(page, "off");
  const [back, on] = ["Carte précédente", "Carte suivante"].map((name) => page.getByRole("button", { name }));
  for (const button of [back, back, on, back, on, on]) await button.click();
  await expect(copy(page)).toHaveCount(0, { timeout: 3000 });
  await expect(deck(page)).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await back.click();
  expect(await copy(page).count()).toBe(0);
});
