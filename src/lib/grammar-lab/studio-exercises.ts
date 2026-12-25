// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash } from "node:crypto";
import { db } from "../db";
import { STUDIO_LESSONS, type StudioLesson } from "./studio-fixtures";
import { studioQuizSnapshot } from "./studio-practice";
import { publicQuestion } from "../practice";
import {
  gradeInteractiveAnswer,
  interactiveExpectedAnswer,
  practiceIsTypedOnly,
} from "../interactive-practice";
import {
  correctedPracticeSentence,
  diagnosePracticeAnswer,
  gapModel,
} from "../practice-presentation";
import {
  quizRevision,
  QUIZ_GRADING_VERSION,
  type QuizAttemptEvent,
} from "../quiz-attempts";
import type { PracticeQuestion } from "../grammar";
import type {
  GrammarExerciseSet,
  GrammarExerciseTeachingSource,
} from "../generated-content";
import type { QuizDiagnosisContext } from "../quiz-diagnosis";
import { initialStudioExamples } from "./studio-examples";

export const STUDIO_SET = "studio-quiz-set";
export const STUDIO_ATTEMPT = "studio-quiz-attempt";
export type StudioExerciseData = Omit<GrammarExerciseSet, "questions"> & {
  questions: PracticeQuestion[];
  format: string;
  focus: string;
  provider: string;
  review: unknown;
  source: "prepared" | "generated";
};
type State = {
  events: QuizAttemptEvent[];
  reviewFlags?: {
    attemptId?: string;
    questionId: string;
    revision: string;
    reason: string;
    createdAt: string;
  }[];
  cursor?: {
    index: number;
    responseText: string;
    choice: number | null;
    finished: boolean;
    draft: boolean;
    attemptCount?: number;
  };
};
export function studioLesson(id: string) {
  const lesson = STUDIO_LESSONS.find((l) => l.id === id);
  if (!lesson) throw new Error("Notion Studio introuvable.");
  return lesson;
}
export async function resolveStudioLesson(id: string): Promise<StudioLesson> {
  const reference = STUDIO_LESSONS.find((l) => l.id === id);
  if (reference) return reference;
  const root = await db.grammarLabLesson.findUnique({
    where: { id: `studio:${id}` },
  });
  if (!root?.activeRevisionId) throw new Error("Leçon Studio introuvable.");
  const revision = await db.grammarLabRevision.findFirst({
    where: { id: root.activeRevisionId, lessonId: root.id },
  });
  if (!revision) throw new Error("Version de la leçon introuvable.");
  return JSON.parse(revision.contentJson) as StudioLesson;
}
export function studioRevisionId(lesson: StudioLesson) {
  return `studio-revision:${createHash("sha256").update(JSON.stringify(lesson)).digest("hex")}`;
}
export function studioTeachingSource(
  lesson: StudioLesson,
): GrammarExerciseTeachingSource {
  return {
    titleFrench: lesson.title,
    level: lesson.level,
    summaryFrench: lesson.introduction.definition,
    objectiveFrench: lesson.objective,
    ruleFrench: JSON.stringify({
      construction: lesson.construction,
      signals: lesson.signals,
      contrast: lesson.contrast,
      usage: lesson.usage,
    }),
    formula: lesson.construction.formulas
      .map((f) => `${f.label}: ${f.parts.join(" + ")}`)
      .join("; "),
    formationSteps: [lesson.construction],
    examples: [
      ...lesson.situation.dialogue.map((d) => ({
        french: d.sentence.text,
        english: d.sentence.english,
      })),
      ...initialStudioExamples(lesson).map((e) => ({
        french: e.sentence.text,
        english: e.sentence.english,
      })),
    ],
    commonMistakes: lesson.traps.items,
    pitfalls: lesson.signals.items,
    conjugationTables: lesson.construction.paradigm
      ? [lesson.construction.paradigm]
      : [],
  };
}
export async function ensureStudioRevision(
  lesson: StudioLesson,
  metadata: Record<string, unknown> = {},
) {
  const id = studioRevisionId(lesson),
    rootId = `studio:${lesson.id}`;
  await db.$transaction(async (tx) => {
    const root = await tx.grammarLabLesson.upsert({
      where: { id: rootId },
      create: {
        id: rootId,
        title: lesson.title,
        topic: lesson.id,
        level: lesson.level,
      },
      update: {},
    });
    if (!(await tx.grammarLabRevision.findUnique({ where: { id } }))) {
      const latest = await tx.grammarLabRevision.findFirst({
        where: { lessonId: rootId },
        orderBy: { number: "desc" },
      });
      await tx.grammarLabRevision.create({
        data: {
          id,
          lessonId: root.id,
          number: (latest?.number || 0) + 1,
          contentJson: JSON.stringify(lesson),
          metadataJson: JSON.stringify({
            system: "studio",
            contentHash: id,
            ...metadata,
          }),
        },
      });
    }
    await tx.grammarLabLesson.update({
      where: { id: rootId },
      data: { activeRevisionId: id },
    });
  });
  return id;
}
export async function initializeStudioExercises(lessonId: string) {
  const lesson = await resolveStudioLesson(lessonId),
    revisionId = await ensureStudioRevision(lesson),
    id = `studio-prepared:${revisionId.split(":")[1]}`;
  // Only built-in lessons have curated fallback material. New lessons create
  // their first quiz independently after the teaching has been saved.
  if (
    !lesson.practice.questions &&
    !STUDIO_LESSONS.some((l) => l.id === lesson.id)
  )
    return { setId: null, revisionId };
  const questions = lesson.practice.questions || [
    ...studioQuizSnapshot(lesson).full.values(),
  ];
  const data: StudioExerciseData = {
    titleFrench: lesson.practice.questions
      ? "Première mise en pratique"
      : "Série découverte",
    instructionsFrench: lesson.practice.questions ? "Les exercices de la leçon." : "Six façons de mettre cette notion en pratique.",
    questions,
    format: "mixed",
    focus: "",
    provider: "reference",
    review: { version: "prepared-v3", approved: true },
    source: "prepared",
  };
  await db.grammarLabSession.upsert({
    where: { id },
    create: {
      id,
      revisionId,
      mode: STUDIO_SET,
      checksJson: JSON.stringify(data),
      status: "ready",
    },
    update: {},
  });
  return { setId: id, revisionId };
}
export async function studioSet(id: string) {
  const row = await db.grammarLabSession.findFirst({
    where: { id, mode: STUDIO_SET },
    include: { revision: true },
  });
  if (!row || !row.revision.lessonId.startsWith("studio:"))
    throw new Error("Cette série n’existe plus dans le Studio.");
  return {
    ...row,
    data: JSON.parse(row.checksJson) as StudioExerciseData,
    lesson: JSON.parse(row.revision.contentJson) as StudioLesson,
  };
}
export async function saveStudioSet(
  lessonId: string,
  data: StudioExerciseData,
  requestId: string,
) {
  const lesson = await resolveStudioLesson(lessonId),
    revisionId = await ensureStudioRevision(lesson),
    id = `studio-generated:${requestId}`;
  const existing = await db.grammarLabSession.findUnique({ where: { id } });
  if (existing && existing.revisionId !== revisionId)
    throw new Error(
      "Cet identifiant de génération appartient à une autre version.",
    );
  return db.grammarLabSession.upsert({
    where: { id },
    create: {
      id,
      revisionId,
      mode: STUDIO_SET,
      checksJson: JSON.stringify(data),
      status: "ready",
    },
    update: {},
  });
}
export async function listStudioSets(lessonId: string, page = 0, search = "") {
  await resolveStudioLesson(lessonId);
  const where = {
    mode: STUDIO_SET,
    revision: { lessonId: `studio:${lessonId}` },
    ...(search ? { checksJson: { contains: search } } : {}),
  };
  const [rows, total] = await Promise.all([
    db.grammarLabSession.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: page * 10,
      take: 10,
      include: { revision: { select: { number: true } } },
    }),
    db.grammarLabSession.count({ where }),
  ]);
  const sets = await Promise.all(
    rows.map(async (row) => {
      const data = JSON.parse(row.checksJson) as StudioExerciseData;
      const attempts = await db.grammarLabSession.findMany({
        where: {
          mode: STUDIO_ATTEMPT,
          stepId: row.id,
          answersJson: { contains: '"questionId"' },
        },
        orderBy: { updatedAt: "desc" },
        take: 1,
      });
      return {
        id: row.id,
        title: data.titleFrench,
        format: data.format,
        focus: data.focus,
        source: data.source,
        count: data.questions.length,
        createdAt: row.createdAt.toISOString(),
        revisionId: row.revisionId,
        revisionNumber: row.revision.number,
        latestAttempt: attempts[0]
          ? attemptSummary(attempts[0], data.questions.length)
          : null,
      };
    }),
  );
  return { sets, total, page };
}
function stateOf(value: string): State {
  const data = JSON.parse(value);
  return {
    events: data.events || [],
    cursor: data.cursor,
    reviewFlags: data.reviewFlags,
  };
}
function attemptSummary(
  row: {
    id: string;
    answersJson: string;
    checksJson: string;
    status: string;
    createdAt: Date;
    updatedAt: Date;
  },
  total: number,
) {
  const snapshot = JSON.parse(row.checksJson) as StudioExerciseData;
  total = snapshot.questions.length;
  const state = stateOf(row.answersJson),
    latest = new Map<string, QuizAttemptEvent>(),
    first = new Map<string, QuizAttemptEvent>();
  for (const e of state.events) {
    latest.set(e.questionId, e);
    if (!first.has(e.questionId)) first.set(e.questionId, e);
  }
  return {
    id: row.id,
    format: snapshot.format,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    answered: latest.size,
    total,
    score: [...latest.values()].filter((e) => e.correct).length,
    firstScore: [...first.values()].filter((e) => e.correct).length,
  };
}
export async function listStudioAttempts(
  setId: string,
  page = 0,
  status: "all" | "active" | "completed" = "all",
) {
  const set = await studioSet(setId);
  const where = {
    mode: STUDIO_ATTEMPT,
    stepId: setId,
    answersJson: { contains: '"questionId"' },
    ...(status !== "all" ? { status } : {}),
  };
  const [rows, total] = await Promise.all([
    db.grammarLabSession.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: page * 10,
      take: 10,
    }),
    db.grammarLabSession.count({ where }),
  ]);
  return {
    attempts: rows.map((r) => attemptSummary(r, set.data.questions.length)),
    total,
    page,
  };
}
function feedback(
  q: PracticeQuestion,
  e: QuizAttemptEvent,
  events: QuizAttemptEvent[],
  total: number,
) {
  const diagnosis = diagnosePracticeAnswer(
      q,
      e.answer,
      e.responseText,
      e.verdict,
    ),
    same = events.filter((v) => v.questionId === q.id),
    latest = new Map(events.map((v) => [v.questionId, v]));
  const choiceRule =
    !q.responseType || q.responseType === "choice"
      ? q.feedbackRules?.find(
          (rule) => rule.answer === q.options[e.answer ?? -1],
        )
      : undefined;
  return {
    attemptId: e.id,
    questionRevision: e.questionRevision,
    attemptNumber: same.length,
    firstAttemptCorrect: same[0].correct,
    correct: e.correct,
    verdict: e.verdict,
    correctIndex: q.correctIndex,
    expectedAnswer:
      q.responseType === "text" ? gapModel(q) : interactiveExpectedAnswer(q),
    correctedSentence: correctedPracticeSentence(q),
    correctedQuestion: q,
    explanation: choiceRule?.explanation || diagnosis.explanation,
    explanationEnglish:
      choiceRule?.explanationEnglish || diagnosis.explanationEnglish,
    mistakeText: "mistakeText" in diagnosis ? diagnosis.mistakeText : undefined,
    total,
    answered: latest.size,
    score: [...latest.values()].filter((v) => v.correct).length,
  };
}
export async function loadStudioAttempt(id: string) {
  const row = await db.grammarLabSession.findFirst({
    where: { id, mode: STUDIO_ATTEMPT },
    include: { revision: true },
  });
  if (!row || !row.revision.lessonId.startsWith("studio:"))
    throw new Error("Cette séance n’existe plus dans le Studio.");
  const data = JSON.parse(row.checksJson) as StudioExerciseData,
    state = stateOf(row.answersJson),
    full = new Map<string, PracticeQuestion>(
      data.questions.map((q) => [q.id, q]),
    );
  return {
    row,
    data,
    state,
    full,
    lesson: JSON.parse(row.revision.contentJson) as StudioLesson,
  };
}
export async function studioAttemptView(id: string) {
  const { row, data, state, full } = await loadStudioAttempt(id);
  const recorded: Record<string, unknown> = {},
    attempts: Record<string, unknown[]> = {};
  for (const [eventIndex, e] of state.events.entries()) {
    const q = full.get(e.questionId);
    if (!q) continue;
    const response = {
      choice: e.answer ?? -1,
      responseText: e.responseText || "",
      feedback: feedback(
        q,
        e,
        state.events.slice(0, eventIndex + 1),
        full.size,
      ),
    };
    recorded[q.id] = response;
    (attempts[q.id] ??= []).push(response);
  }
  const index = Math.min(state.cursor?.index || 0, full.size - 1),
    current = data.questions[index],
    response = state.events.filter((e) => e.questionId === current.id).at(-1),
    draft = state.cursor?.draft;
  return {
    id: row.id,
    questions: data.questions.map(publicQuestion),
    restored: {
      updatedAt: row.updatedAt.toISOString(),
      recorded,
      attempts,
      index,
      responseText: draft
        ? state.cursor?.responseText || ""
        : response?.responseText || "",
      choice: draft
        ? (state.cursor?.choice ?? null)
        : (response?.answer ?? null),
      feedback:
        !draft && response
          ? feedback(current, response, state.events, full.size)
          : null,
      finished: state.cursor?.finished ?? row.status === "completed",
    },
  };
}
export async function startStudioAttempt(
  setId: string,
  sessionId?: string,
  replay = false,
  format = "all",
  review = false,
) {
  const set = await studioSet(setId);
  if (sessionId) {
    const attempt = await loadStudioAttempt(sessionId);
    if (attempt.row.stepId !== setId)
      throw new Error("Séance étrangère à cette série.");
    const view = await studioAttemptView(sessionId);
    if (review && attempt.row.status === "completed")
      view.restored.finished = true;
    return view;
  }
  const formatMap: Record<string, string> = {
    gap: "typed_gap",
    order: "sentence_builder",
    choice: "choice",
    matching: "matching",
    transform: "transform",
    repair: "repair",
  };
  if (format !== "all" && !formatMap[format])
    throw new Error("Format introuvable.");
  const snapshot = {
    ...set.data,
    questions:
      format === "all"
        ? set.data.questions
        : set.data.questions.filter(
            (q) => q.practiceFormat === formatMap[format],
          ),
    format: format === "all" ? set.data.format : formatMap[format],
  };
  if (!snapshot.questions.length)
    throw new Error("Cette série ne contient pas ce format.");
  if (!replay) {
    const active = await db.grammarLabSession.findMany({
      where: { mode: STUDIO_ATTEMPT, stepId: setId, status: "active" },
      orderBy: { updatedAt: "desc" },
      take: 30,
    });
    const same = active.find(
      (a) =>
        (JSON.parse(a.checksJson) as StudioExerciseData).format ===
        snapshot.format,
    );
    if (same) return studioAttemptView(same.id);
  }
  const row = await db.grammarLabSession.create({
    data: {
      revisionId: set.revisionId,
      mode: STUDIO_ATTEMPT,
      stepId: setId,
      checksJson: JSON.stringify(snapshot),
      answersJson: JSON.stringify({ events: [] }),
      status: "active",
    },
  });
  return studioAttemptView(row.id);
}
/** Every question has an answer, apart from old typed ones, which can only be read. */
function studioAttemptDone(
  questions: PracticeQuestion[],
  events: QuizAttemptEvent[],
) {
  const answered = new Set(events.map((e) => e.questionId));
  return questions.every((q) => answered.has(q.id) || practiceIsTypedOnly(q));
}
export async function answerStudioAttempt(
  id: string,
  questionId: string,
  answer?: number,
  responseText?: string,
) {
  return db.$transaction(async (tx) => {
    const row = await tx.grammarLabSession.findFirst({
      where: { id, mode: STUDIO_ATTEMPT },
    });
    if (!row) throw new Error("Séance introuvable.");
    const data = JSON.parse(row.checksJson) as StudioExerciseData,
      q = data.questions.find((q) => q.id === questionId);
    if (!q) throw new Error("Question étrangère à cette séance.");
    const state = stateOf(row.answersJson),
      correct = gradeInteractiveAnswer(q, answer, responseText),
      event: QuizAttemptEvent = {
        id: crypto.randomUUID(),
        questionId,
        questionRevision: await quizRevision(q),
        createdAt: new Date().toISOString(),
        answer,
        responseText,
        correct,
        verdict: correct ? "correct" : "incorrect",
        gradingVersion: QUIZ_GRADING_VERSION,
        questionSnapshot: q,
      };
    state.events.push(event);
    state.cursor = {
      index: data.questions.findIndex((q) => q.id === questionId),
      responseText: responseText || "",
      choice: answer ?? null,
      finished: false,
      draft: false,
    };
    const complete = studioAttemptDone(data.questions, state.events);
    await tx.grammarLabSession.update({
      where: { id },
      data: {
        answersJson: JSON.stringify(state),
        status: complete ? "completed" : "active",
      },
    });
    return feedback(q, event, state.events, data.questions.length);
  });
}
export async function saveStudioCursor(
  id: string,
  cursor: NonNullable<State["cursor"]>,
) {
  await db.$transaction(async (tx) => {
    const row = await tx.grammarLabSession.findFirst({
      where: { id, mode: STUDIO_ATTEMPT },
    });
    if (!row) return;
    const state = stateOf(row.answersJson),
      data = JSON.parse(row.checksJson) as StudioExerciseData;
    if (
      cursor.attemptCount !== undefined &&
      cursor.attemptCount !== state.events.length
    )
      return;
    if (cursor.index >= data.questions.length)
      throw new Error("Position invalide.");
    const done = studioAttemptDone(data.questions, state.events);
    state.cursor = { ...cursor, finished: cursor.finished && done };
    await tx.grammarLabSession.update({
      where: { id },
      data: {
        answersJson: JSON.stringify(state),
        // Only typed questions, which can only be read: ending it is the only thing left to do.
        ...(cursor.finished && done ? { status: "completed" } : {}),
      },
    });
  });
}
export async function deleteStudioRecord(id: string, kind: "set" | "attempt") {
  await db.$transaction(async (tx) => {
    const row = await tx.grammarLabSession.findFirst({
      where: { id, mode: kind === "set" ? STUDIO_SET : STUDIO_ATTEMPT },
    });
    if (!row) throw new Error("Élément Studio introuvable.");
    if (kind === "set")
      await tx.grammarLabSession.deleteMany({
        where: { mode: STUDIO_ATTEMPT, stepId: id },
      });
    await tx.grammarLabSession.delete({ where: { id } });
  });
}
export async function studioDiagnosisContext(
  id: string,
  questionId: string,
  attemptId?: string,
): Promise<{ context: QuizDiagnosisContext; revision: string }> {
  const { state, lesson } = await loadStudioAttempt(id),
    events = state.events.filter((e) => e.questionId === questionId),
    event = attemptId ? events.find((e) => e.id === attemptId) : events.at(-1);
  if (!event)
    throw new Error("Réponse enregistrée introuvable pour cette question.");
  return {
    revision: event.questionRevision,
    context: {
      question: event.questionSnapshot,
      answer: event.answer,
      responseText: event.responseText,
      correct: event.correct,
      lessonContext: JSON.stringify(studioTeachingSource(lesson)),
      level: lesson.level,
    },
  };
}
export async function flagStudioReview(
  id: string,
  questionId: string,
  revision: string,
  attemptId: string | undefined,
  reason: string,
) {
  await db.$transaction(async (tx) => {
    const row = await tx.grammarLabSession.findFirst({
      where: { id, mode: STUDIO_ATTEMPT },
    });
    if (!row) return;
    const state = stateOf(row.answersJson),
      flags = state.reviewFlags || [];
    if (flags.some((f) => f.revision === revision && f.attemptId === attemptId))
      return;
    state.reviewFlags = [
      ...flags,
      {
        questionId,
        revision,
        attemptId,
        reason,
        createdAt: new Date().toISOString(),
      },
    ];
    await tx.grammarLabSession.update({
      where: { id },
      data: { answersJson: JSON.stringify(state) },
    });
  });
}
