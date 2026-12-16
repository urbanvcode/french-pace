// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { sampleFrames, theme } from "./theme-flash-helpers";

/**
 * The theme on the page before the first paint: a hard load or a move between pages in dark mode
 * never shows a light frame, and in light mode never a dark one. Every frame the browser paints
 * is sampled (Chrome's screencast) and its brightness read. The old page stays on screen until the
 * new one's first paint, so any frame on the wrong side of the middle is a real flash.
 */
const routes = ["/settings", "/vocabulary", "/grammar", "/"];
const wrongSide = (mode: "light" | "dark") => (brightness: number) => (mode === "dark" ? brightness > 128 : brightness < 150);

async function startOn(page: Page, mode: "light" | "dark", route: string) {
  await theme(page, mode);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(route);
  await whenHydrated(page.locator('[data-shelf-button="bell"]'));
  await page.waitForTimeout(1500);
}

for (const mode of ["dark", "light"] as const)
  test.describe(`${mode} mode`, () => {
    for (const route of routes) {
      test(`${route}: a reload and a hard load of another page paint no ${mode === "dark" ? "light" : "dark"} frame`, async ({ page }) => {
        await startOn(page, mode, route);
        const reload = await sampleFrames(page, () => page.reload());
        expect(reload.length, `reload frames sampled: ${reload}`).toBeGreaterThan(5);
        expect(reload.filter(wrongSide(mode)), `reload ${route}: ${reload}`).toEqual([]);
        const other = routes.find((candidate) => candidate !== route)!;
        const hard = await sampleFrames(page, () => page.goto(other));
        expect(hard.length, `goto frames sampled: ${hard}`).toBeGreaterThan(5);
        expect(hard.filter(wrongSide(mode)), `goto ${other}: ${hard}`).toEqual([]);
      });
    }

    test("moving between pages inside the app paints no frame of the other theme", async ({ page }) => {
      await startOn(page, mode, "/");
      for (const target of ["/vocabulary", "/grammar", "/settings", "/"]) {
        const link = page.locator(`a[href="${target}"]:visible`).first();
        if (!(await link.count())) {
          await page.locator('[data-shelf-button="user"]').click();
          await expect(page.locator(`[data-shelf-panel="user"] a[href="${target}"]`).first()).toBeVisible();
        }
        const frames = await sampleFrames(page, async () => {
          await page.locator(`a[href="${target}"]:visible`).first().click();
          await page.waitForURL((url) => url.pathname === target);
        }, 1500);
        expect(frames.length, `frames sampled for ${target}: ${frames}`).toBeGreaterThan(3);
        expect(frames.filter(wrongSide(mode)), `to ${target}: ${frames}`).toEqual([]);
      }
    });
  });

test("a saved « system » choice follows the device before the first paint, both ways", async ({ page }) => {
  for (const scheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "system", accent: "green" })));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/vocabulary");
    await whenHydrated(page.locator('[data-shelf-button="bell"]'));
    await page.waitForTimeout(1200);
    const frames = await sampleFrames(page, () => page.reload());
    expect(frames.filter(wrongSide(scheme)), `${scheme}: ${frames}`).toEqual([]);
  }
});

test("the theme is on <html> before any script of the app runs", async ({ page }) => {
  await theme(page, "dark");
  // The page is stopped before it can run the app: the boot script alone must have set the theme.
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.goto("/vocabulary", { waitUntil: "domcontentloaded" });
  const html = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    scheme: document.documentElement.style.colorScheme,
    choice: document.documentElement.dataset.themeChoice,
  }));
  expect(html).toEqual({ theme: "dark", scheme: "dark", choice: "dark" });
});
