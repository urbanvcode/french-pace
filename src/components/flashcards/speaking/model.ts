// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  chosenOption,
  emptySecondPhrase,
  normalizeSpeakingPhrase,
  secondOf,
  type PublicSpeakingExercise,
  type SpeakingAnswer,
  type SpeakingKeyPhrase,
  type SpeakingPressureKind,
  type SpeakingScriptLine,
} from "@/lib/schedule/speaking-content";

export type Moment = PublicSpeakingExercise["turns"][number];
export type Gender = "female" | "male";
/** Someone of the scene: whose recorded voice it is, and the face that goes with it. */
export type Speaker = { id: SpeakingScriptLine["speakerId"]; gender: Gender; seed: string };
export type Slot = { tiles: number[]; shown: boolean };
/** `said`: how many times aloud, each time with less of the text. Only « said » is kept on the server. */
export type Answer = { tried: number[]; slots: [Slot, Slot]; said: number };

/** What the screens read from the saved answer. `said` counts here, on this page. */
export function fromSaved(answer: SpeakingAnswer, said = 0): Answer {
  const second = secondOf(answer);
  return {
    tried: answer.tried,
    slots: [
      // An older answer checked wrong was let through: its expression counts as shown.
      { tiles: answer.tiles, shown: answer.revealed || (answer.tilesChecked && !answer.tilesCorrect) },
      { tiles: second.tiles, shown: second.revealed || (second.tilesChecked && !second.tilesCorrect) },
    ],
    said: Math.max(said, answer.spoken ? 1 : 0),
  };
}
/** And what is saved from them. An expression counts as checked once it is right: there is no « Vérifier ». */
export function toSaved(turn: Moment, saved: SpeakingAnswer, patch: Partial<Answer>): Partial<SpeakingAnswer> {
  const next: Partial<SpeakingAnswer> = {};
  if (patch.tried) next.tried = patch.tried;
  if (patch.said !== undefined && patch.said > 0) next.spoken = true;
  if (patch.slots) {
    const [first, second] = patch.slots;
    const right = !!turn.keyPhrase && same(turn.keyPhrase, first.tiles), alsoRight = !!turn.keyPhrase2 && same(turn.keyPhrase2, second.tiles);
    Object.assign(next, { tiles: first.tiles, revealed: first.shown, tilesChecked: right, tilesCorrect: right });
    if (turn.keyPhrase2) next.second = { ...emptySecondPhrase(), ...saved.second, tiles: second.tiles, revealed: second.shown, tilesChecked: alsoRight, tilesCorrect: alsoRight };
  }
  return next;
}

export const phrasesOf = (turn?: Moment) => [turn?.keyPhrase, turn?.keyPhrase2].filter((one): one is SpeakingKeyPhrase => !!one);
export const same = (phrase: SpeakingKeyPhrase, tiles: number[]) => {
  const words = [...phrase.tiles, ...phrase.distractors];
  return normalizeSpeakingPhrase(tiles.map((id) => words[id]).join(" ")) === normalizeSpeakingPhrase(phrase.french);
};
export const kept = (phrase: SpeakingKeyPhrase, slot: Slot) => slot.shown || same(phrase, slot.tiles);
/** One line as written (roles swapped, not adapted): nothing to choose, nothing to rebuild. */
export const asWritten = (turn: Moment) => turn.options.length === 1 && !turn.keyPhrase;
export const lineOf = (turn: Moment, answer: Answer) => (asWritten(turn) ? turn.options[0] : turn.options[chosenOption(turn, answer) ?? -1]);
export const isReady = (turn: Moment, answer: Answer) => !!lineOf(turn, answer) && phrasesOf(turn).every((phrase, index) => kept(phrase, answer.slots[index]));
/** Where an expression stands in a line, if that way of saying it uses it. */
export function placeOf(line: string, phrase: string) {
  const plain = (text: string) => text.replace(/['’]/gu, "'").toLocaleLowerCase("fr"), from = plain(line).indexOf(plain(phrase).replace(/[.…!?\s]+$/u, ""));
  return from < 0 ? null : { from, to: from + phrase.replace(/[.…!?\s]+$/u, "").length };
}

/** A line of the script, as the later steps read it. */
export type Line = SpeakingScriptLine & { me: boolean; by: Speaker };
export const countWords = (text = "") => text.split(/\s+/u).filter(Boolean).length;
/** To repeat, a line goes one sentence at a time as soon as it has two of a fair length. */
export function sentencesOf(text: string) {
  const all = (text.match(/[^.!?…]+(?:[.!?…]+|$)/gu) ?? [text]).map((one) => one.trim()).filter(Boolean), out: string[] = [];
  for (const one of all) if (out.length && countWords(out.at(-1)!) < 4) out[out.length - 1] += ` ${one}`; else out.push(one);
  if (out.length > 1 && countWords(out.at(-1)!) < 4) out.splice(-2, 2, out.slice(-2).join(" "));
  return out;
}

export type Press = NonNullable<Moment["followUp"]>;
/** How each kind of pressure is named on the screen. */
export const pressureWords: Record<SpeakingPressureKind, { sender: string; title: string; hint: string; action: string }> = {
  question: { sender: "relance", title: "Répondez librement", hint: "Comme à l’examen, la question n’était pas prévue : répondez avec vos mots.", action: "relance" },
  interrupt: { sender: "vous coupe", title: "Répondez, puis reprenez votre fil", hint: "Répondez brièvement : vous reprendrez ensuite votre idée là où vous l’avez laissée.", action: "vous coupe" },
  pushback: { sender: "objection", title: "Défendez votre point de vue", hint: "Reconnaissez une partie, puis défendez votre idée : « C’est vrai que…, mais… ».", action: "objecte" },
  clarify: { sender: "demande de précision", title: "Dites-le autrement", hint: "Expliquez avec d’autres mots : « Autrement dit, je veux dire que… ».", action: "demande une précision" },
};
/** Time to answer: enough to say the model line calmly, plus thinking time. A long, developed line
 * gets the time it takes to say it. */
export function answerSeconds(text: string) {
  const words = countWords(text);
  if (words <= 30) return Math.min(25, Math.max(6, Math.round(words * 0.7 + 4)));
  return Math.min(90, Math.round(words * 0.6 + 6));
}
/** When the examiner presses in a timed run: a little past the start of its moment, so the learner is
 * in the middle of that idea. */
export const pressureSchedule = (presses: (Press | undefined)[], timeSec: number) =>
  presses.flatMap((press, index) => (press ? [{ index, at: Math.round(((index + 0.55) / presses.length) * timeSec) }] : []));

/** The role card a friend or tutor reads to play the other person. */
export function partnerCard(exercise: PublicSpeakingExercise, spec: { examLabel: string; label: string; timeSec: number }, script: SpeakingScriptLine[]) {
  const { partner } = exercise, lines = script.filter((line) => line.speakerId === "partner");
  return [
    `${spec.examLabel} · ${spec.label}`,
    exercise.title,
    "",
    `Situation : ${exercise.situation}`,
    partner ? `Votre rôle : ${partner.name}${partner.role ? `, ${partner.role}` : ""}.` : "Votre rôle : écouter, chronométrer, puis poser une question de relance.",
    "",
    ...(lines.length ? lines.map((line, index) => `${index + 1}. ${line.text}`) : exercise.turns.map((turn, index) => `${index + 1}. ${turn.intent}`)),
    "",
    `Durée : ${Math.round((spec.timeSec / 60) * 10) / 10} min. Laissez la personne parler sans l’interrompre ; notez une ou deux expressions à retravailler.`,
  ].join("\n");
}
