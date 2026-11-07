import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./fixtures";

/**
 * Evidence for the home page directions (Chunk 12.12, round 2). Runs only when
 * FRENCHPREP_HOME_SAMPLES_DIR is set:
 *   FRENCHPREP_HOME_SAMPLES_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/home-samples.spec.ts
 */
const dir = process.env.FRENCHPREP_HOME_SAMPLES_DIR;
test.skip(!dir, "Set FRENCHPREP_HOME_SAMPLES_DIR to capture the samples.");

const sizes = [
  { name: "1440", width: 1440, height: 1000 },
  { name: "390", width: 390, height: 844 },
] as const;

test.beforeAll(() => fs.mkdirSync(dir!, { recursive: true }));

for (const direction of ["cap", "journal", "mosaique"])
  for (const theme of ["light", "dark"])
    for (const size of sizes)
      test(`home ${direction} ${theme} ${size.name}`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.addInitScript((theme) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
        }, theme);
        await page.goto(`/design/home?d=${direction}&bare=1`);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await expect(page.locator(`[data-home-sample="${direction}"]`)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
        // Sections reveal as they scroll into view, so walk down the page and back before the shot.
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 400) {
            window.scrollTo(0, y);
            await new Promise((resolve) => setTimeout(resolve, 120));
          }
          window.scrollTo(0, 0);
        });
        await page.mouse.move(0, 0);
        await page.waitForTimeout(1500);
        // The wide shot also records whether the page scrolls sideways.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await page.screenshot({
          path: path.join(dir!, `${direction}-${theme}-${size.name}.png`),
          fullPage: true,
          animations: "disabled",
        });
      });

/** Frames of the motion, for the review: the page is shot again while it moves. */
test.describe("motion strips", () => {
  const frames = async (page: import("./fixtures").Page, name: string, times: number[], clip?: { x: number; y: number; width: number; height: number }) => {
    let last = 0;
    for (const [index, time] of times.entries()) {
      await page.waitForTimeout(time - last);
      last = time;
      await page.screenshot({ path: path.join(dir!, `strip-${name}-${index + 1}.png`), animations: "allow", clip });
    }
  };
  const open = async (page: import("./fixtures").Page, direction: string, theme = "light") => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript((theme) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
    }, theme);
    await page.goto(`/design/home?d=${direction}&bare=1`);
    await expect(page.locator(`[data-home-sample="${direction}"]`)).toBeVisible();
    await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  };

  test("cap: finishing the step moves the hero on, ticking the last one ends the day", async ({ page }) => {
    await open(page, "cap");
    await page.waitForTimeout(1500);
    const hero = page.locator('section[aria-label="Prochaine étape"]');
    const box = (await hero.boundingBox())!;
    const clip = { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 340 };
    // In the sample, « Commencer » finishes the step, so the hero moves on to the next one.
    await page.locator('section[aria-label="Prochaine étape"] button', { hasText: "Commencer" }).click();
    await frames(page, "cap-tick", [60, 260, 520, 1400], clip);
    await page.locator('section[aria-label="Prochaine étape"] button', { hasText: "Commencer" }).click();
    await frames(page, "cap-finish", [100, 500, 1200, 2400], clip);
  });

  test("journal: the word rises letter by letter, then lights in turn when it is spoken", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green" })));
    await page.goto("/design/home?d=journal&bare=1", { waitUntil: "commit" });
    const clip = { x: 340, y: 120, width: 800, height: 520 };
    await frames(page, "journal-rise", [350, 600, 900, 1500], clip);
    await page.getByRole("button", { name: /^Écouter/ }).click();
    await frames(page, "journal-speak", [250, 700, 1200, 1900], clip);
  });

  test("mosaique: tiles arrive one by one and the deck fans out under the pointer", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green" })));
    await page.goto("/design/home?d=mosaique&bare=1", { waitUntil: "commit" });
    await frames(page, "mosaique-arrive", [300, 520, 800, 1500], { x: 330, y: 100, width: 1100, height: 800 });
    await page.getByLabel("À revoir").hover();
    await frames(page, "mosaique-deck", [600], { x: 1130, y: 190, width: 290, height: 360 });
  });
});
