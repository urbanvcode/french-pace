// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  QuizShell,
  choiceKeyAnswer,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type QuizAdapter,
} from "@/components/quiz-system";
import { toWordQuizQuestion, wordQuizGrade, type WordQuizData } from "./word-quiz";

type Adapter = QuizAdapter<ChoiceQuestionData, number, ChoiceGrade, null>;

/**
 * A word's contextual question on the shared quiz shell. It is marked at once, can be tried again,
 * and has no count or results: the card around it owns "generate a new one". Give it a new `key`
 * for each question.
 */
export default function WordQuiz({ quiz }: { quiz: WordQuizData }) {
  const adapter = useMemo<Adapter>(
    () => ({
      async load() {
        return { questions: [toWordQuizQuestion(quiz)] };
      },
      async save() {},
      // The key is already here, as it always was: the mark is worked out in the browser.
      async grade({ answer }) {
        return wordQuizGrade(quiz, answer);
      },
      async finish() {
        return { result: null };
      },
    }),
    [quiz],
  );
  return (
    <QuizShell<ChoiceQuestionData, number, ChoiceGrade, null>
      solo
      mode="practice-immediate"
      adapter={adapter}
      label="Quiz contextuel"
      checkOnAnswer={() => true}
      // A click answers at once, so there is no « Vérifier »: before a choice the button only says what to do.
      checkAction={() => ({ label: "Choisissez une réponse", ready: false })}
      retryable
      keyAnswer={choiceKeyAnswer}
      renderQuestion={(context) => <ChoiceQuestion {...context} />}
      renderFeedback={({ grade, answer }) => <ChoiceFeedback grade={grade} answer={answer} />}
      renderResults={() => null}
    />
  );
}
