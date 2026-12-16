// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { ListeningAudio } from "./listening-audio";
import { AUDIO_PROVIDER_IDS } from "./audio/config";
export const activityAudioChoice = z.object({
  provider: z.enum(AUDIO_PROVIDER_IDS),
  voices: z.record(z.string().max(40), z.string().max(100)).default({}),
  maxCredits: z.number().int().min(1).max(20000).default(1000),
});
export type ActivityAudioChoice = z.infer<typeof activityAudioChoice>;
type AudioVersionFields = {
  id: string;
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
export type ActivityAudioVersion = AudioVersionFields & { attemptId: string };
export type LessonAudioVersion = AudioVersionFields & { lessonId: string };
/** A saved recording: the same in every way but for what it belongs to. */
export type AudioVersion = ActivityAudioVersion | LessonAudioVersion;
