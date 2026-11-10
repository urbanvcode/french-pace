import { db } from "@/lib/db";
import type {
  AnswerAnalysis,
  AnalysisSource,
} from "@/lib/quiz/answer-analysis";
import {
  buildPatterns,
  type PatternFilter,
  type Patterns,
} from "@/lib/quiz/patterns";
import {
  AnalysisUnavailable,
  answeredKinds,
  loadAnswerAnalysis,
} from "./answer-analysis";

/**
 * Chunk 11.4's reading: the finished attempts, each opened by 11.1's loader, then only the counts leave.
 * Nothing is generated and no AI is called, so opening it costs nothing and an unreadable attempt only
 * drops out. No answer key or source text goes to the page, only target names, counts and question stems.
 */
const MAX_ATTEMPTS = 150;
const PARALLEL = 4;

type Candidate = { source: AnalysisSource; id: string; at: number };

async function candidates(
  since: Date | null,
): Promise<{ list: Candidate[]; writingTexts: number }> {
  const after = since ? { gte: since } : undefined;
  const [activities, sessions, exams, listening, quizzes, writing] =
    await Promise.all([
      db.scheduledActivityAttempt.findMany({
        where: {
          status: "completed",
          format: { notIn: ["writing", "speaking"] },
          feedbackJson: { not: "" },
          completedAt: after,
        },
        select: { id: true, completedAt: true },
        orderBy: { completedAt: "desc" },
        take: MAX_ATTEMPTS + 1,
      }),
      db.practiceSession.findMany({
        where: {
          kind: { in: [...answeredKinds] },
          status: "completed",
          completedAt: after,
        },
        select: { id: true, completedAt: true },
        orderBy: { completedAt: "desc" },
        take: MAX_ATTEMPTS + 1,
      }),
      db.practiceSession.findMany({
        where: {
          kind: "reading_exam_attempt",
          status: "completed",
          completedAt: after,
        },
        select: { id: true, completedAt: true },
        orderBy: { completedAt: "desc" },
        take: MAX_ATTEMPTS + 1,
      }),
      db.practiceSession.findMany({
        where: {
          kind: "competency_exam_attempt",
          status: "completed",
          completedAt: after,
        },
        select: { id: true, completedAt: true },
        orderBy: { completedAt: "desc" },
        take: MAX_ATTEMPTS + 1,
      }),
      db.quizAttempt.findMany({
        where: { createdAt: after },
        select: { id: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: MAX_ATTEMPTS + 1,
      }),
      // M.2: writing judged by the one judgement. Older results have no categories and stay out.
      db.writingSubmission.findMany({
        where: {
          feedbackJson: { contains: '"judgementVersion"' },
          submittedAt: after,
        },
        select: { id: true, submittedAt: true, userText: true },
        orderBy: { submittedAt: "desc" },
        take: MAX_ATTEMPTS + 1,
      }),
    ]);
  // The same text marked again counts once: its newest marking.
  const seenTexts = new Set<string>();
  const texts = writing.filter((row) => {
    const key = row.userText.trim().replace(/\s+/gu, " ");
    if (seenTexts.has(key)) return false;
    seenTexts.add(key);
    return true;
  });
  const time = (date: Date | null) => date?.getTime() ?? 0;
  const list = [
    ...activities.map((row) => ({
      source: "activity" as const,
      id: row.id,
      at: time(row.completedAt),
    })),
    ...sessions.map((row) => ({
      source: "practice" as const,
      id: row.id,
      at: time(row.completedAt),
    })),
    ...exams.map((row) => ({
      source: "reading_exam" as const,
      id: row.id,
      at: time(row.completedAt),
    })),
    ...listening.map((row) => ({
      source: "competency_exam" as const,
      id: row.id,
      at: time(row.completedAt),
    })),
    ...quizzes.map((row) => ({
      source: "quiz" as const,
      id: row.id,
      at: time(row.createdAt),
    })),
    ...texts.map((row) => ({
      source: "writing" as const,
      id: row.id,
      at: time(row.submittedAt),
    })),
  ].sort((a, b) => b.at - a.at);
  return { list, writingTexts: texts.length };
}

async function openAll(list: Candidate[]) {
  const opened: AnswerAnalysis[] = [];
  let next = 0;
  async function worker() {
    while (next < list.length) {
      const entry = list[next++];
      try {
        const analysis = await loadAnswerAnalysis(entry.source, entry.id);
        // An old quiz row that is really a reading exam shows up as that exam, which is read on its own.
        if (analysis.source === entry.source) opened.push(analysis);
      } catch (error) {
        // What isn't graded, has no questions or can't be read is left out. Anything else is a real fault.
        if (!(error instanceof AnalysisUnavailable)) throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return opened;
}

export type PatternsReply = Patterns & {
  /** More finished attempts exist than were read: the oldest are left out. */
  truncated: boolean;
};

/** The limit is how many attempts are read: the default is the app's own, a smaller one is for tests. */
export async function loadPatterns(
  filter: PatternFilter = {},
  limit = MAX_ATTEMPTS,
): Promise<PatternsReply> {
  const now = filter.now ?? new Date();
  const since = filter.days
    ? new Date(now.getTime() - filter.days * 86_400_000)
    : null;
  const { list: found, writingTexts } = await candidates(since);
  const list = found.slice(0, limit);
  const opened = await openAll(list);
  // A written exam that opened is a text set too; one with no mistake doesn't open, so it isn't counted.
  const writtenExams = opened.filter(
    (attempt) =>
      attempt.source === "competency_exam" &&
      attempt.questions.some((q) => q.target?.id.startsWith("writing:")),
  ).length;
  return {
    ...buildPatterns(opened, {
      ...filter,
      now,
      writingTexts: writingTexts + writtenExams,
    }),
    truncated: found.length > limit,
  };
}
