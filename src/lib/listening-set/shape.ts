// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Activity } from "@/lib/schedule/planner";
import type { ListeningExercise } from "@/lib/schedule/listening-content";
import { SET_FROM_MINUTES, type TextSize } from "@/lib/reading-set/shape";

/**
 * A long listening (the user, 24 Dec 2026): four short recordings, two medium ones and a long one, heard one at
 * a time as in the TCF and the TEF. One dialogue and eight questions left most of a fifty-minute slot empty.
 */
export type Piece = { id: string; genre: string; size: TextSize; questions: number; least: number; words: [number, number]; what: string };
const LONG: Record<"talk" | "voice" | "notice" | "story", string> = {
  talk: "un reportage ou une émission locale : un journaliste et deux invités qui ont vécu la chose, chacun à sa façon",
  notice: "un reportage ou une émission locale : un journaliste et deux invités qui ont vécu la chose, chacun à sa façon",
  voice: "une émission où une personne donne son avis, qui vient de ce qu’elle a vécu ; l’animateur la relance en quelques mots",
  story: "quelqu’un raconte à un ami ce qui lui est arrivé, dans l’ordre ou presque ; l’autre réagit et le fait revenir en arrière",
};
export const listeningPieces = (kind: keyof typeof LONG): Piece[] => [
  { id: "announcement", genre: "Annonce", size: "short", questions: 2, least: 1, words: [40, 62], what: "une annonce dans un lieu public, une seule voix (loudspeaker)" },
  { id: "voicemail", genre: "Message vocal", size: "short", questions: 2, least: 1, words: [50, 72], what: "un message laissé sur un répondeur, une seule voix (voicemail)" },
  { id: "street", genre: "Dans la rue", size: "short", questions: 2, least: 1, words: [55, 78], what: "une personne interrogée dans la rue ; l’autre voix pose juste une question courte" },
  { id: "counter", genre: "Au comptoir", size: "short", questions: 2, least: 1, words: [60, 85], what: "un échange à un comptoir ou à un guichet, deux voix" },
  { id: "phone", genre: "Appel", size: "medium", questions: 4, least: 3, words: [135, 175], what: "un appel entre deux personnes qui se connaissent (phone)" },
  { id: "friends", genre: "Entre amis", size: "medium", questions: 4, least: 3, words: [135, 175], what: "deux proches qui ne sont pas d’accord" },
  { id: "long", genre: kind === "story" ? "Récit" : kind === "voice" ? "Chronique" : "Reportage", size: "long", questions: 6, least: 4, words: [280, 350], what: LONG[kind] },
];
/** Fewer than this and the set isn't worth its slot; fewer audios than this and it isn't one. */
export const LISTENING_LEAST = 16, AUDIOS_LEAST = 5;
/** One made on demand gets a set only when the learner gave it time and asked for a conversation. */
export const isListeningSet = (activity: Pick<Activity, "skill" | "minutes" | "brief" | "listeningPresentation">) =>
  activity.skill === "listening" && (activity.brief ? activity.minutes >= SET_FROM_MINUTES : activity.minutes >= 40 && (activity.listeningPresentation ?? "dialogue") === "dialogue");

type Kept = Omit<ListeningExercise, "questions">;
type Question = { passage?: number };
export type ListeningSet<Q extends Question = ListeningExercise["questions"][number]> = Kept & { audios: NonNullable<ListeningExercise["audios"]>; questions: Q[] };
/** Where one recording's lines start among all those of the set. */
export const firstTurn = (exercise: Pick<Kept, "audios">, index: number) => (exercise.audios ?? []).slice(0, index).reduce((sum, { turns }) => sum + turns, 0);
/** One recording as a listening of its own: what the player, the studio and the voices work on. */
export function audioOf(exercise: Kept, index: number): Kept {
  const audio = exercise.audios?.[index];
  if (!audio) throw new Error("Audio inconnu.");
  const from = firstTurn(exercise, index), turns = exercise.turns.slice(from, from + audio.turns), heard = new Set(turns.map(({ speakerId }) => speakerId));
  return {
    format: "listening", listeningType: exercise.listeningType, title: audio.title, instructions: exercise.instructions, hints: [],
    ...(audio.dialoguePlan ? { dialoguePlan: audio.dialoguePlan } : {}), ...(audio.scene ? { scene: audio.scene } : {}),
    speakers: exercise.speakers.filter(({ id }) => heard.has(id)), turns,
  };
}

/** One recording's own name, wherever a recording is asked for by its attempt. */
export const audioKey = (attemptId: string, index: number) => `${attemptId}~${index}`;
export function readAudioKey(key: string) {
  const found = /^(.+)~(\d)$/u.exec(key);
  return found ? { attemptId: found[1], index: Number(found[2]) } : { attemptId: key, index: null };
}
