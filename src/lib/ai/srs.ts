// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type Grade = "again" | "hard" | "good" | "easy";
export function schedule(
  card: { repetitions: number; intervalDays: number; easeFactor: number },
  grade: Grade,
  now = new Date(),
) {
  const quality = { again: 1, hard: 3, good: 4, easy: 5 }[grade];
  const easeFactor = Math.max(
    1.3,
    card.easeFactor + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02),
  );
  const repetitions = quality < 3 ? 0 : card.repetitions + 1;
  const intervalDays =
    quality < 3
      ? 0
      : card.repetitions === 0
        ? 1
        : card.repetitions === 1
          ? 6
          : Math.max(1, Math.round(card.intervalDays * card.easeFactor));
  return {
    repetitions,
    intervalDays,
    easeFactor,
    lastReviewedAt: now,
    nextReviewDate: new Date(
      now.getTime() + (quality < 3 ? 10 * 60 * 1000 : intervalDays * 86400000),
    ),
  };
}

/**
 * The next review after a game, from how the word came: typed from memory it waits longest, only
 * recognised a little less, with help half as long, missed it is due at once. A second success on
 * the same day adds nothing: it is spacing that makes a memory.
 */
export function recallSchedule(
  card: { repetitions: number; intervalDays: number; easeFactor: number; lastReviewedAt: Date | null; nextReviewDate: Date },
  recall: "typed" | "clicked" | "helped" | "missed",
  now = new Date(),
) {
  if (recall === "missed") return { grade: "again" as Grade, data: schedule(card, "again", now) };
  const sameDay = card.lastReviewedAt?.toDateString() === now.toDateString();
  if (sameDay && card.intervalDays > 0) return null;
  const grade: Grade = recall === "typed" ? "easy" : recall === "clicked" ? "good" : "hard";
  const next = schedule(card, grade, now);
  // Before a first spaced success, one day is enough for a click and three for a typed word.
  const days = sameDay
    ? 1
    : recall === "typed"
      ? Math.max(3, next.intervalDays)
      : recall === "helped"
        ? Math.max(1, Math.round(next.intervalDays / 2))
        : Math.max(1, Math.round(next.intervalDays * 0.7));
  return { grade, data: { ...next, intervalDays: days, nextReviewDate: new Date(now.getTime() + days * 86400000) } };
}
