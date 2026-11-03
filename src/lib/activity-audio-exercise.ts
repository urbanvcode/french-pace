import type { ListeningExercise } from "./schedule/listening-content";
import {
  modelOptionIndex,
  speakingScript,
  type PublicSpeakingExercise,
  type SpeakingExercise,
} from "./schedule/speaking-content";

export type AudioExercise =
  | Omit<ListeningExercise, "questions">
  | SpeakingExercise
  | PublicSpeakingExercise;

/** Adapt the oral script at the studio boundary; listening generation stays unchanged. */
export function activityAudioExercise(
  exercise: AudioExercise,
): Omit<ListeningExercise, "questions"> {
  if (exercise.format !== "speaking") return exercise;
  const speakers: ListeningExercise["speakers"] = [
    ...(exercise.partner
      ? [
          {
            id: "partner",
            name: exercise.partner.name,
            gender: exercise.partner.gender,
            role: "Interlocuteur dans la situation",
          },
        ]
      : []),
    {
      id: "you",
      name: "Vous",
      gender: "male",
      role: "Candidat, réponse modèle naturelle",
    },
  ];
  // Before the learner settles a moment the page holds no model line; the
  // studio only shows the cast then, and the server builds the real script.
  const turns = exercise.turns.some((turn) => modelOptionIndex(turn) < 0)
    ? exercise.turns.flatMap((turn) => [
        ...(turn.partnerFrench
          ? [{ speakerId: "partner", text: turn.partnerFrench }]
          : []),
        { speakerId: "you", text: turn.intent },
      ])
    : // Cached audio holds the model line of each moment; a learner's other
      // natural variant plays with the app voice instead.
      speakingScript(exercise).map(({ speakerId, modelText }) => ({
        speakerId,
        text: modelText,
      }));
  return {
    format: "listening",
    listeningType: "details",
    title: exercise.title,
    instructions: exercise.instructions,
    activityMission: exercise.activityMission,
    speakers,
    turns,
    hints: [],
  };
}
