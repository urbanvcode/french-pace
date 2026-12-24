// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  FormatFeedbackView,
  FormatQuestionView,
  QuizConflictError,
  QuizResults,
  QuizShell,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type FormatAnswer,
  type FormatGrade,
  type FormatQuestionData,
  type QuizAdapter,
  type QuizQuestionContext,
  type QuizSnapshot,
  type Onward,
  type QuizViewChange,
} from "@/components/quiz-system";
import { post } from "@/components/ui";
import { ControlLink } from "@/components/ui/ControlButton";
import { TrainTaskIcon, iconSize } from "@/components/ui/icons";
import s from "./ActivityQuiz.module.css";
import type { ReviewItem } from "@/components/quiz-system/results";
import type { ActivityResults } from "@/lib/schedule/activity-results";
import type { SkillId } from "@/lib/skill-appearance";
import {
  activityDraftKey,
  activityIsAnswered,
  activityKeyAnswer,
  activityViewKey,
  answersFromStored,
  readActivityDraft,
  readActivityView,
  responsesFor,
  toActivityQuizQuestion,
  type ActivityQuizAnswer,
  type ActivityQuizGrade,
  type ActivityQuizQuestion,
  type PublicActivityQuestion,
} from "./activity-quiz";

const endpoint = "/api/scheduled-activities";

export type ActivityQuizAttempt = {
  id: string;
  status: string;
  revision: number;
  responses: Record<string, string>;
  results?: ActivityResults | null;
  feedback?: unknown;
  exercise: unknown;
};
type Result = { results: ActivityResults | null; nextStep?: string };
type Adapter = QuizAdapter<ActivityQuizQuestion, ActivityQuizAnswer, ActivityQuizGrade, Result>;

const nextStepOf = (feedback: unknown) => {
  const next = (feedback as { nextStep?: unknown } | null | undefined)?.nextStep;
  return typeof next === "string" ? next : undefined;
};

function createAdapter(
  attempt: ActivityQuizAttempt,
  questions: ActivityQuizQuestion[],
  live: RefObject<{
    onNotice: (message: string) => void;
    onCorrect: () => Promise<ActivityQuizAttempt>;
    onSaved?: (responses: Record<string, string>, revision: number) => void;
  }>,
  part?: string,
) {
  const own = part === undefined ? attempt.id : `${attempt.id}:${part}`;
  const draftKey = activityDraftKey(own);
  const viewKey = activityViewKey(own);
  let stored = attempt.responses;
  let revision = attempt.revision;
  let saved = JSON.stringify(stored);
  let running: Promise<unknown> | null = null;
  let lastFailed = false;

  async function send(responses: Record<string, string>) {
    const json = JSON.stringify(responses);
    if (json === saved) return;
    try {
      const reply = await post<{ revision: number }>(endpoint, { action: "save", attemptId: attempt.id, responses, revision });
      revision = reply.revision;
      saved = json;
      stored = responses;
      live.current.onSaved?.(responses, revision);
      lastFailed = false;
      try {
        localStorage.removeItem(draftKey);
      } catch {}
    } catch (cause) {
      lastFailed = true;
      // The route says so in words: another tab saved first, or the attempt has ended since.
      if (cause instanceof Error && /autre onglet|ne peut plus être modifiée/u.test(cause.message))
        throw new QuizConflictError(cause.message);
      throw cause;
    }
  }

  const adapter: Adapter = {
    async load() {
      const opened = readActivityView(localStorageRead(viewKey));
      if (attempt.feedback)
        return {
          questions,
          saved: { answers: answersFromStored(questions, attempt.responses) },
          finished: {
            result: { results: attempt.results ?? null, nextStep: nextStepOf(attempt.feedback) },
            grades: attempt.results?.grades,
          },
        };
      // A copy kept in this browser means the last save never arrived: it wins, then goes to the server.
      const draft = attempt.status === "in_progress" ? readActivityDraft(localStorageRead(draftKey), questions) : null;
      const start = draft ? { ...attempt.responses, ...draft } : attempt.responses;
      if (draft && JSON.stringify(start) !== saved) {
        live.current.onNotice("Copie locale récupérée.");
        running = send(start).catch(() => {});
      }
      return {
        questions,
        saved: { answers: answersFromStored(questions, start), index: opened.index, flags: opened.flags },
      };
    },
    save(snapshot: QuizSnapshot<ActivityQuizAnswer, ActivityQuizGrade>) {
      const job = (async () => {
        await running;
        const responses = responsesFor(questions, snapshot.answers, stored);
        localStorageWrite(viewKey, JSON.stringify({ readingIndex: snapshot.index, flags: snapshot.flags }));
        // Safe here first, so a closed tab or a lost reply can't take an answer with it.
        if (JSON.stringify(responses) !== saved && !localStorageWrite(draftKey, JSON.stringify(responses)))
          live.current.onNotice("Copie locale indisponible : enregistrement en cours.");
        await send(responses);
      })();
      running = job.catch(() => {});
      return job;
    },
    async grade() {
      throw new Error("Cette pratique se corrige à la fin.");
    },
    async finish() {
      const done = await live.current.onCorrect();
      return {
        result: { results: done.results ?? null, nextStep: nextStepOf(done.feedback) },
        grades: done.results?.grades,
      };
    },
  };
  return {
    adapter,
    /** Waits for anything still being saved. Throws if the last save failed, so nothing moves on without it. */
    async flush() {
      await running;
      if (lastFailed) throw new Error("Vos dernières réponses ne sont pas enregistrées. Réessayez avant de continuer.");
    },
  };
}

function localStorageRead(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function localStorageWrite(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Tells the screen around the quiz what was corrected, once it shows. */
function Tell({ review, to }: { review: ReviewItem[]; to?: (review: ReviewItem[]) => void }) {
  useEffect(() => to?.(review), [review, to]);
  return null;
}

/**
 * The questions of a reading, listening or interactive activity on the shared quiz shell, and their
 * results. Give it a new `key` to start again from the attempt it is given. Its answers stay as
 * today's strings on the server, in this browser while they are being sent.
 */
export default function ActivityQuiz({
  attempt,
  skill,
  parallelOptions,
  analysis,
  flush,
  onCorrect,
  onNotice,
  onView,
  proofFor,
  textFor,
  onClue,
  open,
  onOpen,
  onReviewed,
  part,
  onSaved,
  onward,
  finishLabel = "Corriger mon quiz",
}: {
  /** This quiz is one part of its attempt, such as one text of a long reading: it keeps its own place and draft. */
  part?: string;
  /** What the server now holds, for a screen with several quizzes on one attempt. */
  onSaved?: (responses: Record<string, string>, revision: number) => void;
  /** The way on from the results, such as the next text. */
  onward?: Onward;
  finishLabel?: string;
  /** Which correction is open, when the screen follows it: a reading lights its proof in the text. */
  open?: string | null;
  onOpen?: (id: string | null) => void;
  /** The corrected questions, once there are any. */
  onReviewed?: (review: ReviewItem[]) => void;
  /** What proves an answer: who said it in a listening, the words of the text in a reading. */
  proofFor?: (evidence: ReviewItem["evidence"]) => ReactNode;
  /** The one text a question is about, for its detailed explanation. */
  textFor?: (item: ReviewItem) => string | undefined;
  /** The words that settle a question saved without its proof, once an explanation has found them. */
  onClue?: (id: string, clue: string) => void;
  attempt: ActivityQuizAttempt;
  skill: SkillId;
  /** Grammar answers can be two rules in one line. */
  parallelOptions: boolean;
  analysis: boolean;
  flush: RefObject<(() => Promise<void>) | null>;
  onCorrect: () => Promise<ActivityQuizAttempt>;
  onNotice: (message: string) => void;
  onView: (view: QuizViewChange) => void;
}) {
  const live = useRef({ onCorrect, onNotice, onSaved });
  // The corrected questions, for the proof beside a question opened again from the results.
  const reviewed = useRef<ReviewItem[]>(attempt.results?.review ?? []);
  useEffect(() => {
    live.current = { onCorrect, onNotice, onSaved };
  });
  const [{ adapter, flush: flushSaves }, questions] = useMemo(() => {
    const stored = (attempt.exercise as { questions: PublicActivityQuestion[] }).questions;
    const parts = [...new Set(stored.flatMap((question) => (question.section ? [question.section] : [])))];
    const list = stored.map((question, index) =>
      toActivityQuizQuestion(
        // Each renderer shows the section it is given.
        question.section ? { ...question, section: `Partie ${parts.indexOf(question.section) + 1} · ${question.section}` } : question,
        index,
        { parallelOptions },
      ),
    );
    return [createAdapter(attempt, list, live, part), list] as const;
    // One attempt, one adapter: the shell's `key` changes when it should start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt.id, part]);
  useEffect(() => {
    flush.current = flushSaves;
    return () => {
      flush.current = null;
    };
  }, [flush, flushSaves]);

  return (
    <QuizShell<ActivityQuizQuestion, ActivityQuizAnswer, ActivityQuizGrade, Result>
      mode="practice-batch"
      adapter={adapter}
      label="Votre pratique"
      look="stage"
      skill={skill}
      finishLabel={finishLabel}
      isAnswered={(question, answer) =>
        question.kind === "build"
          ? Array.isArray(answer) && answer.length > 0
          : activityIsAnswered(question, answer)
      }
      keyAnswer={activityKeyAnswer}
      numbersApply={(question) => question.kind === "choice"}
      onViewChange={onView}
      renderQuestion={(context) =>
        context.question.kind === "choice" ? (
          <ChoiceQuestion
            {...(context as unknown as QuizQuestionContext<ChoiceQuestionData, number, ChoiceGrade>)}
          />
        ) : (
          <FormatQuestionView
            {...(context as unknown as QuizQuestionContext<FormatQuestionData, FormatAnswer, FormatGrade>)}
          />
        )
      }
      renderFeedback={({ question, answer, grade }) => (
        <div className={s.feedback}>
          {proofFor?.(reviewed.current.find((item) => item.id === question.id)?.evidence)}
          {question.kind === "choice" ? (
            <ChoiceFeedback grade={grade as ChoiceGrade} answer={answer as number | undefined} />
          ) : (
            <FormatFeedbackView question={question} answer={answer as FormatAnswer | undefined} grade={grade as FormatGrade} />
          )}
        </div>
      )}
      renderResults={(context) => {
        reviewed.current = context.result.results?.review ?? [];
        const missed = (context.result.results?.review ?? []).filter((item) => context.result.results?.grades[item.id]?.verdict === "incorrect").length;
        return (
        <>
        <Tell review={reviewed.current} to={onReviewed} />
        <QuizResults
          items={context.result.results?.review ?? []}
          controls={context}
          nextStep={context.result.nextStep}
          proofFor={proofFor && ((item) => proofFor(item.evidence))}
          textFor={textFor}
          onClue={onClue}
          englishFor={(item) => context.result.results?.grades[item.id]?.whyEnglish}
          analysisAttempt={analysis ? { source: "activity", id: attempt.id } : undefined}
          open={open}
          onOpen={onOpen}
          onward={onward}
          footNote={missed > 0 && (missed === 1 ? "Votre erreur revient demain." : `Vos ${missed} erreurs reviennent demain.`)}
          actions={missed > 0 && (
            <ControlLink variant="icon" size="row" tooltip="Mes erreurs" href="/mes-erreurs"><TrainTaskIcon size={iconSize.md} aria-hidden="true" /></ControlLink>
          )}
        />
        </>
        );
      }}
    />
  );
}
