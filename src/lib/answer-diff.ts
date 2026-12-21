// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
type AnswerWord = { text: string; start: number; end: number };
type AnswerWordDiffHunk = { submitted: AnswerWord[]; corrected: AnswerWord[] };

/** Align changed word groups while ignoring capitalization, punctuation and apostrophe style. */
export function answerWordDiffHunks(
  submitted: string,
  corrected: string,
): AnswerWordDiffHunk[] {
  const tokenize = (text: string): AnswerWord[] => [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu)]
    .map((match) => ({ text: match[0], start: match.index!, end: match.index! + match[0].length }));
  const actual = tokenize(submitted);
  const model = tokenize(corrected);
  const key = (text: string) => text.normalize("NFC").toLocaleLowerCase("fr").replace(/’/g, "'");
  const lengths = Array.from({ length: actual.length + 1 }, () => new Uint16Array(model.length + 1));
  for (let i = actual.length - 1; i >= 0; i--)
    for (let j = model.length - 1; j >= 0; j--)
      lengths[i][j] = key(actual[i].text) === key(model[j].text)
        ? 1 + lengths[i + 1][j + 1]
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
  const hunks: AnswerWordDiffHunk[] = [];
  let i = 0, j = 0;
  while (i < actual.length || j < model.length) {
    if (
      i < actual.length &&
      j < model.length &&
      key(actual[i].text) === key(model[j].text)
    ) {
      i++;
      j++;
      continue;
    }
    const startI = i;
    const startJ = j;
    while (i < actual.length || j < model.length) {
      if (
        i < actual.length &&
        j < model.length &&
        key(actual[i].text) === key(model[j].text)
      )
        break;
      if (
        i < actual.length &&
        (j >= model.length || lengths[i + 1][j] >= lengths[i][j + 1])
      )
        i++;
      else j++;
    }
    hunks.push({
      submitted: actual.slice(startI, i),
      corrected: model.slice(startJ, j),
    });
  }
  return hunks;
}

/** Return changed tokens with their original offsets for inline highlighting. */
export function answerWordDiff(submitted: string, corrected: string) {
  const hunks = answerWordDiffHunks(submitted, corrected);
  return {
    submitted: hunks.flatMap((hunk) => hunk.submitted),
    corrected: hunks.flatMap((hunk) => hunk.corrected),
  };
}

export type MarkedPart = { kind: "same" | "removed" | "added"; text: string };
/**
 * A text with its correction marked inside it: words and punctuation, capitals included. Two styles
 * of the same apostrophe or space are not a mistake. Null when so much was rewritten that marks
 * would only hide the sentence: show the corrected text on its own instead.
 */
export function markedCorrection(before: string, after: string): MarkedPart[] | null {
  const split = (text: string) => text.normalize("NFC").match(/\s+|[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*['’]?|[^\s]/gu) ?? [];
  const key = (text: string) => (/^\s+$/u.test(text) ? " " : text.replace(/’/gu, "'"));
  // The spaces French puts before ; : ? ! come and go with the keyboard: they are never a mark.
  const words = (list: string[]) => list.flatMap((text, at) => (/^\s+$/u.test(text) ? [] : [{ text, space: /^\s+$/u.test(list[at - 1] ?? "") }]));
  const a = words(split(before)), b = words(split(after));
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lengths[i][j] = key(a[i].text) === key(b[j].text) ? 1 + lengths[i + 1][j + 1] : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
  if (!a.length || lengths[0][0] < Math.max(a.length, b.length) * 0.5) return null;
  const parts: MarkedPart[] = [];
  const add = (kind: MarkedPart["kind"], token: { text: string; space: boolean }) => {
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += `${token.space ? " " : ""}${token.text}`;
    else {
      // The space between two marks belongs to neither.
      if (token.space && last) {
        if (last.kind === "same") last.text += " ";
        else parts.push({ kind: "same", text: " " });
      }
      parts.push({ kind, text: token.text });
    }
  };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && key(a[i].text) === key(b[j].text)) {
      add("same", b[j++]);
      i++;
    } else {
      // All that goes, then all that comes: « experience expérience », never one word at a time.
      const gone: typeof a = [], come: typeof b = [];
      while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && key(a[i].text) === key(b[j].text)))
        if (i < a.length && (j >= b.length || lengths[i + 1][j] >= lengths[i][j + 1])) gone.push(a[i++]);
        else come.push(b[j++]);
      gone.forEach((token) => add("removed", token));
      come.forEach((token, at) => add("added", at || !gone.length ? token : { ...token, space: true }));
    }
  }
  // Two "same" pieces in a row, from the space rule, read as one.
  return parts.reduce<MarkedPart[]>((all, part) => {
    const last = all.at(-1);
    if (last && last.kind === part.kind) last.text += part.text;
    else all.push({ ...part });
    return all;
  }, []);
}

/** The same words and punctuation: an extra space or a line break changes nothing. */
export const sameText = (a: string, b: string) => a.replace(/\s+/gu, " ").trim() === b.replace(/\s+/gu, " ").trim();
