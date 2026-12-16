// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Add reading breaks only after complete sentences outside quoted speech. */
export function readingParagraphs(raw: string): string[] {
  const text = raw.replace(/(\d)\s+(h|min|euros?|€|mètres?|m|km|ans?)(?=[\s.,;:!?)]|$)/gu, "$1 $2");
  const authored = text.split(/\n+/u).map((part) => part.trim()).filter(Boolean);
  if (authored.length > 1) return authored;

  const paragraphs: string[] = [];
  const tokens = /<<|>>|«|»|[.!?…]+[”"’')\]]*/gu;
  let depth = 0;
  let count = 0;
  let start = 0;
  for (const match of text.matchAll(tokens)) {
    const token = match[0];
    if (token === "«" || token === "<<") depth++;
    else if (token === "»" || token === ">>") depth = Math.max(0, depth - 1);
    else {
      const end = match.index + token.length;
      // Sentence punctuation can be followed by a closing quote before whitespace.
      if (!/^(?:\s*(?:»|>>))*(?:\s|$)/u.test(text.slice(end))) continue;
      count++;
    }
    const end = match.index + token.length;
    if (depth === 0 && count >= 2 && /^(?:\s|$)/u.test(text.slice(end))) {
      paragraphs.push(text.slice(start, end).trim());
      start = end;
      count = 0;
    }
  }
  const rest = text.slice(start).trim();
  if (rest) paragraphs.push(rest);
  return paragraphs;
}
