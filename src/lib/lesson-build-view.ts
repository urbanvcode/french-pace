// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * What a lesson being built looks like to a screen (7.6): which stages are done, running or still
 * to come, in the learner's words. No database, so the study page and its client part share it.
 * Nothing here names a provider, a model, a job or an error code.
 */
import { lessonParts, type LessonPartName } from "@/lib/lesson-parts";

/** The source comes first; the other four are the lesson's parts (7.2), filled at the same time. */
export const buildStages = ["source", "questions", "translations", "vocabulary", "connectors"] as const;
export type BuildStage = (typeof buildStages)[number];

/**
 * `waiting`: queued behind the source. `stopped`: nothing is running and the stage isn't done,
 * either because the learner stopped it or because the app restarted. `failed` kept its own try.
 */
export type BuildStageState = "done" | "running" | "waiting" | "failed" | "stopped";

export type LessonBuildView = {
  lessonId: string;
  /** Something is running for this lesson right now. */
  building: boolean;
  /** The lesson has its French text, so the page can show it. */
  hasText: boolean;
  lessonStatus: string;
  stages: { key: BuildStage; state: BuildStageState }[];
  /** A sentence for the learner about the source, when it couldn't be read. */
  message: string | null;
  /** Changes whenever there is something new to show, so the page re-reads the lesson. */
  version: string;
};

export const buildStageLabels: Record<BuildStage, string> = {
  source: "Récupération de la source",
  questions: "Questions de compréhension",
  translations: "Traductions",
  vocabulary: "Vocabulaire",
  connectors: "Connecteurs",
};

export const isPartStage = (stage: BuildStage): stage is LessonPartName => (lessonParts as readonly string[]).includes(stage);

/** What is still to do, in order. */
export const stagesToDo = (view: LessonBuildView) => view.stages.filter((stage) => stage.state !== "done");

export const learnerSourceFallback = "Cette source n’a pas pu être lue. Vérifiez le lien ou collez le texte, puis réessayez.";

/**
 * A source failure as the learner reads it. The app's own French sentences pass through; anything
 * else (English from a library, a stack, a status) becomes the one plain sentence.
 */
export function learnerSourceMessage(raw: unknown) {
  const text = (raw instanceof Error ? raw.message : typeof raw === "string" ? raw : "").trim();
  if (text && /[àâçéèêëîïôûùüœ’«»]/i.test(text) && !/\b(?:undefined|null|HTTP|JSON|yt-dlp|FFmpeg|Gemini|Codex|OpenAI)\b/i.test(text)) return text;
  return learnerSourceFallback;
}

/**
 * Progress is a checklist that sinks as parts finish: done first, then running, then the rest,
 * each group in the usual order. The parts run at the same time, so a fixed order would show a
 * finished part as waiting behind a slower one.
 */
export function orderedForProgress(stages: LessonBuildView["stages"]) {
  const rank = (state: BuildStageState) => (state === "done" ? 0 : state === "running" ? 1 : 2);
  return stages
    .map((stage, index) => ({ stage, index }))
    .sort((a, b) => rank(a.stage.state) - rank(b.stage.state) || a.index - b.index)
    .map(({ stage }) => stage);
}

/** What the learner chose for the number of questions, kept in the browser for a retry made later. */
export const lessonDepthKey = (lessonId: string) => `frenchprep:lesson-depth:${lessonId}`;
