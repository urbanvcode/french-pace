// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { TutorStarter } from "./starters";

/**
 * What the tutor can see. A screen sends a context pack (the sentence, question or word in front of
 * the learner); the server adds a study snapshot. Both are visible and removable in the chat.
 */
export const CONTEXT_KINDS = ["quiz-question", "lesson-sentence", "word", "selection", "activity", "screen"] as const;

export const contextPackSchema = z.object({
  kind: z.enum(CONTEXT_KINDS),
  /** Shown on the chip. */
  title: z.string().trim().min(1).max(120),
  text: z.string().trim().max(4000).optional(),
  learnerAnswer: z.string().trim().max(500).optional(),
  rightAnswer: z.string().trim().max(500).optional(),
  id: z.string().trim().max(120).optional(),
  /** Where "open the lesson" goes. Inside the app only. */
  href: z
    .string()
    .regex(/^\/(?!\/)/u)
    .max(300)
    .optional(),
});
export type ContextPack = z.infer<typeof contextPackSchema>;

export const SNAPSHOT_KEYS = ["plan", "mistakes", "words", "writing"] as const;
export type SnapshotKey = (typeof SNAPSHOT_KEYS)[number];

export type SnapshotSection = {
  key: SnapshotKey;
  /** For the chip: "3 erreurs de quiz". */
  label: string;
  /** For the longer list: "Subjonctif, depuis lundi". */
  detail: string;
  /** What the prompt gets. */
  text: string;
  /** A first message this section suggests, for the empty chat. */
  starter?: TutorStarter;
  /** Links this section offers to "open-lesson", by ref. */
  targets?: Record<string, { title: string; href: string }>;
};

/** Every character here is sent with every message, so each section has a small budget. */
export const SNAPSHOT_SECTION_MAX = 450;

export function capText(text: string, max: number) {
  const clean = text.replace(/\s+/gu, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${space > max * 0.6 ? cut.slice(0, space) : cut}…`;
}

export type TutorAttachment = { key: string; label: string };

/** Only the labels are saved with a message, so history never holds a copy of a lesson. */
export function attachedLabels(pack: ContextPack | undefined, sections: readonly SnapshotSection[]): TutorAttachment[] {
  return [
    ...(pack ? [{ key: pack.kind, label: pack.title }] : []),
    ...sections.map((section) => ({ key: section.key, label: section.label })),
  ];
}

const PACK_REF = "ecran";

/** Every link the model may point a button at, from what's attached. */
export function targetsFrom(pack: ContextPack | undefined, sections: readonly SnapshotSection[]) {
  const offered: { ref: string; title: string; href: string }[] = [];
  if (pack?.href) offered.push({ ref: PACK_REF, title: pack.title, href: pack.href });
  for (const section of sections)
    for (const [ref, target] of Object.entries(section.targets ?? {})) offered.push({ ref, ...target });
  return offered;
}
