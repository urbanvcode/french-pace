import path from "node:path";
import { test, expect, type Page } from "./fixtures";

/**
 * Chunk 12.13's Planifier samples at /design/planifier, on the example plan. The checks run always;
 * shots only with FRENCHPREP_PLANIFIER_SHOTS_DIR set (outside the repository):
 *   FRENCHPREP_PLANIFIER_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/planifier-sample.spec.ts
 */
const dir = process.env.FRENCHPREP_PLANIFIER_SHOTS_DIR;
const directions = ["a", "b", "c"] as const;

async function open(page: Page, direction: string, theme = "light", width = 1440) {
  await page.setViewportSize({ width, height: 1000 });
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green", pageGlass: true }));
  }, theme);
  await page.goto(`/design/planifier?direction=${direction}&donnees=exemple`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("complementary", { name: "Échantillon" })).toBeVisible();
}

for (const direction of directions) {
  test(`direction ${direction}: labelled, a day can be picked and ticked`, async ({ page }) => {
    await open(page, direction);
    const session = page.getByRole("region", { name: "Séance" });
    await expect(session).toBeVisible();
    await expect(page.getByRole("group", { name: "Programme" }).first()).toBeVisible();
    // Pick another study day of the week; the session follows it.
    const before = await session.getByRole("heading", { level: 2 }).textContent();
    const days = page.locator('[aria-pressed="false"][aria-label*=","]');
    await days.first().click();
    await expect(session.getByRole("heading", { level: 2 })).not.toHaveText(before || "");
    // Tick the first open activity: the count moves on, nothing is saved.
    const tick = session.getByRole("button", { name: /^Terminer : / }).first();
    if (await tick.count()) {
      const count = await session.locator("strong").first().textContent();
      await tick.click();
      await expect(session.locator("strong").first()).not.toHaveText(count || "");
    }
  });
}

test("shots of every direction", async ({ page }) => {
  test.skip(!dir, "Set FRENCHPREP_PLANIFIER_SHOTS_DIR to capture the samples.");
  test.setTimeout(240_000);
  for (const direction of directions)
    for (const [theme, width] of [["light", 1440], ["dark", 1440], ["light", 1024], ["light", 768], ["light", 390], ["dark", 390]] as const) {
      await open(page, direction, theme, width);
      await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(1200);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.addStyleTag({ content: `.page-wash { position: absolute !important; height: ${height}px !important; }` });
      await page.screenshot({ path: path.join(dir!, `${direction}-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
    }
});
