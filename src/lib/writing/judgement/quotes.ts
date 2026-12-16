// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Where a quoted passage sits in the text, read the way a learner would: apostrophes, case and spacing don't matter. */
export type Span = { start: number; end: number };

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’‘][\p{L}\p{M}\p{N}]+)*/gu;

function tokenize(value: string) {
  const tokens: { value: string; start: number; end: number }[] = [];
  for (const match of value.matchAll(WORD))
    tokens.push({
      value: match[0]
        .normalize("NFC")
        .replace(/[’‘]/g, "'")
        .toLocaleLowerCase("fr"),
      start: match.index!,
      end: match.index! + match[0].length,
    });
  return tokens;
}

/**
 * The span of `quote` in `source`, word for word, or null. A quote of punctuation only has no words, so it
 * is found only if it is in the text exactly. The first occurrence wins, as a learner reads.
 */
export function findSpan(source: string, quote: string): Span | null {
  const exact = quote ? source.indexOf(quote) : -1;
  if (exact >= 0) return { start: exact, end: exact + quote.length };
  const sourceTokens = tokenize(source);
  const quoteTokens = tokenize(quote);
  if (!quoteTokens.length) return null;
  for (
    let start = 0;
    start <= sourceTokens.length - quoteTokens.length;
    start++
  )
    if (
      quoteTokens.every(
        (token, offset) => token.value === sourceTokens[start + offset].value,
      )
    )
      return {
        start: sourceTokens[start].start,
        end: sourceTokens[start + quoteTokens.length - 1].end,
      };
  return null;
}

/** How many places the quote matches, word for word: 2 means "more than once", which is all a caller needs. */
export function spanCount(source: string, quote: string) {
  const first = findSpan(source, quote);
  if (!first) return 0;
  return findSpan(source.slice(first.end), quote) ? 2 : 1;
}

/** The passage itself as the learner wrote it, or null when it isn't in the text. */
export function sourceExcerpt(source: string, quote: string) {
  const span = findSpan(source, quote);
  return span ? source.slice(span.start, span.end) : null;
}
