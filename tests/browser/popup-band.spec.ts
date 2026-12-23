// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";

/** The band glides in and out (the user, 23 Dec 2026: « very weird and not smooth, it glitches »). */
type Frame = { top: number; opacity: number; clear: boolean };
const watch = async (page: Page, act: () => Promise<void>) => {
  await page.evaluate(() => {
    const frames: Frame[] = [];
    let on = true;
    const tick = () => {
      const band = document.querySelector<HTMLElement>("dialog[open]");
      if (band) frames.push({ top: band.getBoundingClientRect().top, opacity: Number(getComputedStyle(band).opacity), clear: band.dataset.floatingClear !== undefined });
      // Something else in the page ends its own movement meanwhile, as a small menu closing does.
      document.body.dispatchEvent(new Event("transitionend", { bubbles: true }));
      if (on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    Object.assign(window, { __stop: () => ((on = false), frames) });
  });
  await act();
  await page.waitForTimeout(900);
  return page.evaluate(() => (window as unknown as { __stop: () => Frame[] }).__stop());
};
test("the band rises without a jump, and « Réduire » never blinks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/design/popups");
  const rising = await watch(page, async () => {
    await expect(async () => {
      await page.getByRole("button", { name: "Préparation", exact: true }).click({ timeout: 1000 });
      await expect(page.locator("dialog[open]")).toBeVisible({ timeout: 1000 });
    }).toPass();
  });
  expect(rising.length).toBeGreaterThan(3);
  // Always upwards, never placed elsewhere on the way.
  for (const [index, frame] of rising.slice(1).entries()) expect(frame.top).toBeLessThanOrEqual(rising[index].top + 1);
  expect(rising.some((frame) => frame.clear)).toBe(false);
  const leaving = await watch(page, () => page.getByRole("button", { name: "Réduire" }).click());
  for (const [index, frame] of leaving.slice(1).entries()) expect(frame.opacity).toBeLessThanOrEqual(leaving[index].opacity + 0.01);
  // Seen when it starts to go: it doesn't vanish on the first frame.
  expect(leaving.filter((frame) => frame.opacity > 0.2).length).toBeGreaterThan(2);
  await expect(page.locator("[data-tucked-pills]")).toBeVisible();
});
