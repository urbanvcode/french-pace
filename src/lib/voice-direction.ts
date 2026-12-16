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

export function validateRefinedPerformance(
  scenario: LabScenario,
  value: unknown,
) {
  const parsed = refinedPerformanceSchema.parse(value),
    cuesByTurn = new Map<number, typeof parsed.cues>();
  for (const cue of parsed.cues) {
    const turn = scenario.turns[cue.turn];
    if (!turn || !turn.text.includes(cue.before))
      throw new Error(
        "La préparation audio a ciblé un passage qui n’existe pas dans le dialogue. Relancez l’estimation.",
      );
    if (
      !Number.isInteger(cue.triggerTurn) ||
      (cue.triggerTurn === -1 &&
        (!cue.sceneReason || !scenario.scene?.setting)) ||
      cue.triggerTurn > cue.turn ||
      (cue.triggerTurn === cue.turn &&
        (!cue.triggerBefore ||
          turn.text.indexOf(cue.triggerBefore) < 0 ||
          turn.text.indexOf(cue.triggerBefore) !==
            turn.text.lastIndexOf(cue.triggerBefore) ||
          turn.text.indexOf(cue.triggerBefore) + cue.triggerBefore.length >
            turn.text.indexOf(cue.before)))
    )
      throw new Error(
        "La préparation audio a proposé une émotion sans cause antérieure identifiable. Relancez l’estimation.",
      );
    if (turn.text.indexOf(cue.before) !== turn.text.lastIndexOf(cue.before))
      throw new Error("Une direction doit cibler un passage unique.");
    const anchorPosition = turn.text.indexOf(cue.before);
    if (
      anchorPosition > 0 &&
      /[\p{L}\p{N}'’]/u.test(turn.text[anchorPosition - 1]) &&
      /[\p{L}\p{N}]/u.test(turn.text[anchorPosition])
    )
      throw new Error("Une indication audio ne doit pas couper un mot.");
    const rows = cuesByTurn.get(cue.turn) || [];
    if (rows.length >= performanceCueLimit(turn.text))
      throw new Error("Trop de directions pour la longueur de ce passage.");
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
