// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { LabScenario } from "./audio-lab";
import { PREMIUM_STABILITY } from "./audio/config";
import type { NewsTimedWord, NewsBroadcastSource } from "./news-broadcast";
import type { EasyNewsDailyDigest } from "./easy-news-digest";

export const newsAudioSettingsSchema = z.object({
  voiceId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  stability: z
    .union([
      z.literal(PREMIUM_STABILITY.natural),
      z.literal(PREMIUM_STABILITY.steady),
    ])
    .default(PREMIUM_STABILITY.steady),
  delivery: z.enum(["measured", "natural"]).default("measured"),
  maxCredits: z.number().int().min(1).max(50000).default(5000),
});
export const newsScriptSchema = z
  .string()
  .trim()
  .min(20)
  .max(20000)
  .refine(
    (value) => !/[\[\]]/u.test(value),
    "Utilisez le réalisateur vocal pour ajouter des indications, sans balises libres dans le script.",
  );
export const newsCueSchema = z.object({
  turn: z.number().int().min(0).max(39),
  triggerTurn: z.number().int().min(-1).max(39),
  sceneReason: z.string().min(8).max(300).optional(),
  triggerBefore: z.string().min(1).max(2000).optional(),
  tag: z.enum([
    "speaking normally",
    "slowly",
    "emphasizes",
    "pause",
    "thoughtful",
  ]),
  before: z.string().min(1).max(1600),
  reason: z.string().min(8).max(300),
});
export const newsDirectionSchema = z.object({
  cues: z.array(newsCueSchema).max(90),
});
export type NewsAudioSettings = z.infer<typeof newsAudioSettingsSchema>;
export type NewsDirection = z.infer<typeof newsDirectionSchema>;
export type NewsAudioVersion = {
  purpose?: "identity";
  matchesCurrentDigest?: boolean;
  id: string;
  dateKey: string;
  createdAt: string;
  expiresAt: string;
  status: "quoted" | "queued" | "running" | "ready" | "failed";
  script: string;
  settings: NewsAudioSettings;
  direction: NewsDirection;
  voiceName: string;
  voiceGender?: "female" | "male";
  broadcast?: { digest: EasyNewsDailyDigest; sources: NewsBroadcastSource[] };
  characters: number;
  estimatedCredits: number;
  remaining: number;
  canGenerate: boolean;
  blocker?: string;
  stage?: string;
  error?: string;
  chargedCredits?: number;
  balanceAfter?: number;
  audio?: {
    url: string;
    duration: number;
    segments: { text: string; start: number; end: number }[];
    words?: NewsTimedWord[];
  };
};

/** Split on reading boundaries, never truncate a long bulletin or leave words behind. */
export function newsScriptSegments(value: string) {
  const script = newsScriptSchema.parse(value);
  const pieces: string[] = [];
  let rest = script;
  while (rest.length > 1400) {
    const window = rest.slice(0, 1401);
    const paragraph = window.lastIndexOf("\n\n");
    const sentence = [...window.matchAll(/[.!?…][\s]+/gu)].at(-1)?.index;
    const end =
      paragraph >= 350
        ? paragraph
        : sentence !== undefined && sentence >= 350
          ? sentence + 1
          : window.lastIndexOf(" ");
    if (end <= 0)
      throw new Error(
        "Ce passage est trop long sans espace. Ajoutez une coupure dans le script.",
      );
    pieces.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trim();
  }
  if (rest) pieces.push(rest);
  if (pieces.length > 40)
    throw new Error("Le script comporte trop de passages.");
  return pieces;
}

export function newsScenario(
  script: string,
  settings: NewsAudioSettings,
  gender: "female" | "male",
): LabScenario {
  return {
    id: "news-bulletin",
    title: "Le journal en français facile",
    description:
      "Bulletin d’actualité factuel : diction journalistique claire, sans dramatisation, pour un public A2–B1.",
    speakers: [
      {
        id: "reporter",
        name: "Journaliste",
        gender,
        role: "Présenter les faits avec neutralité et précision.",
      },
    ],
    scene: {
      setting:
        "Un journaliste présente un bulletin d’actualité en français facile. Une seule voix, les noms, nombres et faits restent inchangés.",
      progression:
        "Présenter les titres, expliquer les faits, marquer les transitions et conclure sobrement.",
      delivery:
        settings.delivery === "measured"
          ? "Débit posé et intelligible, articulation claire, pauses naturelles entre les sujets."
          : "Débit naturel de journal radio, transitions nettes, ton sobre et régulier.",
    },
    turns: newsScriptSegments(script).map((text) => ({
      speakerId: "reporter",
      text,
      pauseMs: 200,
      purpose:
        "Présenter les faits de ce passage sans ajouter d’émotion ni d’information.",
    })),
  };
}
