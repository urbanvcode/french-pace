// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export function normalizeLibrarySearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/\b(?:task|tache)\s*(one|1)\b/g, "tache 1")
    .replace(/\b(?:task|tache)\s*(two|2)\b/g, "tache 2")
    .replace(/\b(?:task|tache)\s*(three|3)\b/g, "tache 3")
    .replace(/\bsection\s*([ab])\b/g, "section $1")
    .replace(/\b(?:general french|french general)\b/g, "francais general")
    .replace(/\b(?:niveau|level)\s*([abc][12])\b/g, "$1")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function matchesLibrarySearch(query: string, searchableText: string) {
  const normalizedQuery = normalizeLibrarySearch(query);
  if (!normalizedQuery) return true;

  const normalizedText = normalizeLibrarySearch(searchableText);
  if (normalizedText.includes(normalizedQuery)) return true;

  // Let searches such as "TCF task 3" match even when tags put the exam and
  // task label in a different order, while still requiring every search term.
  const ignoredWords = new Set([
    "a",
    "au",
    "aux",
    "avec",
    "dans",
    "de",
    "des",
    "du",
    "en",
    "et",
    "for",
    "find",
    "la",
    "le",
    "les",
    "me",
    "mon",
    "my",
    "of",
    "please",
    "recherche",
    "rechercher",
    "search",
    "show",
    "the",
    "un",
    "une",
    "what",
    "where",
    "which",
    "things",
    "chose",
    "choses",
    "sujet",
    "sujets",
    "exercice",
    "exercices",
    "exercise",
    "exercises",
    "contenu",
    "content",
    "lesson",
    "lessons",
  ]);
  const terms = normalizedQuery
    .split(" ")
    .filter((term) => !ignoredWords.has(term));
  return (
    terms.length > 0 && terms.every((term) => normalizedText.includes(term))
  );
}

export const examFormatLabels = [
  "TCF Canada",
  "TEF Canada",
  "Français général",
] as const;

export function canonicalExamFormat(value: string) {
  const normalized = normalizeLibrarySearch(value);
  if (normalized.includes("tcf")) return "TCF Canada";
  if (normalized.includes("tef")) return "TEF Canada";
  if (
    normalized === "general" ||
    normalized.includes("francais general") ||
    normalized.includes("general french")
  )
    return "Français général";
  return undefined;
}

export function examFormatFromTags(tagsJson: string) {
  try {
    const tags: unknown = JSON.parse(tagsJson);
    if (!Array.isArray(tags)) return undefined;
    for (const tag of tags) {
      if (typeof tag !== "string") continue;
      const exam = canonicalExamFormat(tag);
      if (exam) return exam;
    }
  } catch {}
  return undefined;
}
