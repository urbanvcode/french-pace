// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

/** The terms and privacy pages open from the footer, in French, and switch to English. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "frenchprep:onboarding",
      JSON.stringify({ welcomeSeen: true, tourDone: true, lang: "fr" }),
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("the footer links the terms and privacy", async ({ page }) => {
  await page.goto("/aide");
  const footer = page.locator("[data-footer]");
  await footer.getByRole("link", { name: "Conditions d’utilisation" }).click();
  await expect(page).toHaveURL(/\/conditions$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Les règles, en clair");
  // One part at a time, or the whole text at once.
  await page.getByRole("button", { name: "La licence", exact: true }).click();
  await expect(page.locator("#licence")).toContainText("PolyForm Noncommercial");
  await page.getByRole("button", { name: "Tout lire d’un trait" }).click();
  await expect(page.locator("[data-legal=terms] article")).toHaveCount(9);
  await page.getByRole("tab", { name: "Confidentialité" }).click();
  await expect(page).toHaveURL(/\/confidentialite$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tout reste chez vous");
});

test("the licence and what is owed to others have their pages", async ({ page }) => {
  await page.goto("/aide/licence");
  await expect(page.getByRole("link", { name: "Lire le texte complet" })).toHaveAttribute("href", /\/LICENSE$/);
  await page.goto("/aide/licences");
  await page.getByRole("searchbox", { name: "Chercher un nom" }).fill("whisper");
  await expect(page.getByText("openai/whisper", { exact: false }).first()).toBeVisible();
});

test("the privacy page reads in English too", async ({ page }) => {
  await page.goto("/confidentialite");
  await page.getByRole("tab", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("It all stays with you");
  await page.getByRole("button", { name: /What leaves your computer/ }).click();
  await expect(page.locator("#leaves")).toContainText("Microsoft's online read-aloud service");
});
