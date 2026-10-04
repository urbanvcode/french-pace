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
