// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const VOCABULARY_SORT_COLUMNS = ["french", "english", "partOfSpeech", "cefrLevel", "status", "favorite", "createdAt"] as const;
export type VocabularySortColumn = typeof VOCABULARY_SORT_COLUMNS[number];
type SortableWord = {
  id: string; french: string; english: string; partOfSpeech: string | null;
  cefrLevel: string; status: string | null; favorite: boolean; createdAt: Date | string;
};
const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
const progression: Record<string, number> = { new: 0, to_learn: 0, learning: 1, review: 2, mastered: 3 };
export function sortVocabularyRows<T extends SortableWord>(rows: T[], column: VocabularySortColumn, direction: "asc" | "desc") {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const compare = column === "createdAt" ? +new Date(a.createdAt) - +new Date(b.createdAt)
      : column === "favorite" ? Number(a.favorite) - Number(b.favorite)
      : column === "status" ? (progression[a.status || "to_learn"] ?? 0) - (progression[b.status || "to_learn"] ?? 0)
      : collator.compare(String(a[column] || ""), String(b[column] || ""));
    return sign * compare || a.id.localeCompare(b.id);
  });
}
