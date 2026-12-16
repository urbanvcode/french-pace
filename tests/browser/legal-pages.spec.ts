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
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Conditions d'utilisation");
  await expect(page.locator("#licence")).toContainText("PolyForm Noncommercial");
  await page.locator("[data-legal-other]").click();
  await expect(page).toHaveURL(/\/confidentialite$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confidentialité");
});

test("the privacy page reads in English too", async ({ page }) => {
  await page.goto("/confidentialite");
  await page.getByRole("tab", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy Policy");
  await expect(page.locator("#leaves")).toContainText("Microsoft's online read-aloud service");
});
