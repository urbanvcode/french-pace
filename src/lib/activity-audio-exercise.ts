// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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

/** Distinct learner-voice examples shown as answer choices in Apprendre. */
export function speakingAudioOptions(exercise: AudioExercise) {
  if (exercise.format !== "speaking") return [];
  return Array.from(
    new Set(
      exercise.turns.flatMap((turn) =>
        turn.options.map((option) => option.french.trim()),
      ),
    ),
  ).map((text) => ({ speakerId: "you", text }));
}

/** Adapt the oral script at the studio boundary; listening generation stays unchanged. */
export function activityAudioExercise(
  exercise: AudioExercise,
  includeSpeakingOptions = true,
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
  const conversationTurns = exercise.turns.some(
    (turn) => modelOptionIndex(turn) < 0,
  )
    ? exercise.turns.flatMap((turn) => [
        ...(turn.partnerFrench
          ? [{ speakerId: "partner", text: turn.partnerFrench }]
          : []),
        { speakerId: "you", text: turn.intent },
      ])
    : // Cached audio holds the model line of each moment. The separate
      // option clips below make every way to answer audible in Apprendre.
      speakingScript(exercise).map(({ speakerId, modelText }) => ({
        speakerId,
        text: modelText,
      }));
  const turns = includeSpeakingOptions
    ? [...conversationTurns, ...speakingAudioOptions(exercise)]
    : conversationTurns;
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
