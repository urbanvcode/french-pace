import { test, expect, type Page } from "./fixtures";
import { clearActivities, prepare, seedActivities, settle } from "./activites-fixture";
import { measureTextContrast } from "./text-contrast";
import { expectConformance } from "./design-conformance";

/**
 * Activités (12.15) on the real route, on real rows in the isolated database. Stage 1: the head over
 * the flag wash and the activity card in every state; later stages add the filters, the open
 * activity and its popups.
 */
const GRID = "[data-activity-grid]";
test.afterAll(clearActivities);

async function open(page: Page, theme: "light" | "dark" = "light", width = 1440) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await prepare(page, theme);
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  const response = await page.goto("/flashcards");
  expect(response?.status()).toBe(200);
  await expect(page.locator(GRID)).toBeVisible();
  await settle(page);
  return errors;
}
const card = (page: Page, name: string) => page.locator(`${GRID} article[aria-label="${name}"]`);

test.beforeEach(() => seedActivities("many"));

test("one head over the wash, with no eyebrow", async ({ page }) => {
  await open(page);
  await expect(page.locator(".page-wash")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Activités & révision", exact: true })).toBeVisible();
  await expect(page.getByText("VOTRE ATELIER DE PRATIQUE")).toHaveCount(0);
  await expect(page.locator("[data-head-stats] > span")).toHaveCount(2);
});

test("each card draws its state", async ({ page }) => {
  await open(page);
  const states = await page.locator(`${GRID} article`).evaluateAll((cards) =>
    cards.map((el) => [el.getAttribute("aria-label"), (el as HTMLElement).dataset.state]),
  );
  const found = new Set(states.map(([, state]) => state));
  // Today's fixture: one validated is hidden from « Aujourd'hui », one in progress, one prepared, one failed.
  for (const state of ["progress", "generating", "failed", "today"]) expect(found, `state ${state}`).toContain(state);
  const progress = page.locator(`${GRID} article[data-state="progress"]`).first();
  await expect(progress).toContainText("En cours");
  await expect(progress.getByRole("button", { name: /^Reprendre : / })).toBeVisible();
  // The one in progress has a ring of its colour (a 2px inset spread) over the panel's shadow; the others don't.
  const ring = /0px 0px 0px 2px inset/;
  expect(await progress.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(ring);
  const plain = await page.locator(`${GRID} article[data-state="today"]`).first().evaluate((el) => getComputedStyle(el).boxShadow);
  expect(plain).not.toMatch(ring);
  expect(plain).toContain("inset"); // the glass rim is kept
  const failed = page.locator(`${GRID} article[data-state="failed"]`).first();
  await expect(failed).toContainText("Préparation interrompue");
  await expect(failed.getByRole("button", { name: /^Réessayer : / })).toBeVisible();
  await expect(page.locator(`${GRID} article[data-state="generating"]`).first()).toContainText("En préparation");
  // A custom activity says so in words, and can be deleted.
  const custom = page.locator(`${GRID} article[data-custom]`).first();
  await expect(custom).toContainText("À la demande");
  await custom.hover();
  await expect(custom.getByRole("button", { name: /^Supprimer l’activité personnalisée/ })).toBeVisible();
});

test("validated cards show their tick, and the done range lists them", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Validées", exact: true }).click();
  const done = page.locator(`${GRID} article[data-state="done"]`).first();
  await expect(done).toContainText("Validée");
  await expect(done.getByRole("button", { name: /^Marquer comme non terminée/ })).toHaveAttribute("aria-pressed", "true");
  await expect(done.getByRole("button", { name: /^Revoir : / })).toBeVisible();
});

test("one main action per card; report and delete wait in a capsule until hover or focus", async ({ page }) => {
  await open(page);
  const withReport = page.locator(`${GRID} article`).filter({ has: page.getByRole("button", { name: /^Voir le dernier bilan/ }) }).first();
  const capsule = withReport.getByRole("button", { name: /^Voir le dernier bilan/ }).locator("..");
  expect(Number(await capsule.evaluate((el) => getComputedStyle(el).opacity))).toBe(0);
  await withReport.hover();
  await expect.poll(() => capsule.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  await page.mouse.move(0, 0);
  await withReport.getByRole("button", { name: /^Voir le dernier bilan/ }).focus();
  await expect.poll(() => capsule.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  for (const article of await page.locator(`${GRID} article`).all())
    await expect(article.locator("footer").getByRole("button").filter({ hasText: /\S/ })).toHaveCount(1);
});

test("validating a card blooms once and saves for real", async ({ page }) => {
  await open(page);
  const today = page.locator(`${GRID} article[data-state="today"]`).first();
  const name = (await today.getAttribute("aria-label"))!;
  await today.getByRole("button", { name: `Marquer comme terminée : ${name}` }).click();
  // Validated, the card leaves « Aujourd'hui »; it shows under « Validées », ticked.
  await expect(card(page, name)).toHaveCount(0);
  await page.getByRole("button", { name: "Validées", exact: true }).click();
  await expect(card(page, name).getByRole("button", { name: /^Marquer comme non terminée/ })).toHaveAttribute("aria-pressed", "true");
});

test("the bloom plays when a card becomes done in view", async ({ page }) => {
  await open(page);
  const name = (await page.locator(`${GRID} article[data-state="today"]`).first().getAttribute("aria-label"))!;
  // Under « Toutes », found by its name, the card stays in view once validated.
  await page.getByRole("button", { name: "Toutes les activités", exact: true }).click();
  await page.getByRole("searchbox", { name: "Rechercher une activité" }).fill(name);
  const target = page.locator(`${GRID} article[data-state="today"]`).first();
  await target.getByRole("button", { name: `Marquer comme terminée : ${name}` }).click();
  await expect(card(page, name).locator("[data-moment=tick]")).toHaveCount(1);
  await expect(card(page, name).locator("[data-moment=tick]")).toHaveCount(0, { timeout: 4000 });
});

test("the whole card opens its activity, clicked at its far corner", async ({ page }) => {
  await open(page);
  const target = page.locator(`${GRID} article[data-state="today"]`).first();
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + box.width - 12, box.y + 60);
  await expect(page).toHaveURL(/\/flashcards\?tab=activities&schedule=.*&activity=/);
});

test("the name keeps word hover", async ({ page }) => {
  await open(page);
  await expect(page.locator(`${GRID} article h3 .interactive-word`).first()).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`the cards hold the design language: ${theme}`, async ({ page }) => {
    await open(page, theme);
    await expectConformance(page, [GRID, "[data-head-stats]"], [
      { name: "today" },
      { name: "a card hovered", open: async (p) => p.locator(`${GRID} article`).first().hover() },
      { name: "all", open: async (p) => p.getByRole("button", { name: "Toutes les activités", exact: true }).click() },
      { name: "validated", open: async (p) => p.getByRole("button", { name: "Validées", exact: true }).click() },
    ]);
  });
  for (const width of [1440, 390])
    test(`cards and head read at 4.5 or more: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width);
      for (const range of ["Toutes les activités", "Validées"]) {
        const low = (await measureTextContrast(page, [GRID, "header"])).filter((r) => r.ratio < r.needs);
        expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
        await page.getByRole("button", { name: range, exact: true }).click();
        await page.waitForTimeout(500);
      }
      const hovered = page.locator(`${GRID} article`).first();
      await hovered.hover();
      await page.waitForTimeout(300);
      const low = (await measureTextContrast(page, [GRID])).filter((r) => r.ratio < r.needs);
      expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
    });
}

for (const width of [1440, 1024, 768, 390])
  test(`no sideways scroll, cards fit: ${width}`, async ({ page }) => {
    const errors = await open(page, "light", width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // Every card inside the grid, and its footer's actions inside the card (the motif is clipped on purpose).
    const overflow = await page.locator(`${GRID} article`).evaluateAll((cards) =>
      cards
        .filter((el) => {
          const box = el.getBoundingClientRect();
          const grid = el.closest("[data-activity-grid]")!.getBoundingClientRect();
          const foot = el.querySelector("footer")!.getBoundingClientRect();
          return box.right > grid.right + 1 || foot.right > box.right + 1 || foot.bottom > box.bottom + 1;
        })
        .map((el) => el.getAttribute("aria-label")),
    );
    expect(overflow).toEqual([]);
    expect(errors).toEqual([]);
  });

test("reduced motion: cards stay put on hover and nothing turns", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const target = page.locator(`${GRID} article`).first();
  await target.hover();
  await page.waitForTimeout(300);
  expect(await target.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  const turning = page.locator(`${GRID} article[data-state="generating"] svg`).first();
  expect(await turning.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
});

test("nothing moves while idle, apart from the card being prepared", async ({ page }) => {
  await open(page);
  await page.waitForTimeout(1200);
  const running = await page.evaluate(() =>
    document.getAnimations().filter((a) => a.playState === "running").map((a) => (a.effect as KeyframeEffect).target?.closest("article")?.getAttribute("data-state") ?? "outside"),
  );
  expect(running.filter((state) => state !== "generating")).toEqual([]);
});
