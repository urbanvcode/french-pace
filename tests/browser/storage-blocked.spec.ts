// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

/**
 * Browser storage blocked outright, as in a locked-down or private window: even reading
 * `window.localStorage` throws. Main screens must load with defaults and show no error page.
 */
const screens = [
  ["dashboard", "/"],
  ["Planifier", "/schedule"],
  ["a lesson", "/study/sample-city"],
  ["vocabulary", "/vocabulary"],
  ["activities", "/flashcards"],
  ["settings", "/settings"],
] as const;

for (const [name, url] of screens) {
  test(`${name} loads with storage blocked`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.stack || error.message));
    await page.addInitScript(() => {
      for (const prop of ["localStorage", "sessionStorage"] as const) {
        Object.defineProperty(window, prop, {
          configurable: true,
          get() {
            throw new DOMException("The operation is insecure.", "SecurityError");
          },
        });
      }
    });
    await page.goto(url);
    await expect(page.locator("main, [role=main]").first()).toBeVisible();
    await expect(
      page.getByText(/Impossible de charger cette page|Application error|Something went wrong/i),
    ).toHaveCount(0);
    await page.waitForTimeout(1500);
    expect(errors).toEqual([]);
  });
}
