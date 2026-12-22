// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { shuffled } from "@/lib/tutor/shuffle";
import type { AtelierStep } from "@/lib/atelier/schema";
import { dateKeyAfter, WINS_TO_BEAT } from "@/lib/revanche";

/** « Mes erreurs »: the rules shared by the page and the server. No database, no React. */
export const MISTAKE_SKILLS = ["grammar", "vocabulary", "reading", "listening"] as const;
export type MistakeSkill = (typeof MISTAKE_SKILLS)[number];
/** A short round: about five minutes. */
export const ROUND_SIZE = 5;

/** What the question makes no sense without: its text, or the lines that were heard. */
export type MistakeContext = { kind: "text" | "audio"; title: string; text: string };
export type MistakeStatus = "active" | "beaten" | "understood" | "unfair";
export type MistakeMeta = {
  skill: MistakeSkill;
  /** The activity it comes from, and its page. */
  title: string;
  link: string | null;
  dateKey: string;
  ask: string;
  sentence: string;
  given: string;
  answer: string;
  why: string;
  /** The exact point or word it belongs to, when there is one. */
  point: string;
  context: MistakeContext[];
  misses: number;
  wins: number;
  lastWinKey: string;
  lastMissKey: string;
  dueKey: string;
};

/** What one review changes. A win counts once a day, and never on a day the question was missed again. */
export function afterReview(meta: MistakeMeta, won: boolean, today: string): { meta: MistakeMeta; beaten: boolean } {
  if (!won) return { meta: { ...meta, misses: meta.misses + 1, lastMissKey: today, dueKey: dateKeyAfter(today, 1) }, beaten: false };
  if (meta.lastWinKey === today || meta.lastMissKey === today) return { meta, beaten: false };
  const wins = meta.wins + 1;
  return { meta: { ...meta, wins, lastWinKey: today, dueKey: dateKeyAfter(today, wins === 1 ? 3 : 7) }, beaten: wins >= WINS_TO_BEAT };
}

/** The same question with its choices in another order, so the answer is read and not found by its place. */
export function shuffleStep(step: AtelierStep, seed: string): AtelierStep {
  return {
    ...step,
    moves: step.moves.map((move) => {
      // The pieces of a sentence keep their order.
      if (move.kind === "spot") return move;
      if (move.kind === "type") return { ...move, choices: shuffled(move.choices, (item) => `${seed}:${item}`).map((from) => move.choices[from]) };
      const order = shuffled(move.options, (item) => `${seed}:${item}`);
      const options = order.map((from) => move.options[from]);
      if (move.kind === "multi") return { ...move, options, correct: move.correct.map((from) => order.indexOf(from)).sort((a, b) => a - b) };
      return { ...move, options, correct: order.indexOf(move.correct), ...(move.wrong ? { wrong: order.map((from) => move.wrong![from] ?? "") } : {}) };
    }),
  };
}

/** « demain », « dans 3 jours »: when a mistake comes back. */
export function comesBack(dueKey: string, today: string) {
  const days = Math.round((Date.parse(`${dueKey}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  return days <= 0 ? "aujourd’hui" : days === 1 ? "demain" : `dans ${days} jours`;
}

/** One deck of the page: a grammar point, or a whole competence. A hundred mistakes stay a few decks. */
export type MistakeTheme<T> = { id: string; skill: MistakeSkill; label: string; items: T[]; point?: string };
const SKILL_DECK: Record<MistakeSkill, string> = { grammar: "Autres points de grammaire", vocabulary: "Mots à retrouver", reading: "Comprendre un texte", listening: "Comprendre à l’oreille" };
const themeKey = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function mistakeThemes<T extends { skill: MistakeSkill; point: string }>(mistakes: T[], points: { id: string; skill: string; label: string }[]): MistakeTheme<T>[] {
  const themes = new Map<string, MistakeTheme<T>>();
  for (const item of mistakes) {
    const named = item.skill === "grammar" && item.point;
    const id = named ? `grammar:${themeKey(item.point)}` : item.skill;
    const theme = themes.get(id) ?? { id, skill: item.skill, label: named ? item.point : SKILL_DECK[item.skill], items: [], ...(named ? { point: points.find((point) => point.skill === "grammar" && themeKey(point.label) === themeKey(item.point))?.id } : {}) };
    theme.items.push(item);
    themes.set(id, theme);
  }
  return [...themes.values()].sort((a, b) => b.items.length - a.items.length);
}
export const samePoint = (a: string, b: string) => themeKey(a) === themeKey(b);
