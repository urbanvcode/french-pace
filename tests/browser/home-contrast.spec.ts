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
