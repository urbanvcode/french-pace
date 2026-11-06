"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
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
  type QuizViewChange,
} from "@/components/quiz-system";
import { post } from "@/components/ui";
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
import s from "./ScheduledActivities.module.css";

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
  }>,
) {
  const draftKey = activityDraftKey(attempt.id);
  const viewKey = activityViewKey(attempt.id);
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

/**
 * The questions of a reading, listening or interactive activity on the shared quiz shell, and their
 * results. Give it a new `key` to start again from the attempt it is given. Its answers stay as
 * today's strings on the server, in this browser while they are being sent.
 */
export default function ActivityQuiz({
  attempt,
  skill,
  parallelOptions,
  assist,
  analysis,
  flush,
  onCorrect,
  onNotice,
  onView,
}: {
  attempt: ActivityQuizAttempt;
  skill: SkillId;
  /** Grammar answers can be two rules in one line. */
  parallelOptions: boolean;
  /** Translations and hints on the question. A recall stays without them until the learner asks. */
  assist: boolean;
  analysis: boolean;
  flush: RefObject<(() => Promise<void>) | null>;
  onCorrect: () => Promise<ActivityQuizAttempt>;
  onNotice: (message: string) => void;
  onView: (view: QuizViewChange) => void;
}) {
  const live = useRef({ onCorrect, onNotice });
  useEffect(() => {
    live.current = { onCorrect, onNotice };
  });
  const [{ adapter, flush: flushSaves }, questions] = useMemo(() => {
    const list = (attempt.exercise as { questions: PublicActivityQuestion[] }).questions.map((question, index) =>
      toActivityQuizQuestion(question, index, { parallelOptions }),
    );
    return [createAdapter(attempt, list, live), list] as const;
    // One attempt, one adapter: the shell's `key` changes when it should start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt.id]);
  useEffect(() => {
    flush.current = flushSaves;
    return () => {
      flush.current = null;
    };
  }, [flush, flushSaves]);

  const sections = [...new Set(questions.flatMap((question) => (question.prompt.section ? [question.prompt.section] : [])))];

  return (
    <QuizShell<ActivityQuizQuestion, ActivityQuizAnswer, ActivityQuizGrade, Result>
      mode="practice-batch"
      adapter={adapter}
      label="Votre pratique"
      skill={skill}
      finishLabel="Corriger mon quiz"
      isAnswered={activityIsAnswered}
      keyAnswer={activityKeyAnswer}
      onViewChange={onView}
      renderQuestion={(context) => {
        const { section } = context.question.prompt;
        return (
          <>
            {section && (
              <div className={s.sectionLabel} data-activity-section>
                Partie {sections.indexOf(section) + 1} · {section}
              </div>
            )}
            {context.question.kind === "choice" ? (
              <ChoiceQuestion
                {...(context as unknown as QuizQuestionContext<ChoiceQuestionData, number, ChoiceGrade>)}
                assist={assist}
              />
            ) : (
              <FormatQuestionView
                {...(context as unknown as QuizQuestionContext<FormatQuestionData, FormatAnswer, FormatGrade>)}
                assist={assist}
              />
            )}
          </>
        );
      }}
      renderFeedback={({ question, answer, grade }) =>
        question.kind === "choice" ? (
          <ChoiceFeedback grade={grade as ChoiceGrade} answer={answer as number | undefined} assist={assist} />
        ) : (
          <FormatFeedbackView question={question} answer={answer as FormatAnswer | undefined} grade={grade as FormatGrade} assist={assist} />
        )
      }
      renderResults={(context) => (
        <QuizResults
          items={context.result.results?.review ?? []}
          controls={context}
          nextStep={context.result.nextStep}
          analysisAttempt={analysis ? { source: "activity", id: attempt.id } : undefined}
        />
      )}
    />
  );
}
