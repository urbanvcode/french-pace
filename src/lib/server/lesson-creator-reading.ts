// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { abortError, aiQueueSignal } from "@/lib/ai/request-queue";
import { db } from "@/lib/db";
import type { LessonReadingDocument, lessonLengths } from "@/lib/generation/recipes/lesson-reading";
import { missingLessonParts } from "@/lib/lesson-parts";
import { startBuild, stopBuild, waitForLessonBuild } from "@/lib/lesson-build";
import { runLessonJob } from "./lesson-creator-engine";

/**
 * A reading lesson on the recipes (6.7). The text is the `lesson-reading` recipe's; the questions
 * (7.3), translations, vocabulary and connectors (7.4) are the link lessons' own parts, run on the
 * saved lesson, each saved on its own. The old path saved nothing unless everything was valid, and
 * this keeps that for what the lesson is for: without its questions the lesson is taken away again.
 * A part of the other three that fails stays failed, and the lesson opens with it marked.
 */
const QUESTIONS_INCOMPLETE = "Le quiz généré était incomplet. Relancez la création ; aucune leçon partielle n’a été enregistrée.";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type ReadingLessonRequest = {
  level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  theme: string;
  instructions?: string;
  exam: "tcf" | "tef" | "general";
  length: (typeof lessonLengths)[number];
  provider: string;
  questionCount?: number;
};

/** Waits for the build, and passes the queue row's Stop on to it. « Stop all » stops every row, so it comes the same way. */
async function waitForBuild(lessonId: string) {
  const stop = aiQueueSignal();
  const done = waitForLessonBuild(lessonId);
  let finished = false;
  void done.then(() => (finished = true));
  while (!finished) {
    if (stop?.aborted) stopBuild(lessonId);
    await Promise.race([done, sleep(250)]);
  }
}

export async function createReadingLessonOnEngine(request: ReadingLessonRequest) {
  const { result: text, jobId } = await runLessonJob<LessonReadingDocument>({
    skill: "reading",
    provider: request.provider,
    input: {
      level: request.level,
      exam: request.exam,
      length: request.length,
      theme: request.theme,
      ...(request.instructions ? { instructions: request.instructions } : {}),
      variant: randomUUID(),
    },
  });
  const lesson = await db.lesson.create({
    data: {
      title: text.title,
      sourceType: "generated-reading",
      primarySkill: "reading",
      rawText: text.passage,
      cefrLevel: request.level,
      tagsJson: JSON.stringify([request.exam.toUpperCase(), "compréhension écrite", ...text.tags]),
    },
  });
  startBuild(lesson.id, { provider: request.provider, questionCount: request.questionCount }, ["questions", "translations", "vocabulary", "connectors"]);
  await waitForBuild(lesson.id);
  const after = await db.lesson.findUniqueOrThrow({ where: { id: lesson.id }, include: { parts: true } });
  const questions = after.parts.find((part) => part.part === "questions")?.status;
  const stopped = aiQueueSignal()?.aborted === true;
  if (stopped || questions !== "done") {
    // Nothing is kept of a lesson the learner stopped or one that has no quiz, as before.
    await db.lesson.delete({ where: { id: lesson.id } });
    if (stopped) throw abortError();
    throw new Error(QUESTIONS_INCOMPLETE);
  }
  return { id: lesson.id, status: after.analysisStatus, missing: missingLessonParts(after.parts), jobIds: [jobId] };
}
