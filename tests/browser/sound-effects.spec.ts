// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated } from "./fixtures";

/**
 * Interface sounds (2.0.10): Réglages › Audio › Sons turns each one off and sets the two levels,
 * Profil has the on/off switch, and the welcome plays its chime and step ticks. A test browser
 * never makes a sound: it notes which sound would have played in window.__frenchpaceSounds.
 */
const heard = (page: import("./fixtures").Page) =>
  page.evaluate(() => (window as unknown as { __frenchpaceSounds?: string[] }).__frenchpaceSounds ?? []);
const prefs = (page: import("./fixtures").Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("frenchprep:sound-effects") || "{}"));

test("Réglages turns one sound off and sets the levels; Profil switches sounds off", async ({ page }) => {
  await page.goto("/settings?tab=audio");
  await whenHydrated(page.getByRole("tab", { name: /Sons/ }));
  await page.getByRole("tab", { name: /Sons/ }).click();
  const panel = page.locator("[data-sound-settings]");
  await expect(panel).toBeVisible();
  await expect(panel.locator("[data-sound-row]")).toHaveCount(17);
  await page.waitForTimeout(600); // the panel's entrance settles
  await panel.screenshot({ path: test.info().outputPath("sound-settings.png") });
  await panel.getByRole("switch", { name: "Mauvaise réponse" }).click();
  await expect.poll(() => prefs(page)).toMatchObject({ off: { wrong: true } });
  await panel.locator('[data-sound-row="right"]').getByRole("button", { name: /Écouter/ }).click();
  await expect.poll(() => heard(page)).toContain("right");
  const level = panel.locator("[data-sound-alert-volume]").getByRole("slider");
  await level.focus();
  await page.keyboard.press("Home");
  await expect.poll(async () => (await prefs(page)).notificationVolume).toBe(0);

  await page.locator('[data-shelf-button="user"]').click();
  const quick = page.locator("[data-sound-quick]");
  await quick.getByRole("tab", { name: "Coupés" }).click();
  await expect.poll(async () => (await prefs(page)).enabled).toBe(false);
  // Buy me a coffee: in Profil and in the footer, opening the support page in a new tab.
  await expect(page.locator('[data-shelf-panel="user"] [data-support-link]')).toHaveAttribute("href", "https://buymeacoffee.com/urbanvcode");
  await expect(page.getByRole("navigation", { name: "Liens du pied de page" }).getByRole("link", { name: "Buy me a coffee" })).toHaveAttribute("target", "_blank");
  // Profil fits without scrolling.
  const profil = page.locator('[data-shelf-panel="user"]');
  expect(await profil.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(panel.getByRole("switch", { name: "Jouer les sons de l’interface" })).not.toBeChecked();
});

test("the welcome chimes as it opens and ticks on each step; a sound switched off stays quiet", async ({ page }) => {
  await page.goto("/aide?room=film");
  await page.getByRole("button", { name: /Revoir l’accueil|See the welcome again/ }).click();
  const dialog = page.locator("[data-welcome-step]");
  await expect(dialog).toBeVisible();
  await expect.poll(() => heard(page)).toContain("welcome");
  await dialog.getByRole("button", { name: /Continuer|Continue/ }).click();
  await expect.poll(() => heard(page)).toContain("step");
  await page.evaluate(() => {
    localStorage.setItem("frenchprep:sound-effects", JSON.stringify({ off: { step: true } }));
    (window as unknown as { __frenchpaceSounds: string[] }).__frenchpaceSounds = [];
  });
  await dialog.getByRole("button", { name: /Continuer|Continue/ }).click();
  await page.waitForTimeout(300);
  expect(await heard(page)).not.toContain("step");
});
