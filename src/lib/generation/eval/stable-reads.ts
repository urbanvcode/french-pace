// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk 6.5d: a stable reading of the old listening reviewer, as a measure only. One read per set
// changed its verdict on 23 of 41 sets, so each set is read many times and the reads are summed here.
// Nothing here runs in a learner's generation job.

/** A set's reads for one check: true means that read rejected it. */
export type SetReads = { id: string; rejected: boolean[] };

export type Verdict = "reject" | "pass" | "split";

/** More than half rejected, fewer than half rejected, or exactly half. */
export function verdictOf(rejected: boolean[]): Verdict {
  const count = rejected.filter(Boolean).length;
  if (count * 2 > rejected.length) return "reject";
  return count * 2 < rejected.length ? "pass" : "split";
}

const share = (rejected: boolean[]) => rejected.filter(Boolean).length / rejected.length;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Share of all reads that reject, set by set: the same unit as one read per set, so it stays comparable with the 25 of 34 baseline. */
export function readRate(sets: SetReads[]) {
  return mean(sets.map((set) => share(set.rejected)));
}

/** A range for the read rate from resampling the sets. Seeded, so the same reads always give the same range. */
export function readRateRange(sets: SetReads[], rounds = 2000, seed = 65) {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const rates = Array.from({ length: rounds }, () => mean(sets.map(() => share(sets[Math.floor(next() * sets.length)].rejected)))).sort((a, b) => a - b);
  return [rates[Math.floor(rounds * 0.025)], rates[Math.floor(rounds * 0.975)]] as const;
}

/**
 * The stated margin. The reads are cut into two separate panels of equal size. The reader counts as
 * stable when the panels' rates are at most `rateMargin` apart and at least `agreeMargin` of the sets
 * get one verdict from both. A split against anything else is a disagreement.
 */
export function panelAgreement(sets: SetReads[], panelSize: number, rateMargin = 0.1, agreeMargin = 0.85) {
  const whole = sets.filter((set) => set.rejected.length >= panelSize * 2);
  const first = whole.map((set) => ({ id: set.id, rejected: set.rejected.slice(0, panelSize) }));
  const second = whole.map((set) => ({ id: set.id, rejected: set.rejected.slice(panelSize, panelSize * 2) }));
  const agreeing = first.filter((set, at) => verdictOf(set.rejected) === verdictOf(second[at].rejected)).length;
  const rateGap = whole.length ? Math.abs(readRate(first) - readRate(second)) : 0;
  const agreement = whole.length ? agreeing / whole.length : 0;
  return {
    sets: whole.length,
    firstRate: whole.length ? readRate(first) : 0,
    secondRate: whole.length ? readRate(second) : 0,
    rateGap,
    agreeing,
    agreement,
    rateStable: whole.length > 0 && rateGap <= rateMargin,
    verdictStable: whole.length > 0 && agreement >= agreeMargin,
  };
}

/** Sets by how firmly they lean: at least 3 in 4 reads one way, or between. */
export function bands(sets: SetReads[]) {
  const counts = { firmReject: 0, firmPass: 0, between: 0 };
  for (const set of sets) {
    const value = share(set.rejected);
    if (value >= 0.75) counts.firmReject += 1;
    else if (value <= 0.25) counts.firmPass += 1;
    else counts.between += 1;
  }
  return counts;
}

/** The question ids a read's issues name. Issues mention them as q1, q12 and so on. */
export function citedQuestions(issues: string[]) {
  return [...new Set(issues.flatMap((issue) => issue.match(/\bq\d+\b/giu) ?? []).map((id) => id.toLowerCase()))];
}

/** How many of a set's reads name each question, most named first. */
export function citationCounts(reads: string[][]) {
  const counts = new Map<string, number>();
  for (const issues of reads) for (const id of citedQuestions(issues)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}
