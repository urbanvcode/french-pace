// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { cacheRfiAudio } from "@/lib/ingestion/audio-uploader";
import { fillLessonFromSource, lessonTags, replaceLessonSegments } from "@/lib/ingestion/lesson-from-source";
import { saveTranscription } from "@/lib/ingestion/lesson-transcript";
import { askModel, needsPunctuation, punctuateSegments, type Asker, type PunctuationReport } from "@/lib/ingestion/punctuate";
import { resolveSource } from "@/lib/ingestion/sources";
import { lessonSourceType } from "@/lib/ingestion/classify-source";
import { transcribe } from "@/lib/ingestion/transcriber";
import {
  buildStages,
  isPartStage,
  learnerSourceMessage,
  type BuildStage,
  type BuildStageState,
  type LessonBuildView,
} from "@/lib/lesson-build-view";
import { enrichLesson, type EnrichmentPart } from "@/lib/lesson-enrichment";
import { makeLessonQuestions } from "@/lib/lesson-questions";
import { ensureLessonSentences, failLessonPart } from "@/lib/lessons";

/**
 * A link lesson, built where the learner can't interrupt it (7.6). The lesson row is made at
 * once and opened; the source, the questions and the other parts then fill it in from here, each
 * on its own. The app records what is done in the lesson itself (`LessonPart` rows, one more
 * for the source), so leaving the page and coming back shows the real state. Nothing here is
 * tied to the request that started it: a stop is a signal kept in this process.
 */
export type NewLessonInput =
  | { kind: "link"; source: "rfi" | "youtube" | "article"; url: string }
  | { kind: "text"; text: string; title?: string }
  | { kind: "upload"; audioUrl: string; title: string; text: string };

export type BuildOptions = {
  /** An automatic connection: a manual exchange has no way to fill a lesson by itself. */
  provider: string;
  /** The depth setting; without one the questions follow the length of the source. */
  questionCount?: number;
};

type Entry = {
  controller: AbortController;
  running: Set<BuildStage>;
  queued: Set<BuildStage>;
  /** The generation jobs this run started, for a report of what it cost. */
  jobs: string[];
  done: Promise<void>;
};
const state = globalThis as typeof globalThis & { frenchprepLessonBuilds?: Map<string, Entry> };
const builds = () => (state.frenchprepLessonBuilds ??= new Map());

export const isBuilding = (lessonId: string) => builds().has(lessonId);

/** Test seam: reads sources with another resolver. Pass null to go back to the real ones. */
let resolver: typeof resolveSource = resolveSource;
export function useSourceResolver(next: typeof resolveSource | null) {
  resolver = next ?? resolveSource;
}

/**
 * Test runs only (`FRENCHPREP_TEST_MODE=1`): waits this long before the source and before the
 * parts, so a browser test can look at a lesson that is still filling in. A stop ends it.
 */
async function testHold(signal: AbortSignal) {
  const ms = process.env.FRENCHPREP_TEST_MODE === "1" ? Number(process.env.FRENCHPREP_LESSON_BUILD_HOLD_MS) : 0;
  if (!ms || signal.aborted) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
  });
}

/** Test seam: punctuates with another model call. Pass null to go back to the real one. */
let asker: ((provider: string) => Asker) | null = null;
export function usePunctuationAsker(next: ((provider: string) => Asker) | null) {
  asker = next;
}
/** What the punctuation pass did for this lesson's latest build, for the gate's report. */
const lastPunctuation = new Map<string, PunctuationReport>();
export const punctuationOfLastBuild = (lessonId: string) => lastPunctuation.get(lessonId) ?? null;

/** The jobs of this lesson's latest build, kept for the gate's report. Newest 200 lessons only. */
const lastJobs = new Map<string, string[]>();
export const jobsOfLastBuild = (lessonId: string) => lastJobs.get(lessonId) ?? [];

/** For tests: waits for what is running for this lesson to end. */
export const waitForLessonBuild = (lessonId: string) => builds().get(lessonId)?.done ?? Promise.resolve();

async function setSource(lessonId: string, status: "pending" | "done" | "failed", error: string | null = null) {
  await db.lessonPart.upsert({
    where: { lessonId_part: { lessonId, part: "source" } },
    create: { lessonId, part: "source", status, error },
    update: { status, error },
  });
}

const examFromTags = (tagsJson: string): "tcf" | "tef" | "general" =>
  tagsJson.includes("TCF") ? "tcf" : tagsJson.includes("TEF") ? "tef" : "general";

const GENERIC_NO_TEXT = "Cette leçon n’a pas encore de texte. Collez le texte de la leçon pour continuer.";

/**
 * The pass for a lesson that already has its rows: only while no row has a translation yet, since
 * the rows are replaced. A lesson stopped during the first pass comes back here; one whose parts ran
 * is never touched.
 */
async function punctuateSavedRows(lessonId: string, signal: AbortSignal, options: BuildOptions) {
  const rows = await db.sentence.findMany({ where: { lessonId }, orderBy: { orderIndex: "asc" } });
  if (!rows.length || rows.some((row) => row.englishText.trim() || row.startTimeMs === null || row.endTimeMs === null)) return;
  const segments = rows.map((row) => ({ text: row.frenchText, startTimeMs: row.startTimeMs!, endTimeMs: row.endTimeMs! }));
  if (!needsPunctuation(segments)) return;
  const punctuated = await punctuateSegments(segments, (asker ?? askModel)(options.provider), signal);
  lastPunctuation.set(lessonId, punctuated.report);
  if (signal.aborted || !punctuated.report.applied) return;
  await replaceLessonSegments(lessonId, punctuated.segments);
}

/** Reads the source, or transcribes the audio. True when the lesson has its text afterwards. */
async function sourceStage(lessonId: string, signal: AbortSignal, options: BuildOptions) {
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id: lessonId } });
  await setSource(lessonId, "pending");
  if (lesson.rawText.trim()) {
    // A lesson that was stopped while its captions were being punctuated still has its first rows.
    if (lesson.sourceType === "youtube" && lesson.timingSource === "captions" && options.provider !== "manual") {
      await punctuateSavedRows(lessonId, signal, options);
      if (signal.aborted) return false;
    }
    await setSource(lessonId, "done");
    return true;
  }
  try {
    if (lesson.sourceUrl && lesson.sourceType !== "upload") {
      const kind = lesson.sourceType === "website" ? "article" : (lesson.sourceType as "rfi" | "youtube");
      const source = await resolver({ kind, url: lesson.sourceUrl }, { signal });
      if (signal.aborted) return false;
      await fillLessonFromSource(lessonId, source);
      // The text is there for the learner now. Captions with almost no punctuation are then given
      // sentences before the parts start; a pass that fails leaves the rows as they are.
      if (source.kind === "youtube" && source.timingSource === "captions" && options.provider !== "manual" && needsPunctuation(source.segments)) {
        const punctuated = await punctuateSegments(source.segments, (asker ?? askModel)(options.provider), signal);
        lastPunctuation.set(lessonId, punctuated.report);
        if (signal.aborted) return false;
        if (punctuated.report.applied)
          await fillLessonFromSource(lessonId, { ...source, segments: punctuated.segments, text: punctuated.segments.map((s) => s.text).join(" ") });
      }
      await setSource(lessonId, "done");
      return true;
    }
    if (lesson.audioUrl) {
      const local = lesson.audioUrl.startsWith("/api/audio/") ? lesson.audioUrl : await cacheRfiAudio(lesson.audioUrl);
      const t = await transcribe({ audioUrl: local, signal });
      if (t.status !== "ok") {
        if (t.status === "failed") console.error("[lesson-build] transcription failed", t.error);
        // The note is the learner's: it says what to do instead.
        await setSource(lessonId, "failed", t.note);
        return false;
      }
      await saveTranscription(lessonId, local, t);
      await setSource(lessonId, "done");
      return true;
    }
    await setSource(lessonId, "failed", GENERIC_NO_TEXT);
    return false;
  } catch (error) {
    // A stop is the learner's choice: the source stays as it was, to try again.
    if (signal.aborted) return false;
    console.error("[lesson-build] source failed", error);
    await setSource(lessonId, "failed", learnerSourceMessage(error));
    return false;
  }
}

async function run(lessonId: string, entry: Entry, only: BuildStage[] | undefined, options: BuildOptions) {
  const { signal } = entry.controller;
  const stage = async (key: BuildStage, work: () => Promise<unknown>) => {
    entry.queued.delete(key);
    entry.running.add(key);
    try {
      const outcome = await work();
      for (const item of Array.isArray(outcome) ? outcome : [outcome])
        if (item && typeof item === "object" && "jobId" in item && typeof item.jobId === "string") entry.jobs.push(item.jobId);
    } catch (error) {
      // A part that threw, not one that failed on its own, still shouldn't cost the others.
      if (!signal.aborted && isPartStage(key)) {
        console.error(`[lesson-build] ${key} failed`, error);
        await failLessonPart(lessonId, key, error).catch(() => {});
      }
    } finally {
      entry.running.delete(key);
    }
  };
  try {
    // A finished lesson, which every old lesson is, is never touched: not even its questions.
    const current = await db.lesson.findUniqueOrThrow({ where: { id: lessonId }, select: { analysisStatus: true } });
    if (current.analysisStatus === "ready") return;
    if (!only || only.includes("source")) {
      entry.queued.delete("source");
      entry.running.add("source");
      await testHold(signal);
      const ok = await sourceStage(lessonId, signal, options).finally(() => entry.running.delete("source"));
      if (!ok || signal.aborted) return;
    }
    await testHold(signal);
    if (signal.aborted) return;
    // The sentence rows exist once, here, before parts that write onto them start together.
    await ensureLessonSentences(lessonId);
    const lesson = await db.lesson.findUniqueOrThrow({ where: { id: lessonId }, select: { tagsJson: true } });
    const exam = examFromTags(lesson.tagsJson);
    const wanted = (key: BuildStage) => !only || only.includes(key);
    const tasks: Promise<void>[] = [];
    // The questions start first: they are what the lesson is for, and its time is theirs. The other
    // parts join once those calls are going out: earlier, they take the free turns ahead of them.
    let questionsAsking = () => {};
    const inLine = new Promise<void>((resolve) => (questionsAsking = resolve));
    if (wanted("questions"))
      tasks.push(
        stage("questions", () =>
          makeLessonQuestions({ lessonId, provider: options.provider, targetQuestionCount: options.questionCount, exam, signal, onAsking: questionsAsking }).finally(questionsAsking),
        ),
      );
    else questionsAsking();
    for (const part of ["translations", "vocabulary", "connectors"] as EnrichmentPart[])
      if (wanted(part)) tasks.push(stage(part, () => inLine.then(() => enrichLesson({ lessonId, provider: options.provider, parts: [part], signal, behindQuestions: wanted("questions") }))));
    await Promise.all(tasks);
  } catch (error) {
    if (!signal.aborted) console.error("[lesson-build] stopped by an error", error);
  } finally {
    lastJobs.set(lessonId, entry.jobs);
    if (lastJobs.size > 200) lastJobs.delete(lastJobs.keys().next().value!);
    builds().delete(lessonId);
  }
}

/** Starts the missing stages, or just `only`. Does nothing if this lesson is already being built. */
export function startBuild(lessonId: string, options: BuildOptions, only?: BuildStage[]) {
  if (builds().has(lessonId)) return false;
  const queued = new Set<BuildStage>((only ?? buildStages) as readonly BuildStage[]);
  const entry = { controller: new AbortController(), running: new Set<BuildStage>(), queued, jobs: [] } as unknown as Entry;
  entry.done = Promise.resolve().then(() => run(lessonId, entry, only, options));
  builds().set(lessonId, entry);
  return true;
}

/** The learner's Stop. What was finished stays, and nothing counts as failed. */
export function stopBuild(lessonId: string) {
  const entry = builds().get(lessonId);
  if (!entry) return false;
  entry.controller.abort();
  return true;
}

/** Opens a lesson at once and starts filling it. Returns as soon as the row exists. */
export async function startLessonBuild(
  input: NewLessonInput,
  { level, skill, exam }: { level: string; skill: "listening" | "reading"; exam?: "tcf" | "tef" | "general" },
  options: BuildOptions,
) {
  const tagsJson = lessonTags({ skill, exam });
  const common = { cefrLevel: level, primarySkill: skill, ...(tagsJson ? { tagsJson } : {}) };
  const lesson = await db.lesson.create({
    data:
      input.kind === "link"
        ? {
            ...common,
            title: new URL(input.url).hostname.replace(/^www\./, ""),
            rawText: "",
            sourceType: lessonSourceType[input.source],
            sourceUrl: input.url,
          }
        : input.kind === "upload"
          ? { ...common, title: input.title, rawText: input.text.trim(), sourceType: "upload", audioUrl: input.audioUrl }
          : {
              ...common,
              title: input.title?.trim() || input.text.trim().split(/\s+/).slice(0, 8).join(" ").slice(0, 80),
              rawText: input.text.trim(),
              sourceType: "text",
            },
  });
  await setSource(lesson.id, "pending");
  startBuild(lesson.id, options);
  return lesson.id;
}

/** Text the learner adds to an opened lesson that has none, then the rest fills in. */
export async function addLessonText(lessonId: string, text: string, options: BuildOptions) {
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id: lessonId } });
  if (lesson.rawText.trim()) throw new Error("Cette leçon a déjà son texte.");
  if (isBuilding(lessonId)) throw new Error("La leçon est en cours de préparation.");
  await db.lesson.update({ where: { id: lessonId }, data: { rawText: text.trim(), timingSource: "none" } });
  startBuild(lessonId, options);
}

export async function readLessonBuild(lessonId: string): Promise<LessonBuildView | null> {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: { analysisStatus: true, rawText: true, parts: { select: { part: true, status: true, error: true } } },
  });
  if (!lesson) return null;
  const entry = builds().get(lessonId);
  const hasText = !!lesson.rawText.trim();
  const row = (part: string) => lesson.parts.find((p) => p.part === part);
  const stages: LessonBuildView["stages"] = [];
  for (const key of buildStages) {
    // Lessons not made this way have no source row, and nothing to show for it once they have text.
    if (key === "source" && !row("source") && hasText) continue;
    const saved = row(key)?.status;
    const stateOf: BuildStageState =
      saved === "done" || saved === "too_short"
        ? "done"
        : entry?.running.has(key)
          ? "running"
          : entry?.queued.has(key)
            ? "waiting"
            : saved === "failed"
              ? "failed"
              : "stopped";
    stages.push({ key, state: stateOf });
  }
  const sourceRow = row("source");
  const translated = await db.sentence.count({ where: { lessonId, NOT: { englishText: "" } } });
  return {
    lessonId,
    building: !!entry,
    hasText,
    lessonStatus: lesson.analysisStatus,
    stages,
    message: !hasText ? (sourceRow?.status === "failed" && sourceRow.error ? sourceRow.error : null) : null,
    version: [lesson.rawText.length, lesson.analysisStatus, translated, ...lesson.parts.map((p) => `${p.part}:${p.status}`).sort()].join("|"),
  };
}
