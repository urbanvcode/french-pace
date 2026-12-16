// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizAttempt } from "@prisma/client-frenchprep-v4";
import type { ChoiceGrade } from "@/components/quiz-system/choice";
import type { QuizAdapter, QuizSnapshot } from "@/components/quiz-system/quiz-session";
import type { LessonQuizResults } from "@/lib/server/lesson-quiz-results";
import {
  lessonQuizKey,
  lettersFor,
  letterOf,
  toLessonGrade,
  toLessonQuizQuestion,
  writeLessonDraft,
  type LessonCorrection,
  type LessonQuizDraft,
  type LessonQuizQuestion,
  type PublicQuestion,
} from "./lesson-quiz";

export type LessonQuizResult = {
  results: LessonQuizResults | null;
  /** The stored attempt, which the page of answers opens. */
  attemptId: string | null;
  score: number | null;
  total: number | null;
};
export type LessonQuizSnapshot = QuizSnapshot<number, ChoiceGrade>;
export type LessonQuizAdapter = QuizAdapter<LessonQuizQuestion, number, ChoiceGrade, LessonQuizResult>;

export type LessonQuizStorage = { read: () => string | null; write: (value: string) => boolean };

type Deps = {
  lessonId: string;
  /** A series made by `/api/quiz/generate`: its id, or null for the lesson's own questions. */
  sessionId: string | null;
  questions: PublicQuestion[];
  /** What this browser kept, read before the quiz opened. */
  draft: LessonQuizDraft | null;
  post: <T>(url: string, body: unknown) => Promise<T>;
  get: <T>(url: string) => Promise<T>;
  storage: LessonQuizStorage;
  /** The clock beside the quiz. Its time and pause are kept with the answers. */
  clock: { seconds: () => number; stopped: () => boolean };
  onAttempt: (attempt: QuizAttempt) => void;
};

const emptySnapshot = (): LessonQuizSnapshot => ({ answers: {}, grades: {}, attempts: {}, flags: [], index: 0 });

export function localStorageFor(lessonId: string): LessonQuizStorage {
  const key = lessonQuizKey(lessonId);
  return {
    read() {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    write(value) {
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * The lesson quiz's data, as it was: each answer is checked at `/api/quiz` with its question id, the
 * whole attempt is written there at the end, and in between everything is kept in this browser, in the
 * same shape as before. The quiz grades as the learner answers, so a restored answer is checked again.
 */
export function createLessonQuizAdapter(deps: Deps) {
  const questions = deps.questions.map(toLessonQuizQuestion);
  let last: LessonQuizSnapshot = emptySnapshot();
  let finished = false;
  let attemptId: string | undefined;

  const persist = () =>
    deps.storage.write(
      writeLessonDraft({
        answers: last.answers,
        flags: last.flags,
        index: last.index,
        sessionId: deps.sessionId,
        questions: deps.sessionId ? deps.questions : undefined,
        elapsedSeconds: deps.clock.seconds(),
        stopped: deps.clock.stopped(),
        attemptId,
      }),
    );

  async function gradeOne(questionId: string, answer: number) {
    const letter = letterOf(answer);
    if (!letter) throw new Error("Choisissez d’abord une réponse.");
    const reply = await deps.post<{ question: LessonCorrection }>("/api/quiz", {
      lessonId: deps.lessonId,
      sessionId: deps.sessionId || undefined,
      answers: { [questionId]: letter },
      questionId,
    });
    return toLessonGrade(reply.question, answer);
  }

  /**
   * Names one try at writing this attempt. It stays the same when the same answers are sent again after
   * a lost reply, so the server saves one attempt; changed answers, or another run, get another name.
   */
  const nonce = globalThis.crypto.randomUUID();
  const requestKey = (kind: "finish" | "replace", answers: Record<string, string>) => {
    const text = JSON.stringify([kind, deps.sessionId, Object.entries(answers).sort(([a], [b]) => (a < b ? -1 : 1))]);
    let hash = 2166136261;
    for (let at = 0; at < text.length; at++) hash = Math.imul(hash ^ text.charCodeAt(at), 16777619) >>> 0;
    return `${nonce}.${hash.toString(36)}`;
  };

  const adapter: LessonQuizAdapter = {
    async load() {
      const draft = deps.draft;
      if (draft?.attemptId) {
        try {
          const reply = await deps.get<{ results: LessonQuizResults }>(
            `/api/quiz?attemptId=${encodeURIComponent(draft.attemptId)}`,
          );
          finished = true;
          attemptId = draft.attemptId;
          last = { ...emptySnapshot(), answers: draft.answers, grades: reply.results.grades };
          return {
            questions,
            saved: { answers: draft.answers, flags: draft.flags },
            finished: {
              result: { results: reply.results, attemptId: draft.attemptId, score: null, total: null },
              grades: reply.results.grades,
            },
          };
        } catch {
          // The attempt is gone: a clean quiz, not the finished answers with nothing to show for them.
        }
        return { questions, saved: null };
      }
      if (!draft) return { questions, saved: null };
      const grades: Record<string, ChoiceGrade> = {};
      await Promise.all(
        Object.entries(draft.answers).map(async ([id, answer]) => {
          try {
            grades[id] = await gradeOne(id, answer);
          } catch {
            // Left to the learner's own "Vérifier".
          }
        }),
      );
      last = { ...emptySnapshot(), answers: draft.answers, grades, flags: draft.flags, index: draft.index };
      return { questions, saved: { answers: draft.answers, grades, flags: draft.flags, index: draft.index } };
    },
    async save(snapshot) {
      last = snapshot;
      if (finished) return;
      if (!persist()) throw new Error("Cette page ne peut pas garder vos réponses sur cet appareil.");
    },
    grade({ questionId, answer }) {
      return gradeOne(questionId, answer);
    },
    async finish(snapshot) {
      last = snapshot;
      const sent = lettersFor(questions, snapshot.answers);
      const reply = await deps.post<{
        score: number;
        total: number;
        attempt?: QuizAttempt;
        results?: LessonQuizResults | null;
      }>("/api/quiz", {
        lessonId: deps.lessonId,
        answers: sent,
        sessionId: deps.sessionId || undefined,
        requestId: requestKey("finish", sent),
      });
      finished = true;
      attemptId = reply.attempt?.id;
      // Kept so that opening the page again shows these results, as the old screen did.
      persist();
      if (reply.attempt) deps.onAttempt(reply.attempt);
      return {
        result: { results: reply.results ?? null, attemptId: attemptId ?? null, score: reply.score, total: reply.total },
        grades: reply.results?.grades,
      };
    },
  };

  return {
    adapter,
    requestKey,
    /** Where the learner has got to. */
    snapshot: () => last,
    /** Writes the clock's time and pause with the answers: they change between saves. */
    touch() {
      if (!finished) persist();
    },
  };
}
