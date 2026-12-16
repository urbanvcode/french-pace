// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { labProfiles, labTurnDirection } from "../audio-lab";
import { listeningVoices } from "../listening-audio";
import { labCapabilities } from "../server/audio-lab";
import {
  readListeningPcm,
  synthesizeListeningTurn,
} from "../server/listening-audio";
import { APP_VOICE_DELIVERY, APP_VOICES } from "./config";
import type { AudioProvider, AudioProviderVoice } from "./types";

/** Tests replace `render` so no speech worker starts, as `elevenTimers` does for waiting. */
export const appVoiceEngine = {
  render: synthesizeListeningTurn as typeof synthesizeListeningTurn,
};

type AppVoiceId = keyof typeof APP_VOICES;

function pool(id: AppVoiceId) {
  switch (APP_VOICES[id].pool) {
    case "natural-profile":
      return labProfiles.find((item) => item.id === APP_VOICES[id].profile)!
        .voices;
    case "voice-design":
      return listeningVoices.filter((voice) =>
        voice.id.startsWith("qwen-design-"),
      );
    case "edge":
      return listeningVoices.filter((voice) => voice.engine === "edge");
  }
}

/** The free voices made on this machine. No account, no client, no credits, no price. */
export function appVoiceProvider(id: AppVoiceId): AudioProvider {
  const settings = APP_VOICES[id];
  return {
    id,
    paid: false,
    directed: false,
    pausesBetweenBlocks: true,
    async listVoices() {
      return pool(id) as AudioProviderVoice[];
    },
    async quote({ speakers, voices, scenario }) {
      const capability = (await labCapabilities()).find(
        (item) => item.id === settings.profile,
      );
      if (!capability?.available)
        throw new Error(capability?.reason || "Ce moteur est indisponible.");
      const used = new Set<string>();
      const cast: Record<string, string> = {},
        voiceNames: Record<string, string> = {};
      for (const speaker of speakers) {
        const selected = pool(id).find(
          (voice) =>
            voice.gender === speaker.gender &&
            !used.has(voice.id) &&
            (!voices[speaker.id] || voice.id === voices[speaker.id]),
        );
        if (!selected)
          throw new Error(
            `Pas assez de voix distinctes pour ce groupe. Essayez VoiceDesign ou choisissez d’autres voix.`,
          );
        cast[speaker.id] = selected.id;
        voiceNames[speaker.id] = selected.name;
        used.add(selected.id);
      }
      return {
        cast,
        voiceNames,
        cues: [],
        blocks: [],
        estimatedCredits: 0,
        total: scenario.turns.length,
      };
    },
    async currentCost() {
      return { credits: 0 };
    },
    planBlocks: ({ turns, voices }) =>
      turns.map((turn) => [
        { text: turn.text, voiceId: voices[turn.speakerId] },
      ]),
    blockStage: (index, total) =>
      `Création de la voix · ${index + 1}/${total}`,
    blockSettings: () => ({ settings, delivery: APP_VOICE_DELIVERY }),
    async synthesizeBlock(request) {
      const [input] = request.inputs;
      const index = request.firstTurn ?? 0;
      const voice =
        listeningVoices.find((voice) => voice.id === input.voiceId) ||
        labProfiles
          .flatMap((profile) => profile.voices)
          .find((voice) => voice.id === input.voiceId)!;
      const wav = await appVoiceEngine.render(
        input.text,
        voice,
        {
          ...APP_VOICE_DELIVERY,
          instruction: labTurnDirection(request.scenario!, index, true),
        },
        undefined,
        {
          directory: request.workingDirectory,
          ...("labControl" in settings
            ? {
                scope: "lab" as const,
                labControl: { ...settings.labControl },
              }
            : {}),
        },
      );
      const pcm = Buffer.from(readListeningPcm(wav));
      const duration = pcm.length / 48000;
      return {
        pcm,
        duration,
        segments: [
          {
            turnIndex: 0,
            speakerId: request.scenario!.turns[index].speakerId,
            start: 0,
            end: duration,
          },
        ],
      };
    },
  };
}
