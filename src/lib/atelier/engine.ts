// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { ATELIER_ROUNDS, type Atelier, type AtelierMove, type AtelierPoint, type AtelierRound, type AtelierStep } from "./schema";

/** Grading, progress and results of an atelier. No database, no AI, no React. */

const atelierAnswerSchema = z.object({
  answer: z.string().max(500),
  right: z.boolean(),
  /** The learner asked to see the choices first. */
  helped: z.boolean().default(false),
  /** Right apart from its accents. */
  accents: z.boolean().optional(),
});
export type AtelierAnswer = z.infer<typeof atelierAnswerSchema>;
export const productionReviewSchema = z.object({
  verdict: z.enum(["good", "almost", "retry"]),
  corrected: z.string().trim().min(1).max(1500),
  notes: z.array(z.string().trim().min(1).max(400)).max(4),
});
export type ProductionReview = z.infer<typeof productionReviewSchema>;
export const atelierProgressSchema = z.object({
  answers: z.record(z.string(), atelierAnswerSchema).default({}),
  /** Moves whose choices were shown before answering. */
  helped: z.array(z.string()).default([]),
  production: z.string().max(2000).default(""),
  review: productionReviewSchema.optional(),
});
export type AtelierProgress = z.infer<typeof atelierProgressSchema>;
export const emptyProgress = (): AtelierProgress => ({ answers: {}, helped: [], production: "" });
export function readProgress(raw: string): AtelierProgress {
  try {
    const parsed = atelierProgressSchema.safeParse(JSON.parse(raw || "{}"));
    return parsed.success ? parsed.data : emptyProgress();
  } catch {
    return emptyProgress();
  }
}

export const moveKey = (stepId: string, move: number) => `${stepId}.${move}`;

const plain = (value: string) =>
  value
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .replace(/[’‘`´]/gu, "'")
    .replace(/œ/gu, "oe")
    .replace(/[.!?,;:…«»"]/gu, " ")
    .replace(/\s*'\s*/gu, "'")
    .replace(/\s+/gu, " ")
    .trim();
/** Accents are forgiven, except the é that makes a participle: « regarde » is not « regardé ». */
const withoutAccents = (value: string) =>
  plain(value)
    .replace(/é(?=e?s?(?:\s|$))/gu, "\u0001")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

export function gradeMove(move: AtelierMove, answer: string): { right: boolean; accents?: boolean } {
  if (move.kind === "choice" || move.kind === "spot") return { right: answer === String(move.correct) };
  if (move.kind === "multi") {
    const picked = new Set(answer.split(",").filter(Boolean).map(Number));
    return { right: picked.size === move.correct.length && move.correct.every((index) => picked.has(index)) };
  }
  const valid = [move.answer, ...move.accepted];
  if (valid.some((item) => plain(item) === plain(answer))) return { right: true };
  // « a » for « à » stays wrong when the plain form is one of the other choices.
  const rival = move.choices.some((choice) => plain(choice) === plain(answer));
  return !rival && valid.some((item) => withoutAccents(item) === withoutAccents(answer)) ? { right: true, accents: true } : { right: false };
}

/** A well-formed answer for this move: a hand-made request can't store anything else. */
export function validAnswer(move: AtelierMove, answer: string) {
  if (move.kind === "type") return !!answer.trim();
  const size = move.kind === "spot" ? move.parts.length : move.options.length;
  const picked = answer.split(",");
  return (move.kind === "multi" || picked.length === 1) && picked.every((item) => /^\d$/u.test(item) && Number(item) < size) && new Set(picked).size === picked.length;
}

/** Words the quick check showed the learner already knows: right on the first try. */
export function knownPoints(atelier: Atelier, progress: AtelierProgress) {
  if (atelier.skill !== "vocabulary") return new Set<string>();
  return new Set(
    atelier.discover.steps
      .filter((step) => step.moves.every((_, index) => progress.answers[moveKey(step.id, index)]?.right))
      .map((step) => step.point),
  );
}

/** The game keeps at least this many turns, however many words are known. */
const MIN_PLAY = 4;
/** The steps the learner really does. A word known from the quick check leaves the game, not the typing. */
export function stepsOf(atelier: Atelier, progress: AtelierProgress, round: AtelierRound): AtelierStep[] {
  const steps = atelier[round].steps;
  if (round !== "play" || atelier.skill !== "vocabulary" || steps.length <= MIN_PLAY || atelier.play.start) return steps;
  const known = knownPoints(atelier, progress);
  let spare = steps.length - MIN_PLAY;
  return steps.filter((step) => !known.has(step.point) || stepStarted(step, progress) || spare-- <= 0);
}
const stepStarted = (step: AtelierStep, progress: AtelierProgress) => step.moves.some((_, index) => progress.answers[moveKey(step.id, index)]);
export const stepDone = (step: Pick<AtelierStep, "id"> & { moves: unknown[] }, progress: AtelierProgress) =>
  step.moves.every((_, index) => progress.answers[moveKey(step.id, index)]);

export function findMove(atelier: Atelier, key: string) {
  for (const { id: round } of ATELIER_ROUNDS)
    for (const step of atelier[round].steps)
      for (const [index, move] of step.moves.entries()) if (moveKey(step.id, index) === key) return { round, step, index, move };
  return null;
}
export const atelierFinished = (atelier: Atelier, progress: AtelierProgress) =>
  ATELIER_ROUNDS.every(({ id }) => stepsOf(atelier, progress, id).every((step) => stepDone(step, progress)));

/** The right answer as words, for a correction. */
export function answerText(move: AtelierMove) {
  if (move.kind === "type") return move.answer;
  if (move.kind === "spot") return move.parts[move.correct].trim();
  if (move.kind === "multi") return move.correct.map((index) => move.options[index]).join(", ");
  return move.options[move.correct];
}
export function givenText(move: AtelierMove, answer: string) {
  if (move.kind === "type") return answer;
  const list = move.kind === "spot" ? move.parts : move.options;
  return answer.split(",").map((index) => list[Number(index)]?.trim()).filter(Boolean).join(", ");
}

export type Recall = "typed" | "clicked" | "helped" | "missed";
export type PointResult = {
  point: AtelierPoint;
  right: number;
  total: number;
  helped: number;
  /** How well it came: typed from memory, only recognised, with help, or missed. */
  recall: Recall;
  weak: boolean;
  missed: { sentence: string; given: string; answer: string; why: string }[];
};
/** Results by point. The first round is for finding out, so it never counts. */
export function atelierResults(atelier: Pick<Atelier, "points">, steps: AtelierStep[], progress: AtelierProgress): PointResult[] {
  return atelier.points.flatMap((point) => {
    const moves = steps
      .filter((step) => step.point === point.id)
      .flatMap((step) => step.moves.map((move, index) => ({ step, move, given: progress.answers[moveKey(step.id, index)] })))
      .filter((item) => item.given);
    if (!moves.length) return [];
    const missed = moves.filter((item) => !item.given.right);
    const helped = moves.filter((item) => item.given.right && item.given.helped).length;
    const typed = moves.some((item) => item.move.kind === "type" && item.given.right && !item.given.helped);
    return [
      {
        point,
        right: moves.length - missed.length,
        total: moves.length,
        helped,
        recall: missed.length ? "missed" : helped ? "helped" : typed ? "typed" : "clicked",
        // One slip in four is a slip; more is a weak point.
        weak: (missed.length + helped / 2) / moves.length > 0.25,
        missed: missed.map((item) => ({ sentence: item.step.result, given: givenText(item.move, item.given.answer), answer: answerText(item.move), why: item.move.why })),
      } satisfies PointResult,
    ];
  });
}
export const scoredSteps = (atelier: Atelier, progress: AtelierProgress) => [...stepsOf(atelier, progress, "play"), ...stepsOf(atelier, progress, "use")];

// ---------- what the page receives ----------

type Answered = { correct?: number | number[]; answer?: string; why?: string };
const LETTER_HINT = /(_{2,})\s*\(\s*\p{L}{1,3}\s*(?:…|\.{2,3})\s*\)/gu;
export type PublicMove = { kind: AtelierMove["kind"]; ask: string; options?: string[]; parts?: string[]; choices?: string[]; count?: number } & Answered;
/**
 * The order a turn's questions are answered in: its gap first when a question about the word,
 * asked first, would show the word the gap is looking for (the user, 11 Dec 2026).
 */
export function moveOrder(step: AtelierStep): number[] {
  const natural = step.moves.map((_, index) => index);
  const typed = natural.filter((index) => step.moves[index].kind === "type");
  if (!typed.length || typed.length === natural.length) return natural;
  // Only when another question shows the gap's word: otherwise the gap would give that one away,
  // as in La famille du mot, where the word names its nature (the user, 11 Dec 2026).
  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
  const shows = typed.some((index) => {
    const move = step.moves[index];
    if (move.kind !== "type") return false;
    const core = fold(move.answer).replace(/^(?:(?:les|la|le|une|un|des|du)\s+|l[’'])/u, "").trim();
    const stem = core.slice(0, Math.max(4, core.length - 2));
    return stem.length >= 4 && step.moves.some((other) => other.kind !== "type" && [other.ask, ...(other.kind === "spot" ? other.parts : other.options)].some((text) => fold(text).includes(stem)));
  });
  return shows ? [...typed, ...natural.filter((index) => !typed.includes(index))] : natural;
}
/** `order`: the order its questions are answered in, worked out here where the keys are. */
export type PublicStep = Omit<AtelierStep, "moves" | "result"> & { result?: string; moves: PublicMove[]; order: number[] };
/** No key leaves before its move is answered. A gap's choices are its word bank, shown from the start: nothing is typed. */
export function publicStep(step: AtelierStep, progress: AtelierProgress): PublicStep {
  const done = stepDone(step, progress);
  return {
    id: step.id,
    point: step.point,
    label: step.label,
    // A first-letter hint, « ___ (b…) », gives the word away beside its word bank (the user, 11 Dec 2026).
    text: step.text.replace(LETTER_HINT, "$1"),
    audio: step.audio,
    order: moveOrder(step),
    ...(done ? { result: step.result } : {}),
    moves: step.moves.map((move, index) => {
      const key = moveKey(step.id, index);
      const answered = !!progress.answers[key];
      // When the next question asks for the reason, the explanation waits for it.
      const tellsNext = !done && /^\s*(?:et\s+)?pourquoi/iu.test(step.moves[index + 1]?.ask || "");
      return {
        kind: move.kind,
        // Older ateliers asked to write; a gap is now chosen from its bank.
        ask: move.kind === "type" ? move.ask.replace(/^Écrivez (la forme qui convient|le mot qui manque)/u, "Choisissez $1") : move.ask,
        ...(move.kind === "choice" || move.kind === "multi" ? { options: move.options } : {}),
        ...(move.kind === "spot" ? { parts: move.parts } : {}),
        ...(move.kind === "type" ? { choices: move.choices } : {}),
        // How many to pick, so the answer goes as soon as that many are chosen.
        ...(move.kind === "multi" ? { count: move.correct.length } : {}),
        ...(answered ? { why: tellsNext || /^[^.!]*\?$/u.test(move.why) ? "" : move.why, ...(move.kind === "type" ? { answer: move.answer } : { correct: move.correct }) } : {}),
      };
    }),
  };
}
export function publicAtelier(atelier: Atelier, progress: AtelierProgress) {
  const round = (id: AtelierRound) => stepsOf(atelier, progress, id).map((step) => publicStep(step, progress));
  const { production } = atelier.use;
  return {
    ...atelier,
    discover: { ...atelier.discover, steps: round("discover") },
    play: { ...atelier.play, steps: round("play") },
    use: { steps: round("use"), production: { ...production, model: progress.production.trim() ? production.model : "" } },
  };
}
export type PublicAtelier = ReturnType<typeof publicAtelier>;
