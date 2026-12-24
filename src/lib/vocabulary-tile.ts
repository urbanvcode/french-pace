// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CollectionWord } from "@/components/vocabulary/WordCard";
import { wordDetailsSchema, type WordDetails } from "@/lib/vocabulary";

/**
 * The forms a word card highlights in a sentence: its inflections, its conjugation tables and
 * its full conjugation reference. A verb keeps one-word forms only, so « a été » isn't marked.
 */
export function wordHighlightForms(details: WordDetails | null, partOfSpeech?: string | null) {
  if (!details) return [];
  const isVerb = partOfSpeech === "verbe" || details.partOfSpeech === "verbe";
  return Array.from(
    new Set(
      [
        ...(details.inflections || []).map((entry) => entry.form),
        ...(details.conjugations || []).flatMap((table) => table.forms.map((form) => form.form)),
        ...(details.conjugationReference || []).flatMap((paradigm) =>
          paradigm.forms.map((form) => form.form.replace(/^en\s+/i, "").trim()),
        ),
      ].filter((form) => form && (!isVerb || !/\s/.test(form.trim()))),
    ),
  );
}

/**
 * What a word tile shows before its card opens (speed pass, 11 Nov). A saved word's details are
 * about 19 KB on a learner's real data, three quarters of it family previews and conjugation
 * tables that only the open card uses; a page of 36 tiles sent all of it. The tile gets these
 * fields, and the card reads the whole details when it opens (`detailsPending`).
 */
export function tileDetails(details: WordDetails | null): WordDetails | null {
  if (!details) return null;
  const { tags, register, usageFrequency, pronunciation, pronunciationSimple, definitionFrench, partOfSpeech, gender, grammarFrench, english, french, cefrLevel, plural } = details;
  return {
    french,
    english,
    partOfSpeech,
    gender,
    grammarFrench,
    definitionFrench,
    cefrLevel,
    plural,
    register,
    usageFrequency,
    pronunciation,
    pronunciationSimple,
    tags,
    examples: details.examples?.slice(0, 1),
  } as WordDetails;
}

/** A tile's share of a word: the light details, the forms to highlight, and that the rest waits. */
export function tileWordDetails(details: WordDetails | null, partOfSpeech?: string | null) {
  if (!details) return { details: null };
  return {
    details: tileDetails(details),
    highlightForms: wordHighlightForms(details, partOfSpeech),
    detailsPending: true as const,
  };
}

/** A saved word's row, as the database gives it. */
type SavedWord = Omit<CollectionWord, "learned" | "createdAt" | "details" | "detailsPending" | "highlightForms"> & {
  detailsJson: string | null;
  learnedAt: Date | null;
  createdAt?: Date;
};

/** A saved word as its tile shows it. */
export function tileWord(word: SavedWord): CollectionWord {
  let details = null;
  try {
    const parsed = wordDetailsSchema.safeParse(JSON.parse(word.detailsJson || "null"));
    if (parsed.success) details = parsed.data;
  } catch {}
  return {
    id: word.id,
    french: word.french,
    english: word.english,
    definitionFrench: word.definitionFrench,
    grammarFrench: word.grammarFrench,
    cefrLevel: word.cefrLevel,
    partOfSpeech: word.partOfSpeech,
    notes: word.notes,
    contextSentence: word.contextSentence,
    repetitions: word.repetitions,
    learned: !!word.learnedAt || word.status === "mastered",
    status: word.status,
    difficulty: word.difficulty,
    favorite: word.favorite,
    ...(word.createdAt ? { createdAt: word.createdAt.toISOString() } : {}),
    ...tileWordDetails(details, word.partOfSpeech),
  };
}

/** A saved series as its window shows it. */
export type SeriesView = {
  id: string;
  heading: string;
  number: number;
  createdAt: string;
  words: CollectionWord[];
};

/** An unnamed series is called « thème · mot, mot, mot ». Its window shows the words, so it keeps the theme. */
export function seriesHeading(title: string, words: string[]) {
  const at = title.lastIndexOf(" · ");
  if (at < 1) return title;
  const tail = title.slice(at + 3).split(", ");
  return tail.every((word) => words.includes(word)) ? title.slice(0, at) : title;
}
