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
