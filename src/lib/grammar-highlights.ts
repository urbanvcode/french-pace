// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { GeneratedGrammar } from "./generated-content";

type Lesson = Pick<
  GeneratedGrammar,
  "titleFrench" | "lessonType" | "conjugation" | "conjugationTables"
>;

/** Use the lesson's actual forms and tense construction when older data lacks targets. */
export function lessonExampleHighlights(
  lesson: Lesson,
  text: string,
  explicit: string[] = [],
) {
  const targets = new Set([...explicit, ...grammarHighlightFallback(lesson)]);
  if (/passé|parfait|antérieur|composé|compound/iu.test(lesson.titleFrench)) {
    // Auxiliary + participle, including intervening negation/adverbs and agreement.
    const compound =
      /(?<![\p{L}])(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient|suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|aurai|auras|aura|aurons|aurez|auront|serai|seras|sera|serons|serez|seront|aurais|aurait|aurions|auriez|auraient|serais|serait|serions|seriez|seraient)\s+(?:(?:pas|plus|jamais|déjà|bien|encore|toujours)\s+)*(?:[\p{L}]+(?:é|i|u)(?:e?s?)?|fait(?:e?s?)?|dit(?:e?s?)?|pris(?:e?s?)?|mis(?:e?s?)?|écrit(?:e?s?)?|ouvert(?:e?s?)?|mort(?:e?s?)?)(?![\p{L}])/giu;
    for (const match of text.matchAll(compound)) targets.add(match[0]);
  }
  return [
    ...[...targets].map((text) => ({ text, tone: "neutral" as const })),
    ...subjunctiveVerbHighlights(lesson.titleFrench, text),
  ];
}

export function conjugationSegments(
  rows: { form: string; stem?: string; ending?: string }[],
) {
  const forms = rows.map((row) => row.form.trim());
  let prefix = forms[0] || "";
  for (const form of forms)
    while (prefix && !form.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return rows.map((row) => {
    const compound = row.form.match(
      /^(avais|avait|avions|aviez|avaient|étais|était|étions|étiez|étaient|avons|avez|ont|ai|as|a|suis|es|est|sommes|êtes|sont|aurai|auras|aura|aurons|aurez|auront|serai|seras|sera|serons|serez|seront|aurais|aurait|aurions|auriez|auraient|serais|serait|serions|seriez|seraient)\s+(.+)$/iu,
    );
    if (compound)
      return [
        { text: compound[1], role: "auxiliary" },
        { text: " ", role: "space" },
        { text: compound[2], role: "participle" },
      ];
    if (
      row.stem !== undefined &&
      row.ending !== undefined &&
      row.stem + row.ending === row.form
    )
      return [
        { text: row.stem, role: "stem" },
        { text: row.ending, role: "ending" },
      ];
    // A common stem is safe only when every row leaves a standard written ending.
    if (
      prefix.length >= 2 &&
      forms.every((form) =>
        /^(?:e|es|ent|ons|ez|s|t|is|it|issons|issez|issent|ais|ait|ions|iez|aient|ai|as|a|ont)$/.test(
          form.slice(prefix.length),
        ),
      )
    )
      return [
        { text: row.form.slice(0, prefix.length), role: "stem" },
        { text: row.form.slice(prefix.length), role: "ending" },
      ];
    return [];
  });
}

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
