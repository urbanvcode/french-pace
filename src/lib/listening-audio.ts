// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { AVAILABLE_VOICES } from "./audio-options";
import type { ListeningExercise } from "./schedule/listening-content";

export const listeningVoices = [
  ...AVAILABLE_VOICES.filter(
    (voice) =>
      !voice.accent.includes("Anglais") && !voice.id.includes("Multilingual"),
  ),
  {
    id: "fr-BE-CharlineNeural",
    name: "Charline",
    gender: "female" as const,
    accent: "Belgique (Français)",
    description: "Voix française pour les dialogues",
    engine: "edge" as const,
  },
  // The Swiss « Fabrice » stood here until the service stopped giving it any sound (24 Dec 2026).
  {
    id: "fr-CA-AntoineNeural",
    name: "Antoine",
    gender: "male" as const,
    accent: "Canada (Français)",
    description: "Voix française pour les dialogues",
    engine: "edge" as const,
  },
  // Third voices, for a scene with three women or three men.
  {
    id: "fr-CA-SylvieNeural",
    name: "Sylvie",
    gender: "female" as const,
    accent: "Canada (Français)",
    description: "Voix française pour les dialogues",
    engine: "edge" as const,
  },
  {
    id: "fr-BE-GerardNeural",
    name: "Gérard",
    gender: "male" as const,
    accent: "Belgique (Français)",
    description: "Voix française pour les dialogues",
    engine: "edge" as const,
  },
];
export function frenchListeningVoice(id: string) {
  return id === "fr-FR-RemyMultilingualNeural"
    ? "fr-FR-HenriNeural"
    : id === "fr-FR-VivienneMultilingualNeural"
      ? "fr-FR-DeniseNeural"
      : id === "fr-CH-FabriceNeural"
        ? "fr-CA-AntoineNeural"
        : id;
}
export function defaultListeningVoices(
  speakers: ListeningExercise["speakers"],
  mode: boolean | "designed" | "expressive" = false,
) {
  return Object.fromEntries(
    speakers.map((speaker) => {
      const peers = speakers.filter((item) => item.gender === speaker.gender);
      const matching = listeningVoices.filter(
        (voice) => voice.gender === speaker.gender,
      );
      // Designed profiles preserve direct acting instructions. Reference cloning
      // is available explicitly, rather than silently replacing expressive speech.
      const choices =
        mode === "designed" || mode === "expressive"
          ? [
              ...matching.filter((voice) =>
                voice.id.startsWith(
                  mode === "designed" ? "qwen-design-" : "qwen-custom-",
                ),
              ),
              ...matching.filter((voice) => voice.engine === "edge"),
            ]
          : mode
            ? [
                ...matching.filter((voice) => voice.id.startsWith("qwen-fr-")),
                ...matching.filter((voice) => voice.engine === "edge"),
              ]
            : matching.filter((voice) => voice.engine === "edge");
      return [
        speaker.id,
        choices[
          peers.findIndex((item) => item.id === speaker.id) % choices.length
        ].id,
      ];
    }),
  );
}
export function recommendedListeningSpeed(level = "B1") {
  return (
    (
      { A1: 0.85, A2: 0.9, B1: 0.95, B2: 1, C1: 1.05, C2: 1.1 } as Record<
        string,
        number
      >
    )[level] || 1
  );
}
export type ListeningAudio = {
  voiceNames?: Record<string, string>;
  voices?: Record<string, string>;
  channels?: Record<string, string>;
  id: string;
  url: string;
  duration: number;
  segments: {
    turnIndex: number;
    speakerId: string;
    start: number;
    end: number;
  }[];
  /** Standalone learner-voice clips, including prepared answer choices and
   * lines recorded later for a learner's chosen variant. */
  extras?: { speakerId: string; text: string; url: string; duration: number }[];
};

export type ListeningAudioProgress = {
  stage:
    | "checking"
    | "queued"
    | "loading_model"
    | "synthesizing"
    | "processing"
    | "assembling"
    | "ready"
    | "downloading";
  completed: number;
  total: number;
  cachedTurns: number;
  startedAt: number;
  turnIndex?: number;
  speakerName?: string;
  voiceName?: string;
  engine?: string;
  device?: "gpu" | "cpu" | "remote" | "unknown";
  deviceName?: string;
};
export type ListeningWorkerProgress = Pick<
  ListeningAudioProgress,
  "device" | "deviceName"
> & {
  stage: "loading_model" | "synthesizing";
};
