// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * « Recopier »: a model text typed again, over its faded self, with some words hidden, or from
 * memory. What is typed is read against the model as it is written, with no AI: a missing or an
 * added word never throws off the rest.
 */
export const COPY_MODES = ["full", "gaps", "memory"] as const;
export type CopyMode = (typeof COPY_MODES)[number];
type Token = { text: string; start: number; end: number; word: boolean };

const LETTER = /[\p{L}\p{M}\p{N}]/u;
/** Words (« j’ » and « ai » apart) and punctuation marks. Spaces never count: « niveau? » is fine. */
export const tokensOf = (text: string): Token[] =>
  [...text.matchAll(/[\p{L}\p{M}\p{N}]+['’]?|[^\s\p{L}\p{M}\p{N}]/gu)].map((found) => ({ text: found[0], start: found.index, end: found.index + found[0].length, word: LETTER.test(found[0]) }));
const exact = (text: string) => text.normalize("NFC").replace(/[’‘]/gu, "'").replace(/[–—]/gu, "-").replace(/[“”«»]/gu, '"');
const loose = (text: string) => exact(text).toLocaleLowerCase("fr").replace(/œ/gu, "oe").normalize("NFD").replace(/\p{M}/gu, "");

/** The words the learner has to find by themselves. Names and numbers stay: nobody can guess them. */
export function hiddenWords(source: string, mode: CopyMode): Set<number> {
  const hidden = new Set<number>();
  if (mode === "full") return hidden;
  let opens = true, turn = 0, before = false;
  tokensOf(source).forEach((token, index, all) => {
    const broken = index > 0 && source.slice(all[index - 1].end, token.start).includes("\n");
    // « week-end », « pourriez-vous »: one word to the eye, so it hides or stays as one.
    if (token.word && index > 1 && all[index - 1].text === "-" && source[token.start - 1] === "-" && source[all[index - 1].start - 1] !== " ") {
      if (before) hidden.add(index);
      return;
    }
    if (!token.word) {
      if (/[.!?…]/u.test(token.text)) opens = true;
      return;
    }
    const first = opens || broken;
    opens = before = false;
    if (first || /^[\p{Lu}\p{N}]/u.test(token.text)) return;
    before = mode === "memory" || (token.text.length >= 4 && turn++ % 2 === 0);
    if (before) hidden.add(index);
  });
  return hidden;
}

export type CopyMistake = { typed: string; wanted: string };
export type CopyReading = {
  /** What is typed, in pieces: the wrong ones are underlined where they stand. */
  pieces: { text: string; wrong: boolean }[];
  /** Where the model goes on from, and the word to write now. */
  from: number;
  next: number;
  done: boolean;
  /** Wrong, forgotten (`typed` empty) and added (`wanted` empty) words. */
  mistakes: CopyMistake[];
};

/** `live`: a word is marked from its first wrong letter; otherwise only once it is finished. */
export function readCopy(source: string, typed: string, live: boolean): CopyReading {
  const wanted = tokensOf(source), wrote = tokensOf(typed);
  // The cheapest way to pair what is typed with the start of the model.
  const cost = [wanted.map((_, index) => index).concat(wanted.length)];
  const pair = (a: Token, b: Token) => (exact(a.text) === exact(b.text) ? 0 : a.word !== b.word ? 3 : loose(a.text) === loose(b.text) ? 0.5 : 1);
  wrote.forEach((token, i) => {
    const row = [i + 1];
    wanted.forEach((want, j) => row.push(Math.min(cost[i][j] + pair(token, want), cost[i][j + 1] + 1, row[j] + 1)));
    cost.push(row);
  });
  const reach = (row: number[]) => row.reduce((best, value, index) => (value <= row[best] ? index : best), 0);

  const last = wrote.at(-1);
  const writing = !!last?.word && last.end === typed.length && !/['’]$/u.test(last.text);
  let count = wrote.length, at = reach(cost[count]), partial = "", unfinished = false;
  if (writing) {
    const before = reach(cost[count - 1]);
    const want = wanted[before];
    const complete = at > 0 && exact(wanted[at - 1].text) === exact(last!.text) && cost[count][at] === cost[count - 1][at - 1];
    if (!complete) {
      if (want?.word && exact(want.text).startsWith(exact(last!.text))) [count, at, partial] = [count - 1, before, last!.text];
      else if (!live) [count, at, unfinished] = [count - 1, before, true];
    }
  }

  const wrong = new Set<number>(), mistakes: CopyMistake[] = [];
  for (let i = count, j = at; i || j; ) {
    const here = cost[i][j];
    if (i && j && here === cost[i - 1][j - 1] + pair(wrote[i - 1], wanted[j - 1])) {
      i--; j--;
      if (exact(wrote[i].text) === exact(wanted[j].text)) continue;
      wrong.add(i);
      mistakes.unshift({ typed: wrote[i].text, wanted: wanted[j].text });
    } else if (i && here === cost[i - 1][j] + 1) {
      i--;
      wrong.add(i);
      mistakes.unshift({ typed: wrote[i].text, wanted: "" });
    } else {
      j--;
      mistakes.unshift({ typed: "", wanted: wanted[j].text });
    }
  }

  const pieces: CopyReading["pieces"] = [];
  let from = 0;
  wrote.forEach((token, index) => {
    if (!wrong.has(index)) return;
    if (token.start > from) pieces.push({ text: typed.slice(from, token.start), wrong: false });
    pieces.push({ text: token.text, wrong: true });
    from = token.end;
  });
  if (from < typed.length) pieces.push({ text: typed.slice(from), wrong: false });
  const goesOn = partial ? wanted[at].start + partial.length : unfinished ? (wanted[at]?.end ?? source.length) : at ? wanted[at - 1].end : 0;
  // A last full stop left out doesn't keep the text open.
  const done = !partial && !unfinished && wrote.length > 0 && wanted.slice(at).every((token) => !token.word);
  return { pieces, from: goesOn, next: at, done, mistakes };
}

/** What is left of the model after what is typed, its hidden words apart. */
export function restOfCopy(source: string, reading: Pick<CopyReading, "from">, typed: string, hidden: Set<number>) {
  const parts: { text: string; hidden: boolean }[] = [];
  let at = reading.from;
  // The space already typed is not shown twice.
  if (!typed || /\s$/u.test(typed)) while (at < source.length && /\s/u.test(source[at])) at++;
  tokensOf(source).forEach((token, index) => {
    if (!hidden.has(index) || token.end <= at) return;
    if (token.start > at) parts.push({ text: source.slice(at, token.start), hidden: false });
    parts.push({ text: source.slice(Math.max(at, token.start), token.end), hidden: true });
    at = token.end;
  });
  if (at < source.length) parts.push({ text: source.slice(at), hidden: false });
  return parts;
}
