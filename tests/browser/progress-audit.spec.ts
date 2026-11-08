import path from "node:path";
import { test } from "./fixtures";
import { seedProgress } from "./progress-fixture";

/**
 * Review evidence for « Mes progrès » (12.14). Runs only when FRENCHPREP_PROGRESS_SHOTS_DIR is set:
 * home's folded « Mes progrès » and the /progress page, light and dark, at 1440 and 390.
 */
const dir = process.env.FRENCHPREP_PROGRESS_SHOTS_DIR;
test.skip(!dir, "Set FRENCHPREP_PROGRESS_SHOTS_DIR to capture « Mes progrès ».");

for (const theme of ["light", "dark"] as const)
  for (const width of [1440, 390])
    test(`progress shots ${theme} ${width}`, async ({ page }) => {
      await seedProgress();
      await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
      await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), theme);
      const shot = (name: string) =>
        page.screenshot({ path: path.join(dir!, `${name}-${theme}-${width}.png`), fullPage: true });
      await page.goto("/");
      await page.locator("summary", { hasText: "Mes progrès" }).click();
      await page.waitForTimeout(700);
      await shot("old-home-fold");
          await page.goto("/progress");
      await page.waitForTimeout(900);
      await shot("progress");
    });
