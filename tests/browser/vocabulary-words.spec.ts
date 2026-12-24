// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, test, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { card as vocabularyCard } from "../fixtures/vocabulary-card";

/** The vocabulary space of 24 Dec 2026: the dictionary, the word card in its three layouts, series and lists. */
test.describe.configure({ mode: "serial" });
const tag = "mots-neufs";
const names = ["une randonnée essai", "un sentier essai", "grimper essai", "agréable essai"];
const kinds = ["nom", "nom", "verbe", "adjectif"] as const;
let ids: string[] = [];

test.beforeAll(async () => {
  ids = [];
  for (const [index, french] of names.entries()) {
    const details = { ...vocabularyCard(french, kinds[index]), tags: [tag] };
    const row = await db.vocabularyItem.create({
      data: { french, english: `${details.english} ${index}`, definitionFrench: details.definitionFrench, grammarFrench: details.grammarFrench, partOfSpeech: kinds[index], cefrLevel: index ? "B1" : "A2", saved: true, detailsJson: JSON.stringify(details), contextSentence: details.examples[0].french },
    });
    ids.push(row.id);
  }
});
test.afterAll(async () => {
  await db.vocabularyList.deleteMany({ where: { name: { startsWith: "Essai" } } });
  await db.vocabularyItem.deleteMany({ where: { id: { in: ids } } });
});
const tile = (page: Page, french: string) => page.locator("[data-word-tile]").filter({ has: page.getByRole("heading", { name: french }) });
const card = (page: Page) => page.locator("dialog[data-word-card]");

test("the dictionary searches, filters and keeps both in the address", async ({ page }) => {
  await page.goto("/vocabulary?mode=dictionary");
  await page.getByRole("searchbox", { name: "Chercher un mot" }).fill(tag);
  await expect(page.locator("[data-word-tile]")).toHaveCount(4);
  await page.getByRole("button", { name: "Filtrer" }).click();
  await page.getByRole("group", { name: "Catégorie" }).getByRole("button", { name: /^Noms/ }).click();
  await expect(page.locator("[data-word-tile]")).toHaveCount(2);
  await expect.poll(() => page.url()).toContain("pos=nom");
  await page.reload();
  await expect(page.locator("[data-word-tile]")).toHaveCount(2);
  await page.getByRole("button", { name: "Tout effacer" }).first().click();
  await expect.poll(() => page.url()).not.toContain("pos=");
});

test("the view chosen stays for the next visit", async ({ page }) => {
  await page.goto(`/vocabulary?mode=dictionary&q=${tag}`);
  await page.getByRole("button", { name: "Cartes", exact: true }).click();
  await page.getByRole("radio", { name: "Tableau" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("tbody tr")).toHaveCount(4);
  await page.reload();
  await expect(page.locator("tbody tr")).toHaveCount(4);
});

test("several words at once: status and a list, saved for real", async ({ page }) => {
  const list = await db.vocabularyList.create({ data: { name: "Essai choix" } });
  await page.goto(`/vocabulary?mode=dictionary&q=${tag}`);
  await page.getByRole("button", { name: "Choisir" }).click();
  await tile(page, names[0]).click();
  await tile(page, names[1]).click();
  const bar = page.getByRole("group", { name: "Mots choisis" });
  await expect(bar).toContainText("2 mots choisis");
  await bar.getByRole("button", { name: "Progression" }).click();
  await page.getByRole("menuitem", { name: "En cours" }).click();
  await expect(bar).toContainText("2 fiches mises à jour.");
  await bar.getByRole("button", { name: "Liste", exact: true }).click();
  await page.getByRole("menuitem", { name: "Ajouter à Essai choix" }).click();
  await expect.poll(() => db.vocabularyListWord.count({ where: { listId: list.id } })).toBe(2);
  expect((await db.vocabularyItem.findMany({ where: { id: { in: ids.slice(0, 2) } } })).map((word) => word.status)).toEqual(["learning", "learning"]);
});

test("the word card: three layouts, five pages, nothing past its edges, and what it saves", async ({ page }) => {
  await page.setViewportSize({ width: 1332, height: 756 });
  await page.goto(`/vocabulary?mode=dictionary&q=${tag}`);
  await tile(page, names[2]).click();
  await expect(card(page)).toBeVisible();
  // It opens on the first layout: choosing one closes the menu.
  for (const layout of ["En cartes", "Classique", "Côte à côte"]) {
    await card(page).getByRole("button", { name: /^Présentation de la fiche/ }).click();
    await page.getByRole("radio", { name: new RegExp(`^${layout}`) }).click();
    await expect(card(page).getByRole("button", { name: `Présentation de la fiche : ${layout}` })).toBeVisible();
    for (const name of ["Sens", "Exemples", "Relations", "Grammaire", "Pratiquer"]) {
      await card(page).getByRole("tab", { name: new RegExp(`^${name}`) }).click();
      await expect(card(page).getByRole("tabpanel", { name })).toBeVisible();
      const past = await card(page).evaluate((dialog) => {
        const edge = dialog.getBoundingClientRect();
        return [...dialog.querySelectorAll("footer a, footer button, header button, [role=tab]")].filter((item) => { const box = item.getBoundingClientRect(); return box.width > 0 && (box.right > edge.right || box.left < edge.left); }).map((item) => item.textContent);
      });
      expect(past, `${layout}, ${name}`).toEqual([]);
    }
  }
  await card(page).getByRole("radio", { name: "Acquis" }).click();
  await expect.poll(async () => (await db.vocabularyItem.findUniqueOrThrow({ where: { id: ids[2] } })).status).toBe("mastered");
  await card(page).getByRole("button", { name: "Ajouter aux favoris" }).click();
  await expect.poll(async () => (await db.vocabularyItem.findUniqueOrThrow({ where: { id: ids[2] } })).favorite).toBe(true);
  await page.keyboard.press("1");
  await expect(card(page).getByRole("tabpanel", { name: "Sens" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(tile(page, names[2])).toContainText("Acquis");
});

test("a link opens a word's card over the page it is on", async ({ page }) => {
  await page.goto(`/vocabulary?mode=dictionary&open=${ids[0]}`);
  await expect(card(page)).toHaveAttribute("aria-label", `Fiche : ${names[0]}`);
});

test("a list: made, filled, renamed and deleted; its words stay", async ({ page }) => {
  await page.goto("/vocabulary?mode=daily");
  await page.getByRole("tab", { name: /^Mes listes/ }).click();
  await page.getByRole("button", { name: "Nouvelle liste" }).click();
  await page.getByRole("textbox", { name: "Nouveau nom" }).fill("Essai voyage");
  await page.getByRole("button", { name: "Enregistrer le nom" }).click();
  const list = page.getByRole("dialog", { name: "Essai voyage" });
  await list.getByRole("button", { name: "Ajouter des mots" }).first().click();
  const adding = page.getByRole("dialog", { name: "Ajouter des mots" });
  await adding.getByRole("searchbox").fill(names[3]);
  await adding.getByRole("checkbox", { name: new RegExp(names[3]) }).click();
  await adding.getByRole("button", { name: "Ajouter 1 mot" }).click();
  await expect(list.locator("[data-word-tile]")).toHaveCount(1);
  await list.getByRole("button", { name: "Outils" }).click();
  await page.getByRole("menuitem", { name: "Renommer" }).click();
  await page.getByRole("textbox", { name: "Nouveau nom" }).fill("Essai montagne");
  await page.getByRole("button", { name: "Enregistrer le nom" }).click();
  await expect.poll(() => db.vocabularyList.count({ where: { name: "Essai montagne" } })).toBe(1);
  await page.getByRole("dialog", { name: "Essai montagne" }).getByRole("button", { name: "Outils" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await page.getByRole("button", { name: "Supprimer la liste" }).click();
  await expect.poll(() => db.vocabularyList.count({ where: { name: "Essai montagne" } })).toBe(0);
  expect(await db.vocabularyItem.count({ where: { id: { in: ids } } })).toBe(4);
});

test("Expressions and Repères open", async ({ page }) => {
  await page.goto("/vocabulary?mode=shortcuts");
  await page.getByRole("button", { name: "S’entraîner" }).click();
  await expect(page.getByRole("heading", { name: "Comment voulez-vous vous entraîner ?" })).toBeVisible();
  await page.goto("/vocabulary?mode=essentials");
  await page.getByRole("button", { name: /Les couleurs/ }).first().click();
  const topic = page.getByRole("dialog", { name: /Les couleurs/ });
  await topic.getByRole("button", { name: "Marquer comme appris" }).click();
  await expect(topic.getByRole("button", { name: "Appris", exact: true })).toBeVisible();
  await topic.getByRole("button", { name: /^M’entraîner/ }).click();
  await expect(page.getByRole("region", { name: "Entraînement" })).toBeVisible();
});

test("a change saved after a search leaves the screen as it is", async ({ page }) => {
  await page.goto("/vocabulary?mode=dictionary");
  await page.getByRole("searchbox", { name: "Chercher un mot" }).fill(tag);
  await expect.poll(() => page.url()).toContain(`q=${tag}`);
  const first = tile(page, names[1]);
  await first.evaluate((element) => element.setAttribute("data-kept", "yes"));
  const read = page.waitForResponse((answer) => answer.url().endsWith("/api/vocabulary/words"));
  await first.getByRole("button", { name: /^Favori/ }).click();
  await read;
  await page.waitForTimeout(500);
  await expect(first).toHaveAttribute("data-kept", "yes");
  await expect(first.getByRole("button", { name: /^Favori/ })).toHaveAttribute("aria-pressed", "true");
});

test("a word is found by one of its forms, and despite a slip", async ({ page }) => {
  const details = vocabularyCard("bâtir", "verbe");
  const row = await db.vocabularyItem.create({ data: { french: "bâtir", english: "to build", saved: true, partOfSpeech: "verbe", cefrLevel: "B1", detailsJson: JSON.stringify({ ...details, inflections: [{ form: "bâtissons", features: ["indicatif", "présent", "1re personne", "pluriel"] }] }) } });
  try {
    await page.goto("/vocabulary?mode=dictionary");
    for (const typed of ["batissons", "batirr"]) {
      await page.getByRole("searchbox", { name: "Chercher un mot" }).fill(typed);
      await expect(tile(page, "bâtir")).toBeVisible();
    }
  } finally { await db.vocabularyItem.delete({ where: { id: row.id } }); }
});

test("a series is made word by word, picks up after a failure, and its words are chosen", async ({ page }) => {
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  const partial = { draftId: "partial-series", ready: false, total: 5, preparedWords: 1, phase: "families", making: [{ word: "mot-test-0", done: true }, { word: "mot-test-1", done: false }] };
  let posts = 0;
  await page.route("**/api/vocabulary/daily**", (route) => {
    posts++;
    if (posts === 1) return route.fulfill({ json: partial });
    if (posts === 2) return route.fulfill({ status: 503, json: { error: "Le fournisseur est temporairement indisponible." } });
    expect(route.request().postDataJSON().draftId).toBe("partial-series");
    return route.fulfill({ json: { ...partial, ready: true, preparedWords: 5, words: Array.from({ length: 5 }, (_, index) => vocabularyCard(`mot-test-${index}`)) } });
  });
  await page.goto("/vocabulary?mode=daily&count=5");
  await page.getByRole("button", { name: "Créer la série" }).click();
  const making = page.getByRole("dialog", { name: "Préparation de la série" });
  await expect(making).toContainText("La série s’est arrêtée");
  await expect(making).toContainText("mot-test-1");
  await making.getByRole("button", { name: "Reprendre" }).click();
  await expect(making.getByRole("heading", { name: "Quels mots gardez-vous ?" })).toBeVisible();
  await making.getByRole("checkbox", { name: "Garder mot-test-2" }).click();
  await expect(making.getByRole("button", { name: "Garder 4 mots et ouvrir" })).toBeEnabled();
});

test("a series is found by a word in it, and renamed", async ({ page }) => {
  const set = await db.dailyWordSet.create({ data: { dateKey: `mots-neufs-${Date.now()}`, theme: "Essai sentiers", cefrLevel: "B1", wordIdsJson: JSON.stringify(ids.slice(0, 2)) } });
  try {
    await page.goto("/vocabulary?mode=daily");
    await page.getByRole("searchbox", { name: "Chercher une série" }).fill("sentier essai");
    const item = page.locator(`[data-series-item="${set.id}"]`);
    await expect(item).toContainText("Essai sentiers");
    await item.getByRole("button", { name: /^Actions pour/ }).click();
    await page.getByRole("menuitem", { name: "Renommer" }).click();
    await page.getByRole("textbox", { name: "Nouveau nom" }).fill("Mes chemins");
    await page.getByRole("button", { name: "Enregistrer le nom" }).click();
    await expect.poll(async () => (await db.dailyWordSet.findUniqueOrThrow({ where: { id: set.id } })).title).toBe("Mes chemins");
  } finally { await db.dailyWordSet.delete({ where: { id: set.id } }); }
});

test("a word of the family is only saved when asked, and the way back is there", async ({ page }) => {
  const child = vocabularyCard("une bâtisse essai");
  const root = await db.vocabularyItem.create({ data: { french: "bâtir essai", english: "to build", saved: true, partOfSpeech: "verbe", cefrLevel: "B1", detailsJson: JSON.stringify({ ...vocabularyCard("bâtir essai", "verbe"), familyPreviews: [{ french: child.french, partOfSpeech: "nom", details: child }] }) } });
  const saved = () => db.vocabularyItem.count({ where: { french: { contains: "bâtisse essai" }, saved: true } });
  try {
    await page.goto(`/vocabulary?mode=dictionary&open=${root.id}`);
    await card(page).getByRole("button", { name: /bâtisse essai/ }).first().click();
    await expect(card(page)).toContainText("Pas encore dans vos mots");
    expect(await saved()).toBe(0);
    await card(page).getByRole("button", { name: "Enregistrer ce mot" }).click();
    await expect.poll(saved).toBe(1);
    await expect(card(page).getByRole("radio", { name: "À apprendre" })).toBeVisible();
    await card(page).getByRole("button", { name: /bâtir essai/ }).first().click();
    await expect(card(page)).toHaveAttribute("aria-label", "Fiche : bâtir essai");
  } finally { await db.vocabularyItem.deleteMany({ where: { french: { contains: "essai" }, OR: [{ french: { contains: "bâti" } }] } }); }
});

test("cards are redone one by one, and it can stop and go on", async ({ page }) => {
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  const job = (completed: number, ready = false) => ({ jobId: "job-essai", ready, status: "processing", completed, skipped: 0, failed: 0, total: 3, currentWord: `mot ${completed + 1}`, currentStage: "Fiche, famille et relecture" });
  let done = 0;
  let release = () => {};
  await page.route("**/api/vocabulary/updates**", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { outdated: 3 - done, job: done ? job(done, done === 3) : null } });
    const { action } = route.request().postDataJSON();
    if (action === "advance") { await new Promise<void>((resolve) => { release = resolve; }); done++; }
    return route.fulfill({ json: job(done, done === 3) });
  });
  await page.goto("/vocabulary?mode=dictionary");
  await page.getByRole("button", { name: "Outils" }).click();
  await page.getByRole("menuitem", { name: "Mettre les fiches à jour" }).click();
  const panel = page.getByRole("dialog", { name: "Mettre les fiches à jour" });
  await expect(panel).toContainText("3 fiches à compléter");
  await panel.getByRole("button", { name: "Commencer" }).click();
  await expect(panel).toContainText("mot 1");
  await panel.getByRole("button", { name: "Pause après ce mot" }).click();
  release();
  await expect(panel).toContainText("1 sur 3");
  await panel.getByRole("button", { name: "Reprendre" }).click();
  for (const word of ["mot 2", "mot 3"]) { await expect(panel).toContainText(word); await page.waitForTimeout(200); release(); }
  await expect(panel).toContainText("Vos fiches sont à jour");
});
