import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";

/**
 * Evidence for the clean home page (Chunk 12.12, round 4). Runs only when FRENCHPREP_HOME3_DIR is set:
 *   FRENCHPREP_HOME3_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/home3-sample.spec.ts
 */
const dir = process.env.FRENCHPREP_HOME3_DIR;
test.skip(!dir, "Set FRENCHPREP_HOME3_DIR to capture the sample.");
test.beforeAll(() => fs.mkdirSync(dir!, { recursive: true }));

async function open(page: Page, url: string, theme: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto(url);
  await expect(page.locator("[data-clean-home]")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.waitForTimeout(1500);
}

for (const surface of ["cartes", "verre"])
  for (const theme of ["light", "dark"])
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ])
      test(`clean ${surface} ${theme} ${width}`, async ({ page }) => {
        await open(page, `/design/home3?surface=${surface}`, theme, width, height);
        await page.screenshot({ path: path.join(dir!, `${surface}-${theme}-${width}-first.png`) });
        // The wash is fixed to the window; a shot of the whole page has to stretch it.
        await page.addStyleTag({ content: `[class*="wash"] { position: absolute !important; height: ${await page.evaluate(() => document.documentElement.scrollHeight)}px !important; }` });
        await page.screenshot({ path: path.join(dir!, `${surface}-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      });

for (const state of ["fini", "vide", "plein", "sansmot", "sansnews"])
  test(`clean state ${state}`, async ({ page }) => {
    await open(page, `/design/home3?state=${state}`, "light", 1440, 900);
    await page.screenshot({ path: path.join(dir!, `clean-state-${state}.png`), fullPage: true, animations: "disabled" });
  });

test("clean: ticking the next activity opens the one after it, and the bar follows", async ({ page }) => {
  await open(page, "/design/home3", "light", 1440, 900);
  const bar = page.getByRole("progressbar");
  await expect(bar).toHaveAttribute("aria-valuenow", "2");
  await page.getByRole("button", { name: /^Terminer : Écouter/ }).click();
  await expect(bar).toHaveAttribute("aria-valuenow", "3");
  await expect(page.getByRole("button", { name: "Commencer" })).toBeVisible();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(dir!, "clean-after-tick.png") });
  await page.getByRole("button", { name: /^Terminer : Écrire/ }).click();
  await expect(page.getByText("Programme terminé. Bravo.")).toBeVisible();
});
