// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/*
 * The creator's draft (12.1): every choice in one object, how an opening request fills it, what
 * follows from it (full exam, counts, ready to create), and its planner copy in localStorage.
 */
import { defaultReadingOptions, type ReadingFormatOptions } from "@/components/reading/ReadingExamOptions";
import { plannerSpeakingTask, plannerWritingTask } from "@/lib/schedule/lesson-draft";
import { classifySourceInput } from "@/lib/ingestion/classify-source";
import { defaultSpeakingTask, readingLengths, type Exam, type LessonSkill, type Source } from "./catalog";
import { sourceFieldReady } from "./SourceField";

export type Draft = {
  skill: LessonSkill;
  source: Source;
  level: string;
  exam: Exam;
  /** Reading passage length: standard, long, intense. */
  length: string;
  readingOptions: ReadingFormatOptions;
  /** Writing and speaking: the full exam rather than one task. */
  examFormat: boolean;
  listeningScope: "short" | "full";
  /** Listening from an RFI link: two exam questions on a chosen extract. */
  useSourceClip: boolean;
  clipStart: number;
  clipEnd: number;
  task: string;
  theme: string;
  instructions: string;
  title: string;
  url: string;
  text: string;
  quiz: boolean;
  quizDepth: "auto" | "compact" | "full";
};

/** What a page sends with `frenchprep:create-lesson`. */
export type OpenRequest = {
  origin?: "planner";
  activityTitle?: string;
  scheduleId?: string;
  activityId?: string;
  skill?: LessonSkill;
  theme?: string;
  instructions?: string;
  level?: string;
  exam?: string;
  task?: string;
  step?: number;
  listeningScope?: "short" | "full";
  examFormat?: boolean;
  readingFormat?: "passage" | "exam";
  readingScope?: "short" | "medium" | "full" | "targeted";
  readingFocus?: typeof defaultReadingOptions.focus;
};

const exams: Exam[] = ["tcf", "tef", "general"];
const asExam = (value: string | undefined): Exam => (exams.includes(value as Exam) ? (value as Exam) : "tcf");

export function draftFor(request: OpenRequest, defaultLevel: string): Draft {
  const skill = request.skill || "listening";
  const exam = asExam(request.exam);
  const planner = request.origin === "planner";
  const task =
    request.task ||
    (skill === "writing"
      ? plannerWritingTask(exam, request.instructions || "")
      : skill === "speaking"
        ? planner
          ? plannerSpeakingTask(exam, request.instructions || "")
          : defaultSpeakingTask(exam)
        : "task1");
  return {
    skill,
    // Listening from a skill page starts on a document; from the planner, on audios made for it.
    source: skill === "listening" && !planner ? "rfi" : "ai",
    level: request.level || defaultLevel,
    exam,
    length: "standard",
    readingOptions:
      skill === "reading"
        ? {
            ...defaultReadingOptions,
            format: request.readingFormat ?? "passage",
            scope: request.readingScope ?? "short",
            focus: request.readingFocus ?? "everyday",
          }
        : defaultReadingOptions,
    examFormat: request.examFormat || false,
    listeningScope: request.listeningScope || (planner ? "short" : "full"),
    useSourceClip: false,
    clipStart: 0,
    clipEnd: 90,
    task,
    theme: request.theme || "",
    instructions: request.instructions || "",
    title: request.theme?.split(".")[0] || "",
    url: "",
    text: "",
    quiz: true,
    quizDepth: "auto",
  };
}

/** A new competence starts over, keeping the course and level. */
export function draftForSkill(previous: Draft, skill: LessonSkill): Draft {
  return {
    ...draftFor({ skill, exam: previous.exam, level: previous.level }, previous.level),
    source: skill === "listening" ? "rfi" : "ai",
  };
}

/** A new course changes the task to that course's, and closes what it can't offer. */
export function draftForExam(previous: Draft, exam: Exam, fromPlanner: boolean): Draft {
  const task =
    previous.skill === "writing"
      ? plannerWritingTask(exam, previous.instructions)
      : previous.skill === "speaking" && fromPlanner
        ? plannerSpeakingTask(exam, previous.instructions)
        : exam === "tef"
          ? "sectionA"
          : exam === "tcf"
            ? "task2"
            : previous.skill === "speaking"
              ? "dialogue"
              : "opinion";
  return {
    ...previous,
    exam,
    task,
    // Audios made in an exam format need TCF or TEF; Français général listens to a document.
    source: exam === "general" && previous.skill === "listening" && previous.source === "ai" ? "rfi" : previous.source,
    readingOptions: { ...previous.readingOptions, format: exam === "general" ? "passage" : previous.readingOptions.format, focus: "everyday" },
  };
}

/** The kind of document the one field holds decides the source, so the create paths read as before. */
export function sourceFor(value: string, file: File | null): Source {
  if (file) return "upload";
  const guess = classifySourceInput(value);
  return guess.kind === "link" ? (guess.source === "article" ? "website" : guess.source) : "text";
}

/** What follows from the draft, for the questions, the foot and the create paths. */
export function facts(d: Draft) {
  const ai = d.source === "ai";
  const readingExam = d.skill === "reading" && ai && d.readingOptions.format === "exam";
  const fullReadingExam = readingExam && d.readingOptions.scope === "full";
  const competencyExam = d.skill !== "reading" && ai && d.exam !== "general" && (d.examFormat || d.skill === "listening");
  const fullExam = fullReadingExam || (competencyExam && (d.skill !== "listening" || d.listeningScope === "full"));
  const sourceClip = d.skill === "listening" && d.source === "rfi" && d.useSourceClip && d.exam !== "general";
  const quizShown =
    (d.skill === "listening" || d.skill === "reading") && !competencyExam && !sourceClip && !readingExam;
  const quizOn = d.quiz || (d.skill === "reading" && ai);
  const depthCount = d.quizDepth === "compact" ? 5 : d.quizDepth === "full" ? 15 : null;
  let questions: number | null = null;
  let minutes: number | null = null;
  if (sourceClip) questions = 2;
  else if (competencyExam && d.skill === "listening") {
    questions = d.listeningScope === "full" ? (d.exam === "tcf" ? 39 : 40) : 12;
    minutes = d.listeningScope === "short" ? 15 : d.exam === "tcf" ? 35 : 40;
  } else if (competencyExam) minutes = d.skill === "writing" ? 60 : d.exam === "tcf" ? 12 : 15;
  else if (readingExam) {
    questions = { short: 12, medium: 20, targeted: 12, full: d.exam === "tef" ? 40 : 39 }[d.readingOptions.scope];
    if (fullReadingExam) minutes = 60;
  } else if (quizShown && quizOn)
    questions = depthCount ?? (d.skill === "reading" && ai ? readingLengths.find((l) => l.id === d.length)?.questions ?? 6 : null);
  return { ai, readingExam, fullReadingExam, competencyExam, fullExam, sourceClip, quizShown, quizOn, questions, minutes };
}

/** Whether the source part is complete: a theme long enough, a link, a file or a text. */
export function sourceReady(d: Draft, file: File | null, oneField: boolean) {
  const f = facts(d);
  const themed = d.theme.trim().length > 0;
  if (f.ai) {
    if (f.competencyExam && !(d.skill === "listening" && d.listeningScope === "short")) return true;
    if (f.readingExam && (d.readingOptions.scope === "full" || !themed)) return true;
    return !themed || d.theme.trim().length >= 2;
  }
  if (oneField) return sourceFieldReady(d.source === "rfi" || d.source === "youtube" || d.source === "website" ? d.url : d.text, file);
  if (d.source === "upload") return !!file;
  if (d.source === "rfi" || d.source === "youtube" || d.source === "website") return d.url.trim().length > 5;
  return d.text.trim().length > 20;
}

export const plannerKey = (scheduleId: string, activityId: string) => `frenchprep:planner-lesson:${scheduleId}:${activityId}`;

/** A planner draft saved before: only fields of the right type come back. */
export function restoreDraft(draft: Draft, saved: unknown): { draft: Draft; question?: string } {
  if (!saved || typeof saved !== "object") return { draft };
  const s = saved as Record<string, unknown>;
  const next = { ...draft };
  for (const key of ["theme", "instructions", "title", "url", "text", "level", "task"] as const)
    if (typeof s[key] === "string") next[key] = s[key] as string;
  if (exams.includes(s.exam as Exam)) next.exam = s.exam as Exam;
  if (["ai", "rfi", "text", "youtube", "website", "upload"].includes(s.source as string)) next.source = s.source as Source;
  for (const key of ["examFormat", "quiz", "useSourceClip"] as const) if (typeof s[key] === "boolean") next[key] = s[key] as boolean;
  if (s.listeningScope === "short" || s.listeningScope === "full") next.listeningScope = s.listeningScope;
  if (["standard", "long", "intense"].includes(s.length as string)) next.length = s.length as string;
  if (["auto", "compact", "full"].includes(s.quizDepth as string)) next.quizDepth = s.quizDepth as Draft["quizDepth"];
  const options = s.readingOptions as ReadingFormatOptions | undefined;
  if (options?.format && options.scope && options.focus) next.readingOptions = options;
  if (typeof s.clipStart === "number") next.clipStart = s.clipStart;
  if (typeof s.clipEnd === "number") next.clipEnd = s.clipEnd;
  // Drafts saved before 12.1 kept a theme behind a switch: switched off, the theme didn't count.
  if (s.useTheme === false) next.theme = "";
  return { draft: next, question: typeof s.question === "string" ? s.question : undefined };
}
