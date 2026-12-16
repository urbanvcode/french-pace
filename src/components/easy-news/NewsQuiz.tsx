// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  QuizResults,
  QuizShell,
  choiceKeyAnswer,
  type QuizAdapter,
  type ReviewItem,
} from "@/components/quiz-system";
import { patch } from "@/components/ui";
import type { EasyNewsStudyPack } from "@/lib/easy-news";
import {
  firstUnanswered,
  newsGrade,
  newsQuestionId,
  newsReview,
  newsScore,
  toNewsQuizQuestion,
  type NewsQuestion,
  type NewsQuizGrade,
  type NewsQuizQuestion,
} from "./news-quiz";

type Result = { items: ReviewItem[]; score: number; total: number };
type Adapter = QuizAdapter<NewsQuizQuestion, number, NewsQuizGrade, Result>;

function createAdapter(
  storyId: string,
  questions: NewsQuestion[],
  initial: Record<string, number>,
  completed: boolean,
  live: RefObject<{ onError: (message: string) => void }>,
): Adapter {
  const shell = questions.map(toNewsQuizQuestion);
  const answers = { ...initial };
  const endpoint = `/api/easy-news/${encodeURIComponent(storyId)}/progress`;
  const result = (): Result => ({
    items: newsReview(questions, answers),
    score: newsScore(questions, answers),
    total: questions.length,
  });
  const gradesOf = () =>
    Object.fromEntries(
      questions.flatMap((question, index) => {
        const answer = answers[newsQuestionId(index)];
        return answer === undefined ? [] : [[newsQuestionId(index), newsGrade(question, answer)] as const];
      }),
    );
  return {
    async load() {
      const grades = gradesOf();
      if (completed) return { questions: shell, saved: { answers, grades }, finished: { result: result(), grades } };
      return { questions: shell, saved: { answers, grades, index: firstUnanswered(questions, answers) } };
    },
    // Each answer is saved as it is marked, by the progress route, as it always was.
    async save() {},
    async grade({ questionId, answer }) {
      const question = questions[Number(questionId)];
      if (!question) throw new Error("Cette question n’appartient pas à cet article.");
      const next = { ...answers, [questionId]: answer };
      try {
        await patch(endpoint, { completed: false, answers: next });
      } catch (cause) {
        live.current.onError(cause instanceof Error ? cause.message : "La progression n’a pas pu être enregistrée.");
        throw cause;
      }
      answers[questionId] = answer;
      return newsGrade(question, answer);
    },
    async finish() {
      const done = result();
      await patch(endpoint, { completed: true, answers, quizScore: done.score, quizTotal: done.total });
      return { result: done, grades: gradesOf() };
    },
  };
}

/**
 * An article's comprehension questions on the shared quiz shell, and its results. A choice is marked
 * at once and saved, as before; the article's own progress route keeps the answers and the score.
 */
export default function NewsQuiz({
  storyId,
  questions,
  answers,
  completed,
  onError,
}: {
  storyId: string;
  questions: EasyNewsStudyPack["questions"];
  answers: Record<string, number>;
  completed: boolean;
  onError: (message: string) => void;
}) {
  const live = useRef({ onError });
  useEffect(() => {
    live.current = { onError };
  });
  // One article, one adapter.
  const adapter = useMemo(
    () => createAdapter(storyId, questions, answers, completed, live),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storyId],
  );
  return (
    <QuizShell<NewsQuizQuestion, number, NewsQuizGrade, Result>
      mode="practice-immediate"
      adapter={adapter}
      label="Vérifiez votre compréhension"
      skill="reading"
      // A choice is marked at once and stays marked, as it was.
      checkOnAnswer={() => true}
      // A click answers at once, so there is no « Vérifier »: before a choice the button only says what to do.
      checkAction={() => ({ label: "Choisissez une réponse", ready: false })}
      keyAnswer={choiceKeyAnswer}
      finishLabel="Terminer l’analyse"
      renderQuestion={(context) => <ChoiceQuestion {...context} />}
      renderFeedback={({ grade, answer }) => <ChoiceFeedback grade={grade} answer={answer} />}
      renderResults={(context) => <QuizResults items={context.result.items} controls={context} />}
    />
  );
}
