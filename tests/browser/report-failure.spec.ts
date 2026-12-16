// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated } from "./fixtures";

/** A failed AI request shows a round report button that opens the GitHub report on that failure. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "frenchprep:onboarding",
      JSON.stringify({ welcomeSeen: true, tourDone: true, lang: "fr" }),
    ),
  );
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("a failed dictionary search can be reported, and the report leads with it", async ({ page }) => {
  await page.route("**/api/vocabulary/search", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "La recherche a échoué." }) }),
  );
  await page.goto("/vocabulary?mode=dictionary");
  const field = page.getByLabel("Mot à chercher");
  await whenHydrated(field);
  await field.fill("prévoir");
  await page.getByRole("button", { name: "Rechercher" }).click();

  const report = page.locator('[data-report-failure="Vocabulary: dictionary search"]');
  await expect(report).toBeVisible();
  await report.click();

  const dialog = page.getByRole("dialog", { name: "Report a problem" });
  await expect(dialog).toBeVisible();
  const preview = dialog.locator("pre");
  await expect(preview).toContainText("Generation: Vocabulary: dictionary search");
  await expect(preview).toContainText("**generation · Vocabulary: dictionary search**");
});

test("nothing failed, no report button", async ({ page }) => {
  // A page with nothing failed has no report button.
  await page.goto("/vocabulary?mode=dictionary");
  await whenHydrated(page.getByLabel("Mot à chercher"));
  await expect(page.locator("[data-report-failure]")).toHaveCount(0);
});
