// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** `critical` never ships. `soft` ships after one repair, or at the deadline. `note` is only
 * recorded: it ships as it is and never starts a repair. */
export type DefectSeverity = "critical" | "soft" | "note";

export type Defect = {
  code: string;
  /** The recipe part responsible, which is what a repair resends. */
  partKey: string;
  severity: DefectSeverity;
  /** Where in the part's output, such as `questions[2].answer`, or the item's id on a part
   * with `items`. Empty for the whole part. */
  path: string;
  message: string;
};

/** What checks return. `partKey` defaults to the part being checked. */
export type DefectDraft = Pick<Defect, "code" | "severity" | "message"> & Partial<Pick<Defect, "partKey" | "path">>;

export const toDefects = (partKey: string, drafts: DefectDraft[]): Defect[] =>
  drafts.map((draft) => ({ ...draft, partKey: draft.partKey ?? partKey, path: draft.path ?? "" }));

export const hasCritical = (defects: Defect[]) => defects.some((defect) => defect.severity === "critical");

/** Thrown by a part that got an unusable reply, such as malformed JSON. Handled like any
 * other defect, so the part is repaired rather than the job failed. */
export class PartDefectError extends Error {
  constructor(readonly defects: DefectDraft[]) {
    super(defects[0]?.message ?? "Défaut de génération.");
    this.name = "PartDefectError";
  }
}
