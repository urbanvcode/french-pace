// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mistakeKinds } from "@/lib/server/mistakes";
import type { Prisma } from "@prisma/client-frenchprep-v4";

const examKinds = [
  "reading_exam_set",
  "reading_exam_draft",
  "reading_exam_attempt",
  "competency_exam_set",
  "competency_exam_draft",
  "competency_exam_attempt",
];
export async function resetGranularData(
  tx: Prisma.TransactionClient,
  scope: string,
) {
  const sessions = async (kinds: string[]) =>
    tx.practiceSession.deleteMany({ where: { kind: { in: kinds } } });
  async function scheduledPracticeData() {
    const attempts = await tx.scheduledActivityAttempt.findMany({ select: { id: true, writingPromptId: true, practiceSessionId: true } });
    await tx.scheduledActivityAttempt.deleteMany();
    await tx.writingPrompt.deleteMany({ where: { id: { in: attempts.flatMap(a => [`atelier-${a.id}`, ...(a.writingPromptId ? [a.writingPromptId] : [])]) } } });
    await tx.practiceSession.deleteMany({ where: { id: { in: attempts.flatMap(a => a.practiceSessionId ? [a.practiceSessionId] : []) } } });
  }
  async function scheduledSpeakingData(resultsOnly = false) {
    const attempts = await tx.scheduledActivityAttempt.findMany({
      where: {
        OR: [{ format: "speaking" }, { activityJson: { contains: '"skill":"speaking"' } }],
        ...(resultsOnly ? { status: "completed" } : {}),
      },
      select: { id: true, practiceSessionId: true },
    });
    await tx.scheduledActivityAttempt.deleteMany({ where: { id: { in: attempts.map(attempt => attempt.id) } } });
    await tx.practiceSession.deleteMany({ where: { id: { in: attempts.flatMap(attempt => attempt.practiceSessionId ? [attempt.practiceSessionId] : []) } } });
  }
  async function lessonData(skill?: string, historyOnly = false) {
    const lessons = await tx.lesson.findMany({
      where: skill ? { primarySkill: skill } : {},
      select: { id: true },
    });
    const ids = lessons.map((item) => item.id);
    await tx.quizAttempt.deleteMany({ where: { lessonId: { in: ids } } });
    await tx.practiceSession.deleteMany({
      where: {
        reference: { in: ids },
        kind: {
          in: historyOnly
            ? ["lesson_quiz"]
            : ["lesson_quiz", "reading_exam_set", "reading_exam_attempt"],
        },
      },
    });
    if (!historyOnly) {
      // Prompts have SetNull relations: delete the owned work explicitly.
      await tx.writingPrompt.deleteMany({ where: { lessonId: { in: ids } } });
      await tx.speakingPrompt.deleteMany({ where: { lessonId: { in: ids } } });
      await tx.lesson.deleteMany({ where: { id: { in: ids } } });
    }
  }
  switch (scope) {
    case "text-analysis":
      await tx.textAnalysis.deleteMany();
      break;
    case "planner":
      await scheduledPracticeData();
      await tx.studySchedule.deleteMany();
      await tx.atelierPlay.deleteMany();
      await tx.revancheSession.deleteMany();
      await tx.weakPoint.deleteMany();
      await tx.practiceSession.deleteMany({ where: { kind: { in: mistakeKinds } } });
      await tx.studyStreak.deleteMany();
      break;
    case "easy-news":
      await tx.newsDailyDigest.deleteMany();
      await tx.newsEdition.deleteMany();
      await tx.newsStory.deleteMany();
      break;
    case "lessons":
      await lessonData();
      break;
    case "reading":
    case "listening":
      await lessonData(scope);
      break;
    case "reading-history":
    case "listening-history":
      await lessonData(scope.split("-")[0], true);
      break;
    case "vocabulary":
      await tx.reviewLog.deleteMany();
      await sessions(["vocabulary"]);
      await tx.vocabularyList.deleteMany();
      await tx.dailyWordSet.deleteMany();
      await tx.vocabularyPack.deleteMany();
      await tx.vocabularyItem.deleteMany();
      break;
    case "vocabulary-progress":
      await tx.reviewLog.deleteMany();
      await sessions(["vocabulary"]);
      await tx.vocabularyItem.updateMany({
        data: {
          status: "to_learn",
          learnedAt: null,
          repetitions: 0,
          intervalDays: 0,
          easeFactor: 2.5,
          nextReviewDate: new Date(),
          lastReviewedAt: null,
        },
      });
      break;
    case "vocabulary-lists":
      await tx.vocabularyList.deleteMany();
      break;
    case "vocabulary-packs":
      await tx.dailyWordSet.deleteMany();
      await tx.vocabularyPack.deleteMany();
      break;
    case "essentials":
      await sessions(["essentials"]);
      await tx.vocabularyEssentialProgress.deleteMany();
      break;
    case "grammar":
    case "grammar-exercises": {
      const sets = await tx.grammarExerciseSet.findMany({
        select: { id: true },
      });
      await tx.practiceSession.deleteMany({
        where: {
          OR: [
            { kind: "grammar" },
            { grammarExerciseSetId: { in: sets.map((item) => item.id) } },
          ],
        },
      });
      await tx.grammarExerciseSet.deleteMany();
      if (scope === "grammar") await tx.grammarLesson.deleteMany();
      break;
    }
    case "grammar-progress":
      await sessions(["grammar"]);
      break;
    case "daily":
      await tx.dailyConversation.deleteMany();
      break;
    case "daily-attempts":
      await tx.dailyConversationAttempt.deleteMany();
      break;
    case "writing":
      await tx.writingPrompt.deleteMany();
      break;
    case "writing-drafts":
      await tx.writingDraft.deleteMany();
      await tx.writingAssistVersion.deleteMany();
      await tx.writingAIRequest.deleteMany({
        where: { operation: { not: "evaluation" } },
      });
      break;
    case "writing-results":
      await tx.writingSubmission.deleteMany();
      await tx.writingAIRequest.deleteMany({
        where: { operation: "evaluation" },
      });
      break;
    case "speaking":
      await scheduledSpeakingData();
      await tx.speakingSubmission.deleteMany();
      await tx.speakingPrompt.deleteMany();
      break;
    case "speaking-results":
      await scheduledSpeakingData(true);
      await tx.speakingSubmission.deleteMany();
      break;
    case "exams":
      await sessions(examKinds);
      break;
    case "exam-attempts":
      await sessions(["reading_exam_attempt", "competency_exam_attempt"]);
      break;
    case "revision":
      await scheduledPracticeData();
      await tx.practiceSession.deleteMany({
        where: { kind: { notIn: examKinds } },
      });
      break;
    case "review-logs":
      await tx.reviewLog.deleteMany();
      break;
    case "planner-progress": {
      const days = await tx.scheduleDay.findMany();
      for (const day of days) {
        let activities: unknown;
        try {
          activities = JSON.parse(day.activitiesJson);
        } catch {
          throw new Error(
            "Une séance contient des activités invalides. Réinitialisation annulée.",
          );
        }
        if (!Array.isArray(activities))
          throw new Error("Activités invalides. Réinitialisation annulée.");
        await tx.scheduleDay.update({
          where: { id: day.id },
          data: {
            completed: false,
            completedAt: null,
            activitiesJson: JSON.stringify(
              activities.map((activity) => ({ ...activity, checked: false })),
            ),
          },
        });
      }
      await tx.studyStreak.deleteMany();
      break;
    }
    case "planner-notes":
      await tx.scheduleDay.updateMany({ data: { notesJson: "{}" } });
      break;
    case "news-analysis":
      await tx.newsStudyPack.deleteMany();
      await tx.newsSimplification.deleteMany();
      await tx.newsDailyDigest.deleteMany();
      break;
    case "news-progress":
      await tx.newsProgress.deleteMany();
      break;
    case "audio":
      await tx.lesson.updateMany({
        where: {
          OR: [
            { audioUrl: { startsWith: "/uploads/audio/" } },
            { audioUrl: { startsWith: "/api/audio/" } },
          ],
        },
        data: { audioUrl: null },
      });
      await tx.speakingSubmission.updateMany({
        where: {
          OR: [
            { audioUrl: { startsWith: "/uploads/audio/" } },
            { audioUrl: { startsWith: "/api/audio/" } },
          ],
        },
        data: { audioUrl: null },
      });
      await tx.newsStory.updateMany({
        where: {
          OR: [
            { audioUrl: { startsWith: "/uploads/audio/" } },
            { audioUrl: { startsWith: "/api/audio/" } },
          ],
        },
        data: { audioUrl: null },
      });
      break;
    // Browser-only scopes deliberately leave database records intact.
    case "tutor":
      await tx.tutorNote.deleteMany();
      await tx.tutorConversation.deleteMany();
      break;
    case "preferences":
    case "lesson-notes":
    case "speaking-local":
    case "exercise-studio":
      break;
  }
}
