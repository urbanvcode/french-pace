// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated } from "./fixtures";
import { db } from "../../src/lib/db";

/** The word card in the large-type style, on its sample page (/design/word-card/v3). */
test.beforeEach(async ({ page }) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
});

const card = (page: import("@playwright/test").Page) => page.getByRole("article", { name: /^Fiche du mot/ });

test("status, difficulty and the star are saved", async ({ page }) => {
  await page.goto("/design/word-card/v3?q=aller");
  const word = await db.vocabularyItem.findFirstOrThrow({ where: { french: "aller" } });
  await db.vocabularyItem.update({ where: { id: word.id }, data: { status: "to_learn", difficulty: "medium", favorite: false } });
  await page.reload();
  const acquired = card(page).getByRole("button", { name: "Acquis", exact: true });
  await whenHydrated(acquired);
  await acquired.click();
  await expect(acquired).toHaveAttribute("aria-pressed", "true");
  await card(page).getByRole("button", { name: "Difficile", exact: true }).click();
  await card(page).getByRole("button", { name: "Ajouter aux favoris", exact: true }).click();
  await expect
    .poll(async () => {
      const saved = await db.vocabularyItem.findUniqueOrThrow({ where: { id: word.id } });
      return [saved.status, saved.difficulty, saved.favorite].join();
    })
    .toBe("mastered,hard,true");
  await db.vocabularyItem.update({ where: { id: word.id }, data: { status: "to_learn", difficulty: "medium", favorite: false } });
});

test("the lists panel adds the word to a new list, renames it and deletes it", async ({ page }) => {
  await db.vocabularyList.deleteMany({ where: { name: { in: ["Voyage test", "Voyage renommé"] } } });
  await page.goto("/design/word-card/v3?q=aller");
  const word = await db.vocabularyItem.findFirstOrThrow({ where: { french: "aller" } });
  const trigger = card(page).getByRole("button", { name: /Ajouter à une liste|Gérer les listes/ });
  await whenHydrated(trigger);
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Mes listes" });
  await panel.getByRole("button", { name: "Nouvelle liste" }).click();
  await panel.getByLabel("Nom de la nouvelle liste").fill("Voyage test");
  await panel.getByRole("button", { name: "Créer la liste" }).click();
  const row = panel.getByRole("button", { name: /Voyage test/ }).first();
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => db.vocabularyListWord.count({ where: { wordId: word.id, list: { name: "Voyage test" } } }))
    .toBe(1);

  await row.click();
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(() => db.vocabularyListWord.count({ where: { wordId: word.id, list: { name: "Voyage test" } } }))
    .toBe(0);

  await panel.getByRole("button", { name: "Renommer la liste Voyage test" }).click();
  await panel.getByLabel("Nouveau nom de la liste").fill("Voyage renommé");
  await panel.getByRole("button", { name: "Enregistrer le nom" }).click();
  await expect(panel.getByRole("button", { name: /Voyage renommé/ }).first()).toBeVisible();

  await panel.getByRole("button", { name: "Supprimer la liste Voyage renommé" }).click();
  await page.getByRole("button", { name: "Supprimer la liste", exact: true }).click();
  await expect.poll(() => db.vocabularyList.count({ where: { name: "Voyage renommé" } })).toBe(0);
});

test("Conjugaison shows the moods, every tense of a mood, and walks the tenses", async ({ page }) => {
  await page.goto("/design/word-card/v3?q=aller");
  const tab = card(page).getByRole("tab", { name: "Conjugaison", exact: true });
  await whenHydrated(tab);
  await tab.click();
  const moods = card(page).getByRole("tablist", { name: "Modes et formes verbales" });
  await expect(moods.getByRole("tab", { name: /Indicatif/ })).toHaveAttribute("aria-selected", "true");
  const tenses = card(page).getByRole("group", { name: "Temps", exact: true });
  await expect(tenses.getByRole("button", { name: "Présent", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(card(page).getByRole("group", { name: "Présent", exact: true }).getByRole("button")).toHaveCount(6);
  await card(page).getByRole("button", { name: "Temps suivant" }).click();
  await expect(card(page).getByText(/^2 \/ \d+$/)).toBeVisible();
  await moods.getByRole("tab", { name: /Subjonctif/ }).click();
  await expect(tenses.getByRole("button").first()).toHaveAttribute("aria-pressed", "true");
  await expect(tenses.getByRole("button").first()).toContainText("Subjonctif");
});

test("a noun has Grammaire with its forms, and a clicked word opens with a way back", async ({ page }) => {
  await page.goto("/design/word-card/v3?q=retrouvailles");
  const tab = card(page).getByRole("tab", { name: "Grammaire", exact: true });
  await whenHydrated(tab);
  await tab.click();
  await expect(card(page).getByText("Pluriel", { exact: true }).or(card(page).getByText("Singulier", { exact: true })).first()).toBeVisible();

  const other = await db.vocabularyItem.findFirstOrThrow({ where: { french: "soutien" } });
  await page.route("**/api/vocabulary/search", (route) => route.fulfill({ json: { word: other } }));
  await card(page).getByRole("tab", { name: "Relations", exact: true }).click();
  const links = card(page).locator("button[title^='Explorer']");
  if (await links.count()) {
    await links.first().click();
    await expect(page.getByRole("article", { name: /soutien/ })).toBeVisible();
    await page.getByRole("button", { name: /Retour à/ }).click();
    await expect(page.getByRole("article", { name: /retrouvailles/ })).toBeVisible();
  }
});

test("Exemples writes new sentences and Pratiquer has its three ways", async ({ page }) => {
  await page.route("**/api/vocabulary/sentences", (route) =>
    route.fulfill({
      json: {
        sentences: [1, 2, 3, 4, 5].map((n) => ({ french: `Je vais au marché numéro ${n}.`, english: `I go to market ${n}.`, noteFrench: `Note ${n}.` })),
      },
    }),
  );
  await page.route("**/api/vocabulary/evaluate-sentence", (route) =>
    route.fulfill({
      json: {
        verdict: "Très bien",
        score: 5,
        wordUsageStatus: "parfait",
        summaryFeedback: "La phrase est correcte.",
        errors: [],
        correctedSentence: "Je vais au travail.",
      },
    }),
  );
  await page.goto("/design/word-card/v3?q=aller");
  const examples = card(page).getByRole("tab", { name: "Exemples", exact: true });
  await whenHydrated(examples);
  await examples.click();
  const generate = card(page).getByRole("button", { name: "Générer cinq phrases" });
  await expect(generate).toBeVisible();
  if (await generate.isEnabled()) {
    await generate.click();
    await expect(card(page).getByText("Note 5.")).toBeVisible();
  }

  await card(page).getByRole("tab", { name: "Pratiquer", exact: true }).click();
  const ways = card(page).getByRole("group", { name: "Façons de pratiquer" });
  await expect(ways.getByRole("button")).toHaveCount(3);
  await expect(card(page).getByRole("button", { name: /quiz/i }).last()).toBeVisible();
  await ways.getByRole("button", { name: "Atelier de phrase" }).click();
  await card(page).getByRole("textbox").fill("Je vais au travail.");
  await card(page).getByRole("button", { name: /Évaluer ma phrase/ }).click();
  await expect(card(page).getByText("Très bien")).toBeVisible();
  await expect(card(page).getByText("Aucune faute détectée")).toBeVisible();
  await ways.getByRole("button", { name: "Formats interactifs" }).click();
  await expect(card(page).getByText(/Construire la conversation|Associer les paires/).first()).toBeVisible();
});

test("the card does not overflow at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/design/word-card/v3?q=accompagner");
  const tab = card(page).getByRole("tab", { name: "Conjugaison", exact: true });
  await whenHydrated(tab);
  await tab.click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
