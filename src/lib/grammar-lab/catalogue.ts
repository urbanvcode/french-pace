// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  GRAMMAR_TOPICS,
  GRAMMAR_CATEGORIES,
  normalizeTopicText,
  type GrammarCategory,
  type GrammarTopic,
} from "../grammar-topics";
export { GRAMMAR_CATEGORIES };
export const LAB_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const LAB_CATEGORY_FAMILIES: Record<GrammarCategory, string[]> = {
  temps: ["tense"],
  modes: ["mood", "condition"],
  verbes: ["verb", "voice", "nonfinite"],
  pronoms: ["pronoun"],
  accords: ["agreement", "determiner"],
  phrases: [
    "structure",
    "preposition",
    "connector",
    "comparison",
    "reported",
    "register",
    "other",
  ],
};
export const LAB_TYPE_LABELS: Record<string, string> = {
  tense: "Conjugaison",
  mood: "Mode",
  verb: "Construction verbale",
  pronoun: "Pronoms",
  structure: "Syntaxe",
  determiner: "Déterminants",
  agreement: "Accord",
  preposition: "Prépositions",
  other: "Usage",
};
export function categoryForFamilies(families: string[]): GrammarCategory {
  return (
    GRAMMAR_CATEGORIES.find((c) =>
      LAB_CATEGORY_FAMILIES[c.id].includes(families[0]),
    )?.id || "phrases"
  );
}
const tagTerms = [
  "passé composé",
  "imparfait",
  "plus-que-parfait",
  "futur",
  "subjonctif",
  "conditionnel",
  "impératif",
  "infinitif",
  "participe passé",
  "COD",
  "COI",
  "Y",
  "EN",
  "négation",
  "interrogation",
  "relatifs",
  "genre",
  "pluriel",
  "cause",
  "conséquence",
  "concession",
  "registre",
];
export function topicTags(topic: GrammarTopic) {
  const source = normalizeTopicText(`${topic.title} ${topic.concept}`);
  const tags = tagTerms.filter((tag) => {
    const pattern = new RegExp(
      `(?<![\\p{L}])${normalizeTopicText(tag)}(?![\\p{L}])`,
      "u",
    );
    if (tag === "Y" || tag === "EN")
      return (
        topic.type === "pronoun" &&
        pattern.test(normalizeTopicText(topic.title))
      );
    return pattern.test(source);
  });
  return [...new Set([LAB_TYPE_LABELS[topic.type], ...tags])].slice(0, 4);
}
export function filterLabTopics(
  query: string,
  category: string,
  level: string,
  sort: "level" | "az",
) {
  const key = normalizeTopicText(query.trim());
  return GRAMMAR_TOPICS.filter(
    (t) =>
      (category === "all" || t.category === category) &&
      (level === "all" || t.level === level) &&
      normalizeTopicText(
        `${t.title} ${t.description} ${t.concept} ${topicTags(t).join(" ")}`,
      ).includes(key),
  ).sort((a, b) =>
    sort === "az"
      ? a.title.localeCompare(b.title, "fr")
      : LAB_LEVELS.indexOf(a.level) - LAB_LEVELS.indexOf(b.level) ||
        a.title.localeCompare(b.title, "fr"),
  );
}
