// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Scoring versions. A new attempt stores the current one; an old attempt keeps the one it was
// scored with and is never worked out again under a newer one.

export type ScoringVersion = {
  id: string;
  /** The day the version first scored an attempt; null where it was not recorded. */
  from: string | null;
  changes: string;
};

/** Newest first. Add a row, and bump `scoringVersion`, whenever a result could come out differently. */
export const scoringVersions: readonly ScoringVersion[] = [
  {
    id: "practice-ability-v4",
    from: "2026-11-10",
    changes:
      "Writing and speaking (M.2): when the tasks are two or more levels apart, the range reaches from the lowest task's anchor to the highest's, and the explanation says the tasks differ. The centre, level and NCLC don't change, nor anything with tasks at most one level apart. Comprehension is unchanged.",
  },
  {
    id: "practice-ability-v3",
    from: "2026-11-07",
    changes:
      "Expression anchors are read from the official level bands: the TCF A2 anchor goes from 4.5 to 4, the middle of 2 to 5 (it was the middle of the old 4 to 5). Estimates also carry their reason when insufficient, the NCLC at each end of the range, the data versions used and a breakdown. Comprehension numbers are unchanged.",
  },
  {
    id: "practice-ability-v2",
    from: null,
    changes:
      "The model before 13.4: a three-parameter ability estimate for comprehension and fixed anchors for expression, with the TCF level bands of that time. Attempts stored under it keep their own labels.",
  },
];

export const scoringVersion = scoringVersions[0].id;

export function isCurrentVersion(version: string | undefined): boolean {
  return version === scoringVersion;
}
