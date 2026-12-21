// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * A dictation marked against the sentence that was read, with no AI. It separates two different
 * difficulties: a word that was heard but misspelt, and a word that was not heard. Capitals and
 * punctuation can't be heard, so they never count.
 */
export type DictationMark =
  | { kind: "same"; text: string }
  /** The word was heard, and written another way. */
  | { kind: "spelling"; text: string; typed: string }
  /** Another word was written there, or none. */
  | { kind: "missed"; text: string; typed: string }
  /** Something was written that nobody said. */
  | { kind: "extra"; text: ""; typed: string };

/** How a French word sounds, roughly: enough to tell « a » and « à », « ses » and « ces » as one sound. */
export function soundKey(word: string) {
  return word
    .toLocaleLowerCase("fr")
    .normalize("NFC")
    .replace(/œ/gu, "e")
    // « jusque en » is said « jusqu’en ».
    .replace(/e\s+(?=[aeiouyhàâéèêëîïôû])/gu, "")
    .replace(/['’\s-]/gu, "")
    // One s between vowels is said z: « poison », not « poisson ».
    .replace(/(?<=[aeiouyàâéèêëîïôû])s(?=[aeiouyàâéèêëîïôû])/gu, "Z")
    .replace(/^([cdlmst])(?:es|est)$/u, "$1E")
    .replace(/^(?:et|es|est|ai|ait|aient|hé|eh)$/u, "E")
    .replace(/(?:ées|ée|és|é|er|ez|ais|ait|aient|ai|è|ê|et)$/u, "E")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/(\p{L})ent$/u, (whole, before: string) => (word.length > 5 ? before : whole))
    .replace(/eau|au/gu, "o")
    .replace(/ph/gu, "f")
    .replace(/qu|q|c(?![eiyEh])/gu, "k")
    .replace(/c(?=[eiyE])/gu, "s")
    .replace(/[ae][mn](?![aeiouyE])/gu, "A")
    .replace(/(?:ai|ei|i|y)[mn](?![aeiouyE])/gu, "I")
    .replace(/ai|ei/gu, "e")
    .replace(/h/gu, "")
    .replace(/y/gu, "i")
    .replace(/(?<!^)[estdxpz]+$/u, "")
    .replace(/(\p{L})\1+/gu, "$1");
}

/** One letter away: a slip of the hand on a word that was heard. */
function oneSlip(a: string, b: string) {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return Math.max(a.length, b.length) - start - end <= 1;
}
const heardAs = (typed: string, said: string) => soundKey(typed) === soundKey(said) || oneSlip(typed.toLocaleLowerCase("fr"), said.toLocaleLowerCase("fr"));

type Word = { text: string; start: number; end: number };
const wordsOf = (text: string): Word[] =>
  [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu)].map((found) => ({ text: found[0], start: found.index, end: found.index + found[0].length }));
const plain = (word: string) => word.normalize("NFC").toLocaleLowerCase("fr").replace(/’/gu, "'").replace(/œ/gu, "oe");

/** The cheapest way to pair what was written with what was said: `said` and `typed` words used, by step. */
function align(said: Word[], typed: Word[]) {
  type Step = { said: number; typed: number; cost: number; kind: DictationMark["kind"] };
  const best: { cost: number; step?: Step }[][] = Array.from({ length: said.length + 1 }, () => Array.from({ length: typed.length + 1 }, () => ({ cost: Infinity })));
  best[0][0] = { cost: 0 };
  const text = (list: Word[], from: number, count: number) => list.slice(from, from + count).map((word) => word.text).join(" ");
  for (let i = 0; i <= said.length; i++)
    for (let j = 0; j <= typed.length; j++) {
      const here = best[i][j].cost;
      const to = (step: Step) => {
        if (i + step.said > said.length || j + step.typed > typed.length) return;
        const next = best[i + step.said][j + step.typed];
        if (here + step.cost < next.cost) best[i + step.said][j + step.typed] = { cost: here + step.cost, step };
      };
      if (i < said.length && j < typed.length) {
        const [heard, wrote] = [said[i].text, typed[j].text];
        if (plain(heard) === plain(wrote)) to({ said: 1, typed: 1, cost: 0, kind: "same" });
        else if (heardAs(wrote, heard)) to({ said: 1, typed: 1, cost: 1, kind: "spelling" });
        else to({ said: 1, typed: 1, cost: 1.9, kind: "missed" });
        // « jusque en » for « jusqu’en », « daccord » for « d’accord »: the same sounds, cut elsewhere.
        for (const [a, b] of [[1, 2], [2, 1]])
          if (i + a <= said.length && j + b <= typed.length && soundKey(text(said, i, a)) === soundKey(text(typed, j, b))) to({ said: a, typed: b, cost: 1.1, kind: "spelling" });
      }
      to({ said: 1, typed: 0, cost: 1, kind: "missed" });
      to({ said: 0, typed: 1, cost: 1, kind: "extra" });
    }
  const steps: Step[] = [];
  for (let i = said.length, j = typed.length; i || j; ) {
    const step = best[i][j].step!;
    steps.unshift(step);
    i -= step.said;
    j -= step.typed;
  }
  return steps;
}

export function markDictation(said: string, typed: string) {
  const heard = wordsOf(said), wrote = wordsOf(typed);
  const marks: DictationMark[] = [];
  const same = (text: string) => {
    const last = marks.at(-1);
    if (last?.kind === "same") last.text += text;
    else if (text) marks.push({ kind: "same", text });
  };
  let at = 0, i = 0, j = 0, spelling = 0, missed = 0;
  for (const step of align(heard, wrote)) {
    const mine = wrote.slice(j, j + step.typed).map((word) => word.text).join(" ");
    j += step.typed;
    if (step.kind === "extra") {
      marks.push({ kind: "extra", text: "", typed: mine });
      continue;
    }
    same(said.slice(at, heard[i].start));
    at = heard[i + step.said - 1].end;
    const text = said.slice(heard[i].start, at);
    i += step.said;
    if (step.kind === "same") same(text);
    else marks.push({ kind: step.kind, text, typed: mine });
    if (step.kind === "spelling") spelling += step.said;
    if (step.kind === "missed") missed += step.said;
  }
  same(said.slice(at));
  return { marks, words: heard.length, spelling, missed, heard: heard.length - missed };
}

/** The next word said that isn't written yet, for a hint. */
export function nextWord(said: string, typed: string) {
  return wordsOf(said)[wordsOf(typed).length]?.text ?? "";
}
