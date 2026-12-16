// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * How much the length of an option says about the answer, for the eval reports. "Longest" is the
 * same as `keysLongest` in the gates: strictly longer than every other option, in characters.
 * Ties are counted apart, never as longest or shortest. Only questions with options count, and
 * how many had none (sorting questions) is reported by the gate that calls this.
 */
type Choice = { options: string[]; correctIndex: number };

/** An option this much longer than the next, or shorter than the next, can be seen on the page. */
const VISIBLE_GAP = 1.2;

/** The 95% Wilson range of a share, in percent. */
export function wilsonRange(hits: number, total: number) {
  if (!total) return { low: 0, high: 100 };
  const z = 1.96;
  const share = hits / total;
  const scale = 1 + (z * z) / total;
  const centre = (share + (z * z) / (2 * total)) / scale;
  const spread = (z * Math.sqrt((share * (1 - share)) / total + (z * z) / (4 * total * total))) / scale;
  return { low: Math.round(100 * Math.max(0, centre - spread)), high: Math.round(100 * Math.min(1, centre + spread)) };
}

export function keyLengthCounts(questions: Choice[]) {
  const counts = {
    questions: questions.length,
    longest: 0,
    shortest: 0,
    tiedLongest: 0,
    tiedShortest: 0,
    /** How many wrong options are shorter than the key: 0, 1, 2 or 3 of them. Ties don't count. */
    ranks: [0, 0, 0, 0],
    /** Questions with one option visibly longer than all the others, and how many of those are the key. */
    visiblyLongest: { questions: 0, keys: 0 },
    visiblyShortest: { questions: 0, keys: 0 },
    /** The three wrong options open with the same word and the key with another: that points at it. */
    keyAloneInOpening: 0,
  };
  for (const { options, correctIndex } of questions) {
    const opening = (option: string) => option.trim().toLocaleLowerCase("fr").split(/[\s’']/u)[0];
    const wrongOpenings = new Set(options.filter((_, index) => index !== correctIndex).map(opening));
    if (options.length === 4 && wrongOpenings.size === 1 && !wrongOpenings.has(opening(options[correctIndex]))) counts.keyAloneInOpening += 1;
    const lengths = options.map((option) => option.length);
    const key = lengths[correctIndex];
    const others = lengths.filter((_, index) => index !== correctIndex);
    const top = Math.max(...others);
    const bottom = Math.min(...others);
    if (key > top) counts.longest += 1;
    else if (key === top) counts.tiedLongest += 1;
    if (key < bottom) counts.shortest += 1;
    else if (key === bottom) counts.tiedShortest += 1;
    counts.ranks[Math.min(3, others.filter((length) => length < key).length)] += 1;
    const sorted = [...lengths].sort((a, b) => a - b);
    if (sorted.length > 1 && sorted.at(-1)! >= sorted.at(-2)! * VISIBLE_GAP) {
      counts.visiblyLongest.questions += 1;
      if (key === sorted.at(-1)) counts.visiblyLongest.keys += 1;
    }
    if (sorted.length > 1 && sorted[1] >= sorted[0] * VISIBLE_GAP) {
      counts.visiblyShortest.questions += 1;
      if (key === sorted[0]) counts.visiblyShortest.keys += 1;
    }
  }
  return {
    ...counts,
    longestRange: wilsonRange(counts.longest, counts.questions),
    shortestRange: wilsonRange(counts.shortest, counts.questions),
  };
}
