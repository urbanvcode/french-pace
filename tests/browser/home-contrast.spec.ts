import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { card } from "../fixtures/vocabulary-card";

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
const AA = 4.5;
const AA_LARGE = 3;

type Reading = { text: string; ratio: number; needs: number; size: number };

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

/** Reads every piece of text in the page against the pixels actually behind it. */
async function measure(page: Page): Promise<Reading[]> {
  await page.evaluate(() => {
    document.querySelectorAll("details").forEach((el) => (el.open = true));
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(250);
  const items = await page.evaluate(() => {
    const scope = [".home-dashboard", ".topbar", ".footer"];
    const found: Array<{ text: string; rect: number[]; color: string; size: number; weight: number; opacity: number }> = [];
    for (const root of scope.flatMap((selector) => [...document.querySelectorAll(selector)])) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.trim();
        const parent = node.parentElement;
        if (!text || !parent) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const rect = range.getBoundingClientRect();
        if (!rect.width || !rect.height || rect.top >= innerHeight || rect.bottom <= 0) continue;
        const style = getComputedStyle(parent);
        if (style.visibility === "hidden") continue;
        let opacity = 1;
        for (let el: Element | null = parent; el; el = el.parentElement)
          opacity *= Number(getComputedStyle(el).opacity);
        if (opacity === 0) continue;
        found.push({
          text: text.slice(0, 44),
          rect: [rect.left, rect.top, rect.width, rect.height],
          color: style.color,
          size: parseFloat(style.fontSize),
          weight: Number(style.fontWeight),
          opacity,
        });
      }
    }
    return found;
  });
  const hide = await page.addStyleTag({
    content:
      "*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; animation: none !important; transition: none !important; } svg { visibility: hidden !important; } ::selection { background: none !important; }",
  });
  await page.waitForTimeout(120);
  const shot = (await page.screenshot({ animations: "disabled" })).toString("base64");
  await hide.evaluate((element) => (element as Element).remove());
  return page.evaluate(
    async ({ shot, items, AA, AA_LARGE }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(image, 0, 0);
      // Reads any CSS colour through the canvas, including color(srgb ...) and alpha.
      const parse = (css: string) => {
        const probe = document.createElement("canvas");
        probe.width = probe.height = 1;
        const ink = probe.getContext("2d")!;
        ink.fillStyle = css;
        ink.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
      };
      const light = ([r, g, b]: number[]) => {
        const channel = (value: number) => {
          const unit = value / 255;
          return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };
      const ratio = (a: number[], b: number[]) => {
        const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
        return (high + 0.05) / (low + 0.05);
      };
      return items.map((item) => {
        const [red, green, blue, alpha] = parse(item.color);
        const coverage = alpha * item.opacity;
        const x = Math.max(0, Math.floor(item.rect[0]));
        const y = Math.max(0, Math.floor(item.rect[1]));
        const width = Math.max(1, Math.min(canvas.width - x, Math.ceil(item.rect[2])));
        const height = Math.max(1, Math.min(canvas.height - y, Math.ceil(item.rect[3])));
        const data = context.getImageData(x, y, width, height).data;
        let worst = Infinity;
        for (let index = 0; index < data.length; index += 4) {
          const ground = [data[index], data[index + 1], data[index + 2]];
          const ink = [
            red * coverage + ground[0] * (1 - coverage),
            green * coverage + ground[1] * (1 - coverage),
            blue * coverage + ground[2] * (1 - coverage),
          ];
          worst = Math.min(worst, ratio(ink, ground));
        }
        const large = item.size >= 24 || (item.size >= 18.66 && item.weight >= 700);
        return { text: item.text, ratio: +worst.toFixed(2), needs: large ? AA_LARGE : AA, size: item.size };
      });
    },
    { shot, items, AA, AA_LARGE },
  );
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
