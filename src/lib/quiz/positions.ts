// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizItem } from "./schema";

/**
 * Answer positions for new content, decided once when the questions are
 * assembled and then saved with them. Legacy content is still rotated at read
 * time by `balanceChoiceAnswers`; saved content carries `positionsBalanced`
 * so that rotation leaves it alone.
 */

const hash = (text: string) => {
  let value = 2166136261;
  for (const character of text) value = Math.imul(value ^ character.charCodeAt(0), 16777619) >>> 0;
  return value;
};
function random(seed: number) {
  let state = seed || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Options that point at other options only make sense in their written order. */
export const pointsAtOptions = (options: string[]) =>
  options.some(
    (option) =>
      /(?:^|\s)[A-D] (?:et|ou) [A-D](?:\s|$)/u.test(option) ||
      /ci-dessus|toutes les réponses|aucune des réponses/iu.test(option),
  );

const movable = (item: QuizItem) =>
  item.kind === "choice" &&
  item.options.length === 4 &&
  item.correctIndex >= 0 &&
  item.correctIndex < 4 &&
  !pointsAtOptions(item.options);

/** A seeded sequence of 0 to 3 in shuffled blocks of four: over N draws no value comes up more
 * than once more than another, and there is no fixed pattern. */
export function shuffledBlocks(seed: string) {
  const next = random(hash(seed));
  let block: number[] = [];
  return () => {
    if (!block.length) {
      block = [0, 1, 2, 3];
      for (let i = 3; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [block[i], block[j]] = [block[j], block[i]];
      }
    }
    return block.pop()!;
  };
}

/**
 * Moves each four-option choice's correct answer to a seeded target position.
 * Targets come in shuffled blocks of four, so over N questions no position
 * appears more than once more than another, and the sequence has no fixed
 * pattern. Options rotate rather than shuffle, which keeps sequences in order.
 * Rationale is keyed by answer text, so it needs no change.
 */
export function balanceAnswerPositions(items: QuizItem[], seed: string) {
  const target = shuffledBlocks(seed);
  return items.map((item) => {
    if (!movable(item) || item.kind !== "choice") return item;
    const to = target();
    const shift = (to - item.correctIndex + 4) % 4;
    const rotate = <T,>(list: T[]) => list.map((_, index) => list[(index - shift + 4) % 4]);
    return {
      ...item,
      options: rotate(item.options),
      ...(item.optionsEnglish?.length === 4 ? { optionsEnglish: rotate(item.optionsEnglish) } : {}),
      correctIndex: to,
    };
  });
}

/** How many correct answers sit at each of the four positions. */
export function answerPositionCounts(items: QuizItem[]) {
  const counts = [0, 0, 0, 0];
  for (const item of items) if (item.kind === "choice" && item.correctIndex < 4) counts[item.correctIndex]++;
  return counts;
}
