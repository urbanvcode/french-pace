// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { activityVoiceCast } from "../activity-voice-cast";
import {
  elevenDialogue,
  type ElevenLabAccount,
  type ElevenLabConfig,
} from "../audio-lab-elevenlabs";
import { allowedElevenVoice } from "../elevenlabs-voice-policy";
import { callEleven, ElevenAudioError } from "../server/elevenlabs-errors";
import {
  decodeElevenAudio,
  elevenAccount,
  elevenClient,
  type ElevenReply as Reply,
} from "../server/elevenlabs-lab";
import { blocksCredits, dialogueBlocks } from "./blocks";
import {
  PREMIUM_PURPOSES,
  PREMIUM_SCRIPT_LIMITS,
  PREMIUM_STABILITY,
  PREMIUM_VOICE,
} from "./config";
import type {
  AudioBlock,
  AudioBlockRequest,
  AudioInput,
  AudioProvider,
  AudioQuote,
  AudioQuoteRequest,
  PaidReply,
} from "./types";

export type PremiumBlock = AudioBlock & { reply: Reply };
export type PremiumBlockRequest = Omit<AudioBlockRequest, "onPaidReply"> & {
  onPaidReply?: (paid: PaidReply<Reply>) => Promise<void>;
};

/** The paid model on this account, with its price if the service gave one. */
export const premiumModel = (account: ElevenLabAccount) =>
  account.models?.find((model) => model.id === PREMIUM_VOICE.modelId);

/**
 * The paid voice. `quote`, `currentCost` and `listVoices` only read the account; every request
 * that can spend goes through `synthesizeBlock` and `callEleven`, whose repeat rule stays: only
 * 503, the service's own "system busy" and a connection that never left the machine.
 */
export function elevenLabsProvider(injected?: ElevenLabsClient) {
  let opened: Promise<ElevenLabsClient> | undefined;
  const client = () =>
    injected ? Promise.resolve(injected) : (opened ??= elevenClient());

  async function quote(request: AudioQuoteRequest): Promise<AudioQuote> {
    const { speakers, scenario } = request;
    const reader = await client(),
      account = await elevenAccount(reader);
    const remaining = account.remaining;
    const model = premiumModel(account);
    if (!model?.rate)
      throw new Error("La voix premium ou son tarif est indisponible.");
    const automatic = activityVoiceCast(
      speakers,
      account.voices || [],
      {},
      request.speakerGoals,
      request.castSeed,
      { recent: request.recentVoices },
    );
    const cast: Record<string, string> = {},
      voiceNames: Record<string, string> = {};
    for (const speaker of speakers) {
      const id = request.voices[speaker.id] || automatic[speaker.id];
      let voice = account.voices?.find((voice) => voice.id === id);
      if (!voice && id) {
        try {
          const selected = await reader.voices.get(id);
          voice = {
            id: selected.voiceId,
            name: selected.name || id,
            gender: selected.labels?.gender || "",
            language: selected.labels?.language || "",
            accent: selected.labels?.accent || "",
          };
        } catch {
          throw new Error(
            `Ajoutez la voix de ${speaker.name} à votre compte de voix premium.`,
          );
        }
      }
      if (voice && !allowedElevenVoice(voice))
        throw new Error(
          `La voix ${voice.name} est exclue. Choisissez une autre voix.`,
        );
      if (!voice || voice.language !== "fr" || voice.gender !== speaker.gender)
        throw new Error(
          `Choisissez une voix française adaptée à ${speaker.name}.`,
        );
      cast[speaker.id] = voice.id;
      voiceNames[speaker.id] = voice.name;
    }
    const config: ElevenLabConfig = {
      modelId: PREMIUM_VOICE.modelId,
      voices: cast,
      stability: PREMIUM_STABILITY.natural,
      maxCredits: request.maxCredits,
    };
    const compiled = elevenDialogue(
      scenario,
      config,
      PREMIUM_SCRIPT_LIMITS.activity,
    );
    const blocks = dialogueBlocks(compiled.inputs);
    const estimatedCredits = blocksCredits(blocks, model.rate);
    if (estimatedCredits > request.maxCredits)
      throw new Error(
        `Estimation : ${estimatedCredits} crédits. Votre plafond est ${request.maxCredits}.`,
      );
    if (estimatedCredits > remaining!)
      throw new Error("Crédits insuffisants. Aucun audio n’a été généré.");
    return {
      cast,
      voiceNames,
      cues: compiled.cues.map((cue) => ({
        ...cue,
        before:
          scenario.turns[cue.turn].audioCues?.find(
            (item) => item.tag === cue.tag && item.reason === cue.reason,
          )?.before || scenario.turns[cue.turn].text,
      })),
      blocks,
      estimatedCredits,
      remaining,
      total: blocks.length,
    };
  }

  async function synthesizeBlock(
    request: PremiumBlockRequest,
  ): Promise<PremiumBlock> {
    if (!(PREMIUM_PURPOSES as readonly string[]).includes(request.purpose))
      throw new Error(
        "La voix premium est réservée à la conversation ou au sujet principal d’une activité.",
      );
    const sender = await client();
    // The service takes three at most, the last being the closest.
    const previousRequestIds = (request.previousRequestIds ?? []).slice(-3);
    const send = (linked: boolean) => callEleven(
      () =>
        sender.textToDialogue
          .convertWithTimestamps({
            modelId: PREMIUM_VOICE.modelId,
            languageCode: PREMIUM_VOICE.languageCode,
            outputFormat: PREMIUM_VOICE.outputFormat,
            inputs: request.inputs,
            settings: {
              stability: request.stability ?? PREMIUM_STABILITY.natural,
              similarity: PREMIUM_VOICE.similarity,
            },
            ...(linked ? { previousRequestIds } : {}),
          })
          .withRawResponse(),
      request.surface ? { surface: request.surface } : {},
    );
    const linked = previousRequestIds.length > 0;
    const response = await send(linked).catch((error: unknown) => {
      // The link is a bonus: "not supported by every model", and an old request may be gone. A
      // refused request was never processed, so asking once without the link cannot charge twice.
      if (linked && error instanceof ElevenAudioError && error.kind === "rejected")
        return send(false);
      throw error;
    });
    const cost = response.rawResponse.headers.get("character-cost");
    const paid: PaidReply<Reply> = {
      reply: response.data,
      requestId: response.rawResponse.headers.get("request-id") || "",
      chargedCredits:
        cost !== null && Number.isFinite(Number(cost))
          ? Number(cost)
          : undefined,
    };
    // Durable paid response before decoding: never automatically request a second take.
    await request.onPaidReply?.(paid);
    return {
      reply: response.data,
      requestId: paid.requestId,
      chargedCredits: paid.chargedCredits,
      ...decodeReply(request, response.data),
    };
  }

  /** The checks on a paid reply, with nothing sent: for a reply just received or one kept on disk. */
  function decodeReply(request: PremiumBlockRequest, reply: Reply) {
    if (!request.scenario) {
      const pcm = Buffer.from(reply.audioBase64, "base64");
      return { pcm, duration: pcm.length / 48000, segments: [] };
    }
    const first = request.firstTurn ?? 0;
    return decodeElevenAudio(
      {
        ...request.scenario,
        turns: request.scenario.turns.slice(
          first,
          first + request.inputs.length,
        ),
      },
      { voices: request.voices ?? {} },
      reply,
    );
  }

  return {
    id: "elevenlabs",
    paid: true,
    directed: true,
    pausesBetweenBlocks: false,
    async listVoices() {
      const account = await elevenAccount(await client());
      return account.voices || [];
    },
    quote,
    async currentCost(blocks: AudioInput[][]) {
      const account = await elevenAccount(await client());
      const model = premiumModel(account);
      return {
        credits: model?.rate ? blocksCredits(blocks, model.rate) : Infinity,
        remaining: account.remaining,
      };
    },
    planBlocks: ({ saved }) => saved,
    blockStage: (index, total) => `Voix premium · dialogue ${index + 1}/${total}`,
    synthesizeBlock,
    blockSettings: () => ({
      ...PREMIUM_VOICE,
      stability: PREMIUM_STABILITY.natural,
    }),
    blockFromReply: (request: AudioBlockRequest, reply: unknown) =>
      decodeReply(request as PremiumBlockRequest, reply as Reply),
  } satisfies AudioProvider & {
    synthesizeBlock: (request: PremiumBlockRequest) => Promise<PremiumBlock>;
  };
}
