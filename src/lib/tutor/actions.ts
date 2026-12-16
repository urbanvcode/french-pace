// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { CEFR_LEVELS } from "./prompt";
import { tutorActionSchema, type TutorAction } from "./parts";

/** What a click did. `blocked` means nothing happened and the learner has something to do first. */
export type TutorActionResult = {
  status: "done" | "already" | "blocked" | "failed";
  message: string;
  /** Where the result lives. */
  href?: string;
  /** Go there now: the button said "open". */
  go?: boolean;
};

export const tutorActionRequestSchema = z.object({
  action: tutorActionSchema,
  conversationId: z.string().trim().min(1).max(60).optional(),
  level: z.enum(CEFR_LEVELS).optional(),
  /** The learner's own date: the plan's days are local ones. */
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u).optional(),
});
export type TutorActionContext = Pick<z.infer<typeof tutorActionRequestSchema>, "conversationId" | "level">;

/** Inside the app only: "//host" also starts with a slash. */
export const safeHref = (href: string | undefined) => (href && /^\/(?![/\\])/u.test(href) ? href : undefined);

const COULD_NOT = "Cela n’a pas pu se faire. Réessayez.";

function localToday() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The learner's click, and nothing else, calls this. No action starts an AI call. */
export async function runTutorAction(action: TutorAction, context: TutorActionContext = {}): Promise<TutorActionResult> {
  if (action.type === "open-lesson") {
    const href = safeHref(action.href);
    return href
      ? { status: "done", message: "Leçon ouverte", href, go: true }
      : { status: "failed", message: "Ce lien n’est plus disponible." };
  }
  try {
    const response = await fetch("/api/tutor/actions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...context, today: localToday() }),
    });
    const body = (await response.json()) as { result?: TutorActionResult };
    return body.result ?? { status: "failed", message: COULD_NOT };
  } catch {
    return { status: "failed", message: COULD_NOT };
  }
}
