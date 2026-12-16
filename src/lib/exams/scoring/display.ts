// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// What a screen shows for a stored estimate. An attempt keeps the labels it was scored with: the
// score, the range, the level and the NCLC come from the stored estimate, never from today's
// tables. Where today's official tables would read the same score differently (13.1 corrected two
// TCF bands), that is returned beside it as `restated`, so a screen can say so instead of
// quietly showing either one.
import { officialCefr, officialNclc } from "./official";
import { isCurrentVersion } from "./versions";
import type { Competency, ExamName, LevelEstimate } from "./types";

export type DisplayedEstimate = {
  estimate: LevelEstimate;
  /** The central score the labels belong to: stored, or the middle of the stored range for the oldest attempts. */
  centralScore: number | null;
  /** True when the attempt was scored under an earlier scoring version than today's. */
  fromEarlierVersion: boolean;
  /**
   * Today's official labels for the same stored score, only where they differ from the stored ones.
   * Null when they agree, or when the attempt has no level.
   */
  restated: { cefr: string; nclc: string } | null;
};

export function displayEstimate(
  estimate: LevelEstimate,
  exam: ExamName,
  skill: Competency,
): DisplayedEstimate {
  const centralScore =
    estimate.status !== "provisional"
      ? null
      : (estimate.centralScore ??
        (estimate.scoreRange
          ? Math.round((estimate.scoreRange[0] + estimate.scoreRange[1]) / 2)
          : null));
  let restated: DisplayedEstimate["restated"] = null;
  if (centralScore !== null) {
    try {
      const cefr = officialCefr(exam, skill, centralScore);
      const nclc = officialNclc(exam, skill, centralScore);
      if (cefr !== estimate.cefr || nclc !== estimate.nclc)
        restated = { cefr, nclc };
    } catch {
      restated = null; // a stored score outside today's scale: nothing to compare
    }
  }
  return {
    estimate,
    centralScore,
    fromEarlierVersion: !isCurrentVersion(estimate.version),
    restated,
  };
}
