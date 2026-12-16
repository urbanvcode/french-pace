// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Match complete French words/expressions, preserving case and visible wording. */
export function exampleTargetParts(
  text: string,
  target: string,
  focus?: string,
) {
  const source = text.normalize("NFC");
  const terms = [
    ...new Set(
      [focus, target]
        .filter((value): value is string => !!value?.trim())
        .map((value) => value.normalize("NFC").trim()),
    ),
  ].sort((a, b) => b.length - a.length);
  if (!terms.length) return [{ text: source, highlighted: false }];
  const pattern = terms
    .map((term) =>
      term
        .split(/(['’]|\s+)/u)
        .map((part) =>
          /^['’]$/u.test(part)
            ? "['’]"
            : /^\s+$/u.test(part)
              ? "\\s+"
              : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        )
        .join(""),
    )
    .join("|");
  const matches = source.matchAll(
    new RegExp(
      `(?<![\\p{L}\\p{M}\\p{N}_])(?:${pattern})(?![\\p{L}\\p{M}\\p{N}_])`,
      "giu",
    ),
  );
  const parts: { text: string; highlighted: boolean }[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.index! > cursor)
      parts.push({
        text: source.slice(cursor, match.index),
        highlighted: false,
      });
    parts.push({ text: match[0], highlighted: true });
    cursor = match.index! + match[0].length;
  }
  if (cursor < source.length)
    parts.push({ text: source.slice(cursor), highlighted: false });
  return parts;
}
