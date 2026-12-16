// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, test } from "@playwright/test";

// The new programme's live summary and step 3: ladder, week dots, rings, end date, phase stepper
// and the session bar all follow the choices.
test("new programme summary and review draw the route, week, rings, phases and session", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.goto("/schedule");
  const fresh = page.getByRole("button", { name: /Nouveau programme/ });
  const summary = page.getByRole("complementary", { name: "Votre parcours en direct" });
  await expect(fresh.or(summary).first()).toBeVisible();
  if (await fresh.isVisible()) await fresh.click();
  await expect(summary).toBeVisible();
  await expect(summary.locator('[data-part="ring-meter"]')).toHaveCount(2);
  await expect(summary.getByText("5 jours d’étude · 2 de repos par semaine")).toBeVisible();
  await expect(summary.getByText("Fin estimée")).toBeVisible();
  await page.waitForTimeout(900);
  await summary.screenshot({ path: "test-results/plan-summary-light.png" });

  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Sam", exact: true }).click();
  await expect(summary.getByText("6 jours d’étude · 1 de repos par semaine")).toBeVisible();

  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  const panel = page.getByRole("region", { name: "Votre programme" });
  await expect(panel.getByRole("img", { name: /Répartition de la séance/ })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Lire la suite" })).toBeVisible();
  await page.waitForTimeout(1200);
  await panel.screenshot({ path: "test-results/plan-review-light.png" });

  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  await page.waitForTimeout(600);
  await panel.screenshot({ path: "test-results/plan-review-dark.png" });
  await summary.screenshot({ path: "test-results/plan-summary-dark.png" });
});
