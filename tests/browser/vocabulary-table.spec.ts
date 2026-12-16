// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { card } from "../fixtures/vocabulary-card";
import { CARD_CONTENT_VERSION } from "../../src/lib/vocabulary-content-version";

test.skip(!process.env.FRENCHPREP_TEST_DATABASE_URL, "Requires isolated database.");
test("dictionary controls collapse, table sorts across pages, and bulk actions preserve learning data", async ({ page, request }) => {
  const prefix = `tablecheck-${Date.now()}`;
  const list = await db.vocabularyList.create({ data: { name: prefix } });
  const reviewDate = new Date("2035-01-01T00:00:00Z");
  await db.vocabularyItem.createMany({ data: Array.from({ length: 40 }, (_, i) => {
    const french = `${prefix}-${String(i).padStart(2, "0")}`;
    const details = card(french); details.cefrLevel = i % 2 ? "B2" : "B1";
    return {
      french, english: `meaning ${39 - i}`, partOfSpeech: "nom", cefrLevel: details.cefrLevel,
      detailsJson: JSON.stringify(details), definitionFrench: details.definitionFrench,
      grammarFrench: details.grammarFrench, contextSentence: details.examples[0].french,
      saved: true, status: "to_learn", notes: "Keep this note", repetitions: 7,
      nextReviewDate: reviewDate, createdAt: new Date(2030, 0, 1, 0, 0, i),
    };
  }) });
  try {
    await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "manual", configured: true }] }));
    await page.goto(`/vocabulary?mode=dictionary&q=${prefix}`);
    const controls = page.getByRole("button", { name: /^Filtres/ });
    await expect(controls).toHaveAttribute("aria-expanded", "false");
    await controls.click();
    await expect(page.getByRole("group", { name: "Filtrer : Catégorie", exact: true })).toBeVisible();
    await controls.click();
    await expect(page.getByRole("group", { name: "Filtrer : Catégorie", exact: true })).not.toBeVisible();
    // The list switch left the toolbar in 1.7.5; the table stays reachable by URL.
    await page.goto(`/vocabulary?mode=dictionary&q=${prefix}&layout=table`);
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("button", { name: "Trier par Mot", exact: true }).click();
    await expect(page.locator("tbody tr").first()).toContainText(`${prefix}-00`);
    await page.getByRole("navigation", { name: "Pagination du dictionnaire · haut" }).getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(page.locator("tbody tr").first()).toContainText(`${prefix}-36`);
    await page.getByRole("button", { name: "Trier par Mot", exact: true }).click();
    await expect(page.locator("tbody tr").first()).toContainText(`${prefix}-39`);
    expect((await page.locator("tbody tr").first().boundingBox())!.height).toBeLessThanOrEqual(48);

    await controls.click();
    // Filters show one category at a time; choose it before its tiles.
    const pick = (name: string) => page.getByRole("tab", { name: `Choisir le filtre ${name}`, exact: true }).click();
    await pick("Niveau");
    const levels = page.getByRole("group", {name:"Filtrer : Niveau",exact:true});
    await levels.getByRole("button", {name:/^B1 /}).click();
    await levels.getByRole("button", {name:/^B2 /}).click();
    await expect(levels.getByRole("button", {name:/^B1 /})).toHaveAttribute("aria-pressed", "true");
    await expect(levels.getByRole("button", {name:/^B2 /})).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/level=B1%2CB2/);
    await expect(page.locator("tbody tr")).toHaveCount(36);
    await pick("Catégorie");
    const categories = page.getByRole("group", {name:"Filtrer : Catégorie",exact:true});
    await categories.getByRole("button", {name:/^Noms/}).click();
    await categories.getByRole("button", {name:/^Verbes/}).click();
    await pick("Niveau");
    await levels.getByRole("button", {name:/^B1 /}).click();
    await expect(page).toHaveURL(/pos=nom%2Cverbe/);
    await page.setViewportSize({width:1440,height:1000});
    await page.locator("#dictionary-collection-title").evaluate(node=>node.scrollIntoView({block:"start"}));
    await page.screenshot({path:"tmp/dictionary-choice-filters.png"});
    await expect(page.locator("tbody tr")).toHaveCount(20);
    await controls.click();
    expect(page.url()).toContain("layout=table");
    expect(page.url()).toContain("sortBy=french");
    const words = await db.vocabularyItem.findMany({ where: { french: { startsWith: prefix }, cefrLevel: "B2" }, orderBy: { french: "desc" } });
    const selected = words.slice(0, 2);
    for (const word of selected) await page.getByRole("checkbox", { name: `Sélectionner ${word.french}`, exact: true }).check();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator("#dictionary-collection-title").evaluate((node) => node.scrollIntoView({ block: "start" }));
    await page.screenshot({ path: "tmp/dictionary-table-review.png" });
    await page.getByRole("button", { name: "Ajouter la sélection aux favoris", exact: true }).click();
    await expect.poll(async () => db.vocabularyItem.count({ where: { id: { in: selected.map((word) => word.id) }, favorite: true } })).toBe(2);

    const updated = await request.post("/api/vocabulary/bulk", { data: { ids: [selected[0].id, selected[0].id, selected[1].id], action: "list", listId: list.id, inList: true } });
    expect(updated.ok(), await updated.text()).toBe(true);
    expect((await updated.json()).count).toBe(2);
    for (const word of selected) await page.getByRole("checkbox", { name: `Sélectionner ${word.french}`, exact: true }).check();
    await page.getByRole("button", { name: "Progression", exact: true }).click();
    await page.getByRole("menuitem", { name: "Acquis", exact: true }).click();
    await expect.poll(async () => db.vocabularyItem.count({ where: { id: { in: selected.map((word) => word.id) }, status: "mastered" } })).toBe(2);
    for (const word of selected) {
      const kept = await db.vocabularyItem.findUniqueOrThrow({ where: { id: word.id } });
      expect(kept).toMatchObject({ status: "mastered", repetitions: 7, notes: "Keep this note", favorite: true });
      expect(kept.nextReviewDate).toEqual(reviewDate);
      expect(kept.detailsJson).toBe(word.detailsJson);
    }
    for (const word of selected) await page.getByRole("checkbox", { name: `Sélectionner ${word.french}`, exact: true }).check();
    await page.getByRole("button", { name: "Retirer la sélection de ma collection", exact: true }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Retirer de ma collection", exact: true }).click();
    await expect.poll(async () => db.vocabularyItem.count({ where: { id: { in: selected.map((word) => word.id) }, saved: false } })).toBe(2);
    expect(await db.vocabularyListWord.count({ where: { listId: list.id } })).toBe(2);
  } finally {
    await db.vocabularyList.delete({ where: { id: list.id } });
    await db.vocabularyItem.deleteMany({ where: { french: { startsWith: prefix } } });
  }
});

test("random and normal openers use identical word-card typography", async ({ page }) => {
  const name = `fontcheck-${Date.now()}`, details = card(name);
  const word = await db.vocabularyItem.create({ data: {
    french: name, english: details.english, partOfSpeech: details.partOfSpeech,
    cefrLevel: details.cefrLevel, detailsJson: JSON.stringify(details),
    definitionFrench: details.definitionFrench, grammarFrench: details.grammarFrench,
    contextSentence: details.examples[0].french, saved: true,
  } });
  await db.$executeRaw`UPDATE VocabularyItem SET cardContentVersion=${CARD_CONTENT_VERSION} WHERE id=${word.id}`;
  try {
    await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "manual", configured: true }] }));
    await page.route("**/api/vocabulary/random", (route) => route.fulfill({ json: { word } }));
    await page.goto(`/vocabulary?mode=dictionary&q=${name}`);
    await page.locator(".word-tile").first().click();
    const lead = page.locator(".lexical-modal .lexical-lead");
    const normal = await lead.evaluate((element) => ({ font: getComputedStyle(element).fontSize, line: getComputedStyle(element).lineHeight }));
    const normalWidth = (await page.locator(".lexical-modal").boundingBox())!.width;
    await page.locator(".lexical-close").click();
    await page.getByRole("button", { name: "Ouvrir une fiche au hasard", exact: true }).click();
    await expect(lead).toBeVisible();
    expect(await lead.evaluate((element) => ({ font: getComputedStyle(element).fontSize, line: getComputedStyle(element).lineHeight }))).toEqual(normal);
    expect((await page.locator(".lexical-modal").boundingBox())!.width).toBe(normalWidth);
  } finally { await db.vocabularyItem.delete({ where: { id: word.id } }); }
});
