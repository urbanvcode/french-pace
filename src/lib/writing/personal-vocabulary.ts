// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { LexicalSuggestion } from "./suggestions";
import { writingTopics, type WritingTopic } from "./suggestion-context";
export type PersonalWritingVocabulary = {
  text: string;
  sourceId?: string;
  partOfSpeech?: string;
  features?: string[];
  topics?: WritingTopic[];
  register?: "formal" | "everyday";
  favorite?: boolean;
  learning?: boolean;
};
type VocabularyRow = {
  id: string;
  french: string;
  partOfSpeech: string | null;
  detailsJson: string | null;
  favorite: boolean;
  status: string;
};
export function personalVocabularyEntries(
  rows: VocabularyRow[],
): PersonalWritingVocabulary[] {
  return rows.flatMap((row) => {
    let details: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(row.detailsJson || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        details = parsed;
    } catch {
      /* plain manually added words need no generated card */
    }
    const text = row.french.normalize("NFC").replace(/\s+/g, " ").trim();
    if (!text || text.length > 180) return [];
    const features: string[] = [];
    const gender = typeof details.gender === "string" ? details.gender : "";
    if (/masculin/.test(gender)) features.push("masculin");
    if (/féminin|feminin/.test(gender)) features.push("féminin");
    if (/^(?:la |une |cette )/i.test(text)) features.push("féminin");
    if (/^(?:le |un |ce |cet )/i.test(text)) features.push("masculin");
    if (/^(?:les |des )/i.test(text)) features.push("pluriel");
    else if (row.partOfSpeech === "nom" || row.partOfSpeech === "adjectif")
      features.push("singulier");
    const tags = Array.isArray(details.tags)
      ? details.tags.filter((tag): tag is string => typeof tag === "string")
      : [];
    const entry: PersonalWritingVocabulary = {
      text,
      sourceId: row.id,
      partOfSpeech: row.partOfSpeech || undefined,
      features,
      topics: writingTopics([text, ...tags].join(" ")),
      register:
        details.register === "soutenu"
          ? "formal"
          : details.register === "familier"
            ? "everyday"
            : undefined,
      favorite: row.favorite,
      learning: ["learning", "to_learn", "review"].includes(row.status),
    };
    const results = [entry];
    // Only explicit collocations and noun plural fields become completions. Definitions and example sentences are never copied into the writer.
    if (Array.isArray(details.collocations))
      for (const phrase of details.collocations)
        if (
          typeof phrase === "string" &&
          phrase.trim().length >= 3 &&
          phrase.length <= 180
        )
          results.push({
            ...entry,
            text: phrase.normalize("NFC").replace(/\s+/g, " ").trim(),
            partOfSpeech: "locution",
            features: [],
          });
    if (
      row.partOfSpeech === "nom" &&
      typeof details.plural === "string" &&
      /^[\p{L}\p{M} ’'-]{2,80}$/u.test(details.plural) &&
      !/^(?:sans|invariable|aucun|n[’']a)/i.test(details.plural)
    )
      results.push({
        ...entry,
        text: details.plural,
        features: [...features.filter((f) => f !== "singulier"), "pluriel"],
      });
    return results;
  });
}
export function personalLexicalCandidate(
  entry: PersonalWritingVocabulary,
): LexicalSuggestion {
  return {
    form: entry.text,
    analyses:
      entry.partOfSpeech &&
      ["nom", "verbe", "adjectif", "adverbe"].includes(entry.partOfSpeech)
        ? [{ part: entry.partOfSpeech, features: entry.features || [] }]
        : [],
  };
}
