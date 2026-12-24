// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ActivityExercise } from "@/lib/schedule/activity-content";
import type { ListeningSet } from "@/lib/listening-set/shape";
import type { ReadingSet, SetText } from "./write";
import { SET_LEAST, SET_SHAPE } from "./shape";

type Reading = Extract<ActivityExercise, { format: "reading" }>;
type Listening = Extract<ActivityExercise, { format: "listening" }>;
type LongListening = ListeningSet<Omit<Listening["questions"][number], "passage"> & { passage: number }>;
type LongReading = Omit<Reading, "questions"> & { questions: (Omit<Reading["questions"][number], "passage"> & { passage: number })[] };
export type SetExercise = LongReading | LongListening;
/** How many texts, or recordings, it is made of. */
export const piecesIn = (exercise: ActivityExercise) => (exercise.format === "reading" ? exercise.passages.length : exercise.format === "listening" ? (exercise.audios?.length ?? 0) : 0);
/** A long reading or listening: several texts or recordings, each with its own questions, corrected one at a time. */
export const isSet = (exercise: ActivityExercise | null | undefined): exercise is SetExercise =>
  (exercise?.format === "reading" || exercise?.format === "listening") && piecesIn(exercise) > 2 && (exercise.questions as { passage?: number }[]).every(({ passage }) => passage !== undefined && passage < piecesIn(exercise));

/** Kept beside the answers: which texts are corrected. No question may use this id. */
export const DONE_KEY = "__texts";
export function doneTexts(responses: Record<string, string>) {
  return [...new Set((responses[DONE_KEY] ?? "").split(",").filter((item) => /^\d$/u.test(item)).map(Number))];
}
export const questionsOf = <Q extends { passage?: number }>(questions: Q[], passage: number) => questions.filter((question) => question.passage === passage);

const explained = (question: SetText["questions"][number]) => question.why.map((line, index) => `${index + 1}. ${line.replace(/\s*\n+\s*/gu, " ")}`).join("\n");
/** The written set, as an activity keeps it. */
export function setExercise(set: ReadingSet): Reading {
  return {
    format: "reading",
    title: set.title,
    activityMission: set.mission,
    instructions: "Lisez un texte, répondez à ses questions, puis passez au suivant. Vous pouvez vous arrêter après chaque texte.",
    hints: [],
    positionsBalanced: true,
    passages: set.texts.map((text, index) => ({ size: SET_SHAPE[index].size, genre: text.genre.charAt(0).toLocaleUpperCase("fr") + text.genre.slice(1), title: text.title, text: text.text, englishTranslation: text.english })),
    questions: set.texts.flatMap((text, passage) =>
      text.questions.map((question, index) => ({
        id: `t${passage + 1}q${index + 1}`,
        passage,
        practiceFormat: "choice" as const,
        responseType: "choice" as const,
        question: question.question,
        ...(question.english ? { questionEnglish: question.english } : {}),
        options: question.options,
        ...(question.optionsEnglish ? { optionsEnglish: question.optionsEnglish } : {}),
        correctIndex: question.correct,
        explanation: explained(question),
        evidence: question.proof,
      })),
    ),
  } as unknown as Reading;
}

/** What must hold before it is saved. */
export function checkSet(exercise: ActivityExercise) {
  if (!isSet(exercise) || exercise.format !== "reading" || exercise.passages.length !== SET_SHAPE.length) throw new Error("La lecture doit contenir sept textes, chacun avec ses questions.");
  if (exercise.questions.length < SET_LEAST) throw new Error(`La lecture doit contenir au moins ${SET_LEAST} questions.`);
  if (new Set(exercise.questions.map(({ id }) => id)).size !== exercise.questions.length) throw new Error("Deux questions ont le même identifiant.");
  return exercise;
}

/** The correction of the texts read so far, worked out here: every reason was written with its question. */
export function setFeedback(exercise: SetExercise, responses: Record<string, string>) {
  const done = new Set(doneTexts(responses));
  const asked = (exercise.questions as LongListening["questions"]).filter(({ passage }) => done.has(passage)), heard = exercise.format === "listening";
  const answers = asked.map((question) => {
    const correction = question.options[question.correctIndex];
    return { questionId: question.id, verdict: responses[question.id] === correction ? ("correct" as const) : ("incorrect" as const), correction, explanation: question.explanation || "", alternatives: [] as string[] };
  });
  const right = answers.filter(({ verdict }) => verdict === "correct").length, wrong = answers.length - right;
  return {
    summary: `${right} bonne${right > 1 ? "s" : ""} réponse${right > 1 ? "s" : ""} sur ${answers.length}, sur ${done.size} ${heard ? "audio" : "texte"}${done.size > 1 ? "s" : ""}.`,
    nextStep: heard ? (wrong ? "Réécoutez le passage de chaque erreur : elles reviendront dans « Mes erreurs »." : "Tout est juste : essayez une nouvelle écoute, sans jamais ouvrir le texte.") : wrong ? "Relisez la preuve de chaque erreur dans son texte : elles reviendront dans « Mes erreurs »." : "Tout est juste : essayez une nouvelle lecture, un peu plus exigeante.",
    answers,
  };
}
