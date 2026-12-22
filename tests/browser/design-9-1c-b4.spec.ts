// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { test, expect, type Locator, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { generateFullCurriculum } from "../../src/lib/ai/curriculum-generator";
import { addDays, localDate } from "../../src/lib/schedule/planner";

/**
 * Evidence for 9.1c batch 4 (Activités, Planifier, grammar lessons). Runs only when
 * FRENCHPREP_DESIGN_CAPTURE_DIR is set. Writes <dir>/<name>-<theme>.png and
 * <dir>/measures4-<theme>.json. Contrast here is read from rendered pixels: the element is
 * screenshotted, the most common colour is the background, and the pixel furthest from it in
 * luminance is the ink, so it holds for anything a stylesheet paints, not only for a text colour.
 */
const dir = process.env.FRENCHPREP_DESIGN_CAPTURE_DIR;
const measures: Record<string, unknown> = {};

async function pixelContrast(locator: Locator) {
  const buffer = await locator.first().screenshot({ animations: "disabled" });
  const { data, info } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const counts = new Map<number, number>();
  for (let i = 0; i < data.length; i += info.channels) {
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const [bgKey] = [...counts].sort((a, b) => b[1] - a[1])[0];
  const bgL = lum((bgKey >> 16) & 255, (bgKey >> 8) & 255, bgKey & 255);
  let far = bgL;
  for (const [key, n] of counts) {
    if (n < 3) continue;
    const l = lum((key >> 16) & 255, (key >> 8) & 255, key & 255);
    if (Math.abs(l - bgL) > Math.abs(far - bgL)) far = l;
  }
  const [hi, lo] = [bgL, far].sort((a, b) => b - a);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/** Visible text whose colour and background differ by less than 3:1: the failures a theme swap hides. */
async function lowContrast(page: Page) {
  return page.evaluate(() => {
    const parse = (value: string) => {
      const numbers = (value.match(/[\d.]+/g) ?? []).map(Number);
      return value.startsWith("color(srgb") ? numbers.map((n, i) => (i < 3 ? n * 255 : n)) : numbers;
    };
    const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const found: string[] = [];
    for (const el of document.querySelectorAll("main button, main a, main summary, main label, main span, main p, main h1, main h2, main h3, main strong, main small, main li, main b, main time, main em")) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || Number(style.opacity) === 0) continue;
      let bg = [255, 255, 255];
      let alphaOver = 1;
      for (let node: Element | null = el; node; node = node.parentElement) {
        const c = parse(getComputedStyle(node).backgroundColor);
        if (c.length >= 3 && (c[3] ?? 1) > 0.9) { bg = c; break; }
      }
      let opacity = 1;
      for (let node: Element | null = el; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      const fg = parse(style.color);
      const a = (fg[3] ?? 1) * opacity * alphaOver;
      const mixed = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
      const [hi, lo] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 3) found.push(`${ratio.toFixed(2)} ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} "${el.textContent!.trim().slice(0, 30)}"`);
    }
    return [...new Set(found)].slice(0, 40);
  });
}

async function seedPlan() {
  const today = localDate();
  await db.studySchedule.updateMany({ data: { active: false } });
  const config = {
    track: "exam" as const, examType: "tcf", currentLevel: "B1", targetLevel: "B2",
    hoursPerDay: 1, startDate: addDays(today, -1), totalDays: 18, selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
  };
  const days = generateFullCurriculum(config);
  await db.studySchedule.create({
    data: {
      title: "Plan de capture", track: "exam", examType: "tcf", currentLevel: "B1", targetLevel: "B2",
      hoursPerDay: 1, startDate: config.startDate, endDate: addDays(today, 17), planMode: "pace",
      profileJson: JSON.stringify({ ...config, version: 4 }), summaryJson: "{}", active: true,
      days: { create: days.map((d) => ({ ...d, notesJson: JSON.stringify({ text: "" }) })) },
    },
  });
}

async function settle(page: Page, theme: string) {
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(900);
}

test.describe("design 9.1c batch 4", () => {
  test.skip(!dir, "Set FRENCHPREP_DESIGN_CAPTURE_DIR to capture");

  for (const theme of ["light", "dark"] as const) {
    test.describe(theme, () => {
      const shot = async (page: Page, name: string, fullPage = true) => {
        fs.mkdirSync(dir!, { recursive: true });
        await page.screenshot({ path: path.join(dir!, `${name}-${theme}.png`), fullPage, animations: "disabled" });
      };
      const save = () => fs.writeFileSync(path.join(dir!, `measures4-${theme}.json`), JSON.stringify(measures, null, 2));

      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 1000 });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.clock.setFixedTime(new Date("2026-11-05T10:00:00"));
        await page.addInitScript((theme) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
          localStorage.setItem("grammar-lesson-view", "full");
        }, theme);
        await page.route("**/api/ai/queue", (r) =>
          r.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
        );
      });

      test("activities and revision", async ({ page }) => {
        await page.goto("/flashcards");
        await expect(page.locator("main h1").first()).toBeVisible();
        await settle(page, theme);
        await shot(page, "b4-activities");
        measures["low contrast: activities"] = await lowContrast(page);
        await page.getByRole("tab", { name: /Révision/ }).or(page.getByRole("button", { name: /Révision/ })).first().click();
        await settle(page, theme);
        await shot(page, "b4-revision");
        measures["low contrast: revision"] = await lowContrast(page);
        for (const [name, selector] of [
          ["revision tabs", ".revision-tabs"],
          ["revision setup", "[data-revision-composer]"],
        ] as const) {
          if (await page.locator(selector).count()) measures[name] = await pixelContrast(page.locator(selector));
        }
        save();
      });

      test("planifier views", async ({ page }) => {
        await seedPlan();
        await page.goto("/schedule");
        await expect(page.locator("[data-part=grid]")).toBeVisible();
        await settle(page, theme);
        await shot(page, "b4-planifier-today");
        measures["low contrast: planifier today"] = await lowContrast(page);
        measures["planner activity card"] = await pixelContrast(page.locator("[data-part=activity-cards] article").first());
        await page.getByRole("tab", { name: "Semaine", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b4-planifier-week");
        await page.getByRole("tab", { name: "Mois", exact: true }).click();
        await settle(page, theme);
        await shot(page, "b4-planifier-month");
        await page.getByRole("tab", { name: "Toutes les activités" }).click();
        await settle(page, theme);
        await shot(page, "b4-planifier-all");
        measures["low contrast: planifier all"] = await lowContrast(page);
        await page.getByRole("tab", { name: "Grille", exact: true }).click();
        await page.getByRole("button", { name: /Voir les consignes/ }).first().click();
        await settle(page, theme);
        await shot(page, "b4-planifier-brief", false);
        save();
      });

      test("grammar index and lesson", async ({ page }) => {
        await page.goto("/grammar");
        await expect(page.locator("main h1").first()).toBeVisible();
        await settle(page, theme);
        await shot(page, "b4-grammar-index");
        measures["low contrast: grammar index"] = await lowContrast(page);
        await page.goto("/grammar/cmuwnfb38003hk6v4613atx3j");
        await expect(page.locator("#regle")).toBeVisible();
        await settle(page, theme);
        await shot(page, "b4-grammar-lesson");
        measures["low contrast: grammar lesson"] = await lowContrast(page);
        measures["grammar rule section"] = await pixelContrast(page.locator("#regle"));
        save();
      });
    });
  }
});
