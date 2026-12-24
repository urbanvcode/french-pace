// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Activity } from "@/lib/schedule/planner";

/**
 * The words a vocabulary atelier must teach. An on-demand activity keeps its topic in focusItems:
 * that is the theme, never a word (a whole phrase taken as a « word » fails every check).
 */
export function plannedWords(activity: Pick<Activity, "brief" | "focusItems" | "customTopic">) {
  return [...(activity.brief?.targets.words || []), ...(activity.focusItems || [])].filter(
    (word) => word !== activity.customTopic,
  );
}

export type AtelierStage = "discovery" | "practice" | "correction" | "recall";
/** What a grammar set of the plan is for: the rule is found, used, corrected, then recalled. */
export function grammarStage(activity: Pick<Activity, "skill" | "brief" | "learningStage">): AtelierStage | undefined {
  if (activity.skill !== "grammar" || !activity.brief) return undefined;
  if (activity.learningStage === "recall" || activity.brief.dayRole === "review") return "recall";
  return activity.learningStage === "correction" ? "correction" : activity.learningStage === "application" ? "practice" : "discovery";
}
/** What a vocabulary set of the plan is for. An on-demand one stands alone and has no stage. */
export function vocabularyStage(activity: Pick<Activity, "skill" | "brief" | "learningStage">): AtelierStage | undefined {
  if (activity.skill !== "vocabulary" || !activity.brief) return undefined;
  if (activity.learningStage === "recall" || ["review", "exit"].includes(activity.brief.dayRole)) return "recall";
  return ["application", "correction"].includes(activity.learningStage || "") ? "practice" : "discovery";
}

const sameWord = (word: string) => word.trim().toLocaleLowerCase("fr");
/** The same words, those that came up least first; equal ones keep their order. */
export function leastSeen(words: string[], seen: string[]) {
  const times = new Map<string, number>();
  for (const word of seen) times.set(sameWord(word), (times.get(sameWord(word)) ?? 0) + 1);
  const of = (word: string) => times.get(sameWord(word)) ?? 0;
  return [...words].sort((a, b) => of(a) - of(b));
}
const once = (words: string[]) => words.map((word) => word.trim()).filter((word, index, all) => word && all.findIndex((other) => sameWord(other) === sameWord(word)) === index);

/** One set as the learner did it: the words it asked, and those answered wrong. */
export type SetHistory = { asked: string[]; missed: string[] };
/** Right in this many sets in a row, and a missed word is a word like any other again. */
export const CLEAN_SETS = 2;
/** The words that still go wrong, most missed first. `sets` is newest first. */
export function troubleWords(sets: SetHistory[]) {
  const words = new Map<string, { word: string; clean: number; misses: number }>();
  for (const { asked, missed } of sets) {
    const wrong = new Set(missed.map(sameWord));
    for (const word of once([...asked, ...missed])) {
      const known = words.get(sameWord(word)) ?? { word, clean: 0, misses: 0 };
      if (wrong.has(sameWord(word))) known.misses++;
      else if (!known.misses) known.clean++;
      words.set(sameWord(word), known);
    }
  }
  return [...words.values()].filter(({ clean, misses }) => misses && clean < CLEAN_SETS).sort((a, b) => b.misses - a.misses).map(({ word }) => word);
}

/** How many of a set's words come from the cards the learner made (the user, 24 Dec 2026: « maybe 2 words »). */
export const cardShare = (count: number) => (count >= 6 ? 2 : 1);
/**
 * The words the app chooses for a set of the plan; the learner's own cards take the places left (the user,
 * 24 Dec 2026). Words that still go wrong come back whatever their turn; all the others take turns, those
 * that came up least first. Découverte brings the plan's new words and one to go over, Mise en pratique only learned ones, and
 * Rappel espacé those of earlier days: today's only fill what a young plan leaves empty.
 */
export function setWords(input: { stage: AtelierStage; planned: string[]; today: string[]; earlier: string[]; trouble: string[]; seen: string[]; count: number }) {
  const { stage, planned, earlier, trouble, seen, count } = input;
  const room = count - cardShare(count);
  const today = new Set(input.today.map(sameWord)), own = new Set(planned.map(sameWord));
  // The two sets of a day can be written at the same moment, so neither may count on seeing the other's
  // words: a first meeting goes over one the recall won't reach, and a missed word has one set, never both.
  if (stage === "discovery") return once([...planned.slice(0, room), ...leastSeen(once(earlier), seen).slice(count, count + 1)]).slice(0, room);
  const wrong = trouble.filter((word) => (stage === "practice" ? own.has(sameWord(word)) : !today.has(sameWord(word)))).slice(0, Math.floor(count / 3));
  const learned = stage === "practice"
    ? [...leastSeen(planned, seen), ...leastSeen(earlier, seen)]
    : [...leastSeen(once([...planned, ...earlier]).filter((word) => !today.has(sameWord(word))), seen), ...input.today];
  return once([...wrong, ...learned]).slice(0, room);
}
