// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { LabScenario } from "./audio-lab";
import { PREMIUM_STABILITY, PREMIUM_VOICE } from "./audio/config";

export const elevenLabConfigSchema = z.object({
  modelId: z.literal(PREMIUM_VOICE.modelId),
  voices: z.record(
    z.string().max(50),
    z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  ),
  stability: z
    .union([
      z.literal(PREMIUM_STABILITY.natural),
      z.literal(PREMIUM_STABILITY.steady),
    ])
    .default(PREMIUM_STABILITY.natural),
  maxCredits: z.number().int().min(1).max(2000).default(1000),
});
export type ElevenLabConfig = z.infer<typeof elevenLabConfigSchema>;
export type ElevenLabAccount = {
  configured: boolean;
  remaining?: number;
  models?: { id: string; name: string; rate?: number }[];
  voices?: {
    id: string;
    name: string;
    gender: string;
    language: string;
    accent: string;
    preview?: string;
  }[];
};
export type ElevenLabQuote = {
  characters: number;
  estimatedCredits: number;
  remaining: number;
  inputs: { text: string; voiceId: string }[];
  cues: { turn: number; tag: string; reason: string }[];
};
// Only authored scene events trigger delivery changes. No sentiment guessing per sentence.
export function elevenDialogue(
  scenario: LabScenario,
  config: ElevenLabConfig,
  maxCharacters = 2000,
) {
  const ids = scenario.speakers.map((speaker) => config.voices[speaker.id]);
  if (ids.some((id) => !id) || new Set(ids).size !== ids.length)
    throw new Error("Choisissez une voix distincte pour chaque personnage.");
  const cues: ElevenLabQuote["cues"] = [];
  let altered = false;
  const inputs = scenario.turns.map((turn, index) => {
    if (/[[\]]/.test(turn.text))
      throw new Error("Le texte parlé ne doit pas contenir de balises libres.");
    const beat = scenario.scene?.performance?.beats.find(
      (item) => item.start <= index && index <= item.end,
    );
    let prefix = "";
    if (beat?.channel === "quiet") {
      prefix = "[softly] ";
      altered = true;
      cues.push({ turn: index, tag: "softly", reason: beat.trigger });
    } else if (turn.cue?.kind === "chuckle") {
      prefix = "[chuckles] [speaking normally] ";
      altered = false;
      cues.push({ turn: index, tag: "chuckles", reason: turn.cue.reason });
    } else if (altered) {
      prefix = "[speaking normally] ";
      altered = false;
      cues.push({
        turn: index,
        tag: "speaking normally",
        reason: beat?.trigger || "Retour au débit et au volume ordinaires.",
      });
    }
    let text = turn.text;
    const anchored = (turn.audioCues || []).map((cue, sequence) => ({
      ...cue,
      sequence,
      position: turn.text.indexOf(cue.before),
    }));
    for (const cue of anchored) {
      if (
        !/^[a-z][a-z ,'-]{1,48}$/.test(cue.tag) ||
        !cue.reason.trim() ||
        !Number.isInteger(cue.triggerTurn) ||
        (cue.triggerTurn < 0 &&
          !(
            cue.triggerTurn === -1 &&
            cue.sceneReason &&
            scenario.scene?.setting
          )) ||
        cue.triggerTurn > index ||
        (cue.triggerTurn === index &&
          (!cue.triggerBefore ||
            turn.text.indexOf(cue.triggerBefore) < 0 ||
            turn.text.indexOf(cue.triggerBefore) !==
              turn.text.lastIndexOf(cue.triggerBefore) ||
            turn.text.indexOf(cue.triggerBefore) + cue.triggerBefore.length >
              cue.position)) ||
        (cue.position > 0 &&
          /[\p{L}\p{N}'’]/u.test(turn.text[cue.position - 1]) &&
          /[\p{L}\p{N}]/u.test(turn.text[cue.position])) ||
        !cue.before ||
        turn.text.indexOf(cue.before) < 0 ||
        turn.text.indexOf(cue.before) !== turn.text.lastIndexOf(cue.before)
      )
        throw new Error("Repère d’interprétation invalide ou cause manquante.");

      cues.push({ turn: index, tag: cue.tag, reason: cue.reason });
    }
    for (const cue of [...anchored].sort(
      (a, b) => b.position - a.position || b.sequence - a.sequence,
    ))
      text =
        text.slice(0, cue.position) +
        `[${cue.tag}] ` +
        text.slice(cue.position);
    return { text: prefix + text, voiceId: config.voices[turn.speakerId] };
  });
  const characters = inputs.reduce(
    (sum, input) => sum + [...input.text].length,
    0,
  );
  if (characters > maxCharacters)
    throw new Error(
      "Cet essai dépasse 2 000 caractères. Choisissez un scénario plus court.",
    );
  return { inputs, cues, characters };
}

/**
 * ElevenLabs labels a voice's accent in English (« parisian », « canadian »). The lab's interface is
 * French, so the usual ones are shown in French; anything else is shown as given.
 */
const FRENCH_ACCENTS: Record<string, string> = {
  parisian: "parisien",
  standard: "standard",
  neutral: "neutre",
  canadian: "québécois",
  quebec: "québécois",
  quebecois: "québécois",
  belgian: "belge",
  swiss: "suisse",
  southern: "du Midi",
  "southern french": "du Midi",
  african: "africain",
  "west african": "d’Afrique de l’Ouest",
  "north african": "maghrébin",
  american: "américain",
  british: "britannique",
};
export function frenchAccentName(accent?: string) {
  const key = (accent || "").trim().toLowerCase();
  if (!key) return "accent à vérifier à l’écoute";
  return `accent ${FRENCH_ACCENTS[key] || key}`;
}
