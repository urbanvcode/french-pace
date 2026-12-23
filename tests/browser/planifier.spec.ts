// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { addDays, localDate, weekday } from "../../src/lib/schedule/planner";
import { measureTextContrast as measure, type Reading } from "./text-contrast";
import { expectConformance, readPaintedBoxes } from "./design-conformance";

/**
 * The Planifier as rebuilt on 22 Dec 2026: the parcours on its card (weeks as glasses, a flower or
 * words), then one card holding the week as a grid of competences, as seven days or as a month, the
 * open day joined under its column, the whole list and « À rattraper ». Finished work is in colour,
 * what is left is white. Text contrast is measured from real pixels.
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
  await expect(page.getByRole("heading", { level: 1, name: /A2\s*vers\s*B1/ })).toBeVisible();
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
  await p.locator("[data-part=week-day]").first().click();
  await expect(p.locator("[data-part=week-day]").first()).toHaveAttribute("aria-pressed", "true");
}

/** Everything done to the programme as a whole sits in one named menu. */
async function programme(p: Page, name: string) {
  await p.locator("[data-part=programme-menu]").click();
  await p.getByRole("menuitem", { name, exact: true }).click();
}

const tile = (p: Page, title: string) => p.getByLabel("Activités de la séance").locator("article").filter({ hasText: title });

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
  expect(html).toContain("Vos compétences");
});

test("the parcours, then one card with the week and the open day under its column", async ({ page }) => {
  await open(page, "light", 1440, 1400);
  const [journey, card, grid, session] = await tops(page, ["journey", "programme", "grid", "session"]);
  expect(journey).toBeLessThan(card);
  expect(card).toBeLessThan(grid);
  expect(grid).toBeLessThan(session);
  const tabs = await page.locator("[data-part=views] [role=tab]").allTextContents();
  expect(tabs.slice(0, 4)).toEqual(["Grille", "Semaine", "Mois", "Liste"]);
  expect(tabs[4]).toMatch(/^À rattraper\d+$/);
  await expect(page.locator("[data-part=skill-row]")).toHaveCount(6);
  await expect(page.locator("[data-part=week-day]")).toHaveCount(7);
  // The open day's column stands exactly over its day and reaches the panel.
  await studyDay(page);
  await page.getByRole("tab", { name: "Grille", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const box = (part: string) => document.querySelector(`[data-part=grid] ${part}`)!.getBoundingClientRect();
        const [column, day] = [box("[data-part=selection-glide]"), box("[aria-pressed=true]")];
        const panel = document.querySelector("[data-part=session]")!.getBoundingClientRect();
        return Math.round(Math.abs(column.left - day.left) + Math.abs(column.width - day.width) + Math.abs(column.bottom - panel.top));
      }),
    )
    .toBeLessThan(3);
  const day = await tops(page, ["day-date", "activity-cards", "goal"]);
  for (let i = 1; i < day.length; i++) expect(day[i], `part ${i} below part ${i - 1}`).toBeGreaterThan(day[i - 1]);
  await page.getByRole("tab", { name: "Mois", exact: true }).click();
  const [calendar, monthSession] = await tops(page, ["calendar", "session"]);
  expect(calendar).toBeLessThan(monthSession);
  // The lists take the card to themselves.
  await page.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
  await expect(page.locator("[data-part=activity-list]")).toBeVisible();
  await expect(page.locator("[data-part=session]")).toHaveCount(0);
  await page.getByRole("tab", { name: /^À rattraper · \d+$/ }).click();
  await expect(page.locator("[data-part=catch-up]")).toBeVisible();
});

test("a circle opens its activity beside it; finished work is in colour, the rest is white", async ({ page }) => {
  await open(page, "light", 1440, 1300);
  await studyDay(page);
  await page.getByRole("tab", { name: "Grille", exact: true }).click();
  const spot = page.locator("[data-part=skill-row][data-skill=listening] button").first();
  const ground = (target: typeof spot) => target.evaluate((el) => getComputedStyle(el).backgroundColor);
  await spot.click();
  const popup = page.getByRole("dialog", { name: "Écouter un bulletin météo" });
  await expect(popup).toBeVisible();
  const [a, b] = [(await spot.boundingBox())!, (await popup.boundingBox())!];
  expect(b.x >= a.x + a.width || b.x + b.width <= a.x, "beside the circle, not over it").toBe(true);
  const white = await ground(tile(page, "Écouter un bulletin météo").getByRole("button").first());
  await popup.getByRole("button", { name: "Terminer : Écouter un bulletin météo", exact: true }).click();
  await expect(popup).toContainText("terminée");
  await expect(popup.getByRole("button", { name: "Décocher : Écouter un bulletin météo", exact: true })).toBeVisible();
  await expect(spot).toHaveAttribute("data-done", "true");
  await expect.poll(() => ground(tile(page, "Écouter un bulletin météo").getByRole("button").first())).not.toBe(white);
  expect(await ground(tile(page, "Lire une annonce").getByRole("button").first())).toBe(white);
  // Opened again just after its tick, it stays its own size: no scrollbar while anything plays.
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await spot.click();
  const grown = await page.locator("[popover][role=dialog]").evaluate(async (el) => {
    let most = 0;
    for (let frame = 0; frame < 40; frame++) {
      most = Math.max(most, el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth);
      await new Promise(requestAnimationFrame);
    }
    return most;
  });
  expect(grown).toBeLessThanOrEqual(0);
  // Its method opens from there, and the popup leaves.
  await popup.getByRole("button", { name: /^Voir les consignes/ }).click();
  await expect(page.locator("dialog:modal")).toBeVisible();
  await expect(page.locator("[popover][role=dialog]")).toHaveCount(0);
});

test("the learner picks how the parcours looks; it folds; both are kept", async ({ page }) => {
  await open(page, "light", 1440);
  const journey = page.locator("[data-part=journey]");
  await expect(journey).toHaveAttribute("data-top", "weeks");
  await expect(journey.locator("[data-part=weeks] li")).toHaveCount(4);
  await journey.locator("[data-part=weeks] button").nth(2).click();
  await expect(page.locator("[data-part=move]").getByRole("button", { name: "Aujourd’hui", exact: true })).toBeVisible();
  for (const [name, top] of [["La fleur", "flower"], ["En mots", "words"]]) {
    await page.getByRole("button", { name: "Changer la présentation", exact: true }).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
    await expect(journey).toHaveAttribute("data-top", top);
    await expect(journey.getByRole("heading", { level: 1 })).toHaveCount(1);
  }
  await page.getByRole("button", { name: "Replier le parcours", exact: true }).click();
  await page.reload();
  await expect(journey).toHaveAttribute("data-top", "words");
  await expect(page.getByRole("button", { name: "Déplier le parcours", exact: true })).toBeVisible();
  await expect(page.locator("[data-part=metrics]")).toHaveCount(0);
});

test("the views switch by click and keyboard, and each day can be chosen in every one", async ({ page }) => {
  await open(page, "light", 1440);
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await tab("Grille").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Semaine")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-part=week]")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Mois")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-part=calendar]")).toBeVisible();
  await page.keyboard.press("Home");
  await expect(tab("Grille")).toHaveAttribute("aria-selected", "true");
  await studyDay(page);
  const days = page.locator("[data-part=week] [data-part=week-day]");
  const dateOf = async () => (await page.locator("[data-part=day-date]").textContent())?.trim();
  const first = await dateOf();
  await days.nth(3).click();
  await expect(days.nth(3)).toHaveAttribute("aria-pressed", "true");
  await expect(days.first()).toHaveAttribute("aria-pressed", "false");
  await expect.poll(dateOf).not.toBe(first);
  await days.nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(days.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(days.nth(5)).toHaveAttribute("data-state", "rest");
  // Mois: a cell selects its day, and today is marked.
  await tab("Mois").click();
  const cells = page.locator("[data-part=month-day][aria-pressed=false]");
  const label = await cells.nth(2).getAttribute("aria-label");
  await cells.nth(2).click();
  await expect(page.locator(`[data-part=month-day][aria-label="${label}"]`)).toHaveAttribute("aria-pressed", "true");
  // Back to today in one step.
  await page.locator("[data-part=move]").getByRole("button", { name: "Aujourd’hui", exact: true }).click();
  await expect(page.locator("[data-part=month-day][aria-current=date]")).toHaveAttribute("aria-pressed", "true");
});

test("ticking an activity, validating the day and the notes are saved", async ({ page }) => {
  await open(page, "light", 1440);
  await studyDay(page);
  const done = page.getByLabel("Activités de la séance").locator("article[data-done]");
  await expect(done).toHaveCount(0);
  await page.getByRole("button", { name: "Terminer : Écouter un bulletin météo", exact: true }).click();
  await expect(done).toHaveCount(1);
  await expect(page.locator("[data-part=day-date]")).toContainText("45 min restantes");
  await expect(page.getByRole("button", { name: "Décocher : Écouter un bulletin météo", exact: true })).toBeVisible();
  // The day.
  await page.getByRole("button", { name: "Valider la journée", exact: true }).click();
  await expect(page.getByRole("button", { name: "Rouvrir la journée", exact: true })).toBeVisible();
  // Its finish plays over the activities it celebrates.
  const cards = (await page.locator("[data-part=activity-cards]").boundingBox())!;
  const moment = (await page.locator("[data-part=session] [data-moment=results]").boundingBox())!;
  expect(Math.abs(moment.x + moment.width / 2 - cards.x - cards.width / 2)).toBeLessThan(3);
  // The notes wait behind their button, and save when the field is left.
  await page.getByRole("button", { name: "Notes", exact: true }).click();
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

test("a tile opens as a whole; its method and its tick are its own", async ({ page }) => {
  await open(page, "light", 1440);
  await studyDay(page);
  const tiles = page.getByLabel("Activités de la séance").locator("article");
  await expect(tiles).toHaveCount(4);
  await expect(tiles.first()).toHaveAttribute("data-skill", "listening");
  // As wide as it is long: twenty minutes against ten.
  const [long, short] = [(await tiles.nth(0).boundingBox())!, (await tiles.nth(3).boundingBox())!];
  expect(long.width).toBeGreaterThan(short.width);
  const info = tiles.first().getByRole("button", { name: "Voir les consignes : Écouter un bulletin météo", exact: true });
  await expect.poll(() => info.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await info.focus();
  await expect.poll(() => info.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog:modal")).toContainText("Une consigne.");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog:modal")).toHaveCount(0);
  // Anywhere else on it opens the activity.
  await expect(tiles.first().getByRole("button", { name: /^(Ouvrir|Préparer|Commencer|Reprendre) l’activité/ })).toBeVisible();
  await tiles.first().click({ position: { x: 30, y: 120 } });
  await expect(page).not.toHaveURL(/\/schedule$/);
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
      { name: "Grille" },
      { name: "Semaine, a study day", open: studyDay },
      { name: "a card hovered", open: async (p) => p.getByLabel("Activités de la séance").locator("article").first().hover() },
      { name: "Mois", open: async (p) => p.getByRole("tab", { name: "Mois", exact: true }).click() },
      { name: "À rattraper", open: async (p) => p.getByRole("tab", { name: /^À rattraper · \d+$/ }).click() },
      { name: "Toutes les activités", open: async (p) => p.getByRole("tab", { name: "Toutes les activités", exact: true }).click() },
      { name: "a rest day", open: async (p) => {
        await p.getByRole("tab", { name: "Semaine", exact: true }).click();
        await p.locator("[data-part=week-day][data-state=rest]").first().click();
      } },
      { name: "En fleur", open: async (p) => {
        await p.getByRole("button", { name: "Changer la présentation", exact: true }).click();
        await p.getByRole("menuitem", { name: "La fleur", exact: true }).click();
      } },
      { name: "Historique", ...modal(async (p) => programme(p, "Vos programmes")) },
      { name: "Supprimer le programme", ...modal(async (p) => programme(p, "Supprimer le programme")) },
      {
        name: "An activity’s popup",
        ...modal(async (p) => {
          await studyDay(p);
          await p.getByRole("button", { name: /^Voir les consignes/ }).first().click();
        }),
      },
      { name: "path card's tip", open: async (p) => p.locator("[data-part=journey] [data-info-tip]").first().focus() },
      { name: "Recalculer, step 1", open: async (p) => programme(p, "Recalculer mon parcours") },
      { name: "Recalculer, step 2", open: async (p) => p.getByRole("button", { name: "Continuer", exact: true }).click() },
      {
        name: "Recalculer, step 3",
        open: async (p) => p.getByRole("button", { name: "Continuer", exact: true }).click(),
        close: async (p) => p.getByRole("button", { name: "Retour à mon programme", exact: true }).click(),
      },
      { name: "Nouveau programme, step 1", open: async (p) => programme(p, "Nouveau programme") },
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
    test(`competence colours are identity, the day tells its thread: ${theme}`, async ({ page }) => {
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
      // The circles, the competence bars and the tiles take the competence's colour.
      await page.getByRole("tab", { name: "Grille", exact: true }).click();
      for (const skill of SKILLS) {
        const colour = await token(`--skill-${skill}`);
        const row = page.locator(`[data-part=skill-row][data-skill=${skill}]`);
        expect(await row.locator("i").first().evaluate((el) => getComputedStyle(el, "::after").backgroundColor), `${skill} bar`).toBe(colour);
        expect(await row.locator("button").first().evaluate((el) => getComputedStyle(el).color), `${skill} circle`).toBe(colour);
      }
      await expect(page.getByLabel("Activités de la séance").locator("article[data-skill=grammar]")).toHaveCount(1);
      // « Fil du jour »: the box, its words as word chips that open word cards, its structure.
      const thread = page.getByRole("group", { name: "Fil du jour" });
      await expect(thread.locator("[data-part=day-words] dd > span")).toHaveCount(3);
      await expect(thread.locator("[data-part=day-structure]")).toContainText("Les questions avec est-ce que");
      await expect(thread.locator(".interactive-word").first()).toBeVisible();
    });

  test("long explanations sit behind an info tip, reachable by keyboard", async ({ page }) => {
    await open(page, "light", 1440);
    const journey = page.getByRole("region", { name: "Mon parcours" });
    await expect(journey.getByText("pas à une mesure chronométrée", { exact: false })).toHaveCount(0);
    await journey.locator("[data-info-tip]:not([data-help-tip])").first().focus();
    await expect(page.getByRole("tooltip")).toContainText("certification CECR");
    // Each metric has a « ? » that explains it in English.
    const help = journey.locator("[data-help-tip]");
    await expect(help).toHaveCount(2);
    await expect(help.first()).toHaveAttribute("lang", "en");
    await help.first().focus();
    await expect(page.getByRole("tooltip")).toContainText("ticked as done");
  });

  for (const theme of ["light", "dark"])
    test(`an activity's window: its parts named, readable: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440);
      await studyDay(page);
      await page.getByRole("button", { name: /^Voir les consignes/ }).first().click();
      const dialog = page.locator("dialog:modal");
      await expect(dialog).toBeVisible();
      for (const name of ["Votre mission", "La méthode", "À la fin de l’activité"]) await expect(dialog.getByRole("heading", { name, exact: true })).toBeAttached();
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
    const chip = dialog.locator("[data-part=detail-focus] li").first();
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
    await studyDay(page);
    // A new day glides in.
    await expect(page.locator("[data-part=day-glide]")).toHaveClass(/motion-step-forward/);
    await page.waitForTimeout(2000);
    const running = await page.evaluate(() =>
      document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).filter((a) => {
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
      const glide = document.querySelector("[data-part=week] [data-part=selection-glide]")!;
      return {
        glideTransition: getComputedStyle(glide).transitionDuration,
        running: document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).filter((a) => a.playState === "running").length,
      };
    });
    expect(state.glideTransition.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
  });
});

test("every width and theme: no sideways scroll, every feature reachable", async ({ page }) => {
  test.setTimeout(240_000);
  if (shots) fs.mkdirSync(shots, { recursive: true });
  for (const theme of ["light", "dark"])
    for (const width of [1440, 1024, 768, 390]) {
      await open(page, theme, width);
      for (const view of ["Grille", "Semaine", "Mois"]) {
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
      await expect(page.getByRole("button", { name: "Ouvrir les activités", exact: true })).toBeVisible();
      await page.locator("[data-part=programme-menu]").click();
      for (const name of ["Recalculer mon parcours", "Nouveau programme", "Vos programmes", "Mes progrès", "Supprimer le programme"])
        await expect(page.getByRole("menuitem", { name, exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("tab", { name: "Toutes les activités", exact: true })).toBeVisible();
      await expect(page.getByRole("tab", { name: /^À rattraper · \d+$/ })).toBeVisible();
      await expect(page.locator("[data-part=streak]")).toBeVisible();
    }
});

for (const width of [1440, 768, 390])
  test(`the views are one set of tabs, with the door to Activités beside them: ${width}`, async ({ page }) => {
    await open(page, "light", width);
    const toolbar = page.locator("[data-part=views] [data-part=tabs-capsule]");
    const tabs = toolbar.getByRole("tablist", { name: "Vue du programme" }).getByRole("tab");
    await expect(tabs).toHaveCount(5);
    await expect(toolbar.locator("[role=tablist] [data-part=capsule-door]")).toHaveCount(0);
    const bar = (await toolbar.boundingBox())!;
    expect(bar.x + bar.width).toBeLessThanOrEqual(width);
    const badge = (await page.locator("[data-part=streak-badge]").boundingBox())!;
    expect(badge.x + badge.width, "the streak keeps to the page").toBeLessThanOrEqual(width);
    await tabs.nth(4).click();
    await expect(tabs.nth(4)).toHaveAttribute("aria-selected", "true");
    await toolbar.getByRole("button", { name: "Ouvrir les activités", exact: true }).click();
    await expect(page).toHaveURL(/\/flashcards$/);
  });
