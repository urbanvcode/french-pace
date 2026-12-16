// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Which sentence a hovered word belongs to. The popup, the menu and « Vérifier le sens » all
// send it, and saved checks are keyed by it, so it has to be the word's own sentence: the
// one at the position the learner pointed at, not the first place the same letters occur.

const MARKS = [".", "!", "?", "\n"];
const letter = /[\p{L}\p{M}\p{N}]/u;

/**
 * The sentence around source[start, end). Cut as the popup always has: from after the
 * previous mark to before the next one, the closing mark left out, so checks saved before
 * this change are still found.
 */
export function sentenceAt(source: string, start: number, end = start) {
  const text = source.replace(/\r/g, " ");
  const before = text.slice(0, start);
  const from = Math.max(...MARKS.map((mark) => before.lastIndexOf(mark))) + 1;
  const ends = MARKS.map((mark) => text.indexOf(mark, end)).filter((at) => at >= 0);
  const to = ends.length ? Math.min(...ends) : text.length;
  return text.slice(from, to).trim();
}

/** The first whole-word occurrence: « fin » is not found inside « enfin », nor « a » inside « la ». */
export function findWord(source: string, word: string, from = 0) {
  const lower = source.toLocaleLowerCase("fr");
  const needle = word.toLocaleLowerCase("fr").trim();
  if (!needle) return -1;
  for (let at = lower.indexOf(needle, from); at >= 0; at = lower.indexOf(needle, at + 1)) {
    const previous = lower[at - 1];
    const next = lower[at + needle.length];
    const startsWord = !letter.test(needle[0]) || !previous || !letter.test(previous) || previous === "'" || previous === "’";
    const endsWord = !letter.test(needle.at(-1)!) || !next || !letter.test(next);
    if (startsWord && endsWord) return at;
  }
  return -1;
}

/** The sentence of a word whose position isn't known: its first whole-word occurrence. */
export function sentenceContext(context: string, word: string) {
  const at = findWord(context, word);
  return at < 0 ? context.replace(/\r/g, "").trim() : sentenceAt(context, at, at + word.length) || context.trim();
}

/**
 * The hovered word's own sentence. `rendered` is the text as shown and `offset` where the
 * hovered token starts in it. When the shown text is a piece of a wider `context` (a turn of
 * a dialogue, a line of a correction), the sentence is completed from that context.
 */
export function hoveredSentence({
  rendered,
  offset,
  token,
  context,
}: {
  rendered: string;
  offset: number;
  token: string;
  context?: string;
}) {
  if (offset < 0 || offset > rendered.length) return sentenceContext(context || rendered, token);
  const end = offset + token.length;
  const local = sentenceAt(rendered, offset, end);
  const wider = context?.replace(/\r/g, " ");
  if (!wider || wider === rendered || !local) return local || sentenceContext(wider || rendered, token);
  // Where the shown text sits in the context: the whole text, else the local sentence.
  const whole = wider.indexOf(rendered);
  if (whole >= 0) return sentenceAt(wider, whole + offset, whole + end);
  const localStart = rendered.replace(/\r/g, " ").indexOf(local);
  const found = wider.indexOf(local);
  if (found >= 0 && localStart >= 0) {
    const at = found + (offset - localStart);
    return sentenceAt(wider, at, at + token.length);
  }
  return local;
}

/** Where `element` starts in the text of `container`, as the learner sees it. */
export function textOffsetWithin(container: Node, element: Node) {
  const doc = container.ownerDocument;
  if (!doc || !container.contains(element)) return -1;
  const range = doc.createRange();
  range.setStart(container, 0);
  range.setEnd(element, 0);
  return range.toString().length;
}
