// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { measureTextContrast as measure, type Reading } from "./text-contrast";
import { expectConformance } from "./design-conformance";
import { clearProgress, restoreSeededVocabulary, seedProgress } from "./progress-fixture";

/**
 * « Mes progrès » (rebuilt 22 Dec 2026): the road to the goal, the competences, and what to
 * work on. Text contrast is measured from real pixels, as it is and with the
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
  // The day's goal is met here: its confetti would fall across what is measured.
  await page.route("**/api/streak**", (route) => route.abort());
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
  restoreSeededVocabulary();
});

test("the server renders /progress itself, not a redirect home", async ({ page }) => {
  const response = await page.request.get("/progress", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).not.toContain("Element type is invalid");
  expect(html).toContain("Vos compétences");
});

test("on time, getting better, what to work on: the page answers, and a competence opens beside", async ({ page }) => {
  // Grammar fell; two months ago it was better.
  const at = (days: number) => new Date(Date.now() - days * 86_400_000);
  for (const [days, score] of [[3, 7], [50, 17]] as const)
    await db.practiceSession.create({ data: { kind: "grammar", reference: "revision", status: "completed", questionsJson: "[]", questionCount: 20, score, completedAt: at(days), createdAt: at(days) } });
  await db.practiceSession.create({
    data: {
      kind: "mistake", reference: "progress-key", status: "active", questionsJson: "null",
      metaJson: JSON.stringify({ skill: "grammar", title: "Récit", link: null, dateKey: localDate(new Date()), ask: "Quelle forme ?", sentence: "Elle a signé un contrat.", given: "signait", answer: "a signé", why: "Un événement achevé.", point: "Passé composé ou imparfait", context: [], misses: 1, wins: 0, lastWinKey: "", lastMissKey: "", dueKey: localDate(new Date()) }),
    },
  });
  await open(page, "light", 1440);
  const road = page.getByRole("region", { name: "Votre route" });
  await expect(road).toContainText("A2 vers B1");
  await expect(road).toContainText("Dans les temps");
  await expect(road).toContainText("30 min sur 50 min");
  const rows = page.locator("[data-skill-row]");
  await expect(rows).toHaveCount(6);
  await expect(page.locator("[data-skill-row=grammar]")).toContainText("points de moins");
  await expect(page.locator("[data-skill-row=listening]")).toContainText("Pas encore commencé");
  const now = page.getByRole("region", { name: "À travailler maintenant" });
  await expect(now).toContainText("La grammaire vous freine, et recule ce mois-ci.");
  await expect(now.getByRole("link", { name: "Revoir ces erreurs" })).toHaveAttribute("href", /\/mes-erreurs\?theme=grammar/u);
  // One screen on a computer.
  expect(await page.evaluate(() => document.querySelector("[data-page=progress]")!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1000);
  await page.locator("[data-skill-row=grammar]").click();
  const detail = page.getByRole("region", { name: "Grammaire" });
  await expect(detail.locator("figure")).toBeVisible();
  await detail.getByRole("link", { name: /Passé composé ou imparfait/u }).click();
  // The theme's deck is open at once.
  await expect(page.getByRole("heading", { level: 1, name: "Passé composé ou imparfait" })).toBeVisible();
});

test("with nothing done yet, it says what will appear", async ({ page }) => {
  await clearProgress();
  await db.studySchedule.deleteMany({ where: { title: PROGRAMME } });
  await db.studySchedule.updateMany({ data: { active: false } });
  await open(page, "light", 1440);
  await expect(page.getByText("Pas encore de programme")).toBeVisible();
  await expect(page.getByText("Terminez quelques activités", { exact: false })).toBeVisible();
});

for (const theme of ["light", "dark"]) {
  test(`the design language holds: ${theme}`, async ({ page }) => {
    await open(page, theme, 1440);
    await expectConformance(page, SCOPE, [
      { name: "with sessions and a programme" },
      {
        name: "a row hovered",
        open: async (p) => p.locator("[data-skill-row]").first().hover(),
      },
      { name: "a competence open", open: async (p) => p.locator("[data-skill-row=grammar]").click() },
    ]);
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
      // Room for the bottom row at the page's foot. On a phone the shelf is a strip along the top
      // (12.20), and a row scrolled under it is ordinary scrolling, so only the foot row is checked.
      const atFoot = document.documentElement.getAttribute("data-shelf-place") === "corner";
      const shelf = atFoot ? document.querySelector("[data-shelf]")?.getBoundingClientRect() : undefined;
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
