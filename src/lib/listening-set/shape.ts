// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PLANNED, type DayDocument } from "@/lib/schedule/day-story";
import type { Activity } from "@/lib/schedule/planner";
import type { ListeningExercise } from "@/lib/schedule/listening-content";
import { SET_FROM_MINUTES, type TextSize } from "@/lib/reading-set/shape";

/**
 * A long listening (the user, 24 Dec 2026): four short recordings, two medium ones and a long one, heard one at
 * a time as in the TCF and the TEF. One dialogue and eight questions left most of a fifty-minute slot empty.
 */
export type Piece = { id: string; genre: string; size: TextSize; questions: number; least: number; words: [number, number]; what: string };
const LONG: Record<"talk" | "voice" | "notice" | "story", string> = {
  talk: "une interview ou un reportage à la radio sur un métier, un projet ou une question de société : un journaliste et une ou deux personnes concernées, qui expliquent ce qu’elles font, pourquoi, et ce qui résiste",
  notice: "une interview ou un reportage à la radio sur un métier, un projet ou une question de société : un journaliste et une ou deux personnes concernées, qui expliquent ce qu’elles font, pourquoi, et ce qui résiste",
  voice: "une émission où une personne donne son avis, qui vient de ce qu’elle a vécu ; l’animateur la relance en quelques mots",
  story: "quelqu’un raconte à un ami ce qui lui est arrivé, dans l’ordre ou presque ; l’autre réagit et le fait revenir en arrière",
};
/** The TEF ends on interviews and reports, the TCF also on talks about a subject: a set has one or the other. */
const TALK = "une personne présente un sujet à un public (à la radio, dans une visite, une réunion, une conférence ouverte à tous) : une idée concrète ou plus abstraite, ses raisons, un exemple, une limite. Une seule voix, ou un animateur qui dit deux phrases ; elle a préparé, mais elle parle à des gens";
export const listeningPieces = (kind: keyof typeof LONG, talk = false): Piece[] => [
  { id: "announcement", genre: "Annonce", size: "short", questions: 2, least: 1, words: [32, 52], what: "une annonce dans un lieu public (gare, magasin, mairie, travail), une seule voix (loudspeaker) ; on comprend vite pourquoi elle est faite et ce qu’elle change" },
  { id: "voicemail", genre: "Message vocal", size: "short", questions: 2, least: 1, words: [38, 60], what: "un message laissé sur un répondeur, une seule voix (voicemail) : un proche, un service ou un employeur qui appelle pour une raison précise" },
  { id: "street", genre: "Dans la rue", size: "short", questions: 2, least: 1, words: [50, 78], what: "un micro-trottoir : l’autre voix pose une question dont les gens débattent ; la personne répond avec sa vie. On comprend si elle est pour, contre, ou d’accord à une condition, sans qu’elle emploie ces mots" },
  { id: "counter", genre: "Au comptoir", size: "short", questions: 2, least: 1, words: [60, 85], what: "un échange à un comptoir ou à un guichet, deux voix" },
  { id: "phone", genre: "Appel", size: "medium", questions: 4, least: 3, words: [135, 175], what: "un appel de la vie du travail ou avec un service (phone)" },
  { id: "friends", genre: "Entre amis", size: "medium", questions: 4, least: 3, words: [135, 175], what: "deux proches qui ne sont pas d’accord" },
  { id: "long", genre: kind === "story" ? "Récit" : kind === "voice" ? "Chronique" : talk ? "Exposé" : "Reportage", size: "long", questions: 6, least: 4, words: [280, 350], what: talk && kind !== "story" && kind !== "voice" ? TALK : LONG[kind] },
];
/** Which recording of a set is the day's own document. A short one grows, so that all its facts fit. */
const PIECE_OF: Record<string, string> = { conversation: "friends", appel: "phone", "message vocal": "voicemail", annonce: "announcement", interview: "long", "avis à une voix": "long" };
export function withDocument(pieces: Piece[], document?: DayDocument): Piece[] {
  if (!document) return pieces;
  const own = PIECE_OF[document.kind] ?? "friends";
  return pieces.map((piece) => {
    if (piece.id !== own) return piece;
    const what = `${own === "friends" ? "une conversation entre les personnes dites ci-dessous" : own === "long" ? (document.kind === "interview" ? "une interview" : "quelqu’un donne son avis, l’animateur le relance en quelques mots") : piece.what}. ${PLANNED(document)}`;
    return piece.size === "short" ? { ...piece, size: "medium", questions: 4, least: 3, words: [95, 135], what } : { ...piece, words: own === "long" ? piece.words : [150, 200], what };
  });
}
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
