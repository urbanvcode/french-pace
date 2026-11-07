import {
  answerFromStored,
  answerToStored,
  toActivityQuizQuestion,
  type ActivityQuizAnswer,
  type ActivityQuizGrade,
  type ActivityQuizQuestion,
  type PublicActivityQuestion,
} from "@/components/flashcards/activity-quiz";
import type { QuizSnapshot } from "@/components/quiz-system/quiz-session";
import { toReviewItem, type ReviewItem } from "@/components/quiz-system/results";
import type { InteractiveQuestion } from "@/lib/interactive-practice";
import { fromActivityQuestion, type ActivityQuestion } from "@/lib/quiz/activity-adapter";
import { analyseItem, unreadableQuestion } from "@/lib/quiz/answer-analysis";

/**
 * A practice session on the quiz shell, with no React and no fetch. The two routes keep what they
 * have always sent, and this browser keeps the record it has always kept under the same key, so a
 * session started on the old screen opens here, and the other way round.
 */
export type PublicQuestion = InteractiveQuestion & {
  id: string;
  questionType?: string;
  question: string;
  questionEnglish?: string;
  errorSpan?: string;
  options: string[];
  optionsEnglish?: string[];
};

export type Feedback = {
  attemptId?: string;
  questionRevision?: string;
  attemptNumber?: number;
  firstAttemptCorrect?: boolean;
  verdict?: "correct" | "partial" | "incorrect";
  correctionNote?: string;
  correctionWords?: string[];
  mistakeText?: string;
  expectedAnswer?: string;
  correctedSentence?: string;
  correctedQuestion?: PublicQuestion;
  correct: boolean;
  correctIndex: number;
  explanation: string;
  explanationEnglish?: string;
  score: number;
  answered: number;
  total: number;
};

export type PracticeResponse = { choice: number; responseText?: string; feedback: Feedback };

export type PracticeRestored = {
  recorded: Record<string, PracticeResponse>;
  attempts: Record<string, PracticeResponse[]>;
  index: number;
  responseText: string;
  choice: number | null;
  feedback: Feedback | null;
  finished: boolean;
  updatedAt?: string;
};

export type PracticeCursor = {
  index: number;
  responseText: string;
  choice: number | null;
  finished: boolean;
  draft: boolean;
  attemptCount?: number;
};

export type PracticeSession = { id: string; questions: PublicQuestion[]; restored?: PracticeRestored };

export type PracticeQuizAnswer = ActivityQuizAnswer;
/** The shell's grade, with what the route said about this try: the diagnosis and the record need it. */
export type PracticeGrade = ActivityQuizGrade & { feedback: Feedback };

export const toPracticeQuestions = (questions: PublicQuestion[], options: { parallelOptions?: boolean } = {}) =>
  questions.map((question, index) => toActivityQuizQuestion(question as unknown as PublicActivityQuestion, index, options));

/** What the answer route takes for this answer. */
export function responseFor(question: ActivityQuizQuestion, answer: PracticeQuizAnswer): { answer?: number; responseText?: string } {
  if (question.kind === "choice") return { answer: answer as number };
  return { responseText: answerToStored(question, answer) };
}

/** A stored try as the renderer's answer. A choice is stored by position, the rest as text. */
function answerOf(question: ActivityQuizQuestion, response: Pick<PracticeResponse, "choice" | "responseText">) {
  if (question.kind === "choice" && response.choice >= 0 && response.choice < question.options.length) return response.choice;
  return answerFromStored(question, response.responseText);
}

export function gradeFromFeedback(question: ActivityQuizQuestion, feedback: Feedback): PracticeGrade {
  const base = {
    verdict: feedback.verdict ?? (feedback.correct ? ("correct" as const) : ("incorrect" as const)),
    why: feedback.explanation,
    ...(feedback.explanationEnglish ? { whyEnglish: feedback.explanationEnglish } : {}),
    feedback,
  };
  const corrected = feedback.correctedQuestion;
  switch (question.kind) {
    case "choice":
      return { ...base, correctIndex: feedback.correctIndex };
    case "match":
      return { ...base, ...(corrected?.pairs ? { pairs: corrected.pairs.map(({ left, right }) => ({ left, right })) } : {}) };
    case "gapText":
      return {
        ...base,
        ...(corrected?.gaps ? { correct: Object.fromEntries(corrected.gaps.map((gap) => [gap.id, gap.correctIndex])) } : {}),
      };
    case "build": {
      const answer = feedback.expectedAnswer || feedback.correctedSentence;
      return { ...base, ...(answer ? { answer } : {}) };
    }
    case "legacyTyped":
      return {
        ...base,
        ...(feedback.expectedAnswer ? { expectedAnswer: feedback.expectedAnswer } : {}),
        ...(corrected?.blanks?.length
          ? { blanks: corrected.blanks.flatMap((blank) => (blank.expectedAnswer ? [{ id: blank.id, expectedAnswer: blank.expectedAnswer }] : [])) }
          : {}),
      };
    default:
      return base;
  }
}

/**
 * What the shell opens on. Every recorded try shows its correction, apart from the question the
 * learner had asked to try again: it opens on its draft, and its last try stays in the record.
 */
export function snapshotFromRestored(
  questions: ActivityQuizQuestion[],
  restored: PracticeRestored,
  extra: { drafts?: Record<string, PracticeQuizAnswer>; flags?: string[] } = {},
): Partial<QuizSnapshot<PracticeQuizAnswer, PracticeGrade>> {
  const answers: Record<string, PracticeQuizAnswer> = {};
  const grades: Record<string, PracticeGrade> = {};
  const attempts: Record<string, number> = {};
  for (const question of questions) {
    const saved = restored.recorded[question.id];
    const tries = restored.attempts[question.id]?.length ?? (saved ? 1 : 0);
    if (saved) {
      const answer = answerOf(question, saved);
      if (answer !== undefined) answers[question.id] = answer;
      grades[question.id] = gradeFromFeedback(question, saved.feedback);
      attempts[question.id] = Math.max(tries - 1, 0);
    } else if (extra.drafts?.[question.id] !== undefined) answers[question.id] = extra.drafts[question.id];
  }
  const current = questions[restored.index];
  if (current && !restored.feedback && !restored.finished && current.kind !== "legacyTyped") {
    if (grades[current.id]) {
      delete grades[current.id];
      delete answers[current.id];
      attempts[current.id] = restored.attempts[current.id]?.length ?? 1;
    }
    const draft =
      (extra.drafts?.[current.id] as PracticeQuizAnswer | undefined) ??
      answerOf(current, { choice: restored.choice ?? -1, responseText: restored.responseText });
    if (draft !== undefined) answers[current.id] = draft;
  }
  return { answers, grades, attempts, index: restored.index, flags: extra.flags ?? [] };
}

/* ---- The record kept in this browser ---- */

export type LocalPractice = PracticeRestored & {
  savedAt?: number;
  session: { id: string; questions: PublicQuestion[] };
  /** Newer than the old screen, which ignores them: unfinished answers by question, and the marks. */
  drafts?: Record<string, PracticeQuizAnswer>;
  flags?: string[];
};

/** The record, or null if it can't be read or doesn't fit its own questions. */
export function readLocalPractice(text: string | null): LocalPractice | null {
  try {
    const saved = JSON.parse(text || "null");
    if (
      !saved?.session?.id ||
      !Array.isArray(saved.session.questions) ||
      !Number.isInteger(saved.index) ||
      saved.index < 0 ||
      saved.index >= saved.session.questions.length
    )
      return null;
    const recorded: Record<string, PracticeResponse> = saved.recorded || {};
    return {
      ...saved,
      responseText: saved.responseText || "",
      choice: saved.choice ?? null,
      feedback: saved.feedback || null,
      recorded,
      attempts: saved.attempts || Object.fromEntries(Object.entries(recorded).map(([id, answer]) => [id, [answer]])),
      finished: !!saved.finished,
    };
  } catch {
    return null;
  }
}

/**
 * The server's snapshot wins, unless this browser holds a newer draft of the very same state: same
 * session, same answers, nothing corrected or finished since.
 */
export function withNewerLocalDraft(data: PracticeSession, local: LocalPractice | null): PracticeSession {
  const restored = data.restored;
  if (!restored || !local) return data;
  const sameAnswers =
    Object.keys(local.recorded).length === Object.keys(restored.recorded).length &&
    Object.entries(restored.recorded).every(([id, answer]) => answer.feedback.attemptId === local.recorded[id]?.feedback?.attemptId);
  const newer =
    local.session.id === data.id &&
    !local.feedback &&
    !local.finished &&
    sameAnswers &&
    (local.savedAt ?? 0) > Date.parse(restored.updatedAt || "") &&
    local.index < data.questions.length;
  if (!newer) return data;
  return {
    ...data,
    restored: {
      ...restored,
      index: local.index,
      responseText: local.responseText,
      choice: local.choice,
      feedback: null,
      finished: false,
    },
  };
}

/** Where the learner is, as the old screen kept it: the current question's answer, as stored values. */
export function currentOf(
  questions: ActivityQuizQuestion[],
  snapshot: Pick<QuizSnapshot<PracticeQuizAnswer, PracticeGrade>, "answers" | "grades" | "index">,
) {
  const question = questions[snapshot.index];
  const answer = question ? snapshot.answers[question.id] : undefined;
  const stored = question && answer !== undefined ? responseFor(question, answer) : {};
  return {
    index: snapshot.index,
    responseText: stored.responseText ?? "",
    choice: stored.answer ?? null,
    feedback: question ? (snapshot.grades[question.id]?.feedback ?? null) : null,
  };
}

/** The studio route refuses a cursor that doesn't count the tries it has seen. */
export const attemptCountOf = (recorded: Record<string, PracticeResponse>) =>
  Object.values(recorded).reduce((sum, response) => sum + (response.feedback.attemptNumber || 1), 0);

/* ---- Results ---- */

export const firstTryCount = (recorded: Record<string, PracticeResponse>) =>
  Object.values(recorded).filter((response) => response.feedback.firstAttemptCorrect ?? response.feedback.correct).length;

/**
 * The results' rows, through the same analysis as the page of answers. The key here is only what the
 * route already sent back with each correction, so nothing is new to this browser and no call is made.
 */
export function practiceReviewItems(questions: PublicQuestion[], recorded: Record<string, PracticeResponse>): ReviewItem[] {
  return questions.map((question, index) => {
    const number = index + 1;
    const id = question.id || `q${index}`;
    const saved = recorded[id];
    // Never answered, such as an old typed question: there's no key here, and nothing to compare.
    if (!saved)
      return {
        ...toReviewItem(unreadableQuestion(id, number)),
        prompt: question.question,
        instruction: question.instruction ?? null,
        sourceText: question.sourceText ?? null,
        section: (question as { section?: string }).section ?? null,
        verdict: "not_recorded",
        body: { kind: "sentence", yours: null, expected: null, others: [], compared: false },
      };
    const feedback = saved.feedback;
    try {
      const corrected = feedback.correctedQuestion;
      const full = {
        ...question,
        ...corrected,
        id,
        question: question.question,
        options: question.options ?? [],
        correctIndex: feedback.correctIndex ?? question.options?.length ?? 0,
        expectedAnswer: feedback.expectedAnswer ?? corrected?.expectedAnswer,
        explanation: feedback.explanation ?? "",
        explanationEnglish: feedback.explanationEnglish,
      } as unknown as ActivityQuestion;
      return toReviewItem(
        analyseItem({
          item: fromActivityQuestion(full),
          number,
          raw: { index: saved.choice >= 0 ? saved.choice : null, text: saved.responseText },
          graded: feedback.verdict ?? (feedback.correct ? "correct" : "incorrect"),
          stored: feedback.correctionNote ? { explanation: feedback.correctionNote } : undefined,
        }),
      );
    } catch {
      return { ...toReviewItem(unreadableQuestion(id, number)), prompt: question.question };
    }
  });
}
