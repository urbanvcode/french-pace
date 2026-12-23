// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { showJob, showSound } from "./shelf-helpers";

/** The row's motion: what works or plays moves, and nothing else; and the skill emblems' own setting. */
const running = (page: Page) =>
  page.evaluate(
    () =>
      document
        .querySelector("[data-shelf-capsule]")!
        .getAnimations({ subtree: true })
        .filter((item) => item.playState === "running" && item.effect?.getTiming().iterations === Infinity).length,
  );

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test("nothing loops at rest; a running job and a playing sound do, until they end", async ({ page }) => {
  await page.goto("/vocabulary");
  await whenHydrated(page.locator('[data-shelf-button="bell"]'));
  await expect.poll(() => running(page)).toBe(0);
  await showJob(page);
  await showSound(page);
  await expect.poll(() => running(page)).toBeGreaterThan(1);
  await page.unroute("**/api/ai/queue");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("frenchprep_audio_state_changed", { detail: { playing: false, paused: false, text: "" } })));
  await expect(page.locator("[data-sound]")).toHaveCount(0);
  await expect.poll(() => running(page), { timeout: 8000 }).toBe(0);
});

test("less motion, from the system or from Réglages, stops both", async ({ page }) => {
  await page.goto("/vocabulary");
  await showJob(page);
  await showSound(page);
  await expect.poll(() => running(page)).toBeGreaterThan(1);
  await page.evaluate(() => (document.documentElement.dataset.reducedMotion = "true"));
  await expect.poll(() => running(page)).toBe(0);
  await page.evaluate(() => delete document.documentElement.dataset.reducedMotion);
  await expect.poll(() => running(page)).toBeGreaterThan(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => running(page)).toBe(0);
});

test("the skill emblems' look is chosen once, in Réglages, and kept", async ({ page }) => {
  await page.goto("/settings");
  const setting = page.locator("[data-mark-look-setting]");
  await expect(setting).toHaveCount(1);
  await expect(setting.getByRole("tab", { name: "Colorés" })).toHaveAttribute("aria-selected", "true");
  await setting.getByRole("tab", { name: "En traits simples" }).click();
  await page.reload();
  await expect(setting.getByRole("tab", { name: "En traits simples" })).toHaveAttribute("aria-selected", "true");
});
