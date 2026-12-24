// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import type { GeneratedUnit } from "@/lib/competency-exam";
import { assessInteractiveAnswer, gapTally, tallyVerdict } from "@/lib/interactive-practice";
import { assessListeningTask } from "@/lib/listening-tasks";
import {
  acceptedGapAnswers,
  correctionPrompt,
  gapModel,
  repairConversationDuplicates,
  repairExplicitTransformation,
  repairTypedGap,
} from "@/lib/practice-presentation";
import type { PracticeQuestion } from "@/lib/grammar";
import { readQuizMeta } from "@/lib/quiz-attempts";
import { fromActivityQuestion, type ActivityQuestion } from "@/lib/quiz/activity-adapter";
import {
  analyseItem,
  countVerdicts,
  unreadableQuestion,
  type AnalysisDocument,
  type AnalysisQuestion,
  type AnalysisSource,
  type AnswerAnalysis,
  type RawAnswer,
  type StoredCorrection,
} from "@/lib/quiz/answer-analysis";
import { fromCompetencyUnit, fromQuizQuestionRow, fromReadingExamUnit } from "@/lib/quiz/exam-adapter";
import type { QuizItem } from "@/lib/quiz/schema";
import type { QuestionTarget } from "@/lib/quiz/targets";
import type { ExamUnit } from "@/lib/reading-exam";
import { isSet } from "@/lib/reading-set/progress";
import { balanceChoiceAnswers, type ActivityExercise } from "@/lib/schedule/activity-content";
import { readExercise } from "@/lib/schedule/read-exercise";
import { writingQuestions, type CategorisedCorrection } from "@/lib/quiz/writing-analysis";

export type AnalysisRefusal = "not_found" | "not_graded" | "no_questions" | "unreadable";

const refusalStatus: Record<AnalysisRefusal, number> = {
  not_found: 404,
  not_graded: 409,
  no_questions: 422,
  unreadable: 422,
};
const refusalMessage: Record<AnalysisRefusal, string> = {
  not_found: "Cette tentative n’existe plus.",
  not_graded: "Cette tentative n’est pas encore corrigée. L’analyse s’ouvrira une fois la correction faite.",
  no_questions: "Cette tentative n’a pas de réponses à analyser ici.",
  unreadable: "Le contenu de cette tentative n’a pas pu être relu.",
};

/** Why an attempt doesn't open. Says nothing about its content: no key, no evidence. */
export class AnalysisUnavailable extends Error {
  readonly status: number;
  constructor(readonly code: AnalysisRefusal) {
    super(refusalMessage[code]);
    this.status = refusalStatus[code];
  }
}

const parse = (json: string | null | undefined): unknown => {
  try {
    return JSON.parse(json || "null");
  } catch {
    return null;
  }
};
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** A question that throws stays one unreadable question; the others still open. */
function each<T>(
  list: T[],
  id: (entry: T, index: number) => string,
  build: (entry: T, number: number) => AnalysisQuestion | AnalysisQuestion[],
) {
  return list.flatMap((entry, index) => {
    try {
      return build(entry, index + 1);
    } catch {
      return [unreadableQuestion(id(entry, index), index + 1)];
    }
  });
}

function finish(
  head: Pick<AnswerAnalysis, "source" | "id" | "title" | "formatLabel" | "finishedAt">,
  documents: AnalysisDocument[],
  questions: AnalysisQuestion[],
): AnswerAnalysis {
  if (!questions.length) throw new AnalysisUnavailable("no_questions");
  return { ...head, documents, questions, counts: countVerdicts(questions) };
}

// Scheduled activities

const paragraphs = (id: string, text: string, speaker: string | null = null) =>
  text
    .split(/\n+/u)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph, index) => ({ id: `${id}-${index}`, speaker, text: paragraph }));

function activityDocuments(exercise: ActivityExercise): AnalysisDocument[] {
  if (exercise.format === "reading")
    return exercise.passages.map((passage, index) => ({
      id: `passage-${index}`,
      kind: "passage" as const,
      title: passage.title,
      blocks: paragraphs(`passage-${index}`, passage.text),
    }));
  if (exercise.format === "listening") {
    const names = new Map(exercise.speakers?.map((speaker) => [speaker.id, speaker.name]) ?? []);
    return [
      {
        id: "dialogue",
        kind: "dialogue" as const,
        title: null,
        blocks: exercise.turns.map((turn, index) => ({
          id: `turn-${index}`,
          speaker: names.get(turn.speakerId) ?? null,
          text: turn.text,
        })),
      },
    ];
  }
  return [];
}

/** The app's own grader where it has one; null leaves the verdict to what the correction saved. */
function gradeActivityAnswer(question: ActivityQuestion, response: string | undefined) {
  if (!response?.trim()) return null;
  try {
    if (question.task) return assessListeningTask(question.task, response).verdict as "correct" | "partial" | "incorrect";
    const type = question.responseType || "choice";
    if (type === "choice") {
      const correct = question.options[question.correctIndex];
      if (correct === undefined) return null;
      return response === correct ? "correct" : "incorrect";
    }
    const tally = gapTally(question, response);
    if (tally) return tallyVerdict(tally);
    if (["tiles", "matching", "conversation"].includes(type))
      return assessInteractiveAnswer(question, undefined, response).verdict;
  } catch {
    /* An answer the grader can't read: the correction's verdict stands, and the view shows what's kept. */
  }
  return null;
}

const formatLabels: Record<string, string> = {
  reading: "Compréhension écrite",
  listening: "Compréhension orale",
  interactive: "Exercices",
};

/** The mission's objective, such as « Déduire le sens en contexte »: shared by activities of one kind, unlike a question's own wording. */
function activityObjective(activityJson: string): QuestionTarget | null {
  const objective = asRecord(parse(activityJson)).objective;
  const label = typeof objective === "string" ? objective.trim() : "";
  return label ? { id: `objective:${label.toLocaleLowerCase("fr")}`, label } : null;
}

/** An activity's questions with the learner's answers, corrected. */
export function analyseActivityQuestions(exercise: Exclude<ActivityExercise, { format: "writing" | "speaking" | "atelier" }>, responses: Record<string, unknown>, answers: (StoredCorrection & { questionId: string })[], activityJson: string) {
  const corrections = new Map(answers.map((answer) => [answer.questionId, answer]));
  const documents = activityDocuments(exercise), objective = activityObjective(activityJson);
  return each(
    exercise.questions as ActivityQuestion[],
    (question, index) => question.id ?? `q${index}`,
    (question, number) => {
      const raw = responses[question.id], text = typeof raw === "string" ? raw : undefined;
      return analyseItem({ item: fromActivityQuestion(question), number, raw: { text }, graded: gradeActivityAnswer(question, text), stored: corrections.get(question.id), documents, fallbackTarget: objective });
    },
  );
}

async function fromActivity(id: string): Promise<AnswerAnalysis> {
  const row = await db.scheduledActivityAttempt.findUnique({ where: { id } });
  if (!row) throw new AnalysisUnavailable("not_found");
  if (row.status !== "completed" || !row.feedbackJson) {
    // Writing has its own correction screen and never fills this field.
    if (row.format === "writing") throw new AnalysisUnavailable("no_questions");
    throw new AnalysisUnavailable("not_graded");
  }
  const reading = readExercise(row);
  if (reading.status === "unreadable") throw new AnalysisUnavailable("unreadable");
  if (reading.exercise.format === "writing" || reading.exercise.format === "speaking" || reading.exercise.format === "atelier")
    throw new AnalysisUnavailable("no_questions");
  // The options in the positions the learner saw them; answers are stored as option text.
  const exercise = balanceChoiceAnswers(reading.exercise, row.id) as Exclude<
    ActivityExercise,
    { format: "writing" | "speaking" | "atelier" }
  >;
  const responses = asRecord(parse(row.responseJson));
  const stored = asRecord(parse(row.feedbackJson)).answers;
  const answers = Array.isArray(stored) ? (stored as (StoredCorrection & { questionId: string })[]) : [];
  // A long reading counts the texts that were read; the others were never asked.
  const read = isSet(exercise) ? ({ ...exercise, questions: (exercise.questions as { id: string }[]).filter((question) => answers.some((answer) => answer.questionId === question.id)) } as typeof exercise) : exercise;
  const documents = activityDocuments(exercise);
  const questions = analyseActivityQuestions(read, responses, answers, row.activityJson);
  return finish(
    {
      source: "activity",
      id,
      title: exercise.title,
      formatLabel: formatLabels[exercise.format] ?? "Exercices",
      finishedAt: row.completedAt?.toISOString() ?? null,
    },
    documents,
    questions,
  );
}

// Practice sessions: an answer per question, with an attempt log in the session's metadata

export const answeredKinds = new Set(["grammar", "vocabulary", "revision", "mixed", "flashcards", "essentials"]);
const practiceLabels: Record<string, string> = { grammar: "Grammaire", vocabulary: "Vocabulaire" };

/** The question as the learner saw it: its saved snapshot if there is one, repaired as when it was shown. */
function shownPracticeQuestion(stored: PracticeQuestion, snapshot: PracticeQuestion | undefined) {
  const q = repairTypedGap(repairConversationDuplicates(repairExplicitTransformation(snapshot ?? stored)));
  const prompt = correctionPrompt(q);
  return {
    ...q,
    question: prompt.question,
    errorSpan: prompt.errorSpan,
    ...(q.responseType === "text" ? { expectedAnswer: gapModel(q), acceptedAnswers: acceptedGapAnswers(q) } : {}),
  };
}

async function fromPractice(id: string): Promise<AnswerAnalysis> {
  const session = await db.practiceSession.findUnique({ where: { id }, include: { answers: true } });
  if (!session) throw new AnalysisUnavailable("not_found");
  if (session.kind === "scheduled_activity") {
    const attempt = await db.scheduledActivityAttempt.findUnique({ where: { practiceSessionId: id }, select: { id: true } });
    if (!attempt) throw new AnalysisUnavailable("not_found");
    return fromActivity(attempt.id);
  }
  if (!answeredKinds.has(session.kind)) throw new AnalysisUnavailable("not_found");
  if (session.status !== "completed") throw new AnalysisUnavailable("not_graded");
  const stored = parse(session.questionsJson);
  if (!Array.isArray(stored)) throw new AnalysisUnavailable("unreadable");
  const events = readQuizMeta(session.metaJson).quizAttempts;
  const questions = each(
    stored as PracticeQuestion[],
    (question, index) => question?.id ?? `q${index}`,
    (question, number) => {
      const answer = session.answers.find((entry) => entry.questionId === question.id);
      const lastEvent = events.filter((event) => event.questionId === question.id).at(-1);
      const raw: RawAnswer = answer
        ? { index: answer.answer >= 0 ? answer.answer : null, text: answer.responseText, revealed: answer.revealed }
        : {};
      const verdict = lastEvent?.verdict ?? (answer ? (answer.correct ? "correct" : "incorrect") : undefined);
      return analyseItem({
        item: fromActivityQuestion(shownPracticeQuestion(question, lastEvent?.questionSnapshot) as ActivityQuestion),
        number,
        raw,
        graded: verdict ?? null,
      });
    },
  );
  return finish(
    {
      source: "practice",
      id,
      title: practiceLabels[session.kind] ? `Quiz de ${practiceLabels[session.kind].toLocaleLowerCase("fr")}` : "Révision",
      formatLabel: practiceLabels[session.kind] ?? "Révision",
      finishedAt: session.completedAt?.toISOString() ?? null,
    },
    [],
    questions,
  );
}

// Exams: the attempt holds the answers and refers to a set holding the questions

const letters = ["A", "B", "C", "D"];

function readingUnitDocuments(unit: ExamUnit): AnalysisDocument[] {
  return unit.documents.map((document) => ({
    id: document.id,
    kind: "passage" as const,
    title: document.title,
    blocks: [
      ...paragraphs(document.id, [document.heading, document.body].filter(Boolean).join("\n")),
      ...(document.rows ?? []).map((row, index) => ({
        id: `${document.id}-row-${index}`,
        speaker: null,
        text: row.join(" : "),
      })),
    ],
  }));
}

function answeredExam(
  unitId: string,
  items: QuizItem[],
  documents: AnalysisDocument[],
  answerIndex: (item: QuizItem) => number | null,
  next: () => number,
) {
  return items.map((item) => {
    const index = answerIndex(item);
    const correctIndex = item.kind === "choice" ? item.correctIndex : -1;
    return analyseItem({
      item,
      number: next(),
      raw: { index },
      graded: index === null ? null : index === correctIndex ? "correct" : "incorrect",
      documents,
    });
  });
}

async function fromReadingExam(id: string): Promise<AnswerAnalysis> {
  const attempt = await db.practiceSession.findUnique({ where: { id } });
  if (!attempt || attempt.kind !== "reading_exam_attempt") throw new AnalysisUnavailable("not_found");
  const meta = asRecord(parse(attempt.metaJson));
  if (attempt.status !== "completed" || !meta.result) throw new AnalysisUnavailable("not_graded");
  const set = attempt.reference
    ? await db.practiceSession.findFirst({ where: { kind: "reading_exam_set", reference: attempt.reference } })
    : null;
  const units = parse(set?.questionsJson);
  if (!Array.isArray(units)) throw new AnalysisUnavailable("unreadable");
  const answers = asRecord(parse(attempt.questionsJson));
  let number = 0;
  const allDocuments: AnalysisDocument[] = [];
  const questions = each(
    units as ExamUnit[],
    (unit, index) => unit?.id ?? `u${index}`,
    (unit) => {
      const documents = readingUnitDocuments(unit);
      allDocuments.push(...documents);
      return answeredExam(
        unit.id,
        fromReadingExamUnit(unit),
        documents,
        (item) => {
          const position = letters.indexOf(String(answers[item.id]));
          return position >= 0 ? position : null;
        },
        () => ++number,
      );
    },
  );
  return finish(
    {
      source: "reading_exam",
      id,
      title: "Examen de compréhension écrite",
      formatLabel: "Examen",
      finishedAt: attempt.completedAt?.toISOString() ?? null,
    },
    allDocuments,
    questions,
  );
}

function competencyDocuments(unit: GeneratedUnit): AnalysisDocument[] {
  const voices: Record<string, string> = { a: "Voix A", b: "Voix B" };
  return [
    ...(unit.turns?.length
      ? [
          {
            id: `${unit.id}-dialogue`,
            kind: "dialogue" as const,
            title: unit.title || null,
            blocks: unit.turns.map((turn, index) => ({
              id: `${unit.id}-turn-${index}`,
              speaker: voices[turn.speaker] ?? null,
              text: turn.text,
            })),
          },
        ]
      : []),
    ...(unit.documents ?? []).map((document, index) => ({
      id: `${unit.id}-document-${index}`,
      kind: "passage" as const,
      title: document.title ?? null,
      blocks: paragraphs(`${unit.id}-document-${index}`, document.body ?? ""),
    })),
  ];
}

async function fromCompetencyExam(id: string): Promise<AnswerAnalysis> {
  const attempt = await db.practiceSession.findUnique({ where: { id } });
  if (!attempt || attempt.kind !== "competency_exam_attempt") throw new AnalysisUnavailable("not_found");
  const meta = asRecord(parse(attempt.metaJson));
  if (attempt.status !== "completed" || !meta.result) {
    // Writing and speaking exams finish with their own evaluation and hold no choices.
    if (attempt.status === "completed") throw new AnalysisUnavailable("no_questions");
    throw new AnalysisUnavailable("not_graded");
  }
  const set = attempt.reference ? await db.practiceSession.findUnique({ where: { id: attempt.reference } }) : null;
  const units = parse(set?.questionsJson);
  if (!Array.isArray(units)) throw new AnalysisUnavailable("unreadable");
  const config = asRecord(asRecord(parse(set?.metaJson)).config);
  // A written exam since M.2: each task's categorised mistakes, in its task's section.
  if (config.skill === "writing") {
    const drafts = asRecord(meta.drafts);
    const tasks = Array.isArray(asRecord(meta.evaluation).tasks) ? (asRecord(meta.evaluation).tasks as unknown[]) : [];
    const questions: AnalysisQuestion[] = [];
    tasks.forEach((task, index) => {
      const entry = asRecord(task);
      const id = typeof entry.id === "string" ? entry.id : `u${index + 1}`;
      const text = typeof drafts[id] === "string" ? (drafts[id] as string) : "";
      const corrections = Array.isArray(entry.corrections) ? (entry.corrections as CategorisedCorrection[]) : [];
      questions.push(
        ...writingQuestions(corrections, text, {
          idPrefix: `${id}-c`,
          section: `Tâche ${index + 1}`,
          firstNumber: questions.length + 1,
        }),
      );
    });
    return finish(
      {
        source: "competency_exam",
        id,
        title: "Examen d’expression écrite",
        formatLabel: "Examen",
        finishedAt: attempt.completedAt?.toISOString() ?? null,
      },
      [],
      questions,
    );
  }
  const answers = asRecord(meta.answers);
  let number = 0;
  const allDocuments: AnalysisDocument[] = [];
  const questions = each(
    units as GeneratedUnit[],
    (unit, index) => unit?.id ?? `u${index}`,
    (unit) => {
      const documents = competencyDocuments(unit);
      if (unit.questions?.length) allDocuments.push(...documents);
      return answeredExam(
        unit.id,
        fromCompetencyUnit(unit),
        documents,
        (item) => (typeof answers[item.id] === "number" ? (answers[item.id] as number) : null),
        () => ++number,
      );
    },
  );
  return finish(
    {
      source: "competency_exam",
      id,
      title: "Examen de compréhension orale",
      formatLabel: "Examen",
      finishedAt: attempt.completedAt?.toISOString() ?? null,
    },
    allDocuments,
    questions,
  );
}

// Lesson quizzes: plain answers by question id, or an envelope holding the questions too

async function fromQuizAttempt(id: string): Promise<AnswerAnalysis> {
  const attempt = await db.quizAttempt.findUnique({ where: { id } });
  if (!attempt) throw new AnalysisUnavailable("not_found");
  const parsed = asRecord(parse(attempt.answersJson));
  const envelope = !!parsed.answers && Array.isArray(parsed.questions);
  const answers = asRecord(envelope ? parsed.answers : parsed);
  type Row = Parameters<typeof fromQuizQuestionRow>[0];
  const rows = envelope
    ? (parsed.questions as Row[])
    : await db.quizQuestion.findMany({ where: { lessonId: attempt.lessonId } });
  if (!rows.length) {
    // A reading exam saves its result here too, without its questions: it opens as that exam.
    const exam = await db.practiceSession.findFirst({
      where: { kind: "reading_exam_attempt", reference: attempt.lessonId, metaJson: { contains: attempt.id } },
      select: { id: true, metaJson: true },
    });
    if (exam && asRecord(parse(exam.metaJson)).quizAttemptId === attempt.id) return fromReadingExam(exam.id);
    throw new AnalysisUnavailable("no_questions");
  }
  // An interrupted attempt was never fully graded and the quiz can be taken again: only what was answered opens.
  const shown = parsed.interrupted ? rows.filter((row) => row && answers[row.id]) : rows;
  const questions = each(
    shown,
    (row, index) => row?.id ?? `q${index}`,
    (row, number) => {
      const item = fromQuizQuestionRow(row);
      const position = letters.indexOf(String(answers[row.id]));
      return analyseItem({
        item,
        number,
        raw: { index: position >= 0 ? position : null },
        graded: position < 0 ? null : position === letters.indexOf(row.correctOption) ? "correct" : "incorrect",
      });
    },
  );
  return finish(
    {
      source: "quiz",
      id,
      title: "Quiz de la leçon",
      formatLabel: "Leçon",
      finishedAt: attempt.createdAt.toISOString(),
    },
    [],
    questions,
  );
}

// Writing (M.2): one saved correction from Practice, Free or a written activity, by its mistakes.

async function fromWriting(id: string): Promise<AnswerAnalysis> {
  const row = await db.writingSubmission.findUnique({ where: { id }, include: { prompt: true } });
  if (!row) throw new AnalysisUnavailable("not_found");
  const feedback = asRecord(parse(row.feedbackJson));
  const corrections = Array.isArray(feedback.corrections) ? (feedback.corrections as CategorisedCorrection[]) : [];
  const free = row.prompt.promptType === "free-writing";
  return finish(
    {
      source: "writing",
      id,
      title: free ? "Écriture libre" : row.prompt.title,
      formatLabel: "Expression écrite",
      finishedAt: row.submittedAt.toISOString(),
    },
    [],
    writingQuestions(corrections, row.userText),
  );
}

const loaders: Record<AnalysisSource, (id: string) => Promise<AnswerAnalysis>> = {
  writing: fromWriting,
  activity: fromActivity,
  practice: fromPractice,
  reading_exam: fromReadingExam,
  competency_exam: fromCompetencyExam,
  quiz: fromQuizAttempt,
};

/** A finished attempt's analysis. Throws `AnalysisUnavailable`, with no content, for anything else. */
export function loadAnswerAnalysis(source: AnalysisSource, id: string) {
  return loaders[source](id);
}
