// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Vocabulaire on the design language (12.9). The main page, « Répertoire fréquent », Essentials on its
// side list, « Créer une série » (the page and its window), the series and lists with their windows,
// and Expressions: the shared design rules, light and dark, five widths, text contrast of at least 4.5
// and no sideways scroll. The word cards themselves are chunk 12.19's and stay out of the rules' scope.
import { db } from "../../src/lib/db";
import { test, expect, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";

const SCREEN = '[data-page="vocabulary"]';
const WIDTHS = [1440, 1024, 768, 664, 390] as const;
// The word cards (12.19) keep their own legacy look until their chunk: left out of the rules' scope.
const CARDS = ".word-tile, .word-grid";

async function seed() {
  const stamp = Date.now();
  const words = await Promise.all(
    [
      ["accueillir", "to welcome", "verbe", "B1"],
      ["une démarche", "a procedure", "nom", "B2"],
      ["pourtant", "yet", "adverbe", "B1"],
      ["un voisin", "a neighbour", "nom", "A2"],
    ].map(([french, english, partOfSpeech, cefrLevel], index) =>
      db.vocabularyItem.create({
        data: {
          french,
          english,
          partOfSpeech,
          cefrLevel,
          saved: true,
          normalizedKey: `design-12-9-${stamp}-${index}`,
          definitionFrench: `Définition de ${french}.`,
          contextSentence: `Une phrase avec ${french}.`,
          detailsJson: JSON.stringify({ tags: ["vie quotidienne"] }),
        },
      }),
    ),
  );
  const series = await db.dailyWordSet.create({
    data: {
      dateKey: `design-12-9-${stamp}`,
      cefrLevel: "B1",
      theme: "Les démarches · accueillir, une démarche, un voisin",
      wordIdsJson: JSON.stringify(words.slice(0, 3).map((word) => word.id)),
    },
  });
  const list = await db.vocabularyList.create({ data: { name: `Liste design ${stamp}` } });
  await db.vocabularyListWord.create({ data: { listId: list.id, wordId: words[0].id } });
  return { words, series, list };
}

async function useTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
}

async function contrastIn(page: Page, scope: string[]) {
  // The app's floating bottom row lies over whatever scrolls under it and has its own checks, so it
  // is set aside while the page's own text is read (as lesson-desk does).
  const shelf = await page.addStyleTag({ content: "[data-shelf], [data-floating-piece] { visibility: hidden !important; }" });
  const low = (await measureTextContrast(page, scope)).filter((r) => r.ratio < r.needs);
  await shelf.evaluate((element) => (element as Element).remove());
  expect(low, JSON.stringify(low)).toEqual([]);
}

/** Nothing past the window's edge; the wash's blobs are checked to stay clipped (lesson-quiz-flow). */
async function noSidewaysScroll(page: Page) {
  const found = await page.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) out.push(`page ${document.documentElement.scrollWidth} > ${innerWidth}`);
    for (const wash of document.querySelectorAll<HTMLElement>(".page-wash")) {
      const style = getComputedStyle(wash);
      if (style.position !== "fixed" || style.overflow !== "hidden") out.push("page-wash not clipped");
    }
    return out;
  });
  expect(found).toEqual([]);
}

/** The rules over the screen, leaving the word cards (12.19) out. */
async function rules(page: Page, states: Parameters<typeof expectConformance>[2]) {
  const skipCards = () =>
    page.evaluate((cards) => {
      for (const card of document.querySelectorAll(cards)) card.setAttribute("data-conformance-skip", "");
    }, CARDS);
  await skipCards();
  await expectConformance(
    page,
    [SCREEN],
    states.map((state) => ({
      ...state,
      open: async (p: Page) => {
        if (state.open) await state.open(p);
        await skipCards();
      },
    })),
  );
}

test.describe.configure({ mode: "serial" });

for (const theme of ["light", "dark"] as const) {
  test(`the main page, its filters and the frequent words follow the language, in ${theme}`, async ({ page }) => {
    await seed();
    await useTheme(page, theme);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/vocabulary");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("navigation", { name: "Espaces de vocabulaire" }).getByRole("link")).toHaveCount(4);
      await expect(page.getByRole("heading", { name: "Quel mot cherchez-vous ?" })).toBeVisible();
      await contrastIn(page, [SCREEN]);
      await noSidewaysScroll(page);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await rules(page, [
      { name: "main" },
      {
        name: "filters open",
        open: async (p) => {
          const toggle = p.getByRole("button", { name: /^Filtres/ });
          if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
          await expect(p.getByRole("tablist", { name: "Groupes de filtres" })).toBeVisible();
        },
      },
    ]);
    // A chosen chip is a soft rose fill, never charcoal; what's applied shows as removable chips.
    await page.getByRole("group", { name: "Filtrer : Catégorie" }).getByRole("button", { name: /^Verbes/ }).click();
    await expect(page).toHaveURL(/pos=verbe/);
    await expect(page.getByRole("group", { name: "Filtres actifs" })).toBeVisible();
    await page.getByRole("tab", { name: /Répertoire fréquent/ }).click();
    await expect(page).toHaveURL(/view=corpus/);
    await expect(page.getByRole("heading", { name: "5 000 mots classés par fréquence" })).toBeVisible();
    await rules(page, [{ name: "frequent words" }]);
    await contrastIn(page, [SCREEN]);
  });

  test(`Essentials on its side list follows the language, in ${theme}`, async ({ page }) => {
    await useTheme(page, theme);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/vocabulary?mode=essentials&topic=couleurs-base");
      await expect(page.getByRole("complementary", { name: "Toutes les notions" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Les couleurs courantes et leurs nuances" })).toBeVisible();
      await contrastIn(page, [SCREEN]);
      await noSidewaysScroll(page);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await rules(page, [{ name: "essentials colours" }]);
    // One click switches notion; the address follows, the list stays.
    await page.getByRole("button", { name: "Nombres", exact: false }).first().click();
    await page.locator('[data-topic="nombres-cardinaux"]').click();
    await expect(page).toHaveURL(/topic=nombres-cardinaux/);
    await expect(page.getByRole("heading", { name: "Écrire les nombres de 0 à 100" })).toBeVisible();
    await expect(page.locator('[data-topic="nombres-cardinaux"]')).toHaveAttribute("aria-current", "page");
  });

  test(`« Créer une série », the series and the lists follow the language, in ${theme}`, async ({ page }) => {
    const { series, list } = await seed();
    await useTheme(page, theme);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/vocabulary?mode=daily");
      await expect(page.getByRole("heading", { name: "Vos séries de mots" })).toBeVisible();
      await contrastIn(page, [SCREEN]);
      await noSidewaysScroll(page);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await rules(page, [
      { name: "series page" },
      {
        name: "creator window",
        open: async (p) => {
          await p.getByRole("button", { name: "Créer une série" }).click();
          await expect(p.getByRole("dialog", { name: "Créer une série" })).toBeVisible();
        },
        close: async (p) => {
          await p.keyboard.press("Escape");
          await expect(p.getByRole("dialog")).toHaveCount(0);
        },
      },
      {
        name: "creator themes",
        open: async (p) => {
          await p.getByRole("button", { name: "Créer une série" }).click();
          await p.getByRole("button", { name: "Parcourir les thèmes et situations" }).click();
          await expect(p.getByRole("group", { name: "Catégories de thèmes" })).toBeVisible();
        },
        close: async (p) => {
          await p.keyboard.press("Escape");
        },
      },
    ]);
    // The recap follows the choices.
    await page.getByRole("button", { name: "Créer une série" }).click();
    const creator = page.getByRole("dialog", { name: "Créer une série" });
    await creator.getByRole("button", { name: /commander au restaurant/ }).click();
    await expect(creator.getByLabel("Votre série")).toContainText("commander au restaurant");
    await page.keyboard.press("Escape");

    // A series opens on the shared Dialog.
    await page.locator(`a[href*="set=${series.id}"]`).click();
    const seriesDialog = page.getByRole("dialog", { name: "Les démarches · accueillir, une démarche, un voisin" });
    await expect(seriesDialog).toBeVisible();
    await expect(seriesDialog.locator(".word-tile")).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/set=/);

    // A list opens on the shared Dialog, with its two modes.
    await page.getByRole("button", { name: new RegExp(`^${list.name}`) }).click();
    const listDialog = page.getByRole("dialog", { name: new RegExp(list.name) });
    await expect(listDialog).toBeVisible();
    await listDialog.getByRole("tab", { name: "Modifier la liste" }).click();
    await expect(listDialog.getByRole("checkbox", { name: "Sélectionner accueillir" })).toBeVisible();
    await rules(page, [{ name: "list window" }]);
  });

  test(`Expressions follows the language, in ${theme}`, async ({ page }) => {
    await useTheme(page, theme);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/vocabulary?mode=shortcuts");
      await expect(page.getByRole("heading", { name: /expressions et associations naturelles/ })).toBeVisible();
      await contrastIn(page, [SCREEN]);
      await noSidewaysScroll(page);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await rules(page, [{ name: "expressions" }]);
  });
}

test("a word card opens over the whole page, not inside its tile", async ({ page }) => {
  const { words } = await seed();
  await page.goto("/vocabulary");
  await page.getByRole("button", { name: `Ouvrir la fiche ${words[3].french}` }).first().click();
  const card = page.locator(".lexical-modal");
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  const tile = await page.locator(".word-tile").first().boundingBox();
  expect(box!.width).toBeGreaterThan(tile!.width);
});

test("reduced motion: the page and its windows still look finished", async ({ page }) => {
  await seed();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/vocabulary?mode=daily");
  await page.getByRole("button", { name: "Créer une série" }).click();
  await expect(page.getByRole("dialog", { name: "Créer une série" })).toBeVisible();
  // A short fade at most; it settles finished, with nothing left moving.
  await expect.poll(() => page.getByRole("dialog").evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 2000 }).toBe(1);
});
