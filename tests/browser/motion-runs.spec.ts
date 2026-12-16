// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

// CSS modules once renamed the shared keyframes, so Dialog, Popover and Tooltip never animated
// (animation-name came out as "...-module__...__motion-enter" and getAnimations() was empty).
async function openConfirmation(page: import("@playwright/test").Page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem("frenchprep:sidebar-hidden", "true");
    localStorage.setItem("frenchprep:text-analysis:draft", "Un brouillon.");
  });
  await page.goto("/text-analysis");
  // The draft is read from localStorage after hydration, so once it shows, a click will land.
  // Clicking earlier is ignored by the server-rendered button and no dialog ever opens.
  await expect(
    page.getByRole("textbox", { name: "Texte français à analyser" }),
  ).toHaveValue("Un brouillon.");
  await page.getByRole("button", { name: "Nouveau texte", exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: "Commencer un nouveau texte ?" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("the shared dialog really plays its enter animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const dialog = await openConfirmation(page);
  // fill: both keeps a finished animation listed, so this holds after the 240 ms are over.
  const running = await dialog.evaluate((el) =>
    el.getAnimations().map((a) => (a as CSSAnimation).animationName),
  );
  expect(running).toContain("motion-enter");
  expect(await dialog.evaluate((el) => getComputedStyle(el).animationName)).toBe("motion-enter");
});

test("under reduced motion the dialog still fades for 100 ms", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const dialog = await openConfirmation(page);
  expect(
    await dialog.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.animationName, style.animationDuration];
    }),
  ).toEqual(["motion-enter", "0.1s"]);
});
