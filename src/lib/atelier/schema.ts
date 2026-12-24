// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

/**
 * An « atelier »: the grammar and vocabulary activity in three short rounds (Découvrir, Jouer,
 * Utiliser). Every round is made of steps, and a step of one or two moves, so one grader and one
 * player serve all the games. What changes from game to game is what a step asks and its board.
 */
const line = (max: number) => z.string().trim().min(1).max(max);
const why = line(600);
/** One note per option, "" for the right one: what that choice would mean, and why it doesn't fit here. */
const wrong = z.array(z.string().trim().max(300)).max(4).optional().catch(undefined);

export const atelierMoveSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("choice"), ask: line(240), options: z.array(line(260)).min(2).max(4), correct: z.number().int().min(0).max(3), why, wrong }),
  z.object({ kind: z.literal("multi"), ask: line(240), options: z.array(line(120)).min(4).max(6), correct: z.array(z.number().int().min(0).max(5)).min(1).max(5), why }),
  // Typed. `choices` are only shown if the learner asks for them, and the answer then counts as helped.
  z.object({ kind: z.literal("type"), ask: line(240), answer: line(120), accepted: z.array(line(120)).max(8).default([]), choices: z.array(line(120)).min(2).max(10), why }),
  // The text cut in pieces; the learner clicks the one that is wrong.
  z.object({ kind: z.literal("spot"), ask: line(240), parts: z.array(z.string().min(1).max(200)).min(3).max(12), correct: z.number().int().min(0).max(11), why }),
]);
export type AtelierMove = z.infer<typeof atelierMoveSchema>;

export const atelierStepSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,30}$/),
  /** What the step trains: the id of one of the atelier's points. */
  point: z.string().min(1).max(30),
  /** The second game of a long set, for its own steps; the others belong to the set's game. */
  game: z.string().max(30).optional().catch(undefined),
  /** Who speaks, or what the card is: « Témoin : Karim », « Indice 2 ». */
  label: z.string().trim().max(80).optional(),
  /** What the learner reads. `___` marks a gap. Empty for a dictation. */
  text: z.string().trim().max(700).default(""),
  /** Read aloud by the app's voice. */
  audio: z.string().trim().max(400).optional(),
  /** The finished sentence, shown once the step is answered. */
  result: line(500),
  moves: z.array(atelierMoveSchema).min(1).max(2),
});
export type AtelierStep = z.infer<typeof atelierStepSchema>;

export const atelierPointSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,30}$/),
  /** Grammar: the exact use (« Le décor, l’action en cours »). Vocabulary: the word itself. */
  label: line(120),
  /** Grammar: the short rule. Vocabulary: a plain French definition. */
  rule: line(400),
  example: line(300),
  english: z.string().trim().max(200).optional(),
  /** Vocabulary: noun, verb… and where the word comes from. */
  partOfSpeech: z.string().trim().max(40).optional(),
  source: z.enum(["theme", "saved"]).optional(),
  /** Grammar cheat sheet: the form this use takes (« futur antérieur »). */
  form: z.string().trim().max(50).optional(),
  /** Grammar cheat sheet: the words of `example` that show the form, coloured there. */
  highlight: z.string().trim().max(60).optional(),
});
export type AtelierPoint = z.infer<typeof atelierPointSchema>;

export const atelierSchema = z.object({
  format: z.literal("atelier"),
  /** Written since 21 Dec 2026, when explanations began to give the reason; older ones lean on their points' rules. */
  explains: z.literal(true).optional(),
  skill: z.enum(["grammar", "vocabulary"]),
  /** A set of a study plan that uses again, corrects or recalls what was learned. Absent for a first meeting. */
  stage: z.enum(["practice", "correction", "recall"]).optional(),
  game: z.string().min(2).max(30),
  title: z.string().trim().min(3).max(180),
  activityMission: z.string().trim().min(20).max(400).optional(),
  /** The small story every round is set in. */
  instructions: z.string().trim().min(20).max(900),
  points: z.array(atelierPointSchema).min(2).max(9),
  discover: z.object({
    steps: z.array(atelierStepSchema).min(2).max(9),
    summary: z.string().trim().max(400).default(""),
    trap: z.string().trim().max(400).default(""),
    /**
     * Grammar cheat sheet (the user, 11 Dec 2026: « rules not clear… text heavy »). How the form is
     * built, piece by piece, each with a sample: [{ label: "avoir ou être au futur", sample: "aura" }, …].
     */
    formula: z.array(z.object({ label: line(50), sample: line(30) })).min(2).max(3).optional(),
    /** The trap as one wrong and one right sentence. */
    trapPair: z.object({ wrong: line(100), right: line(100) }).optional(),
    /** A quick self-check after the rule, one gap per use; marked in the page, never counted. */
    checks: z.array(atelierStepSchema).max(4).optional(),
  }),
  play: z.object({
    /** Le film: its three lanes, in order. */
    lanes: z.array(line(80)).min(2).max(3).optional(),
    /** La phrase qui grandit: the sentence it starts from. Les deux témoins: their names. */
    start: z.string().trim().max(300).optional(),
    steps: z.array(atelierStepSchema).min(3).max(18),
  }),
  use: z.object({
    steps: z.array(atelierStepSchema).min(2).max(12),
    /**
     * Vocabulary: two or three real words close to the day's words, added to one bank shared by every
     * gap of the round (DELF style), so picking a word tells nothing (the user, 11 Dec 2026).
     */
    bank: z.array(line(60)).max(4).optional(),
    production: z.object({ prompt: line(500), checklist: z.array(line(160)).min(2).max(4), model: line(700) }),
  }),
});
export type Atelier = z.infer<typeof atelierSchema>;
export type AtelierRound = "discover" | "play" | "use";
export const ATELIER_ROUNDS: { id: AtelierRound; label: string }[] = [
  { id: "discover", label: "Découvrir" },
  { id: "play", label: "Jouer" },
  { id: "use", label: "Utiliser" },
];
export const allSteps = (atelier: Atelier) => [...atelier.discover.steps, ...atelier.play.steps, ...atelier.use.steps];
