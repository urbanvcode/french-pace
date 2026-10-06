import { COMMON_FRENCH_CONNECTORS } from "./connectors";

/** Remove presentation copied from a lesson without removing meaningful accents. */
export function cleanLexicalText(text: string) {
  return text
    .normalize("NFC")
    .replace(/&(?:nbsp|#160|#x0*a0|#32|#x0*20);/gi, " ")
    .replace(/&(?:apos|#39|#x0*27);/gi, "'")
    .replace(/\*\*|__/g, "")
    .replace(/^`+|`+$/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export const commonFrenchExpressions = [
  ...COMMON_FRENCH_CONNECTORS.map((item) => item.connector),
  "tout à fait",
  "avoir besoin de",
  "prendre en compte",
].filter((text) => /\s/.test(text));

export function tokenizeExpressionText(
  text: string,
  expressions: string[] = commonFrenchExpressions,
): string[] {
  return createExpressionTokenizer(expressions)(text);
}

export function isFrenchLookupToken(text: string) {
  return /^[\p{L}\p{M}]+(?:(?:[-'’‘]|\s+)[\p{L}\p{M}]+)*$/u.test(text.trim());
}

export function createExpressionTokenizer(
  expressions: string[] = commonFrenchExpressions,
) {
  const phrases = [
    ...new Set(
      expressions.map(cleanLexicalText).filter((value) => /\s/.test(value)),
    ),
  ].sort((a, b) => b.length - a.length);
  const patterns = phrases.map((phrase) =>
    phrase
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/'/g, "['’‘]")
      .replace(/ /g, "\\s+")
      .replace(/[\u00c0-\u017f]/g, (character) =>
        character.normalize("NFD") === character
          ? character
          : `(?:${character}|${character.normalize("NFD")})`,
      ),
  );
  const expression = patterns.length
    ? `(?<![\\p{L}\\p{M}\\p{N}])(?:${patterns.join("|")})(?![\\p{L}\\p{M}\\p{N}])|`
    : "";
  const pattern = new RegExp(
    `${expression}[\\p{L}\\p{M}\\p{N}]+(?:[-'’][\\p{L}\\p{M}\\p{N}]+)*|[^\\p{L}\\p{M}\\p{N}'’-]+|.`,
    "giu",
  );
  return (text: string): string[] => {
    pattern.lastIndex = 0;
    return text.match(pattern) || [];
  };
}
