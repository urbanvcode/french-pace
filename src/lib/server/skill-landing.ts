import "server-only";
import { db } from "@/lib/db";
import { examFormatFromTags } from "@/lib/library-search";
import { getExamLibraryItems } from "@/lib/server/exam-library";

export type LandingSkill = "listening" | "reading" | "writing";

/**
 * Where an item stands for the learner. The app records a finished quiz and a writing draft or
 * correction; it does not record where someone stopped inside a lesson, so a lesson is « new »
 * until its quiz is answered.
 */
export type LandingStatus = "new" | "started" | "done" | "preparing" | "partial";

export type LandingItem = {
  id: string;
  title: string;
  href: string;
  /** The kind of source or exercise, such as « RFI » or « Tâche 2 ». */
  kind: string;
  format: "lesson" | "exam";
  exam?: string;
  task?: string;
  tasks?: string[];
  scope?: string;
  level: string;
  /** One quiet line: length, words or questions. */
  detail: string;
  status: LandingStatus;
  /** What was done, such as « 7/10 » or « 2 corrections ». */
  progress?: string;
  /** How far along, for a ring: a quiz score, a draft's words, the last correction's mark. */
  ring?: { value: number; max: number };
  createdAt: string;
  /** When the learner last did something with it, for « Reprendre ». */
  touchedAt: string;
  searchText: string;
};

export type LandingData = {
  skill: LandingSkill;
  items: LandingItem[];
};

const iso = (value: Date) => value.toISOString();
const minutes = (seconds: number | null) =>
  seconds ? `${Math.max(1, Math.round(seconds / 60))} min` : undefined;

function lessonKind(skill: LandingSkill, sourceType: string) {
  if (sourceType === "rfi") return "RFI";
  if (sourceType === "youtube") return "YouTube";
  if (sourceType === "upload") return "Fichier audio";
  if (sourceType === "generated-reading-exam") return "Format examen";
  if (sourceType === "generated") return skill === "listening" ? "Audio créé" : "Texte créé";
  if (sourceType === "text") return "Texte original";
  if (sourceType === "url") return "Article importé";
  return sourceType;
}

function writingTask(promptType: string) {
  for (const [key, label] of [
    ["task1", "Tâche 1"], ["task2", "Tâche 2"], ["task3", "Tâche 3"],
    ["sectionA", "Section A"], ["sectionB", "Section B"], ["email", "Courriel"], ["summary", "Synthèse"],
  ] as const)
    if (promptType.includes(key)) return label;
  return "Opinion";
}

const examName = (examType: string) =>
  examType === "general" ? "Français général" : `${examType.toUpperCase()} Canada`;

async function examItems(skill: LandingSkill): Promise<LandingItem[]> {
  return (await getExamLibraryItems(skill)).map((item) => ({
    id: `exam:${item.id}`,
    title: item.title,
    href: item.href,
    kind: item.scope === "full" ? "Examen complet" : "Série d’entraînement",
    format: "exam",
    exam: item.exam,
    tasks: item.tasks,
    scope: item.scope,
    level: item.level,
    detail: item.summary,
    status: item.activityCount ? "done" : "new",
    ring: item.activityCount ? { value: 1, max: 1 } : undefined,
    progress: item.activityCount ? item.activity.split(" · ").slice(0, 2).join(" · ") : undefined,
    createdAt: item.date,
    touchedAt: item.date,
    searchText: item.tags.join(" "),
  }));
}

async function lessonItems(skill: "listening" | "reading", exclude: Set<string>): Promise<LandingItem[]> {
  const lessons = await db.lesson.findMany({
    where: { primarySkill: skill, ...(skill === "reading" ? { rawText: { not: "" } } : {}) },
    orderBy: { createdAt: "desc" },
  });
  const shown = lessons.filter((lesson) => !exclude.has(lesson.id));
  const attempts = shown.length
    ? await db.quizAttempt.findMany({
        where: { lessonId: { in: shown.map((lesson) => lesson.id) } },
        orderBy: { createdAt: "desc" },
      })
    : [];
  return shown.map((lesson) => {
    const mine = attempts.filter((attempt) => attempt.lessonId === lesson.id);
    const last = mine[0];
    const status: LandingStatus =
      lesson.analysisStatus === "pending" ? "preparing" : last ? "done" : lesson.analysisStatus === "partial" ? "partial" : "new";
    const exam = examFormatFromTags(lesson.tagsJson);
    return {
      id: lesson.id,
      title: lesson.title,
      href: `/study/${lesson.id}?mode=${skill}`,
      kind: lessonKind(skill, lesson.sourceType),
      format: "lesson",
      exam,
      level: lesson.cefrLevel,
      detail: [lessonKind(skill, lesson.sourceType), minutes(lesson.durationSeconds)].filter(Boolean).join(" · "),
      status,
      progress: last ? `${last.score}/${last.total}${mine.length > 1 ? ` · ${mine.length} fois` : ""}` : undefined,
      ring: last ? { value: last.score, max: last.total } : undefined,
      createdAt: iso(lesson.createdAt),
      touchedAt: iso(last?.createdAt ?? lesson.createdAt),
      searchText: `${lesson.sourceType} ${exam ?? ""}`,
    };
  });
}

async function writingItems(): Promise<LandingItem[]> {
  const prompts = await db.writingPrompt.findMany({
    where: { generated: true },
    orderBy: { createdAt: "desc" },
    include: {
      draft: { select: { text: true, updatedAt: true } },
      submissions: {
        select: { submittedAt: true, scoreGrammar: true, scoreVocabulary: true, scoreCoherence: true },
        orderBy: { submittedAt: "desc" },
      },
    },
  });
  return prompts.map((prompt) => {
    const lastCorrection = prompt.submissions[0]?.submittedAt;
    const draftWords = prompt.draft?.text.trim() ? prompt.draft.text.trim().split(/\s+/).length : 0;
    // A draft newer than the last correction is work in progress.
    const drafting = draftWords > 0 && (!lastCorrection || prompt.draft!.updatedAt > lastCorrection);
    const status: LandingStatus = drafting ? "started" : prompt.submissions.length ? "done" : "new";
    const words = `${prompt.minWords ?? prompt.suggestedWords}${prompt.maxWords ? `–${prompt.maxWords}` : "+"} mots`;
    const task = writingTask(prompt.promptType);
    const latest = prompt.submissions[0];
    const target = prompt.minWords ?? prompt.suggestedWords;
    return {
      id: prompt.id,
      title: prompt.title,
      href: `/writing?prompt=${prompt.id}`,
      kind: task,
      format: "lesson",
      exam: examName(prompt.examType),
      task,
      level: prompt.targetCefr,
      detail: `${task} · ${words}`,
      status,
      progress: drafting
        ? `Brouillon de ${draftWords} mot${draftWords === 1 ? "" : "s"}`
        : prompt.submissions.length
          ? `${prompt.submissions.length} correction${prompt.submissions.length === 1 ? "" : "s"}`
          : undefined,
      ring: drafting
        ? { value: draftWords, max: target }
        : latest
          ? { value: Math.round((latest.scoreGrammar + latest.scoreVocabulary + latest.scoreCoherence) / 3), max: 100 }
          : undefined,
      createdAt: iso(prompt.createdAt),
      touchedAt: iso(
        [prompt.draft?.updatedAt, lastCorrection, prompt.createdAt]
          .filter((value): value is Date => !!value)
          .sort((a, b) => b.getTime() - a.getTime())[0],
      ),
      searchText: `${prompt.examType} ${prompt.promptType.replaceAll("_", " ")}`,
    };
  });
}

/** Everything a skill landing shows, from the same tables the current pages read. */
export async function getSkillLanding(skill: LandingSkill): Promise<LandingData> {
  const exams = await examItems(skill);
  const examIds = new Set(exams.map((item) => item.id.replace(/^exam:/, "")));
  const own = skill === "writing" ? await writingItems() : await lessonItems(skill, examIds);
  return { skill, items: [...exams, ...own] };
}
