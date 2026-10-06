import type { GeneratedGrammar } from "./generated-content";

export function subjunctiveVerbHighlights(
  lessonTitle: string,
  text: string,
): { text: string; tone: "neutral" }[] {
  if (!/subjonctif|subjunctive/iu.test(lessonTitle)) return [];
  const triggers =
    /(?:il faut|il est (?:important|essentiel|nécessaire|indispensable|urgent)|il importe|je veux|je souhaite|je préfère|j'aimerais|je crains|je doute|bien|pour|afin|avant|sans|à condition|jusqu'à|quoique|pourvu|je suis (?:content|heureux|triste|surpris))\s+qu(?:e|['’])?\s*/giu;
  const found = new Set<string>();
  for (const trigger of text.matchAll(triggers)) {
    const following = text.slice((trigger.index ?? 0) + trigger[0].length);
    const verb = following.match(
      /^[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)?\s+([\p{L}\p{M}-]+)/u,
    )?.[1];
    if (verb) found.add(verb);
  }
  return [...found].map((verb) => ({ text: verb, tone: "neutral" as const }));
}

// Older lessons do not store per-example targets. Only infer forms explicitly
// named by the lesson, rather than highlighting arbitrary words in its rule.
export function grammarHighlightFallback(
  lesson: Pick<
    GeneratedGrammar,
    "titleFrench" | "lessonType" | "conjugation" | "conjugationTables"
  >,
): string[] {
  const title = lesson.titleFrench.toLocaleLowerCase("fr");
  const namedForms = [
    "ce qui",
    "ce que",
    "ce dont",
    "celui qui",
    "celui que",
    "celui dont",
    "dont",
    "qui",
    "que",
    "quoi",
    "où",
    "lequel",
    "laquelle",
    "lesquels",
    "lesquelles",
    "auquel",
    "auxquels",
    "auxquelles",
    "duquel",
    "de laquelle",
    "desquels",
    "desquelles",
    "en",
    "y",
    "ne…pas",
    "ne ... pas",
  ];
  const targets = namedForms.filter((form) => {
    const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, "u").test(title);
  });
  for (const match of lesson.titleFrench.matchAll(/[«“"]([^»”"]{1,80})[»”"]/g))
    targets.push(match[1]);
  if (["tense", "mood", "verb"].includes(lesson.lessonType)) {
    for (const row of [
      ...lesson.conjugation,
      ...lesson.conjugationTables.flatMap((table) => table.rows),
    ]) {
      const form = row.form
        .replace(/^(?:je|tu|il|elle|on|nous|vous|ils|elles)\s+|^j['’]/i, "")
        .trim();
      if (form && !/[+\/…]/.test(form)) targets.push(form);
    }
  }
  return [...new Set(targets)];
}
