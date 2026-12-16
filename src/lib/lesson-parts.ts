// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The parts of a lesson that fill in one at a time (Chunk 7.2). No database here, so screens can
 * import it. A lesson's sentences aren't a part: they come from the source, keep their row IDs for
 * good, and the parts only write onto them.
 */
export const lessonParts = ["questions", "translations", "vocabulary", "connectors"] as const;
export type LessonPartName = (typeof lessonParts)[number];

/** `too_short`: the source can't support questions. Nothing failed and nothing is coming. */
export const lessonPartStatuses = ["pending", "done", "failed", "too_short"] as const;
export type LessonPartStatus = (typeof lessonPartStatuses)[number];

/**
 * `analysisStatus` for a lesson being filled: every part done is `ready`, some done is `partial`,
 * none done is `pending`. A lesson already `ready` stays so, and old lessons have no part rows.
 */
export function statusFromParts(parts: { part: string; status: string }[]) {
  const has = (name: string, ...statuses: string[]) => parts.some((p) => p.part === name && statuses.includes(p.status));
  if (lessonParts.every((name) => has(name, "done", "too_short"))) return "ready";
  return lessonParts.some((name) => has(name, "done")) ? "partial" : "pending";
}

export function missingLessonParts(parts: { part: string; status: string }[]): LessonPartName[] {
  return lessonParts.filter((name) => !parts.some((p) => p.part === name && (p.status === "done" || p.status === "too_short")));
}

const partNames: Record<LessonPartName, string> = {
  questions: "les questions",
  translations: "les traductions",
  vocabulary: "le vocabulaire",
  connectors: "les connecteurs",
};

/** Under this a source gets no questions at all: nothing is asked of a model. */
export const MIN_SOURCE_WORDS = 40;

export const isTooShortForQuestions = (rawText: string) => rawText.trim().split(/\s+/).filter(Boolean).length < MIN_SOURCE_WORDS;

/** What the learner reads on a lesson whose source was too short for questions. */
export const QUESTIONS_TOO_SHORT_NOTE = "Ce document est trop court pour des questions de compréhension.";

/** What the learner reads on a lesson with some parts missing. */
export function partialLessonNote(missing: LessonPartName[]) {
  const names = missing.map((part) => partNames[part]);
  const listed = names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names.at(-1)}` : names[0];
  const subject = listed.charAt(0).toUpperCase() + listed.slice(1);
  const verb = names.length === 1 && missing[0] === "vocabulary" ? "n’est pas encore disponible" : "ne sont pas encore disponibles";
  return `Cette leçon est prête en partie. ${subject} ${verb} ; le reste peut déjà être étudié.`;
}
