// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mistakeKinds } from "@/lib/server/mistakes";
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { granularResetIds, resetGroups } from "@/lib/data-reset-catalog";
import { resetGranularData } from "@/lib/server/granular-data-reset";
import { revalidatePath } from "next/cache";
import { examSessionKinds } from "@/lib/data-statistics";
import { readDataStatistics } from "@/lib/server/data-statistics";

export const dynamic = "force-dynamic";

export async function GET() {
  const [
    lessons,
    sentences,
    words,
    writing,
    writingAnswers,
    grammar,
    grammarExercises,
    conversations,
    conversationAttempts,
    speakingPrompts,
    speakingAnswers,
    quizzes,
    revisionSessions,
    revisionAnswers,
    reviewEvents,
    essentials,
    plans,
    planDays,
    streaks,
    connectors,
    quizQuestions,
    dailyWordSets,
    vocabularyPacks,
    newsEditions,
    newsStories,
    newsStudyPacks,
    newsSimplifications,
    newsProgress,
    newsDigests,
  ] = await Promise.all([
    db.lesson.count(),
    db.sentence.count(),
    db.vocabularyItem.count(),
    db.writingPrompt.count(),
    db.writingSubmission.count(),
    db.grammarLesson.count(),
    db.grammarExerciseSet.count(),
    db.dailyConversation.count(),
    db.dailyConversationAttempt.count(),
    db.speakingPrompt.count(),
    db.speakingSubmission.count(),
    db.quizAttempt.count(),
    db.practiceSession.count({ where: { kind: { notIn: [...examSessionKinds, ...mistakeKinds] } } }),
    db.practiceAnswer.count(),
    db.reviewLog.count(),
    db.vocabularyEssentialProgress.count(),
    db.studySchedule.count(),
    db.scheduleDay.count(),
    db.studyStreak.count(),
    db.lessonConnector.count(),
    db.quizQuestion.count(),
    db.dailyWordSet.count(),
    db.vocabularyPack.count(),
    db.newsEdition.count(),
    db.newsStory.count(),
    db.newsStudyPack.count(),
    db.newsSimplification.count(),
    db.newsProgress.count(),
    db.newsDailyDigest.count(),
  ]);
  const { audioDir } = await import("@/lib/ingestion/audio-uploader");
  const { readdir, stat } = await import("node:fs/promises");
  let audioFiles = 0;
  let audioBytes = 0;
  try {
    for (const name of await readdir(audioDir)) {
      if (!/^[a-f0-9-]{20,50}\.(mp3|wav|m4a|webm|ogg)$/i.test(name)) continue;
      const info = await stat(`${audioDir}/${name}`);
      if (info.isFile()) {
        audioFiles++;
        audioBytes += info.size;
      }
    }
  } catch {}
  return Response.json({
    sectionStats: await readDataStatistics(),
    lessons,
    sentences,
    words,
    writing,
    writingAnswers,
    grammar,
    grammarExercises,
    conversations,
    conversationAttempts,
    speakingPrompts,
    speakingAnswers,
    quizzes,
    revisionSessions,
    revisionAnswers,
    reviewEvents,
    essentials,
    plans,
    planDays,
    streaks,
    connectors,
    quizQuestions,
    dailyWordSets,
    vocabularyPacks,
    newsEditions,
    newsStories,
    newsStudyPacks,
    newsSimplifications,
    newsProgress,
    newsDigests,
    audioFiles,
    audioBytes,
  });
}

const allowedScopes = new Set<string>([
  "learning-content",
  "practice-history",
  "planner",
  "easy-news",
  "all",
  ...granularResetIds,
  ...resetGroups.map((group) => `section:${group.id}`),
]);
const schema = z.object({
  scope: z
    .string()
    .refine((scope) => allowedScopes.has(scope), "Unknown reset scope"),
  confirmation: z.string().optional(),
});

export async function DELETE(request: Request) {
  try {
    const { scope, confirmation } = schema.parse(await jsonBody(request));
    if (
      scope.startsWith("section:") ||
      (granularResetIds.includes(scope as (typeof granularResetIds)[number]) &&
        !["planner", "easy-news"].includes(scope))
    ) {
      const group = resetGroups.find(
        (group) => `section:${group.id}` === scope,
      );
      const scopes = group ? group.actions.map((action) => action[0]) : [scope];
      const skills = scopes
        .filter((action) =>
          [
            "reading",
            "listening",
            "reading-history",
            "listening-history",
          ].includes(action),
        )
        .map((action) => action.split("-")[0]);
      const localLessonIds = skills.length
        ? (
            await db.lesson.findMany({
              where: { primarySkill: { in: skills } },
              select: { id: true },
            })
          ).map((lesson) => lesson.id)
        : [];
      await db.$transaction(
        async (tx) => {
          for (const action of scopes) await resetGranularData(tx, action);
        },
        { timeout: 30000 },
      );
      if (scopes.includes("audio")) await clearManagedAudio();
      revalidatePath("/", "layout");
      return Response.json({ ok: true, scope, localLessonIds });
    }
    if (scope === "all" && confirmation !== "EFFACER")
      throw new Error("Type EFFACER to confirm the complete reset.");
    const content = scope === "learning-content" || scope === "all";
    const history = scope === "practice-history" || scope === "all";
    const planner = scope === "planner" || scope === "all";
    const easyNews = scope === "easy-news" || scope === "all";
    await db.$transaction(async (tx: any) => {
      if (history) {
        await tx.tutorNote.deleteMany();
        await tx.tutorConversation.deleteMany();
        await tx.grammarLabSession.deleteMany();
        await tx.writingAIRequest.deleteMany({
          where: { operation: "evaluation" },
        });
        await tx.practiceAnswer.deleteMany();
        // Exam sets and unfinished generation drafts are content, not attempt history.
        await tx.practiceSession.deleteMany({
          where: {
            kind: {
              notIn: [
                "reading_exam_set",
                "reading_exam_draft",
                "competency_exam_set",
                "competency_exam_draft",
              ],
            },
          },
        });
        await tx.quizAttempt.deleteMany();
        await tx.reviewLog.deleteMany();
        await tx.dailyConversationAttempt.deleteMany();
        await tx.writingSubmission.deleteMany();
        await tx.speakingSubmission.deleteMany();
      }
      if (content) {
        await tx.grammarLabLesson.deleteMany();
        await tx.textAnalysis.deleteMany();
        await tx.practiceSession.deleteMany({
          where: {
            kind: {
              in: [
                "reading_exam_set",
                "reading_exam_draft",
                "reading_exam_attempt",
                "competency_exam_set",
                "competency_exam_draft",
                "competency_exam_attempt",
              ],
            },
          },
        });
        await tx.vocabularyEssentialProgress.deleteMany();
        // These records have no database foreign key, but are tied to the content being removed.
        await tx.quizAttempt.deleteMany();
        await tx.reviewLog.deleteMany();
        await tx.grammarExerciseSet.deleteMany();
        await tx.grammarLesson.deleteMany();
        await tx.dailyConversation.deleteMany();
        await tx.writingPrompt.deleteMany();
        await tx.speakingPrompt.deleteMany();
        await tx.dailyWordSet.deleteMany();
        await tx.vocabularyPack.deleteMany();
        await tx.vocabularyItem.deleteMany();
        await tx.vocabularyList.deleteMany();
        await tx.lesson.deleteMany();
      }
      if (planner) {
        await tx.scheduleDay.deleteMany();
        await tx.studySchedule.deleteMany();
        await tx.atelierPlay.deleteMany();
        await tx.revancheSession.deleteMany();
        await tx.weakPoint.deleteMany();
        await tx.practiceSession.deleteMany({ where: { kind: { in: mistakeKinds } } });
        await tx.studyStreak.deleteMany();
      }
      if (easyNews) {
        await tx.newsDailyDigest.deleteMany();
        await tx.newsEdition.deleteMany();
        await tx.newsStory.deleteMany();
      }
    });
    if (content) {
      const { audioDir } = await import("@/lib/ingestion/audio-uploader");
      const { mkdir, readdir, rm } = await import("node:fs/promises");
      await mkdir(audioDir, { recursive: true });
      const managed = (await readdir(audioDir)).filter((name) =>
        /^[a-f0-9-]{20,50}\.(mp3|wav|m4a|webm|ogg)$/i.test(name),
      );
      await Promise.all(
        managed.map((name) => rm(`${audioDir}/${name}`, { force: true })),
      );
    }
    revalidatePath("/", "layout");
    return Response.json({ ok: true, scope });
  } catch (error) {
    return failure(error);
  }
}

async function clearManagedAudio() {
  const { audioDir } = await import("@/lib/ingestion/audio-uploader");
  const { readdir, rm } = await import("node:fs/promises");
  const path = await import("node:path");
  const names = await readdir(audioDir).catch(() => [] as string[]);
  await Promise.all(
    names
      .filter((name) =>
        /^[a-f0-9-]{20,50}\.(mp3|wav|m4a|webm|ogg)$/i.test(name),
      )
      .map((name) => rm(path.join(audioDir, name), { force: true })),
  );
}
