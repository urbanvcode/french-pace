// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { card } from "../fixtures/vocabulary-card";

test("series cards retain tags and clickable families when legacy activity tags exceed fifty characters", async ({
  page,
}) => {
  const child = { ...card("un émetteur"), gender: "masculin" };
  const source = {
    ...card("une émission"),
    usageFrequency: "common",
    tags: [
      "médias",
      "radio",
      "rappel espacé · culture et loisirs : un trajet, les émissions",
    ],
    familyNote: "",
    wordFamilyRelations: [
      {
        form: child.french,
        partOfSpeech: "nom",
        relationType: "related",
        note: "Même famille lexicale.",
      },
    ],
    familyCards: [
      { french: "une émission", partOfSpeech: "nom" },
      { french: child.french, partOfSpeech: "nom" },
    ],
    familyPreviews: [
      { french: child.french, partOfSpeech: "nom", details: child },
    ],
  };
  const rows: string[] = [];
  let seriesId: string | undefined;
  try {
    await page.setViewportSize({ width: 1500, height: 900 });
    for (const details of [
      { ...card("trajet"), gender: "masculin" },
      source,
      ...Array.from({ length: 8 }, (_, index) => ({
        ...source,
        french: `une initiative de quartier ${index + 1}`,
        definitionFrench:
          "Un projet lancé par des habitants pour améliorer la vie dans leur quartier et organiser des rencontres entre les voisins.",
        tags: [
          ...source.tags,
          "vie quotidienne",
          "organisation",
          "logement",
          "travail",
        ],
      })),
    ]) {
      const row = await db.vocabularyItem.create({
        data: {
          french: details.french,
          english: details.english,
          definitionFrench: details.definitionFrench,
          grammarFrench: details.grammarFrench,
          partOfSpeech: details.partOfSpeech,
          cefrLevel: details.cefrLevel,
          saved: true,
          detailsJson: JSON.stringify(details),
        },
      });
      rows.push(row.id);
    }
    const series = await db.dailyWordSet.create({
      data: {
        dateKey: `2099-10-22 #metadata-${Date.now()}`,
        theme: "Metadata regression",
        cefrLevel: "Mixte",
        wordIdsJson: JSON.stringify(rows),
      },
    });
    seriesId = series.id;
    await page.goto(`/vocabulary?mode=daily&set=${seriesId}`);
    await expect(
      page.getByRole("heading", { name: "un trajet", exact: true }),
    ).toBeVisible();
    const tile = page.locator(".word-tile").filter({
      has: page.getByRole("heading", { name: "une émission", exact: true }),
    });
    await expect(tile.locator(".word-tags-row")).toContainText("médias");
    await expect(tile.locator(".word-tags-row .word-tag-chip")).toHaveCount(2);
    await expect(tile.locator(".word-tile-tag-count")).toHaveText("+1");
    await expect(tile).not.toContainText("Non classé");
    // 12.9: a series opens on the shared Dialog.
    const cards = page.locator("[data-series-dialog]").locator("xpath=..").locator(".word-tile");
    await expect(cards).toHaveCount(10);
    const overlaps = await cards.evaluateAll((elements) =>
      elements.flatMap((element) => {
        const parts = Array.from(element.children).filter(
          (child) => child.getBoundingClientRect().height > 0,
        );
        return parts.slice(1).flatMap((part, index) => {
          const previous = parts[index].getBoundingClientRect();
          const current = part.getBoundingClientRect();
          return current.top < previous.bottom - 1
            ? [`${element.textContent}: ${part.className}`]
            : [];
        });
      }),
    );
    expect(overlaps).toEqual([]);
    await tile.getByRole("button", { name: /Ouvrir la fiche/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator(".modal-tags-list")).toContainText("radio");
    await expect(dialog.locator(".modal-tags-list")).toContainText(
      source.tags[2],
    );
    await expect(
      dialog.getByRole("group", { name: "Entrées de la famille de mots" }),
    ).toContainText("un émetteur");
    await dialog
      .getByRole("button", { name: "un émetteur nom", exact: true })
      .click();
    await expect(
      dialog.getByRole("heading", { name: "un émetteur", exact: true }),
    ).toBeVisible();
    const unchanged = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: rows[1] },
    });
    expect(JSON.parse(unchanged.detailsJson!).tags).toEqual(source.tags);
  } finally {
    if (seriesId) await db.dailyWordSet.delete({ where: { id: seriesId } });
    await db.vocabularyItem.deleteMany({ where: { id: { in: rows } } });
  }
});

test("opening a linked family card uses its canonical content and supports returning to the parent", async ({
  page,
}) => {
  const { linkVocabularyFamilies } =
    await import("../../src/lib/vocabulary-catalog");
  const stamp = Date.now();
  const parentName = `optimiser test ${stamp}`;
  const childName = `une optimisation test ${stamp}`;
  const child = {
    ...card(childName),
    english: "Canonical saved meaning",
    definitionFrench: "Définition enregistrée à conserver.",
  };
  const root = {
    ...card(parentName, "verbe"),
    familyCards: [
      { french: parentName, partOfSpeech: "verbe" },
      { french: childName, partOfSpeech: "nom" },
    ],
    familyPreviews: [
      {
        french: childName,
        partOfSpeech: "nom",
        details: { ...child, english: "Outdated embedded snapshot" },
      },
    ],
  };
  const rows: string[] = [];
  let seriesId: string | undefined;
  try {
    for (const details of [root, child]) {
      const row = await db.vocabularyItem.create({
        data: {
          french: details.french,
          english: details.english,
          definitionFrench: details.definitionFrench,
          partOfSpeech: details.partOfSpeech,
          cefrLevel: details.cefrLevel,
          detailsJson: JSON.stringify(details),
          saved: true,
          status: "mastered",
          repetitions: 7,
          favorite: true,
          notes: "Personal note",
        },
      });
      rows.push(row.id);
    }
    await linkVocabularyFamilies(db, rows[0]);
    const series = await db.dailyWordSet.create({
      data: {
        dateKey: `2099-10-23 #links-${stamp}`,
        theme: "Canonical family regression",
        cefrLevel: "Mixte",
        wordIdsJson: JSON.stringify(rows),
      },
    });
    seriesId = series.id;
    await page.goto(`/vocabulary?mode=daily&set=${seriesId}`);
    const parentTile = page.locator(".word-tile").filter({
      has: page.getByRole("heading", { name: parentName, exact: true }),
    });
    await parentTile.getByRole("button", { name: /Ouvrir la fiche/ }).click();
    await page
      .getByRole("dialog", { name: parentName, exact: true })
      .getByRole("button", { name: `${childName} nom`, exact: true })
      .click();
    const childDialog = page.getByRole("dialog", {
      name: childName,
      exact: true,
    });
    await expect(childDialog.locator(".lexical-title-copy")).toContainText(
      "Canonical saved meaning",
    );
    await expect(childDialog).not.toContainText("Outdated embedded snapshot");
    await childDialog
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
    const childTile = page.locator(".word-tile").filter({
      has: page.getByRole("heading", { name: childName, exact: true }),
    });
    await childTile.getByRole("button", { name: /Ouvrir la fiche/ }).click();
    await page
      .getByRole("dialog", { name: childName, exact: true })
      .getByRole("button", { name: `${parentName} verbe`, exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: parentName, exact: true }),
    ).toBeVisible();
    const preserved = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: rows[1] },
    });
    expect(preserved.repetitions).toBe(7);
    expect(preserved.notes).toBe("Personal note");
    expect(preserved.favorite).toBe(true);
    expect(preserved.status).toBe("mastered");
  } finally {
    if (seriesId) await db.dailyWordSet.delete({ where: { id: seriesId } });
    await db.vocabularyItem.deleteMany({ where: { id: { in: rows } } });
  }
});
