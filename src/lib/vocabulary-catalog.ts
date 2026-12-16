// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "./db";
import { lexicalMatches } from "./lexical-match";
import {
  normalizeWord,
  wordDetailsSchema,
  type WordDetails,
} from "./vocabulary";
import type { Prisma } from "@prisma/client-frenchprep-v4";

type CatalogDb = Pick<Prisma.TransactionClient, "vocabularyItem">;
type Source = {
  id: string;
  french: string;
  partOfSpeech: string | null;
  detailsJson: string | null;
};
export type CatalogEntry = Source & { parentId?: string; entryId?: string };

/** Embedded family previews are generated cards, even before they are saved separately. */
export function vocabularyCatalog(rows: Source[]): CatalogEntry[] {
  const entries: CatalogEntry[] = [...rows];
  const kept = new Map<string, { json: string; previews: CatalogEntry[] }>();
  for (const parent of rows) {
    const json = parent.detailsJson || "null";
    const known = familyEntries.get(parent.id);
    const previews = known?.json === json ? known.previews : familyPreviewEntries(parent.id, json);
    kept.set(parent.id, { json, previews });
    for (const preview of previews) entries.push({ ...preview });
  }
  familyEntries = kept;
  return entries;
}
/**
 * Each word's family-preview entries, by its exact details. Speed pass (11 Nov): a click on a word
 * reads the saved words fresh, and rebuilding every preview from 14 MB of details took about 90 ms
 * of each click on a learner's real data; now only a word whose details changed is read again.
 * The words read last time are kept, so a deleted word drops out.
 */
let familyEntries = new Map<string, { json: string; previews: CatalogEntry[] }>();
function familyPreviewEntries(parentId: string, json: string): CatalogEntry[] {
  const previews: CatalogEntry[] = [];
  try {
    const details = JSON.parse(json);
    if (!Array.isArray(details?.familyPreviews)) return previews;
    for (const preview of details.familyPreviews) {
      const parsed = wordDetailsSchema.safeParse(preview?.details);
      if (
        typeof preview?.french !== "string" ||
        !parsed.success ||
        normalizeWord(parsed.data.french) !== normalizeWord(preview.french) ||
        parsed.data.partOfSpeech !== preview.partOfSpeech
      )
        continue;
      previews.push({
        id: parentId,
        parentId,
        entryId: preview.entryId,
        french: parsed.data.french,
        partOfSpeech: parsed.data.partOfSpeech,
        detailsJson: JSON.stringify(parsed.data),
      });
    }
  } catch {}
  return previews;
}
export async function readVocabularyCatalog(client: CatalogDb = db) {
  return vocabularyCatalog(
    await client.vocabularyItem.findMany({
      select: { id: true, french: true, partOfSpeech: true, detailsJson: true },
    }),
  );
}
export function matchingCatalogEntry(
  entries: CatalogEntry[],
  french: string,
  category?: string | null,
) {
  const matches = lexicalMatches(french, entries, category || undefined);
  if (
    !category &&
    new Set(matches.map((entry) => entry.partOfSpeech).filter(Boolean)).size > 1
  )
    return undefined;
  return matches.find((entry) => !entry.parentId) || matches[0];
}
export async function findCatalogEntry(
  french: string,
  category?: string | null,
  client: CatalogDb = db,
) {
  return matchingCatalogEntry(
    await readVocabularyCatalog(client),
    french,
    category,
  );
}

/** Attach every saved parent preview to the canonical record without replacing its content. */
export async function linkVocabularyFamilies(
  client: CatalogDb,
  wordId: string,
) {
  const word = await client.vocabularyItem.findUniqueOrThrow({
    where: { id: wordId },
  });
  let original: Record<string, any>;
  try {
    original = JSON.parse(word.detailsJson || "null");
  } catch {
    return word;
  }
  const parsed = wordDetailsSchema.safeParse(original);
  if (!parsed.success) return word;
  const parents = await client.vocabularyItem.findMany({
    where: { id: { not: wordId } },
    select: { id: true, french: true, partOfSpeech: true, detailsJson: true },
  });
  const backlinks = [...parsed.data.familyCards];
  // The card may itself be a newly saved parent of existing standalone words.
  for (const preview of original.familyPreviews || []) {
    const child = lexicalMatches(
      preview.french,
      parents,
      preview.partOfSpeech,
    )[0];
    if (!child) continue;
    preview.entryId = child.id;
    let childRaw: Record<string, any>;
    try {
      childRaw = JSON.parse(child.detailsJson || "null");
    } catch {
      continue;
    }
    const childParsed = wordDetailsSchema.safeParse(childRaw);
    if (!childParsed.success) continue;
    const cards = [
      { french: child.french, partOfSpeech: childParsed.data.partOfSpeech },
      ...childParsed.data.familyCards,
    ];
    if (
      word.partOfSpeech &&
      !cards.some(
        (entry) =>
          normalizeWord(entry.french) === normalizeWord(word.french) &&
          entry.partOfSpeech === word.partOfSpeech,
      )
    )
      cards.push({
        french: word.french,
        partOfSpeech: word.partOfSpeech as WordDetails["partOfSpeech"],
      });
    const unique = [
      ...new Map(
        cards.map((entry) => [
          `${normalizeWord(entry.french)}::${entry.partOfSpeech}`,
          entry,
        ]),
      ).values(),
    ].slice(0, 20);
    if (JSON.stringify(unique) !== JSON.stringify(childRaw.familyCards))
      await client.vocabularyItem.updateMany({
        where: { id: child.id, detailsJson: child.detailsJson },
        data: {
          detailsJson: JSON.stringify({ ...childRaw, familyCards: unique }),
          contentRevision: { increment: 1 },
        },
      });
  }
  for (const parent of parents) {
    let raw: Record<string, any>;
    try {
      raw = JSON.parse(parent.detailsJson || "null");
    } catch {
      continue;
    }
    if (!Array.isArray(raw?.familyPreviews)) continue;
    const matching = raw.familyPreviews.filter(
      (preview: any) =>
        typeof preview?.french === "string" &&
        preview.partOfSpeech === word.partOfSpeech &&
        lexicalMatches(word.french, [
          {
            french: preview.french,
            partOfSpeech: preview.partOfSpeech,
            detailsJson: JSON.stringify(preview.details),
          },
        ]).length,
    );
    if (!matching.length) continue;
    if (matching.some((preview: any) => preview.entryId !== word.id)) {
      for (const preview of matching) preview.entryId = word.id;
      await client.vocabularyItem.updateMany({
        where: { id: parent.id, detailsJson: parent.detailsJson },
        data: {
          detailsJson: JSON.stringify(raw),
          contentRevision: { increment: 1 },
        },
      });
    }
    if (
      parent.partOfSpeech &&
      !backlinks.some(
        (entry) =>
          normalizeWord(entry.french) === normalizeWord(parent.french) &&
          entry.partOfSpeech === parent.partOfSpeech,
      )
    )
      backlinks.push({
        french: parent.french,
        partOfSpeech: parent.partOfSpeech as WordDetails["partOfSpeech"],
      });
  }
  const familyCards = [
    { french: word.french, partOfSpeech: parsed.data.partOfSpeech },
    ...backlinks.filter(
      (entry) =>
        normalizeWord(entry.french) !== normalizeWord(word.french) ||
        entry.partOfSpeech !== word.partOfSpeech,
    ),
  ].slice(0, 20);
  const detailsJson = JSON.stringify({ ...original, familyCards });
  if (detailsJson === word.detailsJson) return word;
  await client.vocabularyItem.updateMany({
    where: { id: word.id, detailsJson: word.detailsJson },
    data: { detailsJson, contentRevision: { increment: 1 } },
  });
  return client.vocabularyItem.findUniqueOrThrow({ where: { id: word.id } });
}

/** Promote an existing family preview once; leave existing progress and personal fields intact. */
export async function reuseVocabularyCard(
  french: string,
  category?: string | null,
  saved = false,
  client: CatalogDb = db,
  linkFamilies = true,
) {
  const entry = await findCatalogEntry(french, category, client);
  if (!entry) return undefined;
  if (!entry.parentId) {
    const word = saved
      ? await client.vocabularyItem.update({
          where: { id: entry.id },
          data: { saved: true },
        })
      : await client.vocabularyItem.findUniqueOrThrow({
          where: { id: entry.id },
        });
    return linkFamilies ? linkVocabularyFamilies(client, word.id) : word;
  }
  const details = wordDetailsSchema.parse(JSON.parse(entry.detailsJson!));
  const key = normalizeWord(details.french);
  const occupied = await client.vocabularyItem.findUnique({
    where: { normalizedKey: key },
  });
  const storageKey =
    occupied?.partOfSpeech && occupied.partOfSpeech !== details.partOfSpeech
      ? `${key}::${details.partOfSpeech}`
      : key;
  const word = await client.vocabularyItem.upsert({
    where: { normalizedKey: storageKey },
    update: saved ? { saved: true } : {},
    create: {
      french: details.french,
      english: details.english,
      partOfSpeech: details.partOfSpeech,
      definitionFrench: details.definitionFrench,
      grammarFrench: details.grammarFrench,
      cefrLevel: details.cefrLevel,
      contextSentence: details.examples[0]?.french,
      notes: details.notes,
      detailsJson: JSON.stringify(details),
      normalizedKey: storageKey,
      saved,
    },
  });
  return linkFamilies ? linkVocabularyFamilies(client, word.id) : word;
}
/** Merge relationship metadata only; keep the canonical definition and personal record intact. */
export async function mergeVocabularyFamilies(
  client: CatalogDb,
  id: string,
  incoming: WordDetails,
) {
  const word = await client.vocabularyItem.findUniqueOrThrow({ where: { id } });
  let raw: Record<string, any>;
  try {
    raw = JSON.parse(word.detailsJson || "null");
  } catch {
    return word;
  }
  const parsed = wordDetailsSchema.safeParse(raw);
  if (!parsed.success) return word;
  const identity = (entry: {
    french?: string;
    form?: string;
    partOfSpeech?: string | null;
  }) =>
    `${normalizeWord(entry.french || entry.form || "")}::${entry.partOfSpeech}`;
  const cards = [
    ...new Map(
      [...incoming.familyCards, ...parsed.data.familyCards].map((entry) => [
        identity(entry),
        entry,
      ]),
    ).values(),
  ].slice(0, 20);
  const previews = [
    ...new Map(
      [...incoming.familyPreviews, ...parsed.data.familyPreviews].map(
        (entry) => [identity(entry), entry],
      ),
    ).values(),
  ].slice(0, 20);
  // Prefer a newly completed preview when the old snapshot has no derived-card content.
  for (const preview of incoming.familyPreviews) {
    const index = previews.findIndex(
      (entry) => identity(entry) === identity(preview),
    );
    if (index >= 0 && !previews[index].entryId && preview.entryId)
      previews[index] = preview;
  }
  const relations = [
    ...new Map(
      [...incoming.wordFamilyRelations, ...parsed.data.wordFamilyRelations].map(
        (entry) => [identity(entry), entry],
      ),
    ).values(),
  ].slice(0, 8);
  const detailsJson = JSON.stringify({
    ...raw,
    tags: [...new Set([...parsed.data.tags, ...incoming.tags])],
    ...(parsed.data.usageFrequency
      ? {}
      : incoming.usageFrequency
        ? { usageFrequency: incoming.usageFrequency }
        : {}),
    familyCards: cards,
    familyPreviews: previews,
    wordFamilyRelations: relations,
  });
  if (detailsJson !== word.detailsJson)
    await client.vocabularyItem.updateMany({
      where: { id, detailsJson: word.detailsJson },
      data: { detailsJson, contentRevision: { increment: 1 } },
    });
  return linkVocabularyFamilies(client, id);
}
