// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** A quote counts when its words appear in the document in the same order, whole
 * words only. Capitalisation and punctuation or spaces at its end are ignored,
 * because models add a capital or a final full stop to an exact quote. */
export function quoteInDocument(quote: string, document: string) {
  const fold = (value: string) => value.toLocaleLowerCase("fr");
  const wanted = fold(quote.trim().replace(/[\s.,;:!?…»"'’)\]]+$/u, ""));
  if (!wanted) return false;
  const text = fold(document);
  for (let at = text.indexOf(wanted); at >= 0; at = text.indexOf(wanted, at + 1)) {
    const before = text.slice(0, at).match(/[\p{L}\p{N}]$/u);
    const after = text.slice(at + wanted.length).match(/^[\p{L}\p{N}]/u);
    if (!before && !after) return true;
  }
  return false;
}

const QUOTE_MIN_WORDS = 5;
const QUOTE_MIN_SHARE = 0.75;

/**
 * Models tidy a quote while copying it: « Nadia choisit… » for a text that says « Elle
 * choisit… ». Told only to cite exactly, a repair repeats it. So a quote that is mostly a run
 * of the document's own words becomes that run, and the check then judges the document's
 * words. A quote that isn't mostly the document's words stays as written, and the check rejects it.
 */
export function snapQuote(quote: string, document: string) {
  if (quoteInDocument(quote, document)) return quote;
  const words = (text: string) => [...text.matchAll(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)];
  const wanted = words(quote).map((match) => match[0].toLocaleLowerCase("fr"));
  const found = words(document);
  const text = found.map((match) => match[0].toLocaleLowerCase("fr"));
  let best = { length: 0, at: 0 };
  for (let start = 0; start < text.length; start += 1)
    for (let from = 0; from < wanted.length; from += 1) {
      let length = 0;
      while (start + length < text.length && from + length < wanted.length && text[start + length] === wanted[from + length]) length += 1;
      if (length > best.length) best = { length, at: start };
    }
  if (best.length < QUOTE_MIN_WORDS || best.length < wanted.length * QUOTE_MIN_SHARE) return quote;
  const last = found[best.at + best.length - 1];
  return document.slice(found[best.at].index, last.index + last[0].length);
}
