// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Character ranges in a text: which part to highlight, and how to cut the text around them. */
export type TextRange = { start: number; end: number };
export type TextPiece = { text: string; marked: boolean };

/** Each term's first place in the text, ignoring capitals. Terms that overlap an earlier one are left out. */
export function findTermRanges(text: string, terms: string[]): TextRange[] {
  const ranges: TextRange[] = [];
  const lower = text.toLocaleLowerCase("fr");
  for (const term of terms) {
    const index = lower.indexOf(term.toLocaleLowerCase("fr"));
    if (index >= 0 && !ranges.some((range) => index < range.end && index + term.length > range.start))
      ranges.push({ start: index, end: index + term.length });
  }
  return ranges.sort((a, b) => a.start - b.start);
}

/** The text in order, cut at the ranges. Ranges must be sorted and must not overlap. */
export function splitAtRanges(text: string, ranges: TextRange[]): TextPiece[] {
  const pieces: TextPiece[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) pieces.push({ text: text.slice(cursor, range.start), marked: false });
    pieces.push({ text: text.slice(range.start, range.end), marked: true });
    cursor = range.end;
  }
  if (cursor < text.length) pieces.push({ text: text.slice(cursor), marked: false });
  return pieces;
}

/** A highlighted range, with the numbers of the quotes that fall on it. */
export type NumberedRange = TextRange & { numbers: number[] };

/** Sorted, with overlapping or touching-inside ranges joined, so two quotes on the same words share one mark. */
export function mergeRanges(ranges: (TextRange & { numbers?: number[] })[]): NumberedRange[] {
  const merged: NumberedRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const last = merged.at(-1);
    if (last && range.start < last.end) {
      last.end = Math.max(last.end, range.end);
      last.numbers = [...new Set([...last.numbers, ...(range.numbers ?? [])])];
    } else merged.push({ start: range.start, end: range.end, numbers: [...(range.numbers ?? [])] });
  }
  return merged;
}

const isWordCharacter = (character: string | undefined) => !!character && /[\p{L}\p{M}\p{N}]/u.test(character);

/** Lower case, one apostrophe, single spaces, with each folded character's place in the original. */
function fold(source: string) {
  let folded = "";
  const origin: number[] = [];
  let index = 0;
  for (const character of source) {
    if (/\s/u.test(character)) {
      if (folded && !folded.endsWith(" ")) {
        folded += " ";
        origin.push(index);
      }
    } else {
      const lower = character.toLocaleLowerCase("fr").replace(/[’‘]/g, "'");
      for (let i = 0; i < lower.length; i++) origin.push(index);
      folded += lower;
    }
    index += character.length;
  }
  return { folded, origin };
}

/**
 * Where a quote sits in a text, as the original text's offsets. Capitals, apostrophe style, spacing
 * and the quote's closing punctuation don't count; the words and their order do, and it must start
 * and stop on whole words. Null when the quote isn't there: the caller must not highlight anything else.
 */
export function findQuote(text: string, quote: string): TextRange | null {
  const needle = fold(quote).folded.replace(/[\s.,;:!?…"»)]+$/u, "");
  if (!needle) return null;
  const { folded, origin } = fold(text);
  let from = 0;
  while (from <= folded.length) {
    const at = folded.indexOf(needle, from);
    if (at < 0) return null;
    const stop = at + needle.length;
    const startsClean = !isWordCharacter(needle[0]) || !isWordCharacter(folded[at - 1]);
    const endsClean = !isWordCharacter(needle.at(-1)) || !isWordCharacter(folded[stop]);
    if (startsClean && endsClean) {
      const last = origin[stop - 1];
      const width = text.codePointAt(last)! > 0xffff ? 2 : 1;
      return { start: origin[at], end: last + width };
    }
    from = at + 1;
  }
  return null;
}
