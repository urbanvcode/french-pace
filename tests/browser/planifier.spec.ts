// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { addDays, localDate, weekday } from "../../src/lib/schedule/planner";
import { measureTextContrast as measure, type Reading } from "./text-contrast";
import { expectConformance, readPaintedBoxes } from "./design-conformance";

/**
 * The Planifier as rebuilt in 12.13c: the study app's layout (user, 10 Nov: "keep aujourd'hui,
 * semaine mois and a rattraper, la semaine en un regard, vos competences ... remake it properly in
 * our new style"), glass over the flag wash. Text contrast is measured from real pixels, with the
 * page as it is and with the wash's strongest colours forced behind everything. A layout test pins
 * the order of the main parts so it can't drift again.
 *
 * FRENCHPREP_PLANIFIER_SHOTS_DIR=<dir> also writes shots of every view at every width and theme.
 */
const TITLE = "Planifier 12.13 fixture";
const today = localDate();
const monday = addDays(today, 1 - weekday(today) - 7);
const SCOPE = ["[data-part=planifier]", ".topbar", ".footer"];
const shots = process.env.FRENCHPREP_PLANIFIER_SHOTS_DIR;
const SKILLS = ["listening", "grammar", "reading", "vocabulary"] as const;

async function seed() {
  await db.studySchedule.deleteMany({ where: { title: TITLE } });
  const days = Array.from({ length: 21 }, (_, index) => {
    const dateKey = addDays(monday, index);
    const rest = weekday(dateKey) > 5;
    const past = dateKey < today;
    const activities = rest
      ? []
      : SKILLS.map((skill, n) => ({
          id: `pl-${index}-${n}`,
          skill,
          title: ["Écouter un bulletin météo", "Le passé composé avec être", "Lire une annonce", "Les mots du logement"][n],
          minutes: [20, 15, 20, 10][n],
          cefrLevel: "A2",
          learningStage: (["discovery", "recognition", "application", "recall"] as const)[n],
          guidance: "Une consigne.",
          steps: ["Lisez la consigne.", "Faites l’exercice sans notes.", "Vérifiez vos réponses."],
          focusItems: n === 1 ? ["Les questions avec est-ce que"] : undefined,
          deliverable: "Trois questions écrites et vérifiées.",
          checked: past,
          brief: {
            version: "brief-v1",
            threadId: `thread-${index}`,
            dayRole: (["input", "grammar", "output", "input"] as const)[n],
            theme: "Le logement",
            mission:
              n === 0
                ? { topic: "Trouver un logement", situation: "Vous visitez un appartement et posez vos questions au propriétaire." }
                : undefined,
            targets: { words: ["un loyer", "les charges", "un bail"], grammarTitle: "Les questions avec est-ce que" },
            operation: "discover",
            sourceActivityIds: [],
            successEvidence: "Trois questions posées.",
          },
        }));
    return {
      dateKey,
      weekNumber: Math.floor(index / 7) + 1,
      dayLabel: "Séance",
      totalMinutes: activities.reduce((sum, a) => sum + a.minutes, 0),
      activitiesJson: JSON.stringify(activities),
      themeLabel: rest ? null : "Le logement",
      isRestDay: rest,
      completed: past && !rest,
    };
  });
  await db.studySchedule.create({
    data: {
      title: TITLE,
      track: "learning",
      currentLevel: "A2",
      targetLevel: "B1",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: monday,
      endDate: addDays(monday, 20),
      profileJson: "{}",
      summaryJson: "{}",
      active: true,
      days: { create: days },
    },
  });
}

async function open(page: Page, theme: string, width: number, height = 900) {
  await page.setViewportSize({ width, height });
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto("/schedule");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("region", { name: "Mon parcours" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: /A2\s*→\s*B1/ })).toBeVisible();
  await whenHydrated(page.getByRole("tab", { name: "Semaine", exact: true }));
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1600);
}

/** The last week's Monday: a study day still to do, whatever today is and wherever the page is. */
async function studyDay(p: Page) {
  await p.getByRole("tab", { name: "Semaine", exact: true }).click();
  const next = p.getByRole("button", { name: "Semaine suivante", exact: true });
  while (await next.isEnabled()) await next.click();
  await expect(p.locator("[data-part=week-strip] h2")).toHaveText("Semaine 3");
  await p.locator("[data-part=week-day]").first().click();
}

function report(readings: Reading[]) {
  expect(readings.length, "text was found to measure").toBeGreaterThan(20);
  const failing = readings.filter((reading) => reading.ratio < reading.needs);
  expect(failing, "text below its minimum").toEqual([]);
}

/** Top edges of the given parts, in the order asked, so the layout's order can be pinned. */
async function tops(page: Page, parts: string[]) {
  return page.evaluate(
    (parts) =>
      parts.map((part) => {
        const el = document.querySelector(`[data-part=${part}]`);
        return el ? el.getBoundingClientRect().top + window.scrollY : NaN;
      }),
    parts,
  );
}

test.beforeEach(seed);
test.afterAll(async () => {
  await db.studySchedule.deleteMany({ where: { title: TITLE } });
});

test("the server renders /schedule itself, without a component left undefined", async ({ page }) => {
  // The client can recover from a failed server render, so a browser check alone misses it.
  const response = await page.request.get("/schedule");
  const html = await response.text();
  expect(response.status()).toBe(200);
  expect(html).not.toContain("Element type is invalid");
  expect(html).toContain("Mon parcours");
  expect(html).toContain(TITLE);
  expect(html).toContain("La semaine en un regard");
});

test("the layout keeps the study app's order (the user, 10 Nov)", async ({ page }) => {
  await open(page, "light", 1440, 1400);
  // 1. Header, then the top row, then the two columns.
  const [journey, views, columns] = await tops(page, ["journey", "views", "columns"]);
  expect(journey).toBeLessThan(views);
  expect(views).toBeLessThan(columns);
  // 2. The top row, left to right: the three views, the list, « À rattraper », then the streak at the far right.
  const row = await page.evaluate(() => {
    const at = (el: Element | null) => el?.getBoundingClientRect().left ?? NaN;
    const views = document.querySelector("[data-part=views]")!;
    return {
      tabs: at(views.querySelector("[role=tablist]")),
      list: at(views.querySelector("[data-tab=activities]")),
      catchup: at(views.querySelector("[data-tab=catchup]")),
      streak: at(views.querySelector("[data-part=streak]")),
      right: views.getBoundingClientRect().right,
      streakRight: views.querySelector("[data-part=streak]")!.getBoundingClientRect().right,
    };
  });
  expect(row.tabs).toBeLessThan(row.list);
  expect(row.list).toBeLessThan(row.catchup);
  expect(row.catchup).toBeLessThan(row.streak);
  expect(Math.abs(row.right - row.streakRight)).toBeLessThan(2);
  const tabs = await page.locator("[data-part=views] [role=tab]").allTextContents();
  expect(tabs.slice(0, 4)).toEqual(["Aujourd’hui", "Semaine", "Mois", "Liste"]);
  expect(tabs[4]).toMatch(/^À rattraper\d+$/);
  // 3. The main column on the left, the right column beside it, its three panels in order.
  const sides = await page.evaluate(() => {
    const main = document.querySelector("[data-part=main]")!.getBoundingClientRect();
    const aside = document.querySelector("[data-part=columns] > aside")!.getBoundingClientRect();
    return { mainRight: main.right, asideLeft: aside.left, mainTop: main.top, asideTop: aside.top };
  });
  expect(sides.mainRight).toBeLessThanOrEqual(sides.asideLeft);
  expect(Math.abs(sides.mainTop - sides.asideTop)).toBeLessThan(2);
  // Two panels only: the user removed « Prochaine étape » (10 Nov).
  const aside = await tops(page, ["glance", "skills-panel"]);
  expect(aside[0]).toBeLessThan(aside[1]);
  await expect(page.locator("[data-part=next-step]")).toHaveCount(0);
  await expect(page.getByText("Voir la prochaine séance")).toHaveCount(0);
  // 4. Semaine: the week's tiles above the day, and inside the day, the study app's order.
  await studyDay(page);
  const [strip, session] = await tops(page, ["week-strip", "session"]);
  expect(strip).toBeLessThan(session);
  const day = await tops(page, ["day-date", "thread", "goal", "day-segments", "day-overview", "activity-cards", "notes"]);
  for (let i = 1; i < day.length; i++) expect(day[i], `part ${i} below part ${i - 1}`).toBeGreaterThan(day[i - 1]);
  const foot = await page.getByRole("button", { name: "Valider la journée", exact: true }).boundingBox();
  expect(foot!.y).toBeGreaterThan(day[5]);
  expect(foot!.y).toBeLessThan(day[6]);
  await expect(page.locator("[data-part=week] [data-part=week-day]")).toHaveCount(7);
  // 5. Mois: the month above the same day.
  await page.getByRole("tab", { name: "Mois", exact: true }).click();
  const [calendar, monthSession] = await tops(page, ["calendar", "session"]);
  expect(calendar).toBeLessThan(monthSession);
  await expect(page.locator("[data-part=month-day]")).toHaveCount(42);
  // 6. The whole list takes the full width; « À rattraper » sits in the main column.
  await page.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
  await expect(page.locator("[data-part=columns]")).toHaveCount(0);
  await page.getByRole("tab", { name: /^À rattraper · \d+$/ }).click();
  await expect(page.locator("[data-part=main]")).toBeVisible();
  await expect(page.locator("[data-part=glance]")).toBeVisible();
});

test("the views switch by click and keyboard, and each day can be chosen in Semaine and Mois", async ({ page }) => {
  await open(page, "light", 1440);
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await tab("Aujourd’hui").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Semaine")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-part=week-strip]")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Mois")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-part=calendar]")).toBeVisible();
  await page.keyboard.press("Home");
  await expect(tab("Aujourd’hui")).toHaveAttribute("aria-selected", "true");

  // Semaine: a tile selects its day, the outline glides to it, the day panel follows.
  await studyDay(page);
  const tiles = page.locator("[data-part=week] [data-part=week-day]");
  await expect(tiles.first()).toHaveAttribute("aria-pressed", "true");
  const glide = page.locator("[data-part=week] [data-part=selection-glide]");
  const before = await glide.evaluate((el) => getComputedStyle(el).transform);
  await tiles.nth(3).click();
  await expect(tiles.nth(3)).toHaveAttribute("aria-pressed", "true");
  await expect(tiles.first()).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => glide.evaluate((el) => getComputedStyle(el).transform)).not.toBe(before);
  const dateOf = async () => (await page.locator("[data-part=day-date]").textContent())?.trim();
  const thursday = await dateOf();
  // The outline sits on the chosen tile once it has glided there.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const g = document.querySelector("[data-part=week] [data-part=selection-glide]")!.getBoundingClientRect();
        const t = document.querySelector("[data-part=week] [aria-pressed=true]")!.getBoundingClientRect();
        return Math.round(Math.abs(g.left - t.left) + Math.abs(g.width - t.width));
      }),
    )
    .toBeLessThan(2);
  // By keyboard too.
  await tiles.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(tiles.nth(1)).toHaveAttribute("aria-pressed", "true");
  expect(await dateOf()).not.toBe(thursday);
  // Rest days are tiles too, quiet and marked.
  await expect(tiles.nth(5)).toHaveAttribute("data-state", "rest");

  // Mois: a cell selects its day.
  await tab("Mois").click();
  const cells = page.locator("[data-part=month-day]:not([disabled])");
  const target = cells.filter({ hasNot: page.locator("[aria-pressed=true]") }).nth(2);
  const label = await target.getAttribute("aria-label");
  await target.click();
  await expect(page.locator(`[data-part=month-day][aria-label="${label}"]`)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-part=month-day][aria-current=date]")).toHaveCount(1);
  // The week chart's columns open their day.
  await page.locator("[data-part=glance-day]").first().click();
  await expect(tab("Aujourd’hui")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-part=glance-day]").first()).toHaveAttribute("aria-pressed", "true");
});

test("ticking an activity, validating the day and the notes are saved", async ({ page }) => {
  await open(page, "light", 1440);
  await studyDay(page);
  const segments = page.locator("[data-part=day-segments] > [data-checked]");
  await expect(segments).toHaveCount(0);
  await page.getByRole("button", { name: "Terminer : Écouter un bulletin météo", exact: true }).click();
  await expect(segments).toHaveCount(1);
  await expect(page.locator("[data-part=session]")).toContainText("1 / 4 activités validées");
  // The ticked card moves after the others, under « Activités terminées ».
  await expect(page.locator("[data-part=done-divider]")).toBeVisible();
  await expect(page.getByRole("button", { name: "Décocher : Écouter un bulletin météo", exact: true })).toBeVisible();
  // The week chart's colour follows.
  const listening = page.locator("[data-part=glance-day][aria-pressed=true] [data-skill=listening]");
  await expect.poll(() => listening.evaluate((el) => getComputedStyle(el).getPropertyValue("--part-done").trim())).toBe("1");
  // The day.
  await page.getByRole("button", { name: "Valider la journée", exact: true }).click();
  await expect(page.getByRole("button", { name: "Rouvrir la journée", exact: true })).toBeVisible();
  // The notes save when the field is left.
  const notes = page.getByLabel("Notes personnelles");
  await notes.fill("Penser aux charges.");
  await expect(page.locator("[data-part=notes]")).toContainText("Modifications non enregistrées");
  await page.locator("[data-part=day-date]").click();
  await expect(page.locator("[data-part=notes]")).toContainText("Notes enregistrées");
  // All of it is in the database.
  await page.reload();
  await studyDay(page);
  await expect(page.getByRole("button", { name: "Rouvrir la journée", exact: true })).toBeVisible();
  await expect(page.getByLabel("Notes personnelles")).toHaveValue("Penser aux charges.");
  await expect(page.getByRole("button", { name: "Décocher : Écouter un bulletin météo", exact: true })).toBeVisible();
});

test("a card: its number, the info popup, the main action and the tick, by pointer and keyboard", async ({ page }) => {
  await open(page, "light", 1440);
  await studyDay(page);
  const cards = page.getByLabel("Activités de la séance").locator("article");
  await expect(cards).toHaveCount(4);
  const card = cards.first();
  await expect(card).toContainText("01");
  await expect(card).toHaveAttribute("data-skill", "listening");
  // The info button waits in the capsule until the card is pointed at or focused.
  const info = card.getByRole("button", { name: "Voir les consignes : Écouter un bulletin météo", exact: true });
  const capsule = info.locator("xpath=..");
  await expect.poll(() => capsule.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await info.focus();
  await expect.poll(() => capsule.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog:modal")).toBeVisible();
  await expect(page.locator("dialog:modal").getByRole("heading", { name: "Votre mission" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog:modal")).toHaveCount(0);
  // A click on the card itself opens the same popup.
  await card.click({ position: { x: 30, y: 120 } });
  await expect(page.locator("dialog:modal")).toBeVisible();
  await page.keyboard.press("Escape");
  // One labelled main action, named as the old play button was.
  await expect(card.getByRole("button", { name: /^(Ouvrir|Préparer|Commencer|Reprendre) l’activité/ })).toBeVisible();
  // « Étape suivante » opens that activity's popup (12.13b).
  await page.locator("[data-part=goal]").getByRole("button").click();
  await expect(page.locator("dialog:modal")).toBeVisible();
});

for (const theme of ["light", "dark"]) {
  for (const width of [1440, 390])
    test(`contrast as it is: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width, width === 390 ? 3600 : 2200);
      await studyDay(page);
      await page.waitForTimeout(900);
      report(await measure(page, SCOPE));
    });
  for (const aura of ["--aura-sky", "--aura-rose", "--aura-peach"])
    test(`contrast with ${aura} behind everything: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440, 2200);
      await page.getByRole("tab", { name: "Mois", exact: true }).click();
      await page.addStyleTag({
        content: `.page-wash i { display: none !important; } .page-wash { background: color-mix(in srgb, var(${aura}) calc(var(--wash-share) * 100%), var(--surface-page)) !important; }`,
      });
      await page.waitForTimeout(900);
      report(await measure(page, SCOPE));
    });
}

for (const theme of ["light", "dark"])
  test(`the design language holds on every view and popup: ${theme}`, async ({ page }) => {
    test.setTimeout(180_000);
    // One past day left undone, so « À rattraper » shows its filters and rows, not its empty state.
    const past = await db.scheduleDay.findFirstOrThrow({ where: { schedule: { title: TITLE }, dateKey: monday } });
    await db.scheduleDay.update({
      where: { id: past.id },
      data: {
        completed: false,
        activitiesJson: JSON.stringify(JSON.parse(past.activitiesJson).map((a: { checked?: boolean }) => ({ ...a, checked: false }))),
      },
    });
    await open(page, theme, 1440);
    const modal = (open: (p: Page) => Promise<void>) => ({
      open: async (p: Page) => {
        await open(p);
        await expect(p.locator("dialog:modal")).toBeVisible();
      },
      close: async (p: Page) => {
        // Off the words: with one pointed at, the first Escape closes its hover, not the dialog.
        await p.mouse.move(2, 2);
        await expect(p.locator(".interactive-word-hover-tooltip")).toHaveCount(0);
        await p.keyboard.press("Escape");
        await expect(p.locator("dialog:modal")).toHaveCount(0);
      },
    });
    await expectConformance(page, ["[data-part=planifier]"], [
      { name: "Aujourd’hui" },
      { name: "Semaine, a study day", open: studyDay },
      { name: "a card hovered", open: async (p) => p.getByLabel("Activités de la séance").locator("article").first().hover() },
      { name: "Mois", open: async (p) => p.getByRole("tab", { name: "Mois", exact: true }).click() },
      { name: "À rattraper", open: async (p) => p.getByRole("tab", { name: /^À rattraper · \d+$/ }).click() },
      { name: "Toutes les activités", open: async (p) => p.getByRole("tab", { name: "Toutes les activités", exact: true }).click() },
      { name: "a rest day", open: async (p) => {
        await p.getByRole("tab", { name: "Semaine", exact: true }).click();
        await p.locator("[data-part=week-day][data-state=rest]").first().click();
      } },
      { name: "Historique", ...modal(async (p) => p.getByRole("button", { name: "Historique", exact: true }).click()) },
      { name: "Supprimer le programme", ...modal(async (p) => p.getByRole("button", { name: "Supprimer le programme", exact: true }).click()) },
      {
        name: "An activity’s popup",
        ...modal(async (p) => {
          await studyDay(p);
          await p.getByRole("button", { name: /^Voir les consignes/ }).first().click();
        }),
      },
      { name: "path card's tip", open: async (p) => p.locator("[data-part=journey] [data-info-tip]").first().focus() },
      { name: "Recalculer, step 1", open: async (p) => p.getByRole("button", { name: "Recalculer mon parcours", exact: true }).click() },
      { name: "Recalculer, step 2", open: async (p) => p.getByRole("button", { name: "Continuer", exact: true }).click() },
      {
        name: "Recalculer, step 3",
        open: async (p) => p.getByRole("button", { name: "Continuer", exact: true }).click(),
        close: async (p) => p.getByRole("button", { name: "Retour à mon programme", exact: true }).click(),
      },
      { name: "Nouveau programme, step 1", open: async (p) => p.getByRole("button", { name: "Nouveau programme", exact: true }).click() },
      { name: "Nouveau programme, step 2", open: async (p) => p.getByRole("button", { name: "Continuer", exact: true }).click() },
      {
        name: "Nouveau programme, step 3",
        open: async (p) => p.getByRole("button", { name: "Continuer", exact: true }).click(),
        close: async (p) => p.getByRole("button", { name: "Retour à mon programme", exact: true }).click(),
      },
    ]);
  });

for (const theme of ["light", "dark"])
  test(`the full list paints no box inside its search field or cells: ${theme}`, async ({ page }) => {
    await open(page, theme, 1440);
    await page.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
    await expect(page.locator("[data-part=planifier] input[type=search]")).toBeVisible();
    expect(await readPaintedBoxes(page, ["label[class*=search]", "td[class*=activity]"])).toEqual([]);
  });

test.describe("identity and readability", () => {
  for (const theme of ["light", "dark"])
    test(`competence colours are identity, headings carry a wayfinding icon: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440);
      await studyDay(page);
      const token = (name: string) =>
        page.evaluate((name) => {
          const probe = document.createElement("i");
          probe.style.color = `var(${name})`;
          document.body.append(probe);
          const colour = getComputedStyle(probe).color;
          probe.remove();
          return colour;
        }, name);
      // The card, the day's bar, the week chart and the competence bars take the competence's colour.
      for (const skill of SKILLS) {
        const colour = await token(`--skill-${skill}`);
        const segment = page.locator(`[data-part=day-segments] > [data-skill=${skill}]`).first();
        expect(await segment.evaluate((el) => getComputedStyle(el, "::after").backgroundColor), `${skill} day bar`).toBe(colour);
        const part = page.locator(`[data-part=glance-day] [data-skill=${skill}]`).first();
        expect(await part.evaluate((el) => getComputedStyle(el, "::after").backgroundColor), `${skill} week chart`).toBe(colour);
      }
      await expect(page.getByLabel("Activités de la séance").locator("article[data-skill=grammar]")).toHaveCount(1);
      // No gradients anywhere on the page's own parts (the wash is the one colour field).
      const gradients = await page.locator("[data-part=planifier] *:not(.page-wash, .page-wash *)").evaluateAll((all) =>
        all.filter((el) => /gradient/.test(getComputedStyle(el).backgroundImage)).map((el) => el.className.toString().slice(0, 50)),
      );
      expect(gradients).toEqual([]);
      // No uppercase eyebrows: every panel heads with a SectionHeading whose icon is in colour.
      for (const part of ["journey", "glance", "skills-panel", "session", "week-strip"]) {
        const heading = page.locator(`[data-part=${part}] [data-tone]`).first();
        await expect(heading.locator("svg"), part).toBeVisible();
        const [icon, words] = await heading.evaluate((el) => [getComputedStyle(el.querySelector("svg")!).color, getComputedStyle(el).color]);
        expect(icon, part).not.toBe(words);
      }
      // « Fil du jour »: the box, its words as word chips that open word cards, its structure.
      const thread = page.getByRole("region", { name: "Fil du jour" });
      await expect(thread.locator("[data-part=day-words] li")).toHaveCount(3);
      await expect(thread.locator("[data-part=day-structure]")).toContainText("Les questions avec est-ce que");
      await expect(thread.locator(".interactive-word").first()).toBeVisible();
    });

  test("one thing leads: the validated time over the planned", async ({ page }) => {
    await open(page, "light", 1440);
    const summary = page.locator("[data-part=skill-summary]");
    const [lead, rest] = await Promise.all(
      [summary.locator("p strong"), summary.locator("p > span")].map((el) =>
        el.evaluate((node) => ({ size: parseFloat(getComputedStyle(node).fontSize), colour: getComputedStyle(node).color })),
      ),
    );
    expect(lead.size).toBeGreaterThan(rest.size * 1.2);
    expect(rest.colour).not.toBe(lead.colour);
  });

  test("the path and the competences answer hover and keyboard (the user, 10 Nov)", async ({ page }) => {
    await open(page, "light", 1440);
    // The path: today marked on it, its weeks as ticks, and a tooltip saying the days.
    const track = page.locator("[data-part=journey-track]");
    await expect(track.locator("[data-part=journey-today]")).toContainText("Aujourd’hui");
    await track.focus();
    await expect(page.getByRole("tooltip")).toContainText(/Jour \d+ sur 21 · \d+ jours restants/);
    // Four numbers, four rings of one family, in the flag colours.
    await expect(page.locator("[data-part=metrics] [data-part=ring-meter]")).toHaveCount(4);
    const tones = await page.locator("[data-part=metrics] [data-part=ring-meter]").evaluateAll((all) => all.map((el) => el.getAttribute("data-tone")));
    expect(tones.every((tone) => tone === "flag-1" || tone === "flag-3")).toBe(true);
    // Vos compétences: the total in the six colours, then rows that say more on focus.
    await expect(page.locator("[data-part=skills-panel] [data-part=skill-bar]")).toBeVisible();
    const row = page.locator("[data-part=skill-row][data-skill=listening]");
    await row.hover();
    await expect(page.getByRole("tooltip")).toContainText(/Écoute : .* validées sur .* cette semaine · reste/);
    await expect.poll(() => row.locator("[class*=percent]").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    await page.mouse.move(0, 0);
    // By keyboard: each row is a stop and shows its share when focused.
    await row.focus();
    // Each meter's track is the competence's own tint, not grey, and its fill the competence's colour.
    const meter = row.locator("[data-part=skill-meter]");
    const [track_, fill] = await meter.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el.firstElementChild!).backgroundColor]);
    expect(track_).not.toBe(fill);
    await page.keyboard.press("Tab");
    await expect(page.locator("[data-part=skill-row]").nth(1)).toBeFocused();
  });

  test("long explanations sit behind an info tip, reachable by keyboard", async ({ page }) => {
    await open(page, "light", 1440);
    const journey = page.getByRole("region", { name: "Mon parcours" });
    await expect(journey.getByText("pas à une mesure chronométrée", { exact: false })).toHaveCount(0);
    await journey.locator("[data-info-tip]:not([data-help-tip])").first().focus();
    await expect(page.getByRole("tooltip")).toContainText("certification CECR");
    // Each metric has a « ? » that explains it in English.
    const help = journey.locator("[data-help-tip]");
    await expect(help).toHaveCount(4);
    await expect(help.first()).toHaveAttribute("lang", "en");
    await help.first().focus();
    await expect(page.getByRole("tooltip")).toContainText("ticked as done");
  });

  for (const theme of ["light", "dark"])
    test(`an activity's popup: headings in its competence, readable: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440);
      await studyDay(page);
      await page.getByRole("button", { name: /^Voir les consignes/ }).first().click();
      const dialog = page.locator("dialog:modal");
      await expect(dialog).toBeVisible();
      for (const name of ["Votre mission", "La méthode", "À la fin de l’activité"]) {
        const heading = dialog.getByRole("heading", { name, exact: true });
        await expect(heading).toHaveAttribute("data-tone", /^(listening|speaking|reading|writing|grammar|vocabulary)$/);
      }
      await page.addStyleTag({ content: "[data-shelf] { visibility: hidden !important; }" });
      await page.waitForTimeout(400);
      const readings = await measure(page, ["dialog[open]"]);
      expect(readings.length).toBeGreaterThan(5);
      expect(readings.filter((r) => r.ratio < r.needs), "text below its minimum").toEqual([]);
    });
});

for (const theme of ["light", "dark"])
  test(`the popup's grammar chip is readable and a quiet step from the popup: ${theme}`, async ({ page }) => {
    // The user, 10 Nov: the grammar point sat in "a grey box ... barely visible".
    await open(page, theme, 1440);
    await studyDay(page);
    await page.getByRole("button", { name: "Voir les consignes : Le passé composé avec être", exact: true }).click();
    const dialog = page.locator("dialog:modal");
    await expect(dialog.locator("[data-part=detail-head][data-tint=grammar]")).toBeVisible();
    await expect(dialog.locator("ol li")).toHaveCount(3);
    const chip = dialog.locator("[data-part=detail-focus] li > span").first();
    await expect(chip).toBeVisible();
    await page.addStyleTag({ content: "[data-shelf] { visibility: hidden !important; }" });
    await page.waitForTimeout(900);
    const readings = await measure(page, ["[data-part=detail-focus]"]);
    expect(readings.length).toBeGreaterThan(0);
    expect(readings.filter((r) => r.ratio < r.needs), "chip text below its minimum").toEqual([]);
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
        // Averages, since the popup's frost blurs the page behind it: inside the fill at its left
        // middle (clear of the hairline and the dot), and the popup just left of the chip.
        const area = (x0: number, x1: number) => {
          let sum = 0;
          let n = 0;
          for (let x = x0; x <= x1; x++)
            for (let y = box.y + box.height * 0.3; y <= box.y + box.height * 0.7; y += 2) {
              sum += lum(x, y);
              n++;
            }
          return sum / n;
        };
        const fill = area(box.x + 3, box.x + 6);
        const panel = area(box.x - 14, box.x - 4);
        const [hi, lo] = fill > panel ? [fill, panel] : [panel, fill];
        return (hi + 0.05) / (lo + 0.05);
      },
      { shot, box },
    );
    expect(ratio, `fill against the popup, ${theme}`).toBeGreaterThanOrEqual(1.08);
    expect(ratio, `fill against the popup, ${theme}: not a dark pill`).toBeLessThan(1.6);
    // Marking it done from the popup: the two buttons share one height.
    const heights = await dialog.locator("footer button").evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);
  });

test.describe("motion", () => {
  test("things arrive in order and grow once, then nothing runs while idle", async ({ page }) => {
    await open(page, "light", 1440);
    const order = await page
      .locator("[data-part=planifier] section.motion-enter")
      .evaluateAll((all) => all.map((el) => Number(getComputedStyle(el).getPropertyValue("--motion-order") || 0)));
    expect(order[0]).toBe(0);
    expect([...order].sort((a, b) => a - b)).toEqual(order.slice().sort((a, b) => a - b));
    // The chart's columns rise and the competence bars grow, each once.
    await expect(page.locator("[data-part=glance] .motion-rise").first()).toBeAttached();
    await studyDay(page);
    // A new day glides in.
    await expect(page.locator("[data-part=day-glide]")).toHaveClass(/motion-step-forward/);
    await page.waitForTimeout(2000);
    const running = await page.evaluate(() =>
      document.getAnimations().filter((a) => {
        const target = (a.effect as KeyframeEffect | null)?.target as Element | null;
        return a.playState === "running" && !!target?.closest("[data-part=planifier]");
      }).length,
    );
    expect(running).toBe(0);
  });

  test("reduced motion: everything is in its final place at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "light", 1440);
    await studyDay(page);
    await page.getByRole("button", { name: "Terminer : Écouter un bulletin météo", exact: true }).click();
    await page.waitForTimeout(250);
    const state = await page.evaluate(() => {
      const fill = document.querySelector("[data-part=day-segments] > [data-checked]")!;
      const glide = document.querySelector("[data-part=week] [data-part=selection-glide]")!;
      return {
        fill: getComputedStyle(fill, "::after").transform,
        glideTransition: getComputedStyle(glide).transitionDuration,
        running: document.getAnimations().filter((a) => a.playState === "running").length,
      };
    });
    expect(state.fill).toBe("matrix(1, 0, 0, 1, 0, 0)");
    expect(state.glideTransition.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
  });
});

test("every width and theme: no sideways scroll, every feature reachable", async ({ page }) => {
  test.setTimeout(240_000);
  if (shots) fs.mkdirSync(shots, { recursive: true });
  for (const theme of ["light", "dark"])
    for (const width of [1440, 1024, 768, 390]) {
      await open(page, theme, width);
      for (const view of ["Aujourd’hui", "Semaine", "Mois"]) {
        await page.getByRole("tab", { name: view, exact: true }).click();
        if (view === "Semaine") await page.locator("[data-part=week-day]").first().click();
        await page.waitForTimeout(500);
        // Read first, before anything that could make the page lay out again (a transient overflow,
        // such as a day sliding in, would vanish); then name what sticks out, for the report.
        const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
        const wide = fits
          ? []
          : await page.evaluate(() =>
              [`scrollWidth ${document.documentElement.scrollWidth}`].concat(
                [...document.querySelectorAll("body *:not(.page-wash *)")]
                  .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1)
                  .slice(0, 8)
                  .map((el) => `${el.tagName.toLowerCase()}[${el.getAttribute("data-part") || String(el.className).slice(0, 40)}] right ${Math.round(el.getBoundingClientRect().right)}`),
              ),
            );
        expect(fits, `${theme} ${width} ${view}: wider than the page: ${wide.join(", ")}`).toBe(true);
        if (shots) {
          const height = await page.evaluate(() => document.documentElement.scrollHeight);
          await page.addStyleTag({ content: `.page-wash { position: absolute !important; height: ${height}px !important; }` });
          await page.screenshot({ path: path.join(shots, `schedule-${view.slice(0, 4)}-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
        }
      }
      for (const name of ["Recalculer mon parcours", "Historique", "Nouveau programme", "Supprimer le programme", "Ouvrir les activités"])
        await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
      await expect(page.getByRole("tab", { name: "Toutes les activités", exact: true })).toBeVisible();
      await expect(page.getByRole("tab", { name: /^À rattraper · \d+$/ })).toBeVisible();
      await expect(page.locator("[data-part=streak]")).toBeVisible();
    }
});

/* 1.7.20+3: the top row is two capsules of one material at one height: the toolbar (views, the
 * whole list, « À rattraper » as tabs, then a divider and the door to Activités) and the streak. */
const rowShots = process.env.FRENCHPREP_ROW_SHOTS_DIR;
for (const theme of ["light", "dark"])
  for (const width of [1440, 768, 390])
    test(`the top row: one toolbar and the streak, one height and material, the door to Activités: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width);
      const row = page.locator("[data-part=views]");
      const toolbar = row.locator("[data-part=tabs-capsule]");
      const door = toolbar.getByRole("button", { name: "Ouvrir les activités", exact: true });
      const streak = row.locator("[data-part=streak-badge]");
      // One set of choices: the five views are tabs of one tablist; the door is outside it.
      const tabs = toolbar.getByRole("tablist", { name: "Vue du programme" }).getByRole("tab");
      await expect(tabs).toHaveCount(5);
      await expect(toolbar.locator("[role=tablist] [data-part=capsule-door]")).toHaveCount(0);
      const looks = await Promise.all(
        [toolbar, streak].map((part) =>
          part.evaluate((el) => {
            const style = getComputedStyle(el);
            return { h: el.getBoundingClientRect().height, bg: style.backgroundColor, shadow: style.boxShadow, edge: style.borderTopColor };
          }),
        ),
      );
      const rowH = await page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.height = "var(--control-row-h)";
        document.body.append(probe);
        const h = probe.getBoundingClientRect().height;
        probe.remove();
        return h;
      });
      for (const look of looks) expect(Math.abs(look.h - rowH)).toBeLessThan(1);
      expect(looks[0]).toEqual({ ...looks[1], h: looks[0].h });
      expect(looks[0].shadow).not.toBe("none");
      // The door sits inside the toolbar, centred on it, and the toolbar never runs off the page.
      const [bar, doorBox] = await Promise.all([toolbar.boundingBox(), door.boundingBox()]);
      expect(doorBox!.x + doorBox!.width).toBeLessThanOrEqual(bar!.x + bar!.width);
      expect(Math.abs(doorBox!.y + doorBox!.height / 2 - (bar!.y + bar!.height / 2))).toBeLessThan(1);
      expect(bar!.x + bar!.width).toBeLessThanOrEqual(width);
      const badge = await streak.boundingBox();
      expect(badge!.x + badge!.width, "the streak keeps to the page").toBeLessThanOrEqual(width);
      if (rowShots) {
        fs.mkdirSync(rowShots, { recursive: true });
        await row.screenshot({ path: path.join(rowShots, `planner-row-${theme}-${width}.png`), animations: "disabled" });
      }
      // « À rattraper » and the whole list are tabs of the same bar now.
      await tabs.nth(4).click();
      await expect(tabs.nth(4)).toHaveAttribute("aria-selected", "true");
      await door.hover();
      await expect(page.getByRole("tooltip")).toContainText("Ouvrir les activités");
      if (rowShots && width === 1440)
        await row.screenshot({ path: path.join(rowShots, `planner-row-${theme}-catchup-hover.png`), animations: "disabled" });
      await door.click();
      await expect(page).toHaveURL(/\/flashcards$/);
    });
