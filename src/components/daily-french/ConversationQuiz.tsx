// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import {
  ChoiceQuestion,
  QuizResults,
  QuizShell,
  choiceKeyAnswer,
  type ChoiceQuestionData,
  type QuizAdapter,
  type QuizViewChange,
  type ReviewItem,
} from "@/components/quiz-system";
import { patch } from "@/components/ui";
import { CorrectIcon, HintIcon, iconSize } from "@/components/ui/icons";
import type { DailyFrenchContent } from "@/lib/daily-french";
import type { dailyFrenchPersonas } from "@/lib/daily-french-personas";
import ConversationText from "./ConversationText";
import ConversationThread from "./ConversationThread";
import c from "./ConversationScene.module.css";
import {
  conversationReview,
  naturalCount,
  openingTurn,
  readTurnAnswers,
  toTurnQuestion,
  turnGrade,
  turnId,
  type ConversationGrade,
} from "./conversation-quiz";

type Person = ReturnType<typeof dailyFrenchPersonas>[number];
type Result = { items: ReviewItem[]; natural: number; total: number };
type Adapter = QuizAdapter<ChoiceQuestionData, number, ConversationGrade, Result>;

export type ConversationAttempt = {
  id: string;
  answers: Record<string, number>;
  currentTurn: number;
  completed: boolean;
};

function createAdapter(
  content: DailyFrenchContent,
  attempt: ConversationAttempt,
  live: RefObject<{ onAnswers: (answers: Record<string, number>) => void; onFinished: () => void }>,
): Adapter {
  const questions = content.turns.map(toTurnQuestion);
  const endpoint = `/api/daily-french/attempts/${encodeURIComponent(attempt.id)}`;
  let over = attempt.completed;
  const gradesOf = (answers: Record<string, number>) =>
    Object.fromEntries(
      content.turns.flatMap((turn, index) =>
        answers[turnId(index)] === undefined ? [] : [[turnId(index), turnGrade(turn, answers[turnId(index)])] as const],
      ),
    );
  const resultOf = (answers: Record<string, number>): Result => ({
    items: conversationReview(content, answers),
    natural: naturalCount(content, answers),
    total: content.turns.length,
  });
  return {
    async load() {
      const answers = readTurnAnswers(content, attempt.answers);
      const grades = gradesOf(answers);
      if (attempt.completed) return { questions, saved: { answers, grades }, finished: { result: resultOf(answers), grades } };
      return { questions, saved: { answers, grades, index: openingTurn(content, attempt.currentTurn) } };
    },
    // The answer is the save, as it always was: the reply and where the learner is, on every change.
    async save(snapshot) {
      live.current.onAnswers(snapshot.answers);
      // A finished conversation is only being read: saving here would reopen it.
      if (over) return;
      await patch(endpoint, { answers: snapshot.answers, currentTurn: snapshot.index, completed: false });
    },
    // A reply is marked in the browser, where the conversation's key already is.
    async grade({ questionId, answer }) {
      const turn = content.turns[Number(questionId)];
      if (!turn) throw new Error("Ce tour n’appartient pas à cette conversation.");
      return turnGrade(turn, answer);
    },
    async finish(snapshot) {
      await patch(endpoint, { answers: snapshot.answers, currentTurn: snapshot.index, completed: true });
      over = true;
      live.current.onFinished();
      return { result: resultOf(snapshot.answers), grades: snapshot.grades };
    },
  };
}

/**
 * A conversation's replies on the shared quiz shell, and its results. The scene around it stays
 * the screen's: this draws the exchange so far, the three replies and the coach's word, and the
 * shell keeps the place, the saving and the way on.
 */
export default function ConversationQuiz({
  conversation,
  attempt,
  people,
  speakingName,
  typing,
  selectedCoach,
  answers,
  restart,
  onSelectCoach,
  onView,
  onAnswers,
  onFinished,
}: {
  conversation: { id: string; content: DailyFrenchContent };
  attempt: ConversationAttempt;
  people: Person[];
  speakingName?: string;
  typing: boolean;
  selectedCoach: number;
  /** Every reply so far, for the exchange above the current turn. */
  answers: Record<string, number>;
  /** The way to play the scene again, drawn with the results. */
  restart: ReactNode;
  onSelectCoach: (index: number) => void;
  onView: (view: QuizViewChange) => void;
  onAnswers: (answers: Record<string, number>) => void;
  onFinished: () => void;
}) {
  const live = useRef({ onAnswers, onFinished });
  useEffect(() => {
    live.current = { onAnswers, onFinished };
  });
  // One attempt, one adapter: the screen gives the shell a new `key` to play again.
  const adapter = useMemo(
    () => createAdapter(conversation.content, attempt, live),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attempt.id],
  );
  const turns = conversation.content.turns;
  return (
    <QuizShell<ChoiceQuestionData, number, ConversationGrade, Result>
      mode="practice-immediate"
      adapter={adapter}
      label="Votre conversation"
      skill="speaking"
      itemName="Tour"
      // A reply is marked at once, and another may be tried, as it always could.
      checkOnAnswer={() => true}
      // A click answers at once, so there is no « Vérifier »: before a choice the button only says what to do.
      checkAction={() => ({ label: "Choisissez une réponse", ready: false })}
      retryable
      keyAnswer={choiceKeyAnswer}
      finishLabel="Terminer la conversation"
      onViewChange={onView}
      renderQuestion={(context) => {
        const index = context.number - 1;
        return (
          <>
            <ConversationThread
              turns={turns}
              people={people}
              answers={answers}
              upTo={index}
              current={index}
              typing={typing}
              speakingName={speakingName}
              selectedCoach={selectedCoach}
              onSelectCoach={onSelectCoach}
              label="Fil de la conversation"
            />
            {!typing && <ChoiceQuestion {...context} />}
          </>
        );
      }}
      renderFeedback={({ question, answer, grade }) => {
        const number = Number(question.id) + 1;
        const turn = turns[number - 1];
        const natural = grade.verdict === "correct";
        const best = turn.options[turn.correctIndex];
        return (
          <div className={c.feedback} data-conversation-feedback={natural ? "natural" : "other"}>
            <span className={c.feedbackIcon}>{natural ? <CorrectIcon size={iconSize.md} /> : <HintIcon size={iconSize.md} />}</span>
            <div>
              <span className={c.feedbackHead}>{natural ? "Bien dans la conversation" : "Le conseil du coach"}</span>
              {answer !== undefined && (
                <ConversationText text={turn.options[answer].feedbackFrench} label={`conseil du tour ${number}`} />
              )}
              {!natural && (
                <ConversationText text={best.french} english={best.english} label="formulation plus naturelle" />
              )}
            </div>
          </div>
        );
      }}
      renderResults={(context) => (
        <>
          <QuizResults
            items={context.result.items}
            controls={context}
            actions={restart}
            wording={{
              caption: context.result.natural > 1 ? "réponses naturelles" : "réponse naturelle",
              headline:
                context.result.natural === context.result.total
                  ? "Toutes vos réponses étaient naturelles."
                  : `${context.result.total - context.result.natural} ${
                      context.result.total - context.result.natural > 1 ? "réponses" : "réponse"
                    } à reformuler.`,
            }}
          />
          <ConversationThread
            turns={turns}
            people={people}
            answers={context.answers as Record<string, number>}
            upTo={turns.length - 1}
            current={null}
            typing={false}
            selectedCoach={0}
            onSelectCoach={() => {}}
            label="Conversation complète"
          />
        </>
      )}
    />
  );
}
