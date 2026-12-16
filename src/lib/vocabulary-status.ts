// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type VocabularyStatusChange = {
  status?: "to_learn" | "learning" | "mastered" | "review";
  difficulty?: "easy" | "medium" | "hard";
  favorite?: boolean;
};
export function vocabularyStatusPatch(change: VocabularyStatusChange, now = new Date()) {
  const data: { status?: string; difficulty?: string; favorite?: boolean; learnedAt?: Date | null } = {};
  if (change.status !== undefined) {
    data.status = change.status;
    if (change.status === "mastered") data.learnedAt = now;
    else if (change.status === "to_learn" || change.status === "review") data.learnedAt = null;
  }
  if (change.difficulty !== undefined) data.difficulty = change.difficulty;
  if (change.favorite !== undefined) data.favorite = change.favorite;
  return data;
}
