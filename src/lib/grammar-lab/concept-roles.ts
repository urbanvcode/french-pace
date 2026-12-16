// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { type LabPlan, type LabSentence } from "./schema";
import { studioSentenceRanges } from "./studio-annotations";

/**
 * Three kinds of annotation share a sentence: a clause (« si » clause, result
 * clause), the meaning of a whole clause (hypothèse) and the form inside it
 * (imparfait). Colouring all three stacks into an unreadable rainbow, so only
 * forms are coloured; clauses are underlined and meanings become tags.
 */
export type ConceptRole = "form" | "clause" | "meaning";
export function sentenceRanges(sentence: LabSentence) {
  return studioSentenceRanges(sentence);
}
/** Decided over the whole lesson, so a notion keeps one look on every screen. */
export function conceptRoles(
  sentences: LabSentence[],
  concepts: LabPlan["concepts"],
) {
  const containers = new Map<string, number>();
  const shared = new Set<string>();
  const covering = new Set<string>();
  for (const sentence of sentences) {
    const ranges = sentenceRanges(sentence);
    const letters = sentence.text.replace(/[^\p{L}]/gu, "").length || 1;
    for (const range of ranges) {
      const contains = ranges.some(
        (other) =>
          other !== range &&
          other.start >= range.start &&
          other.end <= range.end &&
          other.end - other.start < range.end - range.start,
      );
      if (!contains) continue;
      containers.set(range.conceptId, (containers.get(range.conceptId) || 0) + 1);
      const words = sentence.text.slice(range.start, range.end).replace(/[^\p{L}]/gu, "").length;
      if (words / letters >= 0.85) covering.add(range.conceptId);
      for (const other of ranges)
        if (
          other.conceptId !== range.conceptId &&
          other.start === range.start &&
          other.end === range.end
        )
          shared.add([range.conceptId, other.conceptId].sort().join(" "));
    }
  }
  const order = (id: string) => concepts.findIndex((c) => c.id === id);
  const roles = new Map<string, ConceptRole>();
  for (const concept of concepts)
    roles.set(concept.id, containers.has(concept.id) ? "clause" : "form");
  // Two notions marking the same words: the one present everywhere is the
  // clause (« proposition en si »), the one that changes is its meaning.
  for (const pair of shared) {
    const [a, b] = pair.split(" ");
    const meaning =
      (containers.get(a) || 0) === (containers.get(b) || 0)
        ? order(a) > order(b) ? a : b
        : (containers.get(a) || 0) < (containers.get(b) || 0) ? a : b;
    roles.set(meaning, "meaning");
  }
  for (const id of covering) roles.set(id, "meaning");
  return roles;
}
/** Underline style per clause notion: solid, dashed, dotted. */
export function clauseStyle(
  roles: Map<string, ConceptRole>,
  concepts: LabPlan["concepts"],
  id: string,
) {
  const clauses = concepts.filter((c) => roles.get(c.id) === "clause");
  return (["solid", "dashed", "dotted"] as const)[
    Math.max(0, clauses.findIndex((c) => c.id === id)) % 3
  ];
}
