import { test, expect, type Page } from "./fixtures";
import { measureTextContrast } from "./text-contrast";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";

async function seedToday() {
  const dateKey = localDate(new Date());
  await db.studySchedule.deleteMany({ where: { title: "Liquid bend fixture" } });
  await db.studySchedule.create({
    data: {
      title: "Liquid bend fixture",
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
          totalMinutes: 20,
          activitiesJson: JSON.stringify(
            (["grammar", "reading"] as const).map((skill, index) => ({
              id: `bend-${index}`,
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
}

/**
 * 12.21: real liquid glass on the menu's circle, the row of marks and home's badge. Bending can be
 * turned off in Réglages, before the first paint too, and never sits over reading text: at every
 * side of the row, and while the page scrolls under it.
 */
const desk = { width: 1440, height: 900 };

const prepare = (page: Page, appearance: Record<string, unknown>) =>
  page.addInitScript((appearance) => {
    if (sessionStorage.getItem("liquid-bend-ready")) return;
    sessionStorage.setItem("liquid-bend-ready", "1");
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green", ...appearance }));
    localStorage.setItem("frenchprep:sidebar-hidden", "true");
  }, appearance);

/**
 * Every bending piece whose box touches a line of reading text, found by walking every text node in
 * the page: a different method from the component's own point sampling.
 */
const bendingOverText = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const range = document.createRange();
    for (const piece of document.querySelectorAll('[data-liquid="refract"]')) {
      const a = piece.getBoundingClientRect();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        if (!node.textContent?.trim() || !parent || piece.contains(parent)) continue;
        if (parent.closest("[data-floating-piece], script, style, [hidden]")) continue;
        // Text in a closed fold still has boxes, but isn't painted.
        if (!parent.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true })) continue;
        range.selectNodeContents(node);
        for (const b of range.getClientRects())
          if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            found.push(`${[...piece.attributes].map((a) => a.name).filter((n) => n.startsWith("data-")).join(" ")} [${Math.round(a.top)}–${Math.round(a.bottom)}] over [${Math.round(b.top)}–${Math.round(b.bottom)}] “${node.textContent.trim().slice(0, 20)}”`);
      }
    }
    return found;
  });

/** Fills the page with long reading text, so it passes under the circle and the row as it scrolls. */
const addReading = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector("main") ?? document.body;
    const text = document.createElement("section");
    text.dataset.readingFixture = "";
    for (let i = 0; i < 40; i++) {
      const p = document.createElement("p");
      p.textContent =
        "La mairie teste depuis septembre une bibliothèque sans horaires : les habitants y entrent avec leur carte, empruntent seuls et laissent un mot s’ils ne trouvent pas un livre.";
      text.append(p);
    }
    main.append(text);
  });

test("bending off is there before the first paint, survives a reload and leaves blur and the rim", async ({ page }) => {
  await page.setViewportSize(desk);
  await prepare(page, { liquidBend: false });
  await page.route("**/_next/static/**", (route) => route.abort());
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-liquid-bend", "off");
  await page.unroute("**/_next/static/**");
  await page.goto("/");
  const pieces = page.locator("[data-liquid]");
  await expect(page.locator("[data-menu-glass]")).toHaveAttribute("data-liquid-held", "setting");
  await expect(page.locator('[data-liquid="refract"]')).toHaveCount(0);
  // Off still means glass: the blur and the bright rim stay.
  const look = await page.locator("[data-menu-glass]").evaluate((el) => ({
    blur: getComputedStyle(el).backdropFilter,
    rim: getComputedStyle(el, "::after").backgroundImage,
  }));
  expect(look.blur).toContain("blur");
  expect(look.rim).toContain("gradient");
  expect(await pieces.count()).toBeGreaterThan(1);

  await page.goto("/settings");
  const toggle = page.locator("[data-liquid-bend-setting]");
  await expect(toggle).not.toBeChecked();
  await toggle.check({ force: true });
  await expect(page.locator("html")).toHaveAttribute("data-liquid-bend", "on");
  await page.reload();
  await expect(page.locator("[data-liquid-bend-setting]")).toBeChecked();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("frenchprep:appearance")!).liquidBend)).toBe(true);
  await page.goto("/");
  await expect(page.locator("[data-menu-glass]")).toHaveAttribute("data-liquid", "refract");
});

for (const side of ["left", "center", "right"])
  test(`row on the ${side}: never bends over reading text, scrolling or still`, async ({ page }) => {
    await page.setViewportSize(desk);
    // With today's schedule, as the badge tests have it: the page is the same whatever runs beside it.
    await seedToday();
    await prepare(page, { shelfSide: side });
    await page.goto("/");
    const row = page.locator("[data-shelf-capsule] [data-shelf-surface]");
    await expect(row).toBeVisible();
    // Home's cards slide in as it opens: once they've settled, nothing under the row may be bent.
    await page.waitForTimeout(1200);
    expect(await bendingOverText(page), "after the page settled").toEqual([]);
    await addReading(page);
    // An empty stretch at the very end, so the row has nothing to read behind it there.
    await page.evaluate(() => {
      const space = document.createElement("div");
      space.style.height = "100vh";
      (document.querySelector("main") ?? document.body).append(space);
    });
    const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    expect(height).toBeGreaterThan(400);
    let heldSeen = false;
    for (let y = 0; y <= height; y += Math.ceil(height / 8)) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await page.waitForTimeout(120);
      expect(await bendingOverText(page), `at ${y}px`).toEqual([]);
      heldSeen ||= (await row.getAttribute("data-liquid-held")) === "text";
    }
    // The text really passed under the row, and the row held its bending while it did.
    expect(heldSeen).toBe(true);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(row).toHaveAttribute("data-liquid", "refract");
    expect(await bendingOverText(page)).toEqual([]);
    // The row's pieces bend as one surface, and the bend is really drawn on its layer.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const shown = [...document.querySelectorAll<HTMLElement>("[data-shelf] [data-shelf-surface]")].filter((el) => el.offsetWidth);
          return shown.length > 1 && shown.every((el) => el.dataset.liquid === "refract");
        }),
      )
      .toBe(true);
    expect(await row.evaluate((el) => getComputedStyle(el, "::before").backdropFilter)).toContain("url(");
  });

for (const theme of ["light", "dark"])
  test(`${theme}: home's badge reads at 4.5 or more on its glass`, async ({ page }) => {
    await page.setViewportSize(desk);
    await seedToday();
    await prepare(page, { theme });
    await page.goto("/");
    const badge = page.locator("[data-home-badge]");
    await expect(badge).toHaveAttribute("data-liquid", "refract");
    const readings = await measureTextContrast(page, ["[data-home-badge]"]);
    expect(readings.length).toBeGreaterThan(0);
    for (const reading of readings) expect(reading.ratio, reading.text).toBeGreaterThanOrEqual(4.5);
  });
