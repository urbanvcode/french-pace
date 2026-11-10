import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { addDays, localDate, weekday } from "../../src/lib/schedule/planner";
import { measureTextContrast as measure, type Reading } from "./text-contrast";
import { expectConformance, readPaintedBoxes } from "./design-conformance";

/**
 * The Planifier as built in 12.13 (« Le parcours »): the path leads, one solid segment per week,
 * glass over the flag wash. Text contrast is measured from real pixels, as on home, with the page as
 * it is and with the wash's strongest colours forced behind everything.
 *
 * FRENCHPREP_PLANIFIER_SHOTS_DIR=<dir> also writes shots at every width and theme.
 */
const TITLE = "Planifier 12.13 fixture";
const today = localDate();
const monday = addDays(today, 1 - weekday(today) - 7);
const SCOPE = ["[data-part=planifier]", ".topbar", ".footer"];
const shots = process.env.FRENCHPREP_PLANIFIER_SHOTS_DIR;

async function seed() {
  await db.studySchedule.deleteMany({ where: { title: TITLE } });
  const days = Array.from({ length: 21 }, (_, index) => {
    const dateKey = addDays(monday, index);
    const rest = weekday(dateKey) > 5;
    const past = dateKey < today;
    const activities = rest
      ? []
      : (["listening", "grammar", "reading"] as const).map((skill, n) => ({
          id: `pl-${index}-${n}`,
          skill,
          title: ["Écouter un bulletin météo", "Le passé composé avec être", "Lire une annonce"][n],
          minutes: [20, 15, 20][n],
          cefrLevel: "A2",
          guidance: "Une consigne.",
          checked: past,
          // The day's thread, so « Fil du jour » is checked too (12.13b).
          brief: {
            version: "brief-v1",
            threadId: `thread-${index}`,
            dayRole: (["input", "grammar", "output"] as const)[n],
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
  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1600);
}

function report(readings: Reading[]) {
  expect(readings.length, "text was found to measure").toBeGreaterThan(20);
  const failing = readings.filter((reading) => reading.ratio < reading.needs);
  expect(failing, "text below its minimum").toEqual([]);
}

test.beforeEach(seed);
test.afterAll(async () => {
  await db.studySchedule.deleteMany({ where: { title: TITLE } });
});

for (const theme of ["light", "dark"]) {
  for (const width of [1440, 390])
    test(`contrast as it is: ${theme} ${width}`, async ({ page }) => {
      // A tall window, so every panel is in view and measured, not only the top.
      await open(page, theme, width, width === 390 ? 3200 : 1900);
      report(await measure(page, SCOPE));
    });
  for (const aura of ["--aura-sky", "--aura-rose", "--aura-peach"])
    test(`contrast with ${aura} behind everything: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440, 1900);
      await page.addStyleTag({
        content: `.page-wash i { display: none !important; } .page-wash { background: color-mix(in srgb, var(${aura}) calc(var(--wash-share) * 100%), var(--surface-page)) !important; }`,
      });
      await page.waitForTimeout(300);
      report(await measure(page, SCOPE));
    });
}

test("the server renders /schedule itself, without a component left undefined", async ({ page }) => {
  // The client can recover from a failed server render, so a browser check alone misses it.
  const response = await page.request.get("/schedule");
  const html = await response.text();
  expect(response.status()).toBe(200);
  expect(html).not.toContain("Element type is invalid");
  expect(html).toContain("Mon parcours");
  expect(html).toContain(TITLE);
});

test("the path card leads to « Mes progrès » (12.14)", async ({ page }) => {
  await open(page, "light", 1440);
  const link = page.getByRole("region", { name: "Mon parcours" }).getByRole("link", { name: "Mes progrès", exact: true });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mes progrès" })).toBeVisible();
});

test("the path leads, its weeks are solid, and a week can be opened", async ({ page }) => {
  await open(page, "light", 1440);
  const journey = page.getByRole("region", { name: "Mon parcours" });
  // The path comes first on the page, above the week and the session.
  const order = await page.evaluate(() => {
    const regions = [...document.querySelectorAll("section[aria-label]")].map((el) => el.getAttribute("aria-label"));
    return regions.slice(0, 2);
  });
  expect(order[0]).toBe("Mon parcours");
  await expect(journey.getByRole("img", { name: /Parcours A2 vers B1/ })).toBeVisible();
  const weeks = journey.getByRole("group", { name: "Semaines du programme" }).getByRole("button");
  await expect(weeks).toHaveCount(3);
  // No gradient on any piece of the path (user, 2026-11-08), and the validated time of a week is
  // divided by competence, each block in its competence's colour (user, same day).
  const firstWeek = journey.locator("[data-part=week-fill]").first().locator("[data-skill]");
  await expect(firstWeek).toHaveCount(3);
  const blocks = await journey.locator("[data-part=week-fill], [data-part=week-fill] > *").evaluateAll((els) =>
    els.map((el) => ({ image: getComputedStyle(el).backgroundImage, skill: el.getAttribute("data-skill"), colour: getComputedStyle(el).backgroundColor })),
  );
  expect(blocks.every((block) => block.image === "none")).toBe(true);
  const listening = await page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.background = "var(--skill-listening)";
    document.body.append(probe);
    const colour = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return colour;
  });
  expect(blocks.find((block) => block.skill === "listening")?.colour).toBe(listening);
  await expect(weeks.nth(0)).toHaveAttribute("data-state", "done");
  await expect(weeks.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(weeks.nth(2)).toHaveAttribute("data-state", "future");
  await weeks.nth(2).click();
  await expect(page.getByRole("region", { name: "Semaine 3", exact: true })).toBeVisible();
  await expect(weeks.nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-part=week] [data-part=week-day]")).toHaveCount(7);
  // Ticking an activity of week 3 moves its segment and the validated total.
  const before = await weeks.nth(2).getAttribute("aria-label");
  await page.getByRole("button", { name: /^Terminer : / }).first().click();
  await expect(weeks.nth(2)).not.toHaveAttribute("aria-label", before || "");
  await expect(page.locator("[data-part=metrics] > div").first()).not.toContainText(/^Pratique validée0 min/);
});

for (const theme of ["light", "dark"])
  test(`a selected day is a whole, readable row: ${theme}`, async ({ page }) => {
    // The user's screenshot, 2026-11-08: the selected row's ring covered part of the row.
    await open(page, theme, 1440);
    const rows = page.locator("[data-part=week-row]");
    const studyRow = rows.filter({ has: page.locator("[data-part=day-skills] *") }).first();
    await studyRow.locator("[data-part=week-day]").click();
    await expect(studyRow).toHaveAttribute("data-selected", "true");
    for (const state of ["selected", "hovered"]) {
      if (state === "hovered") await studyRow.hover();
      const result = await studyRow.evaluate((row) => {
        const button = row.querySelector("[data-part=week-day]") as HTMLElement;
        const r = row.getBoundingClientRect();
        const parts = [...button.querySelectorAll("[data-part=day-skills] > *, span")];
        // Everything in the row is inside it and is what the pointer would hit at its centre.
        const whole = parts.every((part) => {
          const p = part.getBoundingClientRect();
          if (!p.width || !p.height) return true;
          const inside = p.top >= r.top - 0.5 && p.bottom <= r.bottom + 0.5 && p.left >= r.left - 0.5 && p.right <= r.right + 0.5;
          return inside && button.contains(document.elementFromPoint(p.left + p.width / 2, p.top + p.height / 2));
        });
        return { whole, ring: getComputedStyle(button).boxShadow };
      });
      expect(result.whole, state).toBe(true);
      expect(result.ring, `${state}: no ring`).toBe("none");
    }
  });

for (const theme of ["light", "dark"])
  test(`the design language holds on the views remade so far: ${theme}`, async ({ page }) => {
    // One past day left undone, so « À rattraper » shows its filters and rows, not its empty state
    // (a select slipped into those filters went unseen before, 12.13 stage 3's break).
    const past = await db.scheduleDay.findFirstOrThrow({ where: { schedule: { title: TITLE }, dateKey: monday } });
    await db.scheduleDay.update({
      where: { id: past.id },
      data: {
        completed: false,
        activitiesJson: JSON.stringify(JSON.parse(past.activitiesJson).map((a: { checked?: boolean }) => ({ ...a, checked: false }))),
      },
    });
    // Stages 1 and 2: the day, the week, Semaine and every dialog they open. Stages 3 to 5 add Mois,
    // À rattraper, the whole list and the wizard here.
    await open(page, theme, 1440);
    await expectConformance(page, ["[data-part=planifier]"], [
      {
        name: "Aujourd’hui, a study day",
        open: async (p) => {
          await p.getByRole("button", { name: "Semaine suivante", exact: true }).first().click();
          await p.locator("[data-part=week-day]").first().click();
        },
      },
      { name: "Semaine", open: async (p) => p.getByRole("tab", { name: "Semaine", exact: true }).click() },
      { name: "Mois", open: async (p) => p.getByRole("tab", { name: "Mois", exact: true }).click() },
      { name: "À rattraper", open: async (p) => p.getByRole("tab", { name: /^À rattraper/ }).click() },
      { name: "Toutes les activités", open: async (p) => p.getByRole("button", { name: "Toutes les activités", exact: true }).click() },
      {
        name: "Nouveau programme, step 1",
        open: async (p) => p.getByRole("button", { name: "Nouveau programme", exact: true }).click(),
      },
      { name: "Nouveau programme, step 2", open: async (p) => p.getByRole("button", { name: "Continuer", exact: true }).click() },
      {
        name: "Nouveau programme, step 3",
        open: async (p) => p.getByRole("button", { name: "Continuer", exact: true }).click(),
        close: async (p) => p.getByRole("button", { name: "Retour à mon programme", exact: true }).click(),
      },
      { name: "Aujourd’hui again", open: async (p) => p.getByRole("tab", { name: "Aujourd’hui", exact: true }).click() },
      {
        name: "Adapter mon plan",
        open: async (p) => {
          await p.getByRole("button", { name: "Adapter mon plan", exact: true }).click();
          await expect(p.locator("dialog:modal")).toBeVisible();
        },
        close: async (p) => {
          await p.keyboard.press("Escape");
          await expect(p.locator("dialog:modal")).toHaveCount(0);
        },
      },
      {
        name: "Historique",
        open: async (p) => {
          await p.getByRole("button", { name: "Historique", exact: true }).click();
          await expect(p.locator("dialog:modal")).toBeVisible();
        },
        close: async (p) => {
          await p.keyboard.press("Escape");
          await expect(p.locator("dialog:modal")).toHaveCount(0);
        },
      },
      {
        name: "Régénérer",
        open: async (p) => {
          await p.getByRole("button", { name: /^Régénérer .* avec les paramètres actuels$/ }).first().click();
          await expect(p.locator("dialog:modal")).toBeVisible();
        },
        close: async (p) => {
          await p.keyboard.press("Escape");
          await expect(p.locator("dialog:modal")).toHaveCount(0);
        },
      },
      {
        name: "An activity’s popup",
        open: async (p) => {
          // Today can be a rest day: open a study day first.
          await p.getByRole("button", { name: "Semaine suivante", exact: true }).first().click();
          await p.locator("[data-part=week-day]").first().click();
          await p.getByRole("button", { name: /^Voir les consignes/ }).first().click();
          await expect(p.locator("dialog:modal")).toBeVisible();
        },
        close: async (p) => {
          await p.keyboard.press("Escape");
          await expect(p.locator("dialog:modal")).toHaveCount(0);
        },
      },
      {
        name: "Note du jour",
        open: async (p) => {
          await p.getByRole("button", { name: /^(Ajouter une|Modifier la) note$/ }).click();
          await expect(p.locator("dialog:modal")).toBeVisible();
        },
        close: async (p) => {
          await p.keyboard.press("Escape");
          await expect(p.locator("dialog:modal")).toHaveCount(0);
        },
      },
    ]);
  });

for (const theme of ["light", "dark"])
  test(`hover fills sit inside their dividers and cover the whole row: ${theme}`, async ({ page }) => {
    // User, 2026-11-08: a week row's hover touched the lines above and below, and a session row's
    // hover hugged only the title text.
    await open(page, theme, 1440);
    await page.getByRole("button", { name: "Semaine suivante", exact: true }).first().click();
    const weekRow = page.locator("[data-part=week-row]").first();
    await weekRow.locator("[data-part=week-day]").click();
    await weekRow.hover();
    const gaps = await weekRow.evaluate((row) => {
      const r = row.getBoundingClientRect();
      const b = row.querySelector("[data-part=week-day]")!.getBoundingClientRect();
      return { top: b.top - r.top, bottom: r.bottom - b.bottom };
    });
    expect(gaps.top).toBeGreaterThanOrEqual(2);
    expect(gaps.bottom).toBeGreaterThanOrEqual(2);
    const session = page.getByRole("region", { name: "Séance" });
    const row = session.locator("article").first();
    // Hover the title itself (the user's case): legacy rules paint a button while it's hovered.
    await row.locator('[aria-label^="Voir les consignes"]').hover();
    // The fill arrives with a short transition: read it once it has finished.
    await row.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const fill = await row.evaluate((el) => {
      const own = getComputedStyle(el).backgroundColor;
      const clear = /^(rgba\(\d+, \d+, \d+, 0\)|none|transparent)$/;
      const boxes: string[] = [];
      // Every descendant and pseudo-element, except the shared controls and marks that are meant
      // to be filled: none may paint a fill different from the row's own.
      for (const node of el.querySelectorAll("*")) {
        if (node.closest("[class*=ControlButton-module__], [class*=SkillMark-module__]")) continue;
        for (const pseudo of [null, "::before", "::after"]) {
          const s = getComputedStyle(node, pseudo);
          if (pseudo && (s.content === "none" || s.content === "normal")) continue;
          for (const value of [s.backgroundColor, s.backgroundImage, s.boxShadow])
            if (!clear.test(value) && value !== own)
              boxes.push(`${node.tagName.toLowerCase()}${pseudo || ""}.${String(node.className).slice(0, 40)}: ${value}`);
        }
      }
      return { own, boxes };
    });
    expect(fill.own, "the row itself is filled on hover").not.toBe("rgba(0, 0, 0, 0)");
    expect(fill.boxes, "nothing inside the row paints a box of its own").toEqual([]);
    // A click anywhere on the row, away from the title, opens the activity's popup.
    await row.click({ position: { x: 200, y: 10 } });
    await expect(page.locator("dialog:modal")).toBeVisible();
  });

for (const theme of ["light", "dark"])
  test(`the full list paints no box inside its search field or cells: ${theme}`, async ({ page }) => {
    // User, 2026-11-08, dark: an inner box in the search field and grey boxes behind every title.
    await open(page, theme, 1440);
    await page.getByRole("button", { name: "Toutes les activités", exact: true }).click();
    // Scoped to the Planifier: 12.18 made the global search an input[type=search] too.
    await expect(page.locator("[data-part=planifier] input[type=search]")).toBeVisible();
    // The search field and the titles, as reported. The status pills, date buttons and native date
    // inputs in the same table are stage 4's (PROGRESS, 12.13 remake).
    expect(await readPaintedBoxes(page, ["label[class*=search]", "td[class*=activity]"])).toEqual([]);
  });

for (const theme of ["light", "dark"])
  test(`Semaine keeps the week list, and a day there scrolls to its heading: ${theme}`, async ({ page }) => {
    await open(page, theme, 1440);
    await page.getByRole("tab", { name: "Semaine", exact: true }).click();
    const rows = page.locator("[data-part=week] [data-part=week-day]");
    await expect(rows).toHaveCount(7);
    await rows.nth(4).click();
    const heading = page.locator("[data-part=agenda-day][data-selected]");
    await expect(heading).toHaveCount(1);
    await expect(heading).toBeInViewport();
    await expect(page.getByRole("tab", { name: "Semaine", exact: true })).toHaveAttribute("aria-selected", "true");
    // Today is marked with a badge, not an underline.
    await expect(page.locator("[data-part=week] [aria-current=date]").getByText("Aujourd’hui")).toBeVisible();
  });

// The readability pass (10 Nov): heading icons in colour, one lead per panel, names over quieter
// meta, long explanations behind an info tip, the popup's headings in its competence, nothing idle.
// No sideways scroll at 1440, 1024, 768 and 390 is the last test of this file, light and dark.
test.describe("readability", () => {
  async function studyDay(p: Page) {
    await p.getByRole("button", { name: "Semaine suivante", exact: true }).first().click();
    await p.locator("[data-part=week-day]").first().click();
  }

  for (const theme of ["light", "dark"])
    test(`the design language holds with the info tips open: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440);
      await expectConformance(page, ["[data-part=planifier]"], [
        { name: "path card's tip", open: async (p) => p.locator("[data-part=planifier] [data-info-tip]").first().focus() },
        { name: "a study day", open: studyDay },
      ]);
    });

  for (const theme of ["light", "dark"])
    test(`each panel's heading has an icon in colour: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440);
      await studyDay(page);
      const regions = [
        page.getByRole("region", { name: "Mon parcours" }),
        page.locator("section[aria-label^='Semaine ']").first(),
        page.getByRole("region", { name: "Vos compétences" }),
        page.getByRole("region", { name: "Séance" }),
        page.getByRole("region", { name: "Fil du jour" }),
      ];
      for (const region of regions) {
        const heading = region.locator("[data-tone]").first();
        await expect(heading.locator("svg")).toBeVisible();
        const [icon, words] = await heading.evaluate((el) => [
          getComputedStyle(el.querySelector("svg")!).color,
          getComputedStyle(el).color,
        ]);
        expect(icon, (await region.getAttribute("aria-label")) || "panel").not.toBe(words);
      }
      for (const [view, name] of [["Semaine", "week-agenda"], ["Mois", "calendar"]] as const) {
        await page.getByRole("tab", { name: view, exact: true }).click();
        await expect(page.locator(`[data-part=${name}] [data-tone] svg`).first(), view).toBeVisible();
      }
    });

  test("one thing leads: the validated time over the planned, a day's name over its meta", async ({ page }) => {
    await open(page, "light", 1440);
    const summary = page.locator("[data-part=skill-summary]");
    const [lead, rest] = await Promise.all(
      [summary.locator("strong"), summary.locator("span")].map((el) =>
        el.evaluate((node) => ({ size: parseFloat(getComputedStyle(node).fontSize), colour: getComputedStyle(node).color })),
      ),
    );
    expect(lead.size).toBeGreaterThan(rest.size * 1.2);
    expect(rest.colour).not.toBe(lead.colour);
    const row = page.locator("[data-part=week-day]").first();
    const [name, meta] = await row.evaluate((button) =>
      [...button.querySelectorAll(":scope > span:first-child > span")].map((node) => {
        const s = getComputedStyle(node);
        const r = node.getBoundingClientRect();
        return { weight: Number(s.fontWeight), colour: s.color, top: r.top, bottom: r.bottom };
      }),
    );
    expect(name.weight).toBe(500);
    expect(meta.top).toBeGreaterThanOrEqual(name.bottom - 1);
    expect(meta.colour).not.toBe(name.colour);
  });

  test("long explanations sit behind an info tip, reachable by keyboard", async ({ page }) => {
    await open(page, "light", 1440);
    const journey = page.getByRole("region", { name: "Mon parcours" });
    await expect(journey.getByText("pas un temps chronométré", { exact: false })).toHaveCount(0);
    await journey.locator("[data-info-tip]").focus();
    await expect(page.getByRole("tooltip")).toContainText("pas une certification CECR");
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
        await expect(heading.locator("svg")).toBeVisible();
      }
      // The shelf moves into an open modal; its count badge isn't the popup's text (as in 12.18).
      await page.addStyleTag({ content: "[data-shelf] { visibility: hidden !important; }" });
      await page.waitForTimeout(400);
      const readings = await measure(page, ["dialog[open]"]);
      expect(readings.length).toBeGreaterThan(5);
      expect(readings.filter((r) => r.ratio < r.needs), "text below its minimum").toEqual([]);
    });

  test("the panels arrive in order, and nothing runs while idle", async ({ page }) => {
    await open(page, "light", 1440);
    const order = await page
      .locator("[data-part=planifier] section.motion-enter")
      .evaluateAll((all) => all.map((el) => Number(getComputedStyle(el).getPropertyValue("--motion-order") || 0)));
    expect(order.slice(0, 3)).toEqual([0, 1, 2]);
    await page.waitForTimeout(2000);
    const running = await page.evaluate(() =>
      document.getAnimations().filter((a) => {
        const target = (a.effect as KeyframeEffect | null)?.target as Element | null;
        return a.playState === "running" && !!target?.closest("[data-part=planifier]");
      }).length,
    );
    expect(running).toBe(0);
  });
});

test("every width and theme: no sideways scroll, every feature reachable", async ({ page }) => {
  test.setTimeout(180_000);
  if (shots) fs.mkdirSync(shots, { recursive: true });
  for (const theme of ["light", "dark"])
    for (const width of [1440, 1024, 768, 390]) {
      await open(page, theme, width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${theme} ${width}`).toBe(true);
      for (const name of ["Adapter mon plan", "Historique", "Nouveau programme", "Supprimer le programme", "Toutes les activités"])
        await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
      for (const name of ["Aujourd’hui", "Semaine", "Mois"])
        await expect(page.getByRole("tab", { name, exact: true })).toBeVisible();
      await expect(page.getByRole("tab", { name: /^À rattraper/ })).toBeVisible();
      if (shots) {
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.addStyleTag({ content: `.page-wash { position: absolute !important; height: ${height}px !important; }` });
        await page.screenshot({ path: path.join(shots, `schedule-${theme}-${width}.png`), fullPage: true, animations: "disabled" });
      }
    }
});
