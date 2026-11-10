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
const LIST = '[aria-label="Activités planifiées"]';
const SCOPE = [LIST, "[data-activites-head]", '[role=tablist][aria-label="Activités et révision"]'];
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
  // The page's two modes, each with its live line (12.15 mode switch).
  const modes = page.getByRole("tablist", { name: "Activités et révision" });
  await expect(modes.getByRole("tab")).toHaveCount(2);
  await expect(modes.getByRole("tab", { name: "Activités du jour" })).toHaveAttribute("aria-selected", "true");
  // The user's pick: name and mark, and Révision's due count as a small count (its meaning described).
  const revisionTab = modes.getByRole("tab", { name: "Révision" });
  await expect(revisionTab).toHaveAccessibleDescription(/à revoir · .* mots enregistrés/);
  await expect(revisionTab.locator("[aria-hidden=true]").last()).toHaveText(/^\d+$/);
  // No loose counters at the top right any more.
  await expect(page.locator("[data-activites-head]")).not.toContainText("à revoir");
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
  await page.getByRole("tab", { name: "Validées", exact: true }).click();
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
  await page.getByRole("tab", { name: "Validées", exact: true }).click();
  await expect(card(page, name).getByRole("button", { name: /^Marquer comme non terminée/ })).toHaveAttribute("aria-pressed", "true");
});

test("the bloom plays when a card becomes done in view", async ({ page }) => {
  await open(page);
  const name = (await page.locator(`${GRID} article[data-state="today"]`).first().getAttribute("aria-label"))!;
  // Under « Toutes », found by its name, the card stays in view once validated.
  await page.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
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
    await expectConformance(page, SCOPE, [
      { name: "today" },
      { name: "a card hovered", open: async (p) => p.locator(`${GRID} article`).first().hover() },
      { name: "all", open: async (p) => p.getByRole("tab", { name: "Toutes les activités", exact: true }).click() },
      { name: "validated", open: async (p) => p.getByRole("tab", { name: "Validées", exact: true }).click() },
      { name: "detailed filters", open: async (p) => p.getByRole("button", { name: "Filtres détaillés" }).click() },
      {
        name: "a stage and a level chosen",
        open: async (p) => {
          await p.getByRole("group", { name: "Étape" }).getByRole("button").first().click();
          await p.getByRole("group", { name: "Niveau" }).getByRole("button").first().click();
        },
      },
      {
        name: "the date picker",
        open: async (p) => p.getByRole("button", { name: /^Dates : / }).click(),
        close: async (p) => p.keyboard.press("Escape"),
      },
      { name: "searched", open: async (p) => p.getByRole("searchbox", { name: "Rechercher une activité" }).fill("logement") },
      { name: "nothing found", open: async (p) => p.getByRole("searchbox", { name: "Rechercher une activité" }).fill("zzzz") },
      {
        name: "table",
        open: async (p) => {
          await p.getByRole("searchbox", { name: "Rechercher une activité" }).fill("");
          await p.getByRole("tab", { name: "Vue liste" }).click();
        },
      },
      { name: "table, a row hovered", open: async (p) => p.locator("[data-activity-table] tbody tr").nth(1).hover() },
    ]);
  });
  for (const width of [1440, 390])
    test(`cards and head read at 4.5 or more: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width);
      for (const range of ["Toutes les activités", "Validées"]) {
        const low = (await measureTextContrast(page, [GRID, "header"])).filter((r) => r.ratio < r.needs);
        expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
        await page.getByRole("tab", { name: range, exact: true }).click();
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

test("the filters are shared controls in one glass panel, with no native input", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  await expect(list.getByRole("tab", { name: "Activités d’aujourd’hui" })).toHaveAttribute("aria-selected", "true");
  await list.getByRole("tab", { name: "À venir", exact: true }).click();
  await expect(list.getByRole("tab", { name: "À venir", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(list.getByRole("status")).toContainText("36 / 75 activités");
  await list.getByRole("button", { name: "Grammaire", exact: true }).click();
  await expect(list.getByText("À venir · Grammaire")).toBeVisible();
  await list.getByRole("button", { name: "Filtres détaillés" }).click();
  await expect(list.locator("input[type=date], select")).toHaveCount(0);
  // Visible chips with counts, several at once, each shown in the line of active filters.
  const b2 = list.getByRole("group", { name: "Niveau" }).getByRole("button", { name: /^B2/ });
  await b2.click();
  await expect(b2).toHaveAttribute("aria-pressed", "true");
  const active = list.getByRole("group", { name: "Filtres actifs" });
  await expect(active).toContainText("Niveau B2");
  await expect(active).toContainText("Grammaire");
  // A date range from the picker: two clicks, the first day and the last.
  await list.getByRole("button", { name: /^Dates : / }).click();
  const days = page.getByRole("grid").getByRole("gridcell");
  await days.nth(10).click();
  await days.nth(20).click();
  await page.keyboard.press("Escape");
  await expect(list.getByRole("button", { name: /^Dates : / })).not.toHaveText(/Toutes/);
  await list.getByRole("button", { name: "Réinitialiser les filtres" }).first().click();
  await expect(list.getByRole("tab", { name: "Activités d’aujourd’hui" })).toHaveAttribute("aria-selected", "true");
  await list.getByRole("searchbox", { name: "Rechercher une activité" }).fill("logement");
  await list.getByRole("button", { name: "Effacer la recherche" }).click();
  await expect(list.getByRole("searchbox", { name: "Rechercher une activité" })).toHaveValue("");
});

test("the table sorts every page, its rows open, and the choice of view is kept", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  await list.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
  await list.getByRole("tab", { name: "Vue liste" }).click();
  const table = page.locator("[data-activity-table]");
  await expect(table.locator("tbody tr")).toHaveCount(25);
  await table.getByRole("button", { name: "Durée", exact: true }).click();
  await table.getByRole("button", { name: "Durée", exact: true }).click();
  // Longest first across all 75, not only the first page's.
  await expect(table.locator("tbody tr").first()).toContainText("25 min");
  await list.getByRole("button", { name: "Page suivante" }).click();
  await expect(list.getByText("26–50 sur 75 activités")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: "Vue liste" })).toHaveAttribute("aria-selected", "true");
  const row = page.locator("[data-activity-table] tbody tr").first();
  const box = (await row.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.55, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/flashcards\?tab=activities&schedule=.*&activity=/);
});

test("with no programme, the empty state says so and offers the ways in", async ({ page }) => {
  await seedActivities("none");
  await prepare(page, "light");
  await page.goto("/flashcards");
  const list = page.locator(LIST);
  await expect(list.getByRole("heading", { name: "Aucune activité pour l’instant" })).toBeVisible();
  await expect(list.getByText("Essayez un autre filtre")).toHaveCount(0);
  await expect(list.getByRole("link", { name: "Ouvrir le Planifier" })).toHaveAttribute("href", "/schedule");
  await expectConformance(page, SCOPE, [{ name: "no programme" }]);
});

test("a filter that finds nothing offers to reset", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  await list.getByRole("searchbox", { name: "Rechercher une activité" }).fill("zzzz");
  await expect(list.getByRole("heading", { name: "Aucune activité dans cette sélection" })).toBeVisible();
  await list.getByRole("button", { name: "Réinitialiser les filtres" }).last().click();
  await expect(page.locator(GRID)).toBeVisible();
});

test("creating an activity opens the creator from the main button", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Créer une activité pour aujourd’hui" }).click();
  await expect(page.getByRole("dialog", { name: /Une activité pour aujourd’hui/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Créer une activité pour aujourd’hui" }).click();
  await expect(page.getByRole("dialog", { name: /Une activité pour aujourd’hui/ })).toBeVisible();
});

test("the filter panel and table fit every width with no sideways page scroll", async ({ page }) => {
  for (const width of [1440, 1024, 768, 390]) {
    await open(page, "light", width);
    await page.getByRole("button", { name: "Filtres détaillés" }).click();
    await page.getByRole("tab", { name: "Vue liste" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `width ${width}`).toBe(true);
    await page.getByRole("tab", { name: "Vue cartes" }).click();
  }
});

test("list view is a real list: compact rows, never a card, the state drawn small", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  await list.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
  await list.getByRole("tab", { name: "Vue liste" }).click();
  const table = page.locator("[data-activity-table]");
  await expect(table.locator("tbody tr")).toHaveCount(25);
  await expect(page.locator(`${GRID}, [data-activity-table] article`)).toHaveCount(0);
  const heights = await table.locator("tbody tr").evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  expect(Math.max(...heights), "row height").toBeLessThanOrEqual(76);
  // Every row: its ring, its name, its state, one main action.
  for (const row of await table.locator("tbody tr").all()) {
    await expect(row.getByRole("button", { name: /^Marquer comme (non )?terminée : / })).toHaveCount(1);
    await expect(row.getByRole("button", { name: /^(Reprendre|Ouvrir) l’activité : / })).toHaveCount(1);
  }
  // States from the fixture, drawn as small marks.
  await list.getByRole("tab", { name: "Activités d’aujourd’hui" }).click();
  for (const [state, text] of [["progress", "En cours"], ["generating", "En préparation"], ["failed", "Préparation interrompue"]])
    await expect(table.locator(`tbody tr[data-state="${state}"]`).first()).toContainText(text);
  // The report waits in a capsule until the row is hovered.
  const withReport = table.locator("tbody tr").filter({ has: page.getByRole("button", { name: /^Voir le dernier bilan/ }) }).first();
  const capsule = withReport.getByRole("button", { name: /^Voir le dernier bilan/ }).locator("..");
  await page.mouse.move(0, 0);
  expect(await capsule.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(0);
  await withReport.hover();
  await expect.poll(() => capsule.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  // Validating from a row saves and blooms.
  await list.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
  const target = table.locator('tbody tr[data-state="planned"]').first();
  const ring = target.getByRole("button", { name: /^Marquer comme terminée : / });
  const name = (await ring.getAttribute("aria-label"))!.replace("Marquer comme terminée : ", "");
  await ring.click();
  await expect(table.getByRole("button", { name: `Marquer comme non terminée : ${name}` }).first()).toHaveAttribute("aria-pressed", "true");
});

// The user's report (12.15): « Écoute » showing Grammaire and Vocabulaire cards, at 1214 px with the
// menu collapsed. Checked from a cold load at that width, and at 1440 and 1024, in both views.
for (const width of [1440, 1214, 1024])
for (const view of ["Vue cartes", "Vue liste"])
  test(`a competence filter shows only that competence: ${view} at ${width}`, async ({ page }) => {
    if (width < 1440) await page.addInitScript(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
    await open(page, "light", width);
    const list = page.locator(LIST);
    await list.getByRole("tab", { name: view }).click();
    await list.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
    await list.getByRole("button", { name: "Écoute", exact: true }).click();
    await expect(list.getByText("Toutes les activités · Écoute")).toBeVisible();
    const skillsShown =
      view === "Vue cartes"
        ? await page.locator(`${GRID} article`).evaluateAll((cards) => cards.map((card) => (card as HTMLElement).dataset.skill))
        : await page.locator("[data-activity-table] tbody tr [data-skill]").evaluateAll((marks) => marks.map((mark) => (mark as HTMLElement).dataset.skill));
    expect(skillsShown.length).toBeGreaterThan(0);
    expect(new Set(skillsShown)).toEqual(new Set(["listening"]));
    // And again after paging and changing the range, so no row is left from before.
    await list.getByRole("tab", { name: "Validées", exact: true }).click();
    const after =
      view === "Vue cartes"
        ? await page.locator(`${GRID} article`).evaluateAll((cards) => cards.map((card) => (card as HTMLElement).dataset.skill))
        : await page.locator("[data-activity-table] tbody tr [data-skill]").evaluateAll((marks) => marks.map((mark) => (mark as HTMLElement).dataset.skill));
    expect(new Set(after)).toEqual(new Set(["listening"]));
  });

const modesOf = (page: Page) => page.getByRole("tablist", { name: "Activités et révision" });

test("the mode switch: whole segments, keyboard as tabs, a thumb that glides, its own icons", async ({ page }) => {
  await open(page);
  const modes = modesOf(page);
  const thumb = modes.locator("span[aria-hidden=true]").first();
  const before = await thumb.evaluate((el) => getComputedStyle(el).transform);
  expect(await thumb.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration))).toBeGreaterThan(0);
  // A click at the segment's far corner chooses it.
  const revision = modes.getByRole("tab", { name: "Révision" });
  const box = (await revision.boundingBox())!;
  await page.mouse.click(box.x + box.width - 8, box.y + box.height - 8);
  await expect(revision).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tablist", { name: "Séances de révision" })).toBeVisible();
  await expect.poll(() => thumb.evaluate((el) => getComputedStyle(el).transform)).not.toBe(before);
  // Arrows, Home and End move the choice, and only the chosen one is in the Tab order.
  await revision.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(modes.getByRole("tab", { name: "Activités du jour" })).toHaveAttribute("aria-selected", "true");
  await expect(modes.getByRole("tab", { name: "Activités du jour" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(revision).toHaveAttribute("aria-selected", "true");
  await expect(modes.locator("[tabindex='0']")).toHaveCount(1);
  // Sparkles mean AI only; Révision has its own mark.
  await expect(modes.locator("svg.lucide-sparkles")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const)
  for (const width of [1440, 390])
    test(`the mode switch reads and fits: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width);
      const modes = modesOf(page);
      for (const tab of await modes.getByRole("tab").all()) await expect(tab).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const low = (await measureTextContrast(page, ['[role=tablist][aria-label="Activités et révision"]'])).filter((r) => r.ratio < r.needs);
      expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
      await modes.getByRole("tab", { name: "Révision" }).click();
      const lowAfter = (await measureTextContrast(page, ['[role=tablist][aria-label="Activités et révision"]'])).filter((r) => r.ratio < r.needs);
      expect(lowAfter, lowAfter.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
    });

test("the mode switch under reduced motion: the thumb jumps, nothing lifts", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const modes = modesOf(page);
  expect(await modes.locator("span[aria-hidden=true]").first().evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration))).toBe(0);
  const other = modes.getByRole("tab", { name: "Révision" });
  await other.hover();
  await page.waitForTimeout(200);
  expect(await other.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
});


test("the detailed filters: visible chips with counts, several at once, quick dates, removable summary", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  await list.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
  await list.getByRole("button", { name: "Filtres détaillés" }).click();
  const panel = list.getByRole("group", { name: "Filtres détaillés" });
  await expect(panel).toHaveClass(/motion-unfold/);
  // Each stage chip has its own icon and its count; no generic filter glyph anywhere.
  const stages = list.getByRole("group", { name: "Étape" }).getByRole("button");
  await expect(stages).toHaveCount(6);
  await expect(list.locator("svg.lucide-list-filter")).toHaveCount(0);
  const counts = await stages.evaluateAll((chips) => chips.map((chip) => Number(chip.lastElementChild?.textContent)));
  // The 2 on-demand activities have no stage, so the stages hold the other 73.
  expect(counts.reduce((a, b) => a + b, 0)).toBe(73);
  // Two stages at once: the list holds both, and the count line follows live.
  const status = list.getByRole("status");
  await stages.nth(0).click();
  await stages.nth(2).click();
  await expect(status).toContainText(`${counts[0] + counts[2]} / 75`);
  // Quick ranges in the date picker.
  await list.getByRole("button", { name: /^Dates : / }).click();
  await page.getByRole("group", { name: "Plages rapides" }).getByRole("button", { name: "30 derniers jours" }).click();
  await page.keyboard.press("Escape");
  const active = list.getByRole("group", { name: "Filtres actifs" });
  await expect(active.getByRole("button", { name: /^Retirer le filtre/ })).toHaveCount(3);
  // One removed on its own, then everything.
  await active.getByRole("button", { name: /^Retirer le filtre : .*→/ }).click();
  await expect(active.getByRole("button", { name: /^Retirer le filtre/ })).toHaveCount(2);
  await active.getByRole("button", { name: "Tout effacer" }).click();
  await expect(list.getByRole("group", { name: "Filtres actifs" })).toHaveCount(0);
  await expect(list.getByRole("tab", { name: "Activités d’aujourd’hui" })).toHaveAttribute("aria-selected", "true");
});

test("a popover clicked again while it fades out stays open (shared Popover)", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Filtres détaillés" }).click();
  const trigger = page.getByRole("button", { name: /^Dates : / });
  await trigger.click();
  const grid = page.getByRole("grid");
  await expect(grid).toBeVisible();
  // Close and reopen within the fade (150 ms): both clicks in one go, from the page.
  await trigger.evaluate((el: HTMLElement) => {
    el.click();
    setTimeout(() => el.click(), 40);
  });
  await page.waitForTimeout(400);
  await expect(grid).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  // And a plain second click still closes it.
  await trigger.click();
  await expect(grid).toHaveCount(0);
});
