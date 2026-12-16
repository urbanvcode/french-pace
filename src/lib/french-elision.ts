// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type FrenchHoverPart = {
  text: string;
  lookup?: string;
  elided?: boolean;
};
const forms: Record<string, string> = {
  j: "je",
  m: "me",
  t: "te",
  s: "se",
  n: "ne",
  c: "ce",
  l: "l'",
  d: "de",
  qu: "que",
  jusqu: "jusque",
  lorsqu: "lorsque",
  puisqu: "puisque",
  quoiqu: "quoique",
};
const lexicalized = new Set([
  "aujourd'hui",
  "quelqu'un",
  "quelqu'une",
  "presqu'île",
  "prud'homme",
  "d'abord",
  "d'accord",
  "d'ailleurs",
  "d'autant",
  "c'est-à-dire",
]);

/** Split grammatical elision only, preserving exact typography and expressions. */
export function frenchHoverParts(text: string): FrenchHoverPart[] {
  if (
    /\s/u.test(text) ||
    lexicalized.has(text.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'"))
  )
    return [{ text }];
  const match = text.match(/^([\p{L}]+)(['’‘])(?=[\p{L}])(.+)$/u);
  const prefix = match?.[1].toLocaleLowerCase("fr");
  const lookup = match && (prefix === "s" && /^(?:il|ils)$/iu.test(match[3]) ? "si" : forms[prefix!]);
  return match && lookup
    ? [
        { text: match[1] + match[2], lookup, elided: true },
        ...frenchHoverParts(match[3]),
      ]
    : [{ text }];
}

// « s'est passé », « se sont dit »: the auxiliary isn't the pronominal verb, the participle is.
const etreForms = new Set(
  "suis es est sommes êtes sont étais était étions étiez étaient serai seras sera serons serez seront serais serait serions seriez seraient sois soit soyons soyez soient fus fut furent fût été être".split(
    " ",
  ),
);
const objectPronouns = new Set(["en", "y", "le", "la", "les", "l", "lui", "leur"]);

/**
 * The lookup for a verb after the reflexive « se »: « s'agit » is « s'agir », not « agir »,
 * and « se passe » is « se passer ». Only the third person's « se », which is always
 * reflexive; « me », « te », « nous », « vous » are often plain objects. Returns undefined
 * when the part isn't such a verb.
 */
export function reflexiveVerbLookup(parts: FrenchHoverPart[], index: number) {
  const part = parts[index];
  if (!part || part.lookup || !/^[\p{L}]/u.test(part.text)) return undefined;
  const word = part.text.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'");
  if (etreForms.has(word) || objectPronouns.has(word) || /\s|-/u.test(word)) return undefined;
  const previous = parts[index - 1];
  if (previous?.elided && previous.lookup === "se") return `s'${word}`;
  const beforeSpace = previous && /^\s+$/u.test(previous.text) ? parts[index - 2] : undefined;
  if (beforeSpace && /^se$/iu.test(beforeSpace.text)) return `se ${word}`;
  return undefined;
}

/** « aujourd'hui », « d'ailleurs »: an apostrophe inside one word, not an elided article. */
export function isLexicalizedElision(token: string) {
  return lexicalized.has(token.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'"));
}
