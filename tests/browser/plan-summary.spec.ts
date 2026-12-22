// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, test } from "@playwright/test";

// The new programme's live summary and step 3: ladder, week dots, rings, end date, phase stepper
// and the session bar all follow the choices.
test("new programme summary and review draw the route, week, rings, phases and session", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.goto("/schedule");
  const menu = page.locator("[data-part=programme-menu]");
  const summary = page.getByRole("complementary", { name: "Votre parcours en direct" });
  await expect(menu.or(summary).first()).toBeVisible();
  if (await menu.isVisible()) {
    await menu.click();
    await page.getByRole("menuitem", { name: "Nouveau programme", exact: true }).click();
  }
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

// The welcome's « Votre programme » sketch: a new programme starts from its goal, days and time,
// and from the base level chosen in « Vos études ».
test("a new programme starts from the welcome's plan and base level", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 1000 });
  await page.goto("/schedule");
  await page.evaluate(() => {
    localStorage.setItem("frenchprep:plan-draft", JSON.stringify({ track: "exam", examType: "tef", minutes: 60, weekdays: [1, 3, 5] }));
    localStorage.setItem("frenchprep:learning-preferences", JSON.stringify({ defaultLevel: "B2" }));
  });
  await page.reload();
  const menu = page.locator("[data-part=programme-menu]");
  const summary = page.getByRole("complementary", { name: "Votre parcours en direct" });
  await expect(menu.or(summary).first()).toBeVisible();
  if (await menu.isVisible()) {
    await menu.click();
    await page.getByRole("menuitem", { name: "Nouveau programme", exact: true }).click();
  }
  await expect(summary.getByText("3 jours d’étude · 4 de repos par semaine")).toBeVisible();
  await expect(page.getByRole("button", { name: /Préparer un examen/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("combobox", { name: /examen/i }).or(page.getByRole("button", { name: "TEF Canada" })).first()).toBeVisible();
  await expect(summary).toContainText("B2");
});
