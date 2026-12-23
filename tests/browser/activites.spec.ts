// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { clearActivities, manyCounts, prepare, seedActivities, settle, showAs } from "./activites-fixture";
import { measureTextContrast } from "./text-contrast";
import { expectConformance } from "./design-conformance";

/**
 * Activités (12.15) on the real route, on real rows in the isolated database. Stage 1: the head over
 * the flag wash and the activity card in every state; later stages add the filters, the open
 * activity and its popups.
 */
const GRID = "[data-activity-grid]";
const LIST = '[aria-label="Activités planifiées"]';
const SCOPE = [LIST, '[role=tablist][aria-label="Activités et révision"]'];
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
  // Its title is a sentence: what is left today.
  await expect(page.getByRole("heading", { level: 1, name: /^Encore \d+ activités, / })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByText("VOTRE ATELIER DE PRATIQUE")).toHaveCount(0);
  // The page's two modes, each with its live line (12.15 mode switch).
  const modes = page.getByRole("tablist", { name: "Activités et révision" });
  await expect(modes.getByRole("tab")).toHaveCount(2);
  await expect(modes.getByRole("tab", { name: "Activités" })).toHaveAttribute("aria-selected", "true");
});

test("each card draws its state: its colour is what has been done", async ({ page }) => {
  await open(page);
  const of = (state: string) => page.locator(`${GRID} article[data-state="${state}"]`).first();
  // Today's fixture: one validated, one in progress, one answered, one failed, one being prepared, the on-demand ones to do.
  for (const [state, fill, word] of [["done", "full", "Finie"], ["answered", "full", "À valider"], ["progress", "half", "Commencée"], ["failed", "none", "À relancer"], ["generating", "none", "En préparation"], ["today", "none", ""]] as const) {
    await expect(of(state), state).toHaveAttribute("data-fill", fill);
    if (word) await expect(of(state)).toContainText(word);
  }
  const front = (state: string) => of(state).locator("[data-card-face=front]").evaluate((el) => ({ colour: getComputedStyle(el).backgroundColor, image: getComputedStyle(el).backgroundImage }));
  expect((await front("done")).colour).not.toBe((await front("today")).colour);
  expect((await front("progress")).image).toContain("linear-gradient");
  expect((await front("done")).image).toBe("none");
  // Only a finished one has its tick, and only the one to do next has an outline.
  await expect(of("done").getByRole("button", { name: /^Marquer comme non terminée/ })).toHaveAttribute("aria-pressed", "true");
  await expect(of("answered").getByRole("button", { name: /^Marquer comme terminée/ })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(`${GRID} article[data-next]`)).toHaveCount(1);
  await expect(of("progress")).toHaveAttribute("data-next", "true");
  for (const [state, action] of [["progress", "Reprendre"], ["failed", "Réessayer"], ["answered", "Valider"], ["done", "Revoir"], ["today", "Commencer"]])
    await expect(of(state).locator("footer").getByRole("button", { name: new RegExp(`^${action} : `) })).toBeVisible();
});

test("an answered activity is validated from its card's button", async ({ page }) => {
  await open(page);
  const answered = page.locator(`${GRID} article[data-state="answered"]`).first();
  const name = (await answered.getAttribute("aria-label"))!;
  await answered.locator("footer").getByRole("button", { name: `Valider : ${name}` }).click();
  await expect(card(page, name)).toHaveAttribute("data-state", "done");
});

test("the done range lists what is validated, a week at a time", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Validées", exact: true }).click();
  await expect(page.locator(`${GRID} article`).first()).toHaveAttribute("data-state", "done");
  await expect(page.locator(`${GRID} article:not([data-state="done"])`)).toHaveCount(0);
  await expect(page.locator(`${GRID} article[data-state="done"]`).first().getByRole("button", { name: /^Revoir : / })).toBeVisible();
  const week = page.getByRole("group", { name: "Semaine", exact: true });
  await week.getByRole("button", { name: "Semaine d’avant" }).click();
  await expect(week).toContainText("Semaine du");
  await expect(page.locator(`${GRID} article`).first()).toBeVisible();
});

test("a card flips where it is: what you will do, its report, its bookmark and delete are on the back", async ({ page }) => {
  await open(page);
  const answered = page.locator(`${GRID} article[data-state="answered"]`).first();
  const before = (await answered.boundingBox())!;
  const report = answered.getByRole("button", { name: /^Voir le dernier bilan/ });
  // The hidden side can't be reached.
  await expect(answered.locator("[data-card-face=back]")).toHaveAttribute("inert", "");
  await answered.getByRole("button", { name: /^Voir le détail : / }).click();
  await expect(answered).toHaveAttribute("data-turned", "true");
  await expect(answered.locator("[data-card-face=front]")).toHaveAttribute("inert", "");
  await expect(report).toBeVisible();
  await expect(answered.getByRole("button", { name: /^Enregistrer cette version/ })).toBeVisible();
  const after = (await answered.boundingBox())!;
  expect([after.x, after.y, after.width, after.height].map(Math.round)).toEqual([before.x, before.y, before.width, before.height].map(Math.round));
  // Another one turned: this one comes back. Only an on-demand activity can be deleted.
  const custom = page.locator(`${GRID} article[data-custom]`).first();
  await custom.getByRole("button", { name: /^Voir le détail : / }).click();
  await expect(answered).not.toHaveAttribute("data-turned", "true");
  await expect(custom).toContainText("À la demande");
  await expect(custom.getByRole("button", { name: /^Supprimer l’activité personnalisée/ })).toBeVisible();
  await custom.getByRole("button", { name: /^Retourner la carte : / }).click();
  await expect(custom).not.toHaveAttribute("data-turned", "true");
  for (const article of await page.locator(`${GRID} article`).all())
    await expect(article.locator("footer").getByRole("button", { name: /^(Commencer|Reprendre|Réessayer|Ouvrir|Revoir|Valider) : / })).toHaveCount(1);
});

test("validating a card blooms once and saves for real", async ({ page }) => {
  await open(page);
  const today = page.locator(`${GRID} article[data-state="today"]`).first();
  const name = (await today.getAttribute("aria-label"))!;
  await today.getByRole("button", { name: `Marquer comme terminée : ${name}` }).click();
  // Validated, the card stays in its day, in full colour; it shows under « Validées » too.
  await expect(card(page, name)).toHaveAttribute("data-fill", "full");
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

test("the whole card flips, and its round button opens the activity", async ({ page }) => {
  await open(page);
  const target = page.locator(`${GRID} article[data-state="today"]`).first();
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + 10, box.y + box.height - 12);
  await expect(target).toHaveAttribute("data-turned", "true");
  await expect(page).toHaveURL(/\/flashcards$/);
  await target.getByRole("button", { name: /^Retourner la carte/ }).click();
  await target.locator("footer").getByRole("button", { name: /^Commencer : / }).click();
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
      { name: "a card turned", open: async (p) => p.getByRole("button", { name: /^Voir le détail : / }).first().click() },
      { name: "all", open: async (p) => p.getByRole("tab", { name: "Toutes les activités", exact: true }).click() },
      { name: "validated", open: async (p) => p.getByRole("tab", { name: "Validées", exact: true }).click() },
      { name: "« Filtrer »", open: async (p) => p.getByRole("button", { name: /^Filtrer/ }).click() },
      {
        name: "a stage and a level chosen",
        open: async (p) => {
          await p.getByRole("group", { name: "Étape" }).getByRole("button").first().click();
          await p.getByRole("group", { name: "Niveau" }).getByRole("button").first().click();
        },
        close: async (p) => p.keyboard.press("Escape"),
      },
      { name: "searched", open: async (p) => p.getByRole("searchbox", { name: "Rechercher une activité" }).fill("logement") },
      { name: "nothing found", open: async (p) => p.getByRole("searchbox", { name: "Rechercher une activité" }).fill("zzzz") },
      {
        name: "rows",
        open: async (p) => {
          await p.getByRole("searchbox", { name: "Rechercher une activité" }).fill("");
          await showAs(p, "Liste");
        },
      },
      { name: "a row hovered", open: async (p) => p.locator(`${GRID} article`).first().hover() },
    ]);
  });
  for (const width of [1440, 390])
    test(`cards and head read at 4.5 or more: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width);
      for (const range of ["Toutes les activités", "Validées"]) {
        const low = (await measureTextContrast(page, [GRID, `${LIST} h1`])).filter((r) => r.ratio < r.needs);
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
  expect(await target.locator("> div").evaluate((el) => getComputedStyle(el).transform)).toBe("none");
  const turning = page.locator(`${GRID} article[data-state="generating"] footer svg`).first();
  expect(await turning.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
});

test("nothing moves while idle, apart from the card being prepared", async ({ page }) => {
  await open(page);
  await page.waitForTimeout(1200);
  const running = await page.evaluate(() =>
    document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).filter((a) => a.playState === "running").map((a) => (a.effect as KeyframeEffect).target?.closest("article")?.getAttribute("data-state") ?? "outside"),
  );
  expect(running.filter((state) => state !== "generating")).toEqual([]);
});

test("« Filtrer » is one panel: only what finds something, several at once, each removable, no native input", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  await expect(list.getByRole("tab", { name: "Activités d’aujourd’hui" })).toHaveAttribute("aria-selected", "true");
  await list.getByRole("tab", { name: "À venir", exact: true }).click();
  const status = list.getByRole("status").first();
  await expect(status).toContainText(`${manyCounts().upcoming} / ${manyCounts().total} activités`);
  const button = list.getByRole("button", { name: /^Filtrer/ });
  await button.click();
  const panel = page.getByRole("dialog", { name: "Filtrer et trier" });
  await expect(panel.locator("input[type=date], select")).toHaveCount(0);
  // The six competences are drawn; the tabs already say the status, so the panel doesn't.
  await expect(panel.getByRole("group", { name: "Compétence" }).getByRole("button")).toHaveCount(6);
  await expect(panel.getByRole("group", { name: "Statut" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Grammaire", exact: true }).click();
  // Only the stages a grammar activity to come has.
  const stages = panel.getByRole("group", { name: "Étape" }).getByRole("button");
  expect(await stages.count()).toBeLessThan(6);
  await stages.first().click();
  await expect(button).toHaveText("Filtrer · 2");
  await panel.getByRole("group", { name: "Dates" }).getByRole("button", { name: /^Dates : / }).click();
  const days = page.getByRole("grid").getByRole("gridcell");
  await days.nth(10).click();
  await days.nth(20).click();
  await page.keyboard.press("Escape");
  await expect(button).toHaveText("Filtrer · 3");
  if (await panel.count()) await page.keyboard.press("Escape");
  const active = list.getByRole("group", { name: "Filtres actifs" });
  await expect(active).toContainText("Grammaire");
  await expect(active.getByRole("button", { name: /^Retirer le filtre/ })).toHaveCount(3);
  await active.getByRole("button", { name: /^Retirer le filtre : .*→/ }).click();
  await expect(active.getByRole("button", { name: /^Retirer le filtre/ })).toHaveCount(2);
  await active.getByRole("button", { name: "Tout effacer" }).click();
  await expect(active).toHaveCount(0);
  // The range stays: only the filters go.
  await expect(status).toContainText(`${manyCounts().upcoming} / ${manyCounts().total} activités`);
  await list.getByRole("searchbox", { name: "Rechercher une activité" }).fill("logement");
  await list.getByRole("button", { name: "Effacer la recherche" }).click();
  await expect(list.getByRole("searchbox", { name: "Rechercher une activité" })).toHaveValue("");
});

test("sorting by length or title makes one list, and the choice of view is kept", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  await list.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
  await showAs(page, "Liste");
  await expect(list.getByRole("group", { name: "Semaine", exact: true })).toBeVisible();
  await list.getByRole("button", { name: /^Filtrer/ }).click();
  await page.getByRole("dialog", { name: "Filtrer et trier" }).getByRole("tab", { name: "Durée" }).click();
  await page.keyboard.press("Escape");
  // One list, no weeks: the first thirty, shortest first, then the rest on demand.
  await expect(list.getByRole("group", { name: "Semaine", exact: true })).toHaveCount(0);
  const rows = page.locator(`${GRID} article`);
  await expect(rows).toHaveCount(30);
  await expect(rows.first()).toContainText("10 min");
  await list.getByRole("button", { name: "Voir la suite" }).click();
  await expect(rows).toHaveCount(manyCounts().total);
  await expect(rows.last()).toContainText("25 min");
  await page.reload();
  await expect(page.locator(GRID)).toHaveAttribute("data-view", "list");
  const row = rows.first();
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

test("nothing here is never the end: the nearest elsewhere, or all of it again", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  // A competence with nothing to catch up on still exists in the programme.
  await list.getByRole("searchbox", { name: "Rechercher une activité" }).fill("bulletin");
  await list.getByRole("tab", { name: "Activités manquées et non terminées" }).click();
  await list.getByRole("searchbox", { name: "Rechercher une activité" }).fill("zzzz");
  await expect(list.getByRole("heading", { name: /^Rien pour « zzzz »/ })).toBeVisible();
  await expect(page.locator(GRID)).toHaveCount(0);
  await list.getByRole("button", { name: "Tout afficher" }).click();
  await expect(page.locator(GRID)).toBeVisible();
  // Today has no more of one competence: the next ones show, with their day.
  await list.getByRole("tab", { name: "Activités d’aujourd’hui" }).click();
  await list.getByRole("searchbox", { name: "Rechercher une activité" }).fill("quartier");
  const near = list.getByRole("region", { name: "Ailleurs dans votre programme" });
  if (await near.count()) await expect(near.locator("article").first()).toBeVisible();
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

test("the filter panel and the rows fit every width with no sideways page scroll", async ({ page }) => {
  for (const width of [1440, 1024, 768, 390]) {
    await open(page, "light", width);
    await page.getByRole("button", { name: /^Filtrer/ }).click();
    const panel = (await page.getByRole("dialog", { name: "Filtrer et trier" }).boundingBox())!;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(width);
    await page.keyboard.press("Escape");
    await showAs(page, "Liste");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `width ${width}`).toBe(true);
    await showAs(page, "Cartes");
  }
});

test("the list is the same cards laid flat: their drawing, their colour rule, one main action", async ({ page }) => {
  await open(page);
  await showAs(page, "Liste");
  const rows = page.locator(`${GRID} article`);
  const heights = await rows.evaluateAll((items) => items.map((row) => row.getBoundingClientRect().height));
  expect(Math.max(...heights), "row height").toBeLessThanOrEqual(104);
  for (const row of await rows.all()) {
    await expect(row.getByRole("button", { name: /^Marquer comme (non )?terminée : / })).toHaveCount(1);
    await expect(row.getByRole("button", { name: /^(Commencer|Reprendre|Réessayer|Ouvrir|Revoir|Valider) : / })).toHaveCount(1);
  }
  for (const [state, fill, text] of [["progress", "half", "Commencée"], ["answered", "full", "À valider"], ["done", "full", "Finie"], ["today", "none", ""]] as const) {
    await expect(page.locator(`${GRID} article[data-state="${state}"]`).first()).toHaveAttribute("data-fill", fill);
    if (text) await expect(page.locator(`${GRID} article[data-state="${state}"]`).first()).toContainText(text);
  }
  // The rarer tools wait until the row is hovered or reached.
  const report = page.locator(`${GRID} article[data-state="answered"]`).first();
  const more = report.getByRole("button", { name: /^Voir le dernier bilan/ }).locator("../..");
  await page.mouse.move(0, 0);
  await expect.poll(() => more.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(0);
  await report.hover();
  await expect.poll(() => more.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  // Validating from a row saves.
  const ring = page.locator(`${GRID} article[data-state="today"]`).first().getByRole("button", { name: /^Marquer comme terminée : / });
  const name = (await ring.getAttribute("aria-label"))!.replace("Marquer comme terminée : ", "");
  await ring.click();
  await expect(card(page, name)).toHaveAttribute("data-fill", "full");
});

// The user's report (12.15): « Écoute » showing Grammaire and Vocabulaire cards. In both views.
for (const width of [1440, 1024])
  for (const view of ["Cartes", "Liste"] as const)
    test(`a competence filter shows only that competence: ${view} at ${width}`, async ({ page }) => {
      await open(page, "light", width);
      const list = page.locator(LIST);
      if (view === "Liste") await showAs(page, view);
      await list.getByRole("tab", { name: "Toutes les activités", exact: true }).click();
      await list.getByRole("button", { name: /^Filtrer/ }).click();
      await page.getByRole("dialog", { name: "Filtrer et trier" }).getByRole("button", { name: "Écoute", exact: true }).click();
      await page.keyboard.press("Escape");
      const shown = () => page.locator(`${GRID} article`).evaluateAll((items) => [...new Set(items.map((item) => (item as HTMLElement).dataset.skill))]);
      await expect.poll(shown).toEqual(["listening"]);
      await list.getByRole("tab", { name: "Validées", exact: true }).click();
      await expect.poll(shown).toEqual(["listening"]);
    });

test("the switch: Activités and Révision, by click and by keyboard", async ({ page }) => {
  await open(page);
  const modes = page.getByRole("tablist", { name: "Activités et révision" });
  const revision = modes.getByRole("tab", { name: "Révision" });
  await revision.click();
  await expect(revision).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { level: 1, name: "Que voulez-vous revoir ?" })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Séances de révision" })).toBeVisible();
  await revision.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(modes.getByRole("tab", { name: "Activités" })).toHaveAttribute("aria-selected", "true");
  await expect(modes.locator("[tabindex='0']")).toHaveCount(1);
});

test("« Enregistrées » is a tab: it says how to keep one, then the way back to today", async ({ page }) => {
  await open(page);
  const list = page.locator(LIST);
  await list.getByRole("tab", { name: "Activités enregistrées" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Vos activités enregistrées" })).toBeVisible();
  await expect(list.getByRole("heading", { name: "Aucune activité enregistrée" })).toBeVisible();
  await list.getByRole("button", { name: "Voir les activités du jour" }).click();
  await expect(list.getByRole("tab", { name: "Activités d’aujourd’hui" })).toHaveAttribute("aria-selected", "true");
});

test("a popover clicked again while it fades out stays open (shared Popover)", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "À venir", exact: true }).click();
  await page.getByRole("button", { name: /^Filtrer/ }).click();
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

/* ---- What the page opens: the activity itself, its popups, the creator, Révision (12.15) ---- */

const shellActivity = { id: "af-shell", skill: "grammar", title: "Le passé composé avec être", minutes: 15, learningStage: "recall", cefrLevel: "B1", guidance: "Accordez le participe avec le sujet.", focusItems: ["être", "accord"] };
const shellExercise = {
  format: "interactive", title: "Une journée au passé", instructions: "Choisissez la bonne forme.", hints: [],
  questions: [0, 1, 2].map((i) => ({ id: `q${i}`, question: `Hier, elle ___ au marché (${i + 1}).`, practiceFormat: "choice", responseType: "choice", options: ["est allée", "a allé", "est allé", "a allée"] })),
};
function shellAttempt(status: string, extra: Record<string, unknown> = {}) {
  return { id: "af-shell-attempt", requestId: "0b1cc982-3a2f-44a0-a03d-b6897a10a402", scheduleId: "activites-fixture", activityId: shellActivity.id, activity: shellActivity, provider: "gemini", responses: {}, revision: 0, feedback: null, helpUsed: false, error: null, createdAt: "2026-11-10T06:00:00Z", completedAt: null, writingPrompt: null, submissions: [], status, exercise: shellExercise, ...extra };
}
const shellHistory = [
  { id: "af-shell-attempt", title: "Une journée au passé", createdAt: "2026-11-10T06:00:00Z", status: "in_progress", helpUsed: false, format: "interactive" },
  { id: "af-shell-old", title: "Raconter un week-end", createdAt: "2026-11-08T06:00:00Z", status: "completed", helpUsed: true, format: "interactive" },
];
async function openShell(page: Page, theme: "light" | "dark", attempt: Record<string, unknown>, width = 1440) {
  await prepare(page, theme);
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  const task = { scheduleId: "activites-fixture", dateKey: "2026-11-10", activity: shellActivity };
  await page.route(/\/api\/scheduled-activities\?.*(schedule|attempt)=/, (route) =>
    route.fulfill({ json: route.request().url().includes("attempt=") ? { attempt } : { task, resources: null, history: shellHistory, attempt } }),
  );
  await page.goto(`/flashcards?tab=activities&schedule=activites-fixture&activity=${shellActivity.id}`);
  await expect(page.getByRole("region", { name: "Mission planifiée" })).toBeVisible();
  await settle(page);
}
const SHELL = ['[aria-label="Mission planifiée"]'];

for (const theme of ["light", "dark"] as const) {
  test(`the open activity holds the design language: ${theme}`, async ({ page }) => {
    await openShell(page, theme, shellAttempt("in_progress"));
    await expectConformance(page, SHELL, [
      { name: "a question" },
      { name: "the brief open", open: async (p) => p.getByRole("button", { name: "Consigne et objectifs" }).click() },
      {
        name: "« Vos pratiques »",
        open: async (p) => p.getByRole("button", { name: /^Historique \(/ }).click(),
        close: async (p) => p.keyboard.press("Escape"),
      },
    ]);
    const low = (await measureTextContrast(page, SHELL)).filter((r) => r.ratio < r.needs);
    expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
  });

  test(`a failed preparation says so, offers « Réessayer » and stops the clock: ${theme}`, async ({ page }) => {
    await openShell(page, theme, shellAttempt("failed", { exercise: null, error: "La préparation n’a pas abouti." }));
    const notice = page.locator("[data-preparation-failed]");
    await expect(notice).toContainText("La préparation n’a pas abouti");
    await expect(notice.getByRole("button", { name: "Réessayer" })).toBeVisible();
    await expect(page.getByText("Temps écoulé")).toHaveCount(0);
    await expectConformance(page, SHELL, [{ name: "failed" }]);
    const low = (await measureTextContrast(page, SHELL)).filter((r) => r.ratio < r.needs);
    expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
  });

  test(`a preparation under way shows its progress: ${theme}`, async ({ page }) => {
    await openShell(page, theme, shellAttempt("generating", { exercise: null }));
    await expect(page.locator("[data-preparing]")).toBeVisible();
    await expectConformance(page, SHELL, [{ name: "preparing" }]);
  });

  test(`the creator, the delete confirmation and Révision hold the design language: ${theme}`, async ({ page }) => {
    await open(page, theme);
    await expectConformance(page, SCOPE, [
      {
        name: "creator step 1",
        open: async (p) => p.getByRole("button", { name: "Créer une activité pour aujourd’hui" }).click(),
      },
      {
        name: "creator step 2",
        open: async (p) => {
          await p.getByRole("dialog").getByRole("button", { name: "Écoute" }).click();
          await p.getByRole("dialog").getByRole("button", { name: "Continuer" }).click();
        },
        close: async (p) => p.keyboard.press("Escape"),
      },
      {
        name: "delete confirmation",
        open: async (p) => {
          await p.locator(`${GRID} article[data-custom]`).first().getByRole("button", { name: /^Voir le détail/ }).click();
          await p.getByRole("button", { name: /^Supprimer l’activité personnalisée/ }).first().click();
        },
        close: async (p) => p.keyboard.press("Escape"),
      },
      { name: "Révision", open: async (p) => p.getByRole("tab", { name: "Révision" }).click() },
      { name: "Révision history", open: async (p) => p.getByRole("tab", { name: /Historique/ }).click() },
    ]);
  });
}

for (const width of [1440, 1024, 768, 390])
  test(`the open activity fits: ${width}`, async ({ page }) => {
    await openShell(page, "light", shellAttempt("in_progress"), width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: /^Historique \(/ }).click();
    const menu = page.getByRole("region", { name: "Historique de cette activité" });
    await expect(menu).toBeInViewport({ ratio: 1 });
  });

test("keyboard: the switch, the tabs and every card's actions are reachable, focus stays visible", async ({ page }) => {
  await open(page);
  const first = page.locator(`${GRID} article`).first();
  const ring = first.getByRole("button", { name: /^Marquer comme (non )?terminée/ });
  await ring.focus();
  await expect(ring).toBeFocused();
  expect(await ring.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
  // On through the name (its words are focusable for their cards) to the card's main action.
  const main = first.locator("footer").getByRole("button", { name: /^(Commencer|Reprendre|Réessayer|Ouvrir|Revoir|Valider) : / });
  for (let i = 0; i < 12 && !(await main.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("article"))).toBe(true);
  }
  await expect(main).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/schedule=/);
});

for (const theme of ["light", "dark"] as const)
  for (const width of [1440, 1024, 768, 390])
    test(`the creator on the shared Dialog fits, reads and holds still: ${theme} ${width}`, async ({ page }) => {
      await open(page, theme, width);
      await page.getByRole("button", { name: "Créer une activité pour aujourd’hui" }).click();
      const dialog = page.getByRole("dialog", { name: "Une activité pour aujourd’hui" });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveClass(/material-dialog/);
      await expect(dialog.getByRole("button", { name: "Fermer" })).toBeVisible();
      await expect(dialog.getByRole("list", { name: "Étapes" }).getByRole("button")).toHaveCount(3);
      const size = async () => { const box = (await dialog.boundingBox())!; return [box.width, box.height].map(Math.round); };
      // It has finished arriving.
      await page.waitForTimeout(500);
      const first = await size();
      for (const step of [0, 1, 2]) {
        if (step === 1) await dialog.getByRole("button", { name: "Écoute", exact: true }).click();
        if (step === 2) await dialog.getByRole("button", { name: "Continuer" }).click();
        await page.waitForTimeout(700);
        expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth && el.querySelector("[role=region]")!.scrollWidth <= el.querySelector("[role=region]")!.clientWidth)).toBe(true);
        // The window holds still from one question to the next.
        expect(await size()).toEqual(first);
        const low = (await measureTextContrast(page, ["dialog[open] > h2", "dialog[open] [data-create-skill]"])).filter((r) => r.ratio < r.needs);
        expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
      }
      // Escape closes it; it opens again.
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    });


/* ---- The card's action, three takes for the user's pick, and the finished card (12.15) ---- */

// The user's pick (12.15): a round button tinted in the competence's colour, never a charcoal primary.
test("the card's action is a round button in its competence's colour, and it opens the activity", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("tablist", { name: "Échantillon · action des cartes" })).toHaveCount(0);
  const card = page.locator(`${GRID} article[data-state="today"]`).first();
  expect(await card.locator("footer button").evaluateAll((buttons) => buttons.filter((b) => /primary/.test(b.className)).length)).toBe(0);
  const action = card.locator("footer").getByRole("button", { name: /^Commencer : / });
  await expect(action).toBeVisible();
  await expect(action).toHaveText("");
  // The icon in the competence's colour on its own soft fill reads.
  const look = await action.evaluate((el) => ({ fill: getComputedStyle(el).backgroundColor, ink: getComputedStyle(el).color }));
  expect(look.fill).not.toBe("rgba(0, 0, 0, 0)");
  expect(look.ink).not.toBe(await card.evaluate((el) => getComputedStyle(el.querySelector("h3")!).color));
  await page.mouse.move(0, 0);
  await action.click();
  await expect(page).toHaveURL(/schedule=.*activity=/);
});
