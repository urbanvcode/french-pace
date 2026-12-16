// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "./db";
import {
  alignAnalysisToSource,
  alignQuizEvidence,
  analysisSchema,
  checkQuizQuestions,
  normalizeAnalysisInput,
  TRANSLATION_MISSING,
  validateAnalysis,
  type Analysis,
} from "./schemas";
import { lessonParts, missingLessonParts, statusFromParts, type LessonPartName, type LessonPartStatus } from "./lesson-parts";

const questionRow = ({ evidence, distractorNotes, ...q }: Analysis["quizQuestions"][number]) => ({
  ...q,
  explanation: `${q.explanation}\n\n« ${evidence} »`,
  distractorNotes: JSON.stringify(distractorNotes),
});

/**
 * The old path: all or nothing, and every sentence row is replaced, so its ID changes. Still used
 * by reading generation, MCP and the seed.
 */
export async function saveAnalysis(id: string, input: unknown) {
  return db.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUniqueOrThrow({
      where: { id },
      include: { sentences: { orderBy: { orderIndex: "asc" } } },
    });
    const a = validateAnalysis(input, lesson.rawText);
    const timed = lesson.sentences.filter((s) => s.startTimeMs !== null);
    const normalized = (s: string) => s.replace(/\s+/g, " ").trim();
    const sentences = a.sentences.map((s, i) => {
      const original = timed.find(
        (t) => normalized(t.frenchText) === normalized(s.frenchText),
      );
      return {
        ...s,
        orderIndex: i,
        startTimeMs: original?.startTimeMs ?? null,
        endTimeMs: original?.endTimeMs ?? null,
      };
    });
    await tx.sentence.deleteMany({ where: { lessonId: id } });
    await tx.vocabularyItem.deleteMany({
      where: { lessonId: id, saved: false },
    });
    await tx.lessonConnector.deleteMany({ where: { lessonId: id } });
    await tx.quizQuestion.deleteMany({ where: { lessonId: id } });
    await tx.lesson.update({
      where: { id },
      data: {
        analysisStatus: "ready",
        sentences: { create: sentences },
        vocabularies: { create: a.vocabularies },
        connectors: { create: a.connectors },
        quizQuestions: { create: a.quizQuestions.map(questionRow) },
      },
    });
    return { id };
  });
}

/**
 * The sentence rows a lesson's parts write onto. Rows that exist are returned as they are, whatever
 * is run again; a lesson without any (a pasted transcript) gets them once, from its paragraphs.
 */
export async function ensureLessonSentences(lessonId: string) {
  return db.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUniqueOrThrow({
      where: { id: lessonId },
      include: { sentences: { orderBy: { orderIndex: "asc" } } },
    });
    if (lesson.sentences.length) return lesson.sentences;
    await tx.sentence.createMany({
      data: lesson.rawText
        .split(/\n\s*\n+/)
        .map((text) => text.trim())
        .filter(Boolean)
        .map((frenchText, orderIndex) => ({ lessonId, orderIndex, frenchText, englishText: "" })),
    });
    return tx.sentence.findMany({ where: { lessonId }, orderBy: { orderIndex: "asc" } });
  });
}

async function recordPart(tx: Prisma.TransactionClient, lessonId: string, part: LessonPartName, status: LessonPartStatus, error: string | null) {
  await tx.lessonPart.upsert({
    where: { lessonId_part: { lessonId, part } },
    create: { lessonId, part, status, error },
    update: { status, error },
  });
  const lesson = await tx.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    select: { analysisStatus: true, parts: { select: { part: true, status: true } } },
  });
  // A finished lesson stays finished, so old lessons, which have no part rows, can't fall back.
  if (lesson.analysisStatus === "ready") return "ready";
  const next = statusFromParts(lesson.parts);
  if (next !== lesson.analysisStatus)
    await tx.lesson.update({ where: { id: lessonId }, data: { analysisStatus: next } });
  return next;
}

const translationRows = z
  .array(z.object({ sentenceId: z.string().min(1), englishText: z.string().trim().min(1).max(12000) }))
  .max(500);

const sameWord = (word: string) => word.normalize("NFC").trim().toLowerCase();

/**
 * Saves one part and nothing else, all of it or none of it: an invalid part throws before any
 * write and leaves what was there. Translations go onto rows by ID and never touch the French.
 * `translations` is `done` once no sentence is left without one, so it can also take batches.
 */
export async function saveLessonPart(lessonId: string, part: LessonPartName, rows: unknown) {
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id: lessonId }, select: { rawText: true } });
  const shape = analysisSchema.shape;
  switch (part) {
    case "questions": {
      const questions = shape.quizQuestions.parse(rows);
      checkQuizQuestions(questions, lesson.rawText);
      return db.$transaction(async (tx) => {
        await tx.quizQuestion.deleteMany({ where: { lessonId } });
        await tx.quizQuestion.createMany({ data: questions.map((q) => ({ ...questionRow(q), lessonId })) });
        return { part, status: "done" as const, lesson: await recordPart(tx, lessonId, part, "done", null) };
      });
    }
    case "translations": {
      const translations = translationRows.parse(rows);
      return db.$transaction(async (tx) => {
        for (const { sentenceId, englishText } of translations) {
          const { count } = await tx.sentence.updateMany({ where: { id: sentenceId, lessonId }, data: { englishText } });
          if (!count) throw new Error("A translation names a sentence that is not in this lesson.");
        }
        const left = await tx.sentence.count({ where: { lessonId, englishText: "" } });
        const status = left ? "pending" : "done";
        return { part, status, lesson: await recordPart(tx, lessonId, part, status, null) };
      });
    }
    case "vocabulary": {
      const words = shape.vocabularies.parse(rows);
      return db.$transaction(async (tx) => {
        // Words the learner kept stay as they are, and a word they kept isn't listed twice.
        await tx.vocabularyItem.deleteMany({ where: { lessonId, saved: false, customLists: { none: {} } } });
        const kept = await tx.vocabularyItem.findMany({ where: { lessonId }, select: { french: true } });
        const seen = new Set(kept.map((w) => sameWord(w.french)));
        const fresh = words.filter((w) => {
          const key = sameWord(w.french);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        await tx.vocabularyItem.createMany({ data: fresh.map((w) => ({ ...w, lessonId })) });
        return { part, status: "done" as const, lesson: await recordPart(tx, lessonId, part, "done", null) };
      });
    }
    case "connectors": {
      const connectors = shape.connectors.parse(rows);
      return db.$transaction(async (tx) => {
        await tx.lessonConnector.deleteMany({ where: { lessonId } });
        await tx.lessonConnector.createMany({ data: connectors.map((c) => ({ ...c, lessonId })) });
        return { part, status: "done" as const, lesson: await recordPart(tx, lessonId, part, "done", null) };
      });
    }
  }
}

/** Records a failure, for the app and not for the learner. A part already done stays done. */
export async function failLessonPart(lessonId: string, part: LessonPartName, error: unknown) {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
  return db.$transaction(async (tx) => {
    const current = await tx.lessonPart.findUnique({ where: { lessonId_part: { lessonId, part } } });
    if (current?.status === "done") return;
    await recordPart(tx, lessonId, part, "failed", message);
  });
}

/** The source can't support questions: says so instead of failing, and asks nothing of a model. */
export async function markQuestionsTooShort(lessonId: string) {
  return db.$transaction((tx) => recordPart(tx, lessonId, "questions", "too_short", null));
}

/**
 * One analysis, saved part by part: a bad part fails alone and the others keep their work. Parts
 * already done are not written again, so running this again only fills what's missing. A lesson
 * already `ready` is left untouched, which is what every old lesson is. `parts` narrows what this
 * analysis may fill, when another step owns the rest.
 */
export async function saveAnalysisByParts(lessonId: string, input: unknown, parts: readonly LessonPartName[] = lessonParts) {
  const lesson = await db.lesson.findUniqueOrThrow({
    where: { id: lessonId },
    include: { parts: true },
  });
  if (lesson.analysisStatus === "ready") return { id: lessonId, status: "ready", missing: [] as LessonPartName[] };
  const sentences = await ensureLessonSentences(lessonId);
  const rowsFor = (part: LessonPartName) => {
    const value = normalizeAnalysisInput(input) as Record<string, unknown>;
    if (part === "vocabulary") return value.vocabularies;
    if (part === "connectors") return value.connectors;
    if (part === "questions") return (alignQuizEvidence(value, lesson.rawText) as Record<string, unknown>).quizQuestions;
    const aligned = alignAnalysisToSource(value, sentences) as { sentences?: { englishText: string }[] };
    if (!Array.isArray(aligned.sentences)) throw new Error("The analysis has no translations.");
    return sentences
      .map((sentence, i) => ({ sentenceId: sentence.id, englishText: aligned.sentences![i]?.englishText }))
      .filter((row) => row.englishText !== TRANSLATION_MISSING);
  };
  for (const part of parts) {
    if (lesson.parts.some((p) => p.part === part && p.status === "done")) continue;
    try {
      const saved = await saveLessonPart(lessonId, part, rowsFor(part));
      if (saved.status !== "done") await failLessonPart(lessonId, part, "Some sentences have no translation.");
    } catch (error) {
      await failLessonPart(lessonId, part, error);
    }
  }
  const after = await db.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: { parts: true } });
  return { id: lessonId, status: after.analysisStatus, missing: missingLessonParts(after.parts) };
}
