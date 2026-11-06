import { z } from "zod";
import type { ListeningAudio } from "./listening-audio";
import { AUDIO_PROVIDER_IDS } from "./audio/config";
export const activityAudioChoice = z.object({
  provider: z.enum(AUDIO_PROVIDER_IDS),
  voices: z.record(z.string().max(40), z.string().max(100)).default({}),
  maxCredits: z.number().int().min(1).max(20000).default(1000),
});
export type ActivityAudioChoice = z.infer<typeof activityAudioChoice>;
export type ActivityAudioVersion = {
  id: string;
  attemptId: string;
  provider: ActivityAudioChoice["provider"] | "legacy";
  status: "quoted" | "queued" | "running" | "ready" | "failed";
  createdAt: string;
  stage: string;
  completed: number;
  total: number;
  estimatedCredits: number;
  chargedCredits?: number;
  error?: string;
  audio?: ListeningAudio;
  voiceNames: Record<string, string>;
  cues: { turn: number; tag: string; reason: string; before?: string }[];
};
