// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import { db } from "@/lib/db";
import { examFormatFromTags } from "@/lib/library-search";
import { getExamLibraryItems } from "@/lib/server/exam-library";
import { isBuilding } from "@/lib/lesson-build";
import { lessonStanding } from "@/lib/landing-library";

export type LandingSkill = "listening" | "reading" | "writing";
/** A competence whose landing shows the shared library: the three above, and speaking (12.6). */
export type LibrarySkill = LandingSkill | "speaking";

/**
 * Where an item stands for the learner. The app records a finished quiz and a writing draft or
 * correction; it does not record where someone stopped inside a lesson, so a lesson is « new »
 * until its quiz is answered.
 */
export type LandingStatus = "new" | "started" | "done" | "preparing" | "partial" | "failed";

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
  /** A lesson whose build stopped: the landing offers to try again what isn't done. */
  retry?: boolean;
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

async function examItems(skill: LibrarySkill): Promise<LandingItem[]> {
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
    // Reading always hid lessons with no text; one being built (or stopped) has its parts, and shows.
    where: { primarySkill: skill, ...(skill === "reading" ? { OR: [{ rawText: { not: "" } }, { parts: { some: {} } }] } : {}) },
    orderBy: { createdAt: "desc" },
    include: { parts: { select: { part: true, status: true } } },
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
    const { status, retry } = lessonStanding(
      { analysisStatus: lesson.analysisStatus, hasText: !!lesson.rawText.trim(), building: isBuilding(lesson.id), parts: lesson.parts },
      !!last,
    );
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
      ...(retry ? { retry } : {}),
    };
  });
}

async function writingItems(lessonId?: string): Promise<LandingItem[]> {
  const prompts = await db.writingPrompt.findMany({
    where: { generated: true, ...(lessonId ? { lessonId } : {}) },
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

/**
 * Everything a skill landing shows, from the same tables the older pages read. `lessonId` keeps the
 * writing landing's « exercises of this lesson » view (`/writing?lesson=`).
 */
export async function getSkillLanding(skill: LandingSkill, { lessonId }: { lessonId?: string } = {}): Promise<LandingData> {
  const exams = await examItems(skill);
  const examIds = new Set(exams.map((item) => item.id.replace(/^exam:/, "")));
  const own = skill === "writing" ? await writingItems(lessonId) : await lessonItems(skill, examIds);
  return { skill, items: [...exams, ...own] };
}

function speakingTask(promptType: string) {
  const type = promptType.toLowerCase();
  for (const [key, label] of [
    ["task1", "Tâche 1"], ["task2", "Tâche 2"], ["task3", "Tâche 3"],
    ["sectiona", "Section A"], ["sectionb", "Section B"], ["opinion", "Monologue d’opinion"],
  ] as const)
    if (type.includes(key)) return label;
  return "Dialogue naturel";
}

function speakingExam(promptType: string) {
  const type = promptType.toLowerCase();
  if (type.startsWith("tcf") || type.startsWith("task")) return "TCF Canada";
  if (type.startsWith("tef") || type.startsWith("section")) return "TEF Canada";
  return "Français général";
}

/** Words a search should find for each speaking task, as the older library searched. */
const speakingSearch: Record<string, string> = {
  "Tâche 1": "entretien interview se presenter questions personnelles",
  "Tâche 2": "interaction renseignements poser des questions information telephone",
  "Tâche 3": "opinion argumentation monologue point de vue",
  "Section A": "telephone petite annonce demande renseignements information",
  "Section B": "convaincre persuasion argumenter objection",
  "Monologue d’opinion": "opinion argumentation point de vue",
  "Dialogue naturel": "dialogue conversation echange",
};

/**
 * The speaking landing's library (12.6): the exam sets and the guided lessons. A lesson is « done »
 * once a practice session was saved for it; the app keeps no other trace of where one stopped.
 */
export async function getSpeakingLibrary(excludedKinds: string[]): Promise<LandingItem[]> {
  const exams = await examItems("speaking");
  const prompts = await db.speakingPrompt.findMany({
    where: { generated: true },
    orderBy: { createdAt: "desc" },
    include: {
      submissions: {
        where: { kind: { notIn: excludedKinds } },
        select: { submittedAt: true },
        orderBy: { submittedAt: "desc" },
      },
    },
  });
  const own = prompts.map((prompt): LandingItem => {
    const task = speakingTask(prompt.promptType);
    const exam = speakingExam(prompt.promptType);
    const sessions = prompt.submissions.length;
    return {
      id: prompt.id,
      title: prompt.title,
      href: `/speaking?mode=lesson&promptId=${encodeURIComponent(prompt.id)}`,
      kind: task,
      format: "lesson",
      exam,
      task,
      level: prompt.targetCefr,
      detail: `${task} · ${prompt.speakMinutes ?? 3} min de parole`,
      status: sessions ? "done" : "new",
      progress: sessions ? `${sessions} séance${sessions === 1 ? "" : "s"}` : undefined,
      ring: sessions ? { value: 1, max: 1 } : undefined,
      createdAt: iso(prompt.createdAt),
      touchedAt: iso(prompt.submissions[0]?.submittedAt ?? prompt.createdAt),
      searchText: `${exam} ${task} ${speakingSearch[task]} ${prompt.scenario}`,
    };
  });
  return [...exams, ...own];
}
