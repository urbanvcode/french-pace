// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ChoiceGrade, ChoiceQuestionData } from "@/components/quiz-system/choice";
import { choiceReviewItem } from "@/lib/quiz/client-review";
import type { ReviewItem } from "@/components/quiz-system/results";
import type { DailyFrenchContent } from "@/lib/daily-french";

/**
 * A daily French conversation's replies on the quiz shell, with no React and no fetch. Each turn is
 * one question: the partner's line and the learner's three possible replies. The conversation holds
 * its own key in the browser, as it always did, and a reply is marked at once with the coach's words.
 * Answers stay what the attempt route keeps: the turn's position to the reply's position, 0 to 2.
 */
export type ConversationTurn = DailyFrenchContent["turns"][number];
export type ConversationGrade = ChoiceGrade;

export const turnId = (index: number) => String(index);

export function toTurnQuestion(turn: ConversationTurn, index: number): ChoiceQuestionData {
  return {
    id: turnId(index),
    prompt: { text: turn.promptFrench, textEnglish: turn.promptEnglish },
    options: turn.options.map((option) => option.french),
    optionsEnglish: turn.options.map((option) => option.english),
  };
}

/** The mark and the coach's word on the reply that was chosen. */
export function turnGrade(turn: ConversationTurn, choice: number): ConversationGrade {
  return {
    verdict: choice === turn.correctIndex ? "correct" : "incorrect",
    correctIndex: turn.correctIndex,
    why: turn.options[choice]?.feedbackFrench,
  };
}

/** Only a reply in range counts, whatever an old row holds. */
export function readTurnAnswers(content: DailyFrenchContent, stored: Record<string, number>) {
  return Object.fromEntries(
    Object.entries(stored).filter(([key, value]) => {
      const turn = content.turns[Number(key)];
      return turn && Number.isInteger(value) && value >= 0 && value < turn.options.length;
    }),
  ) as Record<string, number>;
}

/** The replies that were the most natural, as the conversation has always counted them. */
export const naturalCount = (content: DailyFrenchContent, answers: Record<string, number>) =>
  content.turns.filter((turn, index) => answers[turnId(index)] === turn.correctIndex).length;

/** One line a turn: what the partner said, your reply, the most natural one and the coach's word on each. */
export function conversationReview(content: DailyFrenchContent, answers: Record<string, number>): ReviewItem[] {
  return content.turns.map((turn, index) => {
    const item = choiceReviewItem({
      id: turnId(index),
      number: index + 1,
      prompt: turn.promptFrench,
      sourceText: turn.partnerFrench,
      options: turn.options.map((option) => option.french),
      picked: answers[turnId(index)],
      correctIndex: turn.correctIndex,
      why: turn.options[turn.correctIndex]?.feedbackFrench,
      reasons: turn.options.map((option) => option.feedbackFrench),
    });
    return {
      ...item,
      itemLabel: `Tour ${index + 1}`,
      ...(item.verdict === "correct"
        ? { verdictWord: "Naturelle" }
        : item.verdict === "incorrect"
          ? { verdictWord: "Moins naturelle" }
          : {}),
    };
  });
}

/** Where the attempt was left, as it always opened. */
export const openingTurn = (content: DailyFrenchContent, currentTurn: number) =>
  Math.min(Math.max(currentTurn || 0, 0), content.turns.length - 1);
