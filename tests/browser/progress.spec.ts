import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { measureTextContrast as measure, type Reading } from "./text-contrast";
import { expectConformance } from "./design-conformance";
import { clearProgress, seedProgress } from "./progress-fixture";

/**
 * « Mes progrès » (12.14, direction A): the competences lead, the totals and the latest sessions
 * beside them, over the flag wash. Text contrast is measured from real pixels, as it is and with the
 * wash's strongest colours forced behind everything, and the design language is checked as a whole.
 */
const SCOPE = ["[data-page=progress]"];
const PROGRAMME = "Programme Mes progrès";

async function seedProgramme() {
  await db.studySchedule.deleteMany({ where: { title: PROGRAMME } });
  await db.studySchedule.create({
    data: {
      title: PROGRAMME, track: "learning", currentLevel: "A2", targetLevel: "B1", planMode: "pace", hoursPerDay: 1,
      startDate: localDate(new Date()), endDate: localDate(new Date(Date.now() + 30 * 86_400_000)),
      profileJson: "{}", summaryJson: "{}", active: true,
      days: {
        create: [{
          dateKey: localDate(new Date()), weekNumber: 1, dayLabel: "Jour 1", totalMinutes: 50,
          activitiesJson: JSON.stringify([
            { id: "a", title: "Lire", skill: "reading", minutes: 30, checked: true },
            { id: "b", title: "Écouter", skill: "listening", minutes: 20, checked: false },
          ]),
        }],
      },
    },
  });
}

async function open(page: Page, theme: string, width: number, height = 1000) {
  await page.setViewportSize({ width, height });
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto("/progress");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("heading", { level: 1, name: "Mes progrès" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1400);
}

function report(readings: Reading[]) {
  expect(readings.length, "text was found to measure").toBeGreaterThan(20);
  expect(readings.filter((r) => r.ratio < r.needs), "text below its minimum").toEqual([]);
  expect(readings.filter((r) => r.ratio < 4.5), "text below 4.5").toEqual([]);
}

test.beforeEach(async () => {
  await seedProgress();
  await seedProgramme();
});
test.afterAll(async () => {
  await db.studySchedule.deleteMany({ where: { title: PROGRAMME } });
  await clearProgress();
});

test("the server renders /progress itself, not a redirect home", async ({ page }) => {
  const response = await page.request.get("/progress", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).not.toContain("Element type is invalid");
  expect(html).toContain("Vos compétences");
});

test("the competences lead, each row opens its competence, and the totals and sessions follow", async ({ page }) => {
  await open(page, "light", 1440);
  const order = await page.evaluate(() =>
    [...document.querySelectorAll("[data-page=progress] section[aria-label]")].map((el) => el.getAttribute("aria-label")),
  );
  expect(order).toEqual(["Vos compétences", "Au total", "Dernières séances"]);
  const skills = page.locator("[data-part=skills] a");
  await expect(skills).toHaveCount(6);
  await expect(skills.filter({ hasText: "Vocabulaire" })).toContainText("6 séances");
  await expect(skills.filter({ hasText: "Grammaire" })).toContainText("3 séances");
  await expect(skills.filter({ hasText: "Compréhension orale" })).toContainText("pas encore");
  // The programme's minutes, only for the competences it plans.
  await expect(skills.filter({ hasText: "Compréhension écrite" })).toContainText("Programme : 30 min validées sur 30 min");
  await expect(skills.filter({ hasText: "Expression orale" })).not.toContainText("Programme");
  await expect(page.locator("[data-part=streak]")).toHaveText(/Série : 3 jours · record 9 jours/);
  await expect(page.locator("[data-part=recent] a")).toHaveCount(5);
  await expect(page.getByRole("region", { name: "Vos compétences" }).getByRole("link", { name: "Planifier" })).toHaveAttribute("href", "/schedule");
  // Whole row: a click on the far right of the row, away from its text, opens the competence.
  const row = skills.filter({ hasText: "Vocabulaire" });
  const box = (await row.boundingBox())!;
  await page.mouse.click(box.x + box.width - 6, box.y + box.height - 4);
  await expect(page).toHaveURL(/\/vocabulary$/);
});

test("by keyboard, every row is reachable", async ({ page }) => {
  await open(page, "light", 1440);
  const rows = page.locator("[data-whole-row]");
  const count = await rows.count();
  expect(count).toBe(6 + 2 + 5);
  await rows.first().focus();
  await page.keyboard.press("Tab");
  await expect(rows.nth(1)).toBeFocused();
});

test("with nothing done yet, it says what will appear", async ({ page }) => {
  await clearProgress();
  await db.studySchedule.deleteMany({ where: { title: PROGRAMME } });
  await open(page, "light", 1440);
  await expect(page.getByText("Terminez une séance : vos compétences se rempliront ici.")).toBeVisible();
  await expect(page.getByText("Vos séances enregistrées apparaîtront ici.")).toBeVisible();
  await expect(page.locator("[data-part=streak]")).toHaveCount(0);
});

for (const theme of ["light", "dark"]) {
  test(`the design language holds: ${theme}`, async ({ page }) => {
    await open(page, theme, 1440);
    await expectConformance(page, SCOPE, [
      { name: "with sessions and a programme" },
      {
        name: "a row hovered",
        open: async (p) => p.locator("[data-part=skills] a").first().hover(),
      },
    ]);
  });
  test(`a hovered row stays readable and its fill sits inside the dividers: ${theme}`, async ({ page }) => {
    await open(page, theme, 1440);
    const row = page.locator("[data-part=skills] a").nth(1);
    await row.hover();
    await page.waitForTimeout(300);
    const look = await row.evaluate((el) => {
      const li = el.parentElement!.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      return { fill: getComputedStyle(el).backgroundColor, inset: box.top - li.top, radius: getComputedStyle(el).borderRadius };
    });
    expect(look.fill).not.toBe("rgba(0, 0, 0, 0)");
    expect(look.inset).toBeGreaterThan(0);
    expect(look.radius).not.toBe("0px");
    report(await measure(page, SCOPE));
  });
  for (const width of [1440, 390])
    test(`contrast as it is: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width, width === 390 ? 2800 : 1400);
      report(await measure(page, SCOPE));
    });
  for (const aura of ["--aura-sky", "--aura-rose", "--aura-peach"])
    test(`contrast with ${aura} behind everything: ${theme}`, async ({ page }) => {
      await open(page, theme, 1440, 1400);
      await page.addStyleTag({
        content: `.page-wash i { display: none !important; } .page-wash { background: color-mix(in srgb, var(${aura}) calc(var(--wash-share) * 100%), var(--surface-page)) !important; }`,
      });
      await page.waitForTimeout(300);
      report(await measure(page, SCOPE));
    });
  test(`1440, full menu: the page starts after the menu: ${theme}`, async ({ page }) => {
    await open(page, theme, 1440);
    const menu = (await page.locator("#app-sidebar").boundingBox())!;
    const title = (await page.getByRole("heading", { level: 1, name: "Mes progrès" }).boundingBox())!;
    expect(title.x).toBeGreaterThan(menu.x + menu.width);
  });
}

for (const width of [1440, 1024, 768, 390])
  test(`${width}: no sideways scroll, the title clears the circle, nothing under the row`, async ({ page }) => {
    await open(page, "light", width, 900);
    const seen = await page.evaluate(async () => {
      const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const circle = document.querySelector("[data-menu-circle]");
      const c = circle && (circle as HTMLElement).offsetParent ? circle.getBoundingClientRect() : null;
      const h1 = document.querySelector("[data-page=progress] h1")!.getBoundingClientRect();
      const underCircle = !!c && h1.left < c.right && c.left < h1.right && h1.top < c.bottom && c.top < h1.bottom;
      window.scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((resolve) => setTimeout(resolve, 200));
      const shelf = document.querySelector("[data-shelf]")?.getBoundingClientRect();
      const underRow = shelf
        ? [...document.querySelectorAll("[data-page=progress] a[href]")]
            .filter((el) => {
              const b = el.getBoundingClientRect();
              return b.width && b.left < shelf.right && shelf.left < b.right && b.top < shelf.bottom && shelf.top < b.bottom;
            })
            .map((el) => el.textContent?.trim().slice(0, 30))
        : [];
      return { wide, underCircle, underRow };
    });
    expect(seen.wide, "sideways scroll").toBeLessThanOrEqual(0);
    expect(seen.underCircle, "title under the circle").toBe(false);
    expect(seen.underRow, "links under the row").toEqual([]);
  });
