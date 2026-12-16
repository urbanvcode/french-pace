// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import {
  personalVocabularyEntries,
  type PersonalWritingVocabulary,
} from "@/lib/writing/personal-vocabulary";
let snapshot:
  { until: number; entries: PersonalWritingVocabulary[] } | undefined;
let pending: Promise<PersonalWritingVocabulary[]> | undefined;
let generation = 0;
export async function personalWritingVocabulary(refresh = false) {
  if (refresh) {
    generation++;
    snapshot = undefined;
    pending = undefined;
  }
  if (snapshot && snapshot.until > Date.now()) return snapshot.entries;
  if (pending) return pending;
  const version = generation;
  const task = db.vocabularyItem
    .findMany({
      where: { saved: true },
      select: {
        id: true,
        french: true,
        partOfSpeech: true,
        detailsJson: true,
        favorite: true,
        status: true,
      },
      orderBy: { createdAt: "desc" },
    })
    .then((rows) => {
      const entries = personalVocabularyEntries(rows);
      if (version === generation)
        snapshot = { until: Date.now() + 5000, entries };
      return entries;
    })
    .finally(() => {
      if (pending === task) pending = undefined;
    });
  pending = task;
  return task;
}
