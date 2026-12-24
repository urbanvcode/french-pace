// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { LabScenario } from "./audio-lab";

const refinedCueSchema = z.object({
  turn: z.number().int().min(0).max(39),
  triggerTurn: z.number().int().min(-1).max(39),
  sceneReason: z.string().min(8).max(300).optional(),
  triggerBefore: z.string().min(1).max(2000).optional(),
  tag: z.string().regex(/^[a-z][a-z ,'-]{1,48}$/),
  before: z.string().min(1).max(2000),
  reason: z.string().min(8).max(300),
});
type RefinedCue = z.infer<typeof refinedCueSchema>;
const refinedPerformanceSchema = z.object({
  cues: z.array(refinedCueSchema).max(120),
});

function normalizedWords(text: string) {
  return (
    text
      .normalize("NFC")
      .toLocaleLowerCase("fr")
      .match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || []
  );
}

// Long paragraphs need room for several distinct delivery beats, while short
// replies retain a small ceiling. This is a safety limit, never a target.
export function performanceCueLimit(text: string) {
  const words = text.match(/\S+/gu)?.length || 0;
  return Math.min(12, Math.max(3, Math.ceil(words / 35)));
}

function cueProblem(
  scenario: LabScenario,
  cue: RefinedCue,
  cuesAlreadyInTurn: number,
): string | null {
  const text = scenario.turns[cue.turn]?.text;
  const position = text?.indexOf(cue.before) ?? -1;
  if (text === undefined || position < 0)
    return "La préparation audio a ciblé un passage qui n’existe pas dans le dialogue. Relancez l’estimation.";
  if (!hasEarlierCause(scenario, cue, text, position))
    return "La préparation audio a proposé une émotion sans cause antérieure identifiable. Relancez l’estimation.";
  if (position !== text.lastIndexOf(cue.before))
    return "Une direction doit cibler un passage unique.";
  if (
    position > 0 &&
    /[\p{L}\p{N}'’]/u.test(text[position - 1]) &&
    /[\p{L}\p{N}]/u.test(text[position])
  )
    return "Une indication audio ne doit pas couper un mot.";
  if (cuesAlreadyInTurn >= performanceCueLimit(text))
    return "Trop de directions pour la longueur de ce passage.";
  return null;
}

function hasEarlierCause(
  scenario: LabScenario,
  cue: RefinedCue,
  text: string,
  position: number,
) {
  if (cue.triggerTurn === -1)
    return !!cue.sceneReason && !!scenario.scene?.setting;
  if (cue.triggerTurn !== cue.turn) return cue.triggerTurn < cue.turn;
  if (!cue.triggerBefore) return false;
  const cause = text.indexOf(cue.triggerBefore);
  return (
    cause >= 0 &&
    cause === text.lastIndexOf(cue.triggerBefore) &&
    cause + cue.triggerBefore.length <= position
  );
}

/** Keeps the sound directions and leaves out the faulty ones, so one bad
 * direction cannot block a whole recording. Gives null when fewer than half
 * are usable: the learner should not pay for a scene read flat. */
export function keepValidCues(scenario: LabScenario, value: unknown) {
  const rows = (value as { cues?: unknown } | null)?.cues;
  if (!Array.isArray(rows) || !rows.length) return null;
  const kept: RefinedCue[] = [];
  for (const row of rows) {
    const parsed = refinedCueSchema.safeParse(row);
    if (!parsed.success) continue;
    const inTurn = kept.filter((cue) => cue.turn === parsed.data.turn).length;
    // Losing a return to the ordinary voice would let a whisper run on. It
    // needs no cause of its own beyond the scene's normal tone.
    const candidates: RefinedCue[] =
      parsed.data.tag === "speaking normally"
        ? [
            parsed.data,
            {
              ...parsed.data,
              triggerTurn: -1,
              triggerBefore: undefined,
              sceneReason: "Retour au ton ordinaire de la scène.",
            },
          ]
        : [parsed.data];
    const usable = candidates.find((cue) => !cueProblem(scenario, cue, inTurn));
    if (usable) kept.push(usable);
  }
  return kept.length && kept.length * 2 >= rows.length
    ? validateRefinedPerformance(scenario, { cues: kept.slice(0, 120) })
    : null;
}

export function validateRefinedPerformance(
  scenario: LabScenario,
  value: unknown,
) {
  const parsed = refinedPerformanceSchema.parse(value),
    cuesByTurn = new Map<number, typeof parsed.cues>();
  for (const cue of parsed.cues) {
    const rows = cuesByTurn.get(cue.turn) || [];
    const problem = cueProblem(scenario, cue, rows.length);
    if (problem) throw new Error(problem);
    rows.push(cue);
    cuesByTurn.set(cue.turn, rows);
  }
  const turns = scenario.turns.map((turn, turnIndex) => ({
    ...turn,
    audioCues: [
      ...(cuesByTurn.get(turnIndex) || []).map((cue) => ({
        before: cue.before,
        tag: cue.tag,
        reason: cue.reason,
        triggerTurn: cue.triggerTurn,
        sceneReason: cue.sceneReason,
        triggerBefore: cue.triggerBefore,
      })),
    ],
  }));
  if (
    turns.some(
      (turn, index) =>
        JSON.stringify(normalizedWords(turn.text)) !==
        JSON.stringify(normalizedWords(scenario.turns[index].text)),
    )
  )
    throw new Error("La préparation ne peut pas modifier les paroles.");
  return { ...scenario, turns };
}
