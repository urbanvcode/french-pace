// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { StudioConjugationTable } from "../grammar-lab/studio-conjugation";
import { STUDIO_PARADIGMS } from "../grammar-lab/studio-paradigms";

/**
 * A grammar lesson as it is written since 25 December 2026: « Comprendre », seen, guessed and tried a step at a time,
 * and « La fiche », to come back to. A part beyond the sense is there only when the notion needs it.
 * In a French or English sentence, « * » stands around what the lesson teaches.
 */
const line = z.string().trim().min(1).max(400), short = z.string().trim().min(1).max(160);
const two = z.object({ fr: line, en: line }), name = z.object({ fr: short, en: short });
const spot = z.enum(["before", "with", "during", "tilnow"]);
const choice = { options: z.array(short).length(3), answer: z.number().int().min(0).max(2), why: two };

export const guideSheetSchema = z.object({
  title: z.string().trim().min(1).max(60),
  oneLine: two,
  picture: z.discriminatedUnion("type", [
    z.object({ type: z.literal("time"), first: two, then: two }),
    z.object({ type: z.literal("swap"), pairs: z.array(z.object({ from: line, to: line, en: line })).min(1).max(3) }),
  ]),
  example: two,
  uses: z.array(z.object({ when: two, example: two })).min(2).max(5),
  notWhen: z.array(z.object({ when: two, use: short, example: two })).min(1).max(4),
  compare: z.array(z.object({ a: two, aSays: two, aSpot: spot.nullish(), b: two, bSays: two, bSpot: spot.nullish() })).min(1).max(4),
  /** « ~ » around what is taken away, « * » around what is added. */
  formation: z.array(z.object({ name, say: two, moves: z.array(z.object({ from: short, to: short })).min(1).max(4), learn: z.array(z.object({ a: short, b: short })).max(12).nullish() })).min(1).max(4),
  /** « + » before a piece the plain sentence doesn't have, « * » before what the lesson teaches. */
  sentences: z.array(z.object({ name: short, shapes: z.array(z.object({ name, tell: two, pieces: z.array(short).min(2).max(10), en: line })).min(2).max(6) })).min(1).max(4),
  rules: z.array(z.object({ name, rule: two, examples: z.array(two).min(1).max(3), words: z.array(short).max(14).nullish() })).min(3).max(9),
  traps: z.array(z.object({ wrong: line, right: line, why: two, trick: two.nullish() })).min(3).max(6),
  tips: z.array(z.object({ name, say: two, show: z.array(z.object({ fr: line, en: line, ok: z.boolean().nullish() })).length(2) })).min(2).max(5),
  english: z.object({ same: z.array(z.object({ en: line, fr: line })).max(3), trick: z.array(z.object({ en: line, not: line.nullish(), fr: line, why: two })).min(1).max(4) }),
  conjugation: z.object({ paradigm: z.enum(STUDIO_PARADIGMS), verbs: z.array(short).min(1).max(8), look: two }).nullish(),
  /** Notions of the catalogue worth knowing first. */
  before: z.array(z.string()).max(3).nullish(),
});
export const guideSceneSchema = z.object({
  place: two,
  lines: z.array(z.object({ who: short, fr: line, en: line })).min(3).max(7),
  guess: z.object({ question: two, options: z.array(two).length(3), answer: z.number().int().min(0).max(2), why: two }),
});
export const guidePracticeSchema = z.object({
  scene: guideSceneSchema,
  build: z.array(z.object({ goal: two, pieces: z.array(short).min(3).max(8), answer: line })).min(1).max(4),
  situations: z.array(z.object({ where: two, task: two, starts: z.array(line).min(1).max(4), model: two })).min(2).max(4),
  examples: z.array(two).min(4).max(8),
  bank: z.array(z.object({ context: line, ...choice })).min(6).max(24),
});
export const renewedSchema = z.object({ scene: guideSceneSchema, examples: z.array(two).min(4).max(8) });

export type Two = z.infer<typeof two>;
export type Spot = z.infer<typeof spot>;
export type GuideSheet = z.infer<typeof guideSheetSchema>;
export type GuidePractice = z.infer<typeof guidePracticeSchema>;
export type Scene = z.infer<typeof guideSceneSchema>;
export type Renewed = z.infer<typeof renewedSchema>;
export type Question = GuidePractice["bank"][number];
export type Guide = Omit<GuideSheet, "conjugation"> & GuidePractice & { conjugation?: { paradigm: string; look: Two; tables: StudioConjugationTable[] } | null };

export const bare = (text: string) => text.replace(/[*~]/g, "");
/** The sentence its pieces make: an elided word and a hyphen touch their neighbour. */
export const joined = (pieces: string[]) => pieces.map((piece) => bare(piece).replace(/^\+/, "")).reduce((text, piece) => text + (text && !/[’']$/.test(text) && !/^-/.test(piece) ? " " : "") + piece, "");
const pairs = (text: string) => (text.split("*").length - 1) % 2 === 0 && (text.split("~").length - 1) % 2 === 0;
const everyText = (value: unknown, see: (text: string) => void): void => {
  if (typeof value === "string") see(value);
  else if (value && typeof value === "object") Object.values(value).forEach((one) => everyText(one, see));
};

/** What can be proved wrong without reading: marks left open, a sentence its pieces can't make, a gap that isn't one. */
export function checkSheet(sheet: GuideSheet) {
  const { sentences, ...rest } = sheet;
  everyText(rest, (text) => { if (!pairs(text)) throw new Error(`Étoiles ou tildes non fermés : « ${text} ».`); });
  for (const { shapes } of sentences) if (shapes.some(({ pieces }) => !pieces.some((piece) => piece.includes("*")))) throw new Error("Chaque phrase de « sentences » marque d'une étoile ce que la leçon enseigne.");
  return sheet;
}
export function checkPractice(practice: GuidePractice) {
  everyText(practice, (text) => { if (!pairs(text)) throw new Error(`Étoiles non fermées : « ${text} ».`); });
  for (const { pieces, answer } of practice.build) {
    const sorted = (words: string[]) => [...words].sort().join("|"), words = bare(answer).split(/\s+/);
    if (sorted(pieces.flatMap((piece) => bare(piece).trim().split(/\s+/))) !== sorted(words)) throw new Error(`« build » : les morceaux ne font pas exactement la phrase « ${bare(answer)} ».`);
  }
  for (const { context, options } of practice.bank) {
    if (context.split("___").length !== 2) throw new Error(`« bank » : il faut un seul trou ___ dans « ${context} ».`);
    if (new Set(options).size !== 3) throw new Error(`« bank » : trois options différentes pour « ${context} ».`);
  }
  return practice;
}
