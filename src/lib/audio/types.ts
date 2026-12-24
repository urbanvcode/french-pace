// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ActivityAudioVersion } from "../activity-audio-versions";
import type { LabScenario } from "../audio-lab";
import type { ListeningExercise } from "../schedule/listening-content";
import type { ElevenSurface } from "../server/elevenlabs-errors";
import type { AUDIO_PROVIDER_IDS, PREMIUM_PURPOSES } from "./config";

export type AudioProviderId = (typeof AUDIO_PROVIDER_IDS)[number];
export type PremiumPurpose = (typeof PREMIUM_PURPOSES)[number];
export type AudioInput = { text: string; voiceId: string };

export type AudioProviderVoice = {
  id: string;
  name: string;
  gender?: string;
  language?: string;
  accent?: string;
  preview?: string;
};

export type AudioQuoteRequest = {
  /** Keeps the automatic cast the same for the same activity. */
  castSeed: string;
  speakers: ListeningExercise["speakers"];
  speakerGoals?: NonNullable<ListeningExercise["dialoguePlan"]>["speakerGoals"];
  scenario: LabScenario;
  /** The learner's chosen voice per speaker, if any. */
  voices: Record<string, string>;
  /** Premium voices heard lately, newest first: the automatic cast takes them last. */
  recentVoices?: string[];
  maxCredits: number;
};

export type AudioQuote = {
  cast: Record<string, string>;
  voiceNames: Record<string, string>;
  cues: ActivityAudioVersion["cues"];
  /** What a paid provider will send, block by block. Empty for app voices, which plan by line. */
  blocks: AudioInput[][];
  estimatedCredits: number;
  remaining?: number;
  /** How many blocks progress counts up to. */
  total: number;
};

/** What a paid reply cost, handed over before the reply is checked. */
export type PaidReply<Reply = unknown> = {
  reply: Reply;
  requestId: string;
  chargedCredits?: number;
};

export type AudioBlockRequest = {
  /** What this block is. The paid voice refuses anything outside PREMIUM_PURPOSES. */
  purpose: PremiumPurpose;
  /** One provider request. Nothing else is ever sent or repeated under this call. */
  inputs: AudioInput[];
  /** The whole script. Left out, a paid reply is taken as it is, with no markers to check. */
  scenario?: LabScenario;
  /** Which turn of `scenario` this block starts at. */
  firstTurn?: number;
  voices?: Record<string, string>;
  stability?: number;
  surface?: ElevenSurface;
  /** The paid requests just before this one, in order, so a long script keeps one flow. */
  previousRequestIds?: string[];
  /** Where an app voice keeps temporary files while it renders. */
  workingDirectory?: string;
  /**
   * Runs as soon as a paid reply arrives, before it is checked, so a reply that later fails its
   * checks is never lost or paid for again. Saving it is the caller's job; awaited.
   */
  onPaidReply?: (paid: PaidReply) => Promise<void>;
};

export type AudioBlock = {
  /** Mono 16-bit 24 kHz PCM, always a buffer this call owns. */
  pcm: Buffer;
  duration: number;
  /** Times and turn numbers relative to this block. Empty when no scenario was given. */
  segments: { turnIndex: number; speakerId: string; start: number; end: number }[];
  requestId?: string;
  chargedCredits?: number;
};

export type AudioProvider = {
  readonly id: AudioProviderId;
  /** True when using this provider spends the learner's credits. */
  readonly paid: boolean;
  /** True when a script gets a voice director's pass before its quote. */
  readonly directed: boolean;
  /** True when the app places silences between blocks itself (one block per line). */
  readonly pausesBetweenBlocks: boolean;
  /** The voices on offer. Never spends. */
  listVoices(): Promise<AudioProviderVoice[]>;
  /** Picks the cast and prices the script. Never spends: only reads the account, if any. */
  quote(request: AudioQuoteRequest): Promise<AudioQuote>;
  /** Today's price and balance for blocks already quoted. Never spends. */
  currentCost(blocks: AudioInput[][]): Promise<{
    credits: number;
    remaining?: number;
  }>;
  /** The requests a saved quote will make. */
  planBlocks(plan: {
    saved: AudioInput[][];
    turns: { speakerId: string; text: string }[];
    voices: Record<string, string>;
  }): AudioInput[][];
  /** Progress wording for one block, shown on the recording's row. */
  blockStage(index: number, total: number): string;
  /**
   * Makes one provider request, the only method that may spend. A wrapper can retry one block
   * by calling it again for that block alone; earlier blocks are never repeated.
   */
  synthesizeBlock(request: AudioBlockRequest): Promise<AudioBlock>;
  /** Everything about the request that changes the sound, so a saved block made otherwise isn't reused. */
  blockSettings(): unknown;
  /**
   * Turns a kept paid reply into a block with the same checks as `synthesizeBlock`. Never sends
   * anything. Only providers whose replies are paid have it; it throws when the check fails.
   */
  blockFromReply?(request: AudioBlockRequest, reply: unknown): AudioBlock;
};
