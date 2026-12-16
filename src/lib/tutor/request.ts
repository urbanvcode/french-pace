// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizCheckStats } from "./quiz-check";
import { z } from "zod";
import { contextPackSchema, SNAPSHOT_KEYS, type TutorAttachment } from "./context";
import type { TutorErrorBody } from "./errors";
import type { TutorPart } from "./parts";
import { CEFR_LEVELS, TUTOR_DEPTHS } from "./prompt";
import type { NextPart } from "./suggestions";

/** A request with `version: 2` gets typed parts and is saved on the server. It is the only kind the route takes. */
export const TUTOR_CONTRACT_VERSION = 2;

/** Marks a turn's job as the chat's own, which keeps it out of the job bar. */
export const TUTOR_TURN_OWNER = "tutor-turn";

const fields = {
  version: z.literal(TUTOR_CONTRACT_VERSION),
  form: z.enum(["full", "mini"]).default("full"),
  /** Rapide, Normal or Détaillé; normal when left out. */
  depth: z.enum(TUTOR_DEPTHS).optional(),
  level: z.enum(CEFR_LEVELS).default("B1"),
  frenchOnly: z.boolean().default(true),
  conversationId: z.string().trim().min(1).max(60).optional(),
  /** Made by the client for each send. A replayed request returns the saved turn. */
  turnId: z.string().trim().min(8).max(60),
  text: z.string().trim().min(1).max(8000),
  context: contextPackSchema.optional(),
  /** Parts of the study snapshot the learner took off. */
  exclude: z.array(z.enum(SNAPSHOT_KEYS)).max(SNAPSHOT_KEYS.length).default([]),
  image: z.object({ mimeType: z.string().trim().min(3), base64: z.string().min(1) }).optional(),
};
export const tutorTurnFields = fields;

export type StoredMessage = {
  id: string;
  role: "learner" | "tutor";
  text: string;
  parts: TutorPart[];
  /** What the learner can do next: written with a tutor reply, absent on older ones. */
  next?: NextPart | null;
  attached: TutorAttachment[];
  hadImage: boolean;
  createdAt: string;
};

export type TutorTurnReply = {
  version: 2;
  conversationId: string;
  title: string;
  learner: StoredMessage;
  tutor: StoredMessage;
  /** True when this turn had already been saved and no model call was made. */
  replayed: boolean;
  stats: {
    promptChars: number;
    calls: number;
    droppedParts: number;
    plainFallback: boolean;
    ms: number;
    /** Null when the reply held no quiz, so nothing extra was asked. */
    quizCheck: Omit<QuizCheckStats, "problems"> | null;
  } | null;
};

export type TutorTurnResponse = TutorTurnReply | TutorErrorBody;

/**
 * The title the tutor wrote with its first reply, in the same call: a few French words naming the
 * subject. Null when it sent none that holds up, and the first message is used instead.
 */
export function readTitle(value: unknown): string | null {
  const raw = (value as { title?: unknown } | null)?.title;
  if (typeof raw !== "string") return null;
  const clean = raw
    .replace(/\p{Extended_Pictographic}️?/gu, "")
    .replace(/[*#_`]/gu, "")
    .replace(/^[\s«"“'’]+|[\s»"”'’.!:;]+$/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
  if (clean.length < 3 || clean.length > 60 || clean.split(" ").length > 9) return null;
  return clean[0].toLocaleUpperCase("fr") + clean.slice(1);
}

/** The fallback title: the first message, cut on a word. No AI call. */
export function conversationTitle(firstMessage: string) {
  const clean = firstMessage.replace(/\s+/gu, " ").trim();
  if (clean.length <= 60) return clean;
  const cut = clean.slice(0, 59);
  const space = cut.lastIndexOf(" ");
  return `${space > 30 ? cut.slice(0, space) : cut}…`;
}
