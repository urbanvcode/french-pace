// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  FormatFeedbackView,
  FormatQuestionView,
  QuizResults,
  QuizShell,
  type ChoiceAnswer,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type FormatAnswer,
  type FormatGrade,
  type FormatQuestionData,
  type QuizAdapter,
  type QuizQuestionContext,
  type QuizSnapshot,
  type ReviewItem,
} from "@/components/quiz-system";
import { post } from "@/components/ui";
import ControlButton from "@/components/ui/ControlButton";
import { RevealIcon, iconSize } from "@/components/ui/icons";
import type { LabPlan, PublicLabCheck } from "@/lib/grammar-lab/schema";
import type { LabFeedback } from "./LabCheck";
import Sentence from "./LabSentence";
import {
  firstOpenCheck,
  isLabRevealed,
  labAnswerOf,
  labGradeOf,
  labIsAnswered,
  labKeyAnswer,
  labReply,
  labReviewItem,
  toLabQuizQuestion,
  type LabQuizAnswer,
  type LabQuizGrade,
  type LabQuizQuestion,
} from "./lab-quiz";
import q from "./LabQuiz.module.css";

type Result = { items: ReviewItem[] };
type Adapter = QuizAdapter<LabQuizQuestion, LabQuizAnswer, LabQuizGrade, Result>;
type Context = QuizQuestionContext<LabQuizQuestion, LabQuizAnswer, LabQuizGrade>;

export type LabQuizSet = {
  sessionId: string;
  revisionId: string;
  checks: PublicLabCheck[];
  answers: Record<string, LabFeedback>;
  /** Every check has an answer: open on the results. */
  completed: boolean;
};

function createAdapter(lessonId: string, set: LabQuizSet, live: RefObject<{ onChecked: () => void }>): Adapter {
  const questions = set.checks.map(toLabQuizQuestion);
  // What the server answered, kept for the review: it holds each question's key.
  const feedbacks: Record<string, LabFeedback> = { ...set.answers };

  const reviewOf = (answers: Record<string, LabQuizAnswer>): Result => ({
    items: questions.flatMap((question, index) =>
      feedbacks[question.id] ? [labReviewItem(question, index + 1, answers[question.id], feedbacks[question.id])] : [],
    ),
  });
  const answersOf = () => {
    const answers: Record<string, LabQuizAnswer> = {};
    for (const question of questions) {
      const answer = labAnswerOf(question, feedbacks[question.id]);
      if (answer !== undefined) answers[question.id] = answer;
    }
    return answers;
  };

  return {
    async load() {
      const answers = answersOf();
      const grades: Record<string, LabQuizGrade> = {};
      const attempts: Record<string, number> = {};
      for (const question of questions) {
        const feedback = feedbacks[question.id];
        if (!feedback) continue;
        grades[question.id] = labGradeOf(question, feedback);
        attempts[question.id] = feedback.attempts;
      }
      if (set.completed)
        return { questions, saved: { answers, grades, attempts }, finished: { result: reviewOf(answers), grades } };
      return { questions, saved: { answers, grades, attempts, index: firstOpenCheck(questions, grades) } };
    },
    // The answer is the save, once it is checked: what is only chosen stays on the screen.
    async save() {},
    async grade({ questionId, answer }) {
      const question = questions.find((item) => item.id === questionId);
      if (!question) throw new Error("Cette question n’appartient pas à cette série.");
      const reply = labReply(question, answer);
      const feedback = await post<LabFeedback>(`/api/grammar-lab/${lessonId}/practice`, {
        revisionId: set.revisionId,
        sessionId: set.sessionId,
        checkId: questionId,
        action: reply.reveal ? "reveal" : "answer",
        ...(reply.reveal ? {} : reply.input),
      });
      feedbacks[questionId] = feedback;
      live.current.onChecked();
      return labGradeOf(question, feedback);
    },
    async finish(snapshot: QuizSnapshot<LabQuizAnswer, LabQuizGrade>) {
      return { result: reviewOf(snapshot.answers), grades: snapshot.grades };
    },
  };
}

/**
 * A grammar lab series on the shared quiz shell, and its results. A check is marked by the lab's own
 * route, one at a time, as it always was; the shell only holds the place. Give it a new `key` for a
 * new series.
 */
export default function LabQuiz({
  lessonId,
  set,
  concepts,
  highlight,
  onChecked,
}: {
  lessonId: string;
  set: LabQuizSet;
  concepts: LabPlan["concepts"];
  highlight: boolean;
  /** After each answer the server has marked, for what the screen shows about the series. */
  onChecked: () => void;
}) {
  const live = useRef({ onChecked });
  useEffect(() => {
    live.current = { onChecked };
  });
  // One series, one adapter: the shell's `key` changes when it should start over.
  const adapter = useMemo(() => createAdapter(lessonId, set, live), [lessonId, set.sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  const renderQuestion = (context: Context) => {
    const { question, answer, setAnswer, locked, revealed, grade } = context;
    const shown = isLabRevealed(answer) ? undefined : answer;
    return (
      <>
        {question.kind === "choice" ? (
          <ChoiceQuestion
            {...(context as unknown as QuizQuestionContext<ChoiceQuestionData, ChoiceAnswer, ChoiceGrade>)}
            answer={shown as ChoiceAnswer | undefined}
          />
        ) : (
          <FormatQuestionView
            {...(context as unknown as QuizQuestionContext<FormatQuestionData, FormatAnswer, FormatGrade>)}
            answer={shown as FormatAnswer | undefined}
          />
        )}
        {!locked && !revealed && !grade && question.kind !== "legacyTyped" && (
          <div className={q.reveal}>
            <ControlButton
              size="comfortable"
              icon={<RevealIcon size={iconSize.md} aria-hidden="true" />}
              onClick={() => setAnswer({ revealed: true })}
              data-lab-reveal
            >
              Voir la réponse
            </ControlButton>
          </div>
        )}
      </>
    );
  };

  return (
    <QuizShell<LabQuizQuestion, LabQuizAnswer, LabQuizGrade, Result>
      mode="practice-immediate"
      adapter={adapter}
      label="Votre série d’exercices"
      skill="grammar"
      // Trying a check again counts a new try and keeps the first one, as the route has always done.
      retryable={(question) => question.kind !== "legacyTyped"}
      isAnswered={labIsAnswered}
      // « Voir la réponse » needs no « Vérifier »: it asks for the answer itself.
      checkOnAnswer={(_, answer) => isLabRevealed(answer)}
      keyAnswer={labKeyAnswer}
      numbersApply={(question) => question.kind === "choice"}
      finishLabel="Terminer la série"
      checkAction={({ question }) =>
        question.kind === "legacyTyped"
          ? { label: "Voir la réponse", icon: <RevealIcon size={iconSize.md} aria-hidden="true" /> }
          : null
      }
      renderQuestion={renderQuestion}
      renderFeedback={({ question, answer, grade }) => (
        <>
          {question.kind === "choice" ? (
            <ChoiceFeedback grade={grade as ChoiceGrade} answer={isLabRevealed(answer) ? undefined : (answer as number | undefined)} />
          ) : (
            <FormatFeedbackView
              question={question}
              answer={isLabRevealed(answer) ? undefined : (answer as FormatAnswer | undefined)}
              grade={grade as FormatGrade}
            />
          )}
          {grade.completed && (
            <div className={q.sentence} data-lab-completed>
              <Sentence sentence={grade.completed} concepts={concepts} highlight={highlight} />
            </div>
          )}
        </>
      )}
      renderResults={(context) => <QuizResults items={context.result.items} controls={context} />}
    />
  );
}
