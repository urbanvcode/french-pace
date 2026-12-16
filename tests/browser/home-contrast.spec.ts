// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { card } from "../fixtures/vocabulary-card";
import { measureTextContrast as measure, type Reading } from "./text-contrast";

/**
 * Text on the home page's glass, measured from real pixels. The glass blurs what is behind it, so
 * the colour under a word can't be worked out from styles. The text is hidden, the page is shot,
 * and each piece of text is compared with the worst pixel behind it.
 *
 * The first test is the page as it is. The others force the wash's three strongest colours over
 * the whole window, so a panel anywhere on any screen is covered.
 *
 * FRENCHPREP_HOME_CONTRAST_FILE=<file> writes every measure out.
 */
async function seed() {
  const dateKey = localDate(new Date());
  await db.studySchedule.deleteMany({ where: { title: "Home contrast fixture" } });
  await db.studySchedule.create({
    data: {
      title: "Home contrast fixture",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: dateKey,
      endDate: dateKey,
      profileJson: "{}",
      summaryJson: "{}",
      active: true,
      days: {
        create: {
          dateKey,
          weekNumber: 1,
          dayLabel: "Séance",
          totalMinutes: 40,
          activitiesJson: JSON.stringify(
            (["grammar", "listening", "writing", "reading"] as const).map((skill, index) => ({
              id: `contrast-${index}`,
              skill,
              title: `Activité ${index + 1}`,
              minutes: 10,
              cefrLevel: "B1",
              guidance: "Une consigne.",
              checked: index === 0,
            })),
          ),
        },
      },
    },
  });
  await db.vocabularyItem.deleteMany({ where: { normalizedKey: { startsWith: "home-contrast" } } });
  await db.vocabularyItem.create({
    data: {
      french: "la réussite",
      english: "success",
      definitionFrench: "Le fait d’obtenir le résultat que l’on cherchait.",
      partOfSpeech: "nom",
      cefrLevel: "B2",
      saved: true,
      normalizedKey: "home-contrast-1",
      detailsJson: JSON.stringify(card("la réussite", "nom")),
    },
  });
}

async function open(page: Page, theme: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator(".home-dashboard")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.waitForTimeout(1600);
}

function report(name: string, readings: Reading[]) {
  const file = process.env.FRENCHPREP_HOME_CONTRAST_FILE;
  if (file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const known = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
    known[name] = {
      lowest: [...readings].sort((a, b) => a.ratio / a.needs - b.ratio / b.needs).slice(0, 5),
      count: readings.length,
    };
    fs.writeFileSync(file, JSON.stringify(known, null, 2));
  }
  expect(readings.length, "text was found to measure").toBeGreaterThan(8);
  const failing = readings.filter((reading) => reading.ratio < reading.needs);
  expect(failing, `${name}: text below its minimum`).toEqual([]);
}

test.beforeEach(seed);
test.afterAll(async () => {
  await db.studySchedule.deleteMany({ where: { title: "Home contrast fixture" } });
  await db.vocabularyItem.deleteMany({ where: { normalizedKey: { startsWith: "home-contrast" } } });
});

for (const theme of ["light", "dark"]) {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ])
    test(`text on the glass and the wash, as it is: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width, height);
      report(`${theme} ${width}`, await measure(page));
    });

  for (const aura of ["--aura-sky", "--aura-rose", "--aura-peach"])
    test(`text with the wash's ${aura} behind everything: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440, 900);
      await page.addStyleTag({
        content: `.page-wash i { display: none !important; } .page-wash { background: color-mix(in srgb, var(${aura}) calc(var(--wash-share) * 100%), var(--surface-page)) !important; }`,
      });
      await page.waitForTimeout(150);
      report(`${theme} ${aura}`, await measure(page));
    });
}

// The readability pass: every panel tinted with each competence in turn, over the wash's strongest
// colour, so a tint on any screen keeps text readable.
for (const theme of ["light", "dark"])
  for (const skill of ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"])
    test(`text on panels tinted ${skill}, with the wash at its strongest: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440, 900);
      await page.evaluate((skill) => {
        for (const panel of document.querySelectorAll(".home-dashboard .material-panel"))
          panel.setAttribute("data-tint", skill);
      }, skill);
      await page.addStyleTag({
        content: `.page-wash i { display: none !important; } .page-wash { background: color-mix(in srgb, var(--aura-rose) calc(var(--wash-share) * 100%), var(--surface-page)) !important; }`,
      });
      await page.waitForTimeout(150);
      report(`${theme} tint ${skill}`, await measure(page));
    });

// A word chip against the panel it sits on, from real pixels, over the vocabulary tint, light and dark.
// The user found a 3:1 outline too strong (8 Nov), so the chip is found by a soft fill a step from the
// panel, with a hairline: its fill must differ from the panel, without becoming a dark pill. Its text
// is held to 4.5 by the tests above.
for (const theme of ["light", "dark"])
  test(`a word chip's fill is a quiet step from the tinted panel: ${theme}`, async ({ page }) => {
    await open(page, theme, 1440, 900);
    const chip = page.getByRole("region", { name: "Mots à revoir" }).locator('button[aria-label^="Ouvrir la fiche"] > span').first();
    await expect(chip).toBeVisible();
    const box = (await chip.boundingBox())!;
    const shot = (await page.screenshot({ animations: "disabled" })).toString("base64");
    const ratio = await page.evaluate(
      async ({ shot, box }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${shot}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        const lum = (x: number, y: number) => {
          const [r, g, b] = context.getImageData(Math.round(x), Math.round(y), 1, 1).data;
          const c = [r, g, b].map((v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        };
        const y = box.y + box.height / 2;
        const edge = lum(box.x + 6, box.y + 3);
        const panel = lum(box.x - 4, y);
        const [hi, lo] = edge > panel ? [edge, panel] : [panel, edge];
        return (hi + 0.05) / (lo + 0.05);
      },
      { shot, box },
    );
    expect(ratio, `fill against panel, ${theme}`).toBeGreaterThanOrEqual(1.08);
    expect(ratio, `fill against panel, ${theme}: not a dark pill`).toBeLessThan(1.6);
  });
