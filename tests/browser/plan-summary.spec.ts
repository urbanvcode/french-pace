// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, test } from "@playwright/test";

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
  const menu = page.locator("[data-part=programme-menu]"), setup = page.locator("[data-part=setup]");
  await expect(menu.or(setup).first()).toBeVisible();
  if (await menu.isVisible()) {
    await menu.click();
    await page.getByRole("menuitem", { name: "Nouveau programme", exact: true }).click();
  }
  const choices = setup.getByRole("complementary", { name: "Vos choix" });
  await expect(choices).toContainText("3 jours par semaine");
  await expect(choices).toContainText("TEF Canada");
  await expect(choices).toContainText("1 h");
  await expect(setup.getByRole("button", { name: /^TEF Canada/ })).toHaveAttribute("aria-pressed", "true");
  await expect(setup.getByRole("radiogroup", { name: "Aujourd’hui" }).getByRole("radio", { name: /^B2/ })).toBeChecked();
  await expect(setup.getByRole("radiogroup", { name: "Mon but" }).getByRole("radio", { name: /^C1/ })).toBeChecked();
});
