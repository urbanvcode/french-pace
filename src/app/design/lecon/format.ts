// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** A lesson as it is written: every part beyond the sense is there only when the notion needs it. */
export type Two = { fr: string; en: string };
export type Spot = "before" | "with" | "during" | "tilnow";
export type Scene = { place: Two; lines: { who: string; fr: string; en: string }[]; guess: { question: Two; options: Two[]; answer: number; why: Two } };
export type Question = { context: string; options: string[]; answer: number; why: Two };
export type Table = { verb: string; auxiliary?: string; rows: { person: string; auxiliary: string; form: string; stem: number }[] };
export type LessonData = {
  title: string;
  oneLine: Two;
  picture: { type: "time"; first: Two; then: Two } | { type: "swap"; pairs: { from: string; to: string; en: string }[] };
  example: Two;
  uses: { when: Two; example: Two }[];
  notWhen: { when: Two; use: string; example: Two }[];
  compare: { a: Two; aSays: Two; aSpot?: Spot; b: Two; bSays: Two; bSpot?: Spot }[];
  /** « ~ » around what is taken away, « * » around what is added. */
  formation: { name: Two; say: Two; moves: { from: string; to: string }[]; learn?: { a: string; b: string }[] }[];
  /** « + » before a piece the plain sentence doesn't have, « * » before what the lesson teaches. */
  sentences: { name: string; shapes: { name: Two; tell: Two; pieces: string[]; en: string }[] }[];
  rules: { name: Two; rule: Two; examples: Two[]; words?: string[] }[];
  traps: { wrong: string; right: string; why: Two; trick?: Two }[];
  tips: { name: Two; say: Two; show: { fr: string; en: string; ok: boolean | null }[] }[];
  english: { same: { en: string; fr: string }[]; trick: { en: string; not?: string | null; fr: string; why: Two }[] };
  scene: Scene;
  build: { goal: Two; pieces: string[]; answer: string }[];
  situations: { where: Two; task: Two; starts: string[]; model: Two }[];
  examples: Two[];
  bank: Question[];
  renewed?: { scene: Scene; examples: Two[] };
  conjugation?: { look: Two; tables: Table[] };
  before?: string[][];
};
