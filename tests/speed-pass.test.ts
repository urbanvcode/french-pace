// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { countThemes, savedWordTags, themesOfTags } from "../src/lib/server/saved-word-themes";
import { VOCABULARY_THEMES, vocabularyThemeMatches } from "../src/lib/vocabulary-themes";
import { tileDetails, tileWordDetails, wordHighlightForms } from "../src/lib/vocabulary-tile";
import { card } from "./fixtures/vocabulary-card";

// The way /flashcards counted before the speed pass: every saved word's whole details, once per theme.
function oldCounts(rows: Array<{ detailsJson: string | null }>) {
  return Object.fromEntries(
    VOCABULARY_THEMES.map(({ id: theme }) => [
      theme,
      rows.filter((word) => {
        try {
          const tags: unknown = JSON.parse(word.detailsJson || "{}").tags;
          return Array.isArray(tags) && tags.some((tag) => typeof tag === "string" && vocabularyThemeMatches(theme, tag));
        } catch {
          return false;
        }
      }).length,
    ]),
  );
}

test("theme counts from the tags alone match the old count over the whole details", async () => {
  const marker = `speed-${Date.now()}`;
  const rows = [
    { tags: ["travail", "réunion"] },
    { tags: ["logement", "Cuisine"] },
    { tags: ["travail", 3, null] },
    { tags: "pas une liste" },
    { tags: undefined },
  ];
  await db.vocabularyItem.createMany({
    data: [
      ...rows.map((row, index) => ({
        french: `${marker}-${index}`,
        english: "word",
        saved: true,
        detailsJson: JSON.stringify({ ...card(`${marker}-${index}`), tags: row.tags }),
      })),
      { french: `${marker}-broken`, english: "word", saved: true, detailsJson: "{not json" },
      { french: `${marker}-none`, english: "word", saved: true, detailsJson: null },
      { french: `${marker}-unsaved`, english: "word", saved: false, detailsJson: JSON.stringify({ tags: ["travail"] }) },
    ],
  });
  try {
    const saved = await db.vocabularyItem.findMany({ where: { saved: true }, select: { detailsJson: true } });
    const tags = await savedWordTags();
    assert.equal(tags.length, saved.length);
    assert.deepEqual(countThemes(tags), oldCounts(saved));
    assert.ok(countThemes(tags).work >= 2);
    assert.deepEqual(themesOfTags(["pas de thème"]), []);
  } finally {
    await db.vocabularyItem.deleteMany({ where: { french: { startsWith: marker } } });
  }
});

test("a tile's light details keep what the tile shows and drop the card's heavy parts", () => {
  const full = {
    ...card("finir", "verbe"),
    tags: ["travail", "études"],
    familyPreviews: [{ french: "la fin" }],
    conjugations: [],
    inflections: [{ form: "finis", label: "présent" }, { form: "a fini", label: "passé composé" }],
    conjugationReference: [{ mood: "Indicatif", tense: "futur", forms: [{ pronoun: "je", form: "finirai" }, { pronoun: "en", form: "en finissant" }] }],
  } as unknown as Parameters<typeof tileDetails>[0];
  const light = tileDetails(full)!;
  assert.equal(light.pronunciation, full!.pronunciation);
  assert.deepEqual(light.tags, ["travail", "études"]);
  assert.equal(light.examples?.length, 1);
  assert.equal(light.definitionFrench, full!.definitionFrench);
  assert.equal((light as Record<string, unknown>).familyPreviews, undefined);
  assert.equal((light as Record<string, unknown>).conjugationReference, undefined);
  assert.ok(JSON.stringify(light).length < JSON.stringify(full).length / 2);
  // A verb's highlight forms are its one-word forms, « en » taken off a gerund.
  assert.deepEqual(wordHighlightForms(full, "verbe").sort(), ["finirai", "finis", "finissant"]);
  const tile = tileWordDetails(full, "verbe");
  assert.equal(tile.detailsPending, true);
  assert.deepEqual(tile.highlightForms?.sort(), ["finirai", "finis", "finissant"]);
  assert.deepEqual(tileWordDetails(null, "nom"), { details: null });
});

test("the old queue rows are kept between polls and follow « Effacer » and a deletion", async () => {
  const { clearOldRows, listOldRows } = await import("../src/lib/ai/old-queue-rows");
  const make = (label: string) =>
    db.practiceSession.create({
      data: {
        kind: "ai_request_queue",
        status: "completed",
        questionsJson: JSON.stringify({ path: "/api/vocabulary/enrich", body: "{}" }),
        metaJson: JSON.stringify({ label, response: "{}" }),
        completedAt: new Date(),
      },
    });
  const first = await make("speed pass one");
  const second = await make("speed pass two");
  const labels = async () => (await listOldRows()).map((job) => job.id);
  try {
    assert.deepEqual((await labels()).filter((id) => [first.id, second.id].includes(id)), [first.id, second.id]);
    assert.deepEqual(await listOldRows(), await listOldRows());
    await clearOldRows(first.id);
    assert.ok(!(await labels()).includes(first.id));
    await db.practiceSession.delete({ where: { id: second.id } });
    assert.ok(!(await labels()).includes(second.id));
    const third = await make("speed pass three");
    assert.ok((await labels()).includes(third.id));
  } finally {
    await db.practiceSession.deleteMany({ where: { kind: "ai_request_queue", metaJson: { contains: "speed pass" } } });
  }
});

test("the family-preview catalog kept between reads matches a fresh one and follows changes", async () => {
  const { vocabularyCatalog } = await import("../src/lib/vocabulary-catalog");
  const child = card("émettre", "verbe");
  const parentDetails = (previews: unknown[]) => JSON.stringify({ ...card("une émission"), familyPreviews: previews });
  const preview = { french: child.french, partOfSpeech: child.partOfSpeech, entryId: "entry-1", details: child };
  const rows = [
    { id: "p1", french: "une émission", partOfSpeech: "nom", detailsJson: parentDetails([preview]) },
    { id: "p2", french: "un vélo", partOfSpeech: "nom", detailsJson: "{not json" },
  ];
  const first = vocabularyCatalog(rows);
  assert.equal(first.length, 3);
  assert.equal(first[2].parentId, "p1");
  assert.equal(first[2].french, "émettre");
  // Read again with new row objects of the same content: the same entries.
  assert.deepEqual(vocabularyCatalog(rows.map((row) => ({ ...row }))), first);
  // A changed word is read again.
  const changed = vocabularyCatalog([{ ...rows[0], detailsJson: parentDetails([]) }, rows[1]]);
  assert.equal(changed.length, 2);
  // And a word that comes back with its previews has them again.
  assert.deepEqual(vocabularyCatalog(rows), first);
});

test("texts with the same expressions share one tokenizer, which splits as before", async () => {
  const { createExpressionTokenizer } = await import("../src/lib/french-expression-text");
  const list = ["parce que", "tout à fait", "avoir besoin de"];
  const first = createExpressionTokenizer([...list]);
  assert.equal(createExpressionTokenizer([...list]), first);
  const other = createExpressionTokenizer([...list, "en revanche"]);
  assert.notEqual(other, first);
  const text = "Il part parce qu'il a besoin de calme, en revanche il revient.";
  assert.deepEqual(first(text), first(text));
  assert.ok(first(text).includes("parce qu'"));
  assert.ok(other(text).includes("en revanche"));
  assert.ok(!first(text).includes("en revanche"));
  // Many different lists keep working; the oldest are rebuilt when asked again.
  for (let i = 0; i < 40; i++) createExpressionTokenizer([`expression numéro ${i}`]);
  assert.deepEqual(createExpressionTokenizer([...list])(text), first(text));
});
