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
