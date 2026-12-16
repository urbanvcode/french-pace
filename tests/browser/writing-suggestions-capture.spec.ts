// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";

/**
 * Review-gate evidence for the typing popup (chunk W.2). Runs only when FRENCHPREP_W2_SHOTS_DIR is set:
 *   FRENCHPREP_W2_SHOTS_DIR=E:\...\w2-shots FRENCHPREP_W2_LABEL=after node scripts/run-isolated-tests.mjs browser tests/browser/writing-suggestions-capture.spec.ts
 * Writes <label>-<theme>-<scene>.png and a frame strip of the enter and exit motion.
 */
const dir = process.env.FRENCHPREP_W2_SHOTS_DIR;
const label = process.env.FRENCHPREP_W2_LABEL || "after";
const themes = ["light", "dark"] as const;
test.skip(!dir, "Set FRENCHPREP_W2_SHOTS_DIR to capture");

const scenes = {
  word: "nous som",
  expression: "Le festival était intéressant, mais ",
  construction: "Il faut que nous pren",
  mixed: "Une fête culturelle, au",
};

async function open(page: Page, theme: (typeof themes)[number], width = 1100) {
  await page.setViewportSize({ width, height: width < 600 ? 780 : 640 });
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: { jobs: [], words: [], settings: { paused: false, autoClose: false } },
    }),
  );
  await page.addInitScript((theme) => {
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme, accent: "green" }),
    );
  }, theme);
  await page.goto("/text-analysis?mode=writing");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.evaluate(() => document.fonts.ready);
  const editor = page.getByRole("textbox", { name: "Votre texte libre en français" });
  const list = page.getByRole("listbox", { name: "Suggestions de mots et expressions" });
  return { editor, list };
}

/** Editor and popup together, with some air around them. */
async function clipOf(page: Page, editor: ReturnType<Page["locator"]>, list: ReturnType<Page["locator"]>) {
  const a = (await editor.boundingBox())!;
  const popup = list.locator("xpath=..");
  const b = ((await popup.count()) ? await popup.boundingBox() : null) ?? a;
  const vp = page.viewportSize()!;
  const x = Math.max(0, Math.min(a.x, b.x) - 16);
  const y = Math.max(0, Math.min(a.y, b.y) - 16);
  const right = Math.min(vp.width, Math.max(a.x + a.width, b.x + b.width) + 16);
  const bottom = Math.min(vp.height, Math.max(a.y + Math.min(a.height, 220), b.y + b.height) + 16);
  return { x, y, width: right - x, height: bottom - y };
}

async function shot(page: Page, name: string, clip: { x: number; y: number; width: number; height: number }) {
  await page.screenshot({ path: path.join(dir!, `${label}-${name}.png`), clip });
}

for (const theme of themes) {
  test(`${label} ${theme}: scenes`, async ({ page }) => {
    fs.mkdirSync(dir!, { recursive: true });
    const { editor, list } = await open(page, theme);
    for (const [scene, text] of Object.entries(scenes)) {
      await editor.fill(text);
      await expect(list).toBeVisible({ timeout: 20000 });
      await page.mouse.move(5, 5);
      await page.waitForTimeout(500);
      const clip = await clipOf(page, editor, list);
      await shot(page, `${theme}-${scene}`, clip);
      if (scene === "construction") {
        const option = list.getByRole("option").filter({ has: page.locator("span", { hasText: /^prenions / }) }).first();
        await option.hover();
        await page.waitForTimeout(400);
        await shot(page, `${theme}-hover`, await clipOf(page, editor, list));
      }
      if (scene === "mixed") {
        await editor.press("ArrowDown");
        await editor.press("ArrowDown");
        await page.waitForTimeout(400);
        await shot(page, `${theme}-keyboard`, await clipOf(page, editor, list));
      }
    }
    await editor.fill("xqzvk wpt");
    await page.waitForTimeout(700);
    await expect(list).toHaveCount(0);
    await shot(page, `${theme}-empty`, await clipOf(page, editor, list));
  });
  test(`${label} ${theme}: phone`, async ({ page }) => {
    const { editor, list } = await open(page, theme, 390);
    await editor.fill(scenes.mixed);
    await expect(list).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(500);
    await shot(page, `${theme}-phone`, await clipOf(page, editor, list));
    await editor.press("ArrowDown");
    await page.waitForTimeout(300);
    await shot(page, `${theme}-phone-selected`, await clipOf(page, editor, list));
  });
}

/**
 * The enter and exit motion as a frame strip. The popup's own animations are paused and moved to fixed
 * times, so every frame is exact (a screencast only delivers a frame when the browser repaints).
 */
test(`${label}: motion frames`, async ({ page, context }) => {
  const { editor, list } = await open(page, "light");
  await editor.fill(scenes.mixed);
  await expect(list).toBeVisible({ timeout: 20000 });
  await page.mouse.move(5, 5);
  await page.waitForTimeout(500);
  const popup = list.locator("xpath=..");
  const clip = await clipOf(page, editor, list);
  const frames: { name: string; data: string }[] = [];
  const seek = async (ms: number) => {
    await popup.evaluate((el, ms) => {
      for (const animation of el.getAnimations()) {
        animation.pause();
        animation.currentTime = ms;
      }
    }, ms);
    await page.waitForTimeout(60);
    return (await page.screenshot({ clip })).toString("base64");
  };
  const has = await popup.evaluate((el) => el.getAnimations().length);
  for (const ms of [0, 40, 80, 120, 160, 240])
    frames.push({ name: `enter ${ms} ms`, data: has ? await seek(ms) : (await page.screenshot({ clip })).toString("base64") });
  await popup.evaluate((el) => {
    el.setAttribute("data-closing", "");
    el.classList.replace("motion-enter", "motion-exit");
  });
  for (const ms of [0, 50, 100, 150])
    frames.push({ name: `exit ${ms} ms`, data: await seek(ms) });
  const sheet = await context.newPage();
  await sheet.setViewportSize({ width: 1500, height: 900 });
  await sheet.setContent(
    `<style>body{margin:0;padding:16px;background:#fff;font:12px Inter,sans-serif;color:#333}.row{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0}figcaption{padding:4px 0}h3{margin:0 0 8px}</style><h3>${label}: popup motion, animation paused at fixed times${has ? "" : " (no animation: it appears at once)"}</h3><div class="row">${frames.map((f) => `<figure><img src="data:image/png;base64,${f.data}"><figcaption>${f.name}</figcaption></figure>`).join("")}</div>`,
  );
  fs.mkdirSync(dir!, { recursive: true });
  await sheet.screenshot({ path: path.join(dir!, `${label}-motion-strip.png`), fullPage: true });
});
