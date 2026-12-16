// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

/**
 * The old full tutor's browser history (`frenchprep:tutor-history-v1`), for importing into the
 * database. Runs in the browser and on the server, so both agree on what counts. It is sent once.
 * Nothing reads the old key any more and nothing deletes it: the learner's device keeps it until they
 * clear the tutor history in Réglages.
 */
export const LEGACY_HISTORY_KEY = "frenchprep:tutor-history-v1";
/** Set by T.3b once the import has been accepted, so it isn't sent on every load. */
export const LEGACY_IMPORTED_KEY = "frenchprep:tutor-history-imported-v1";

const legacyMessage = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  image: z.unknown().optional(),
});
const legacySession = z.object({
  id: z.string().min(1).max(120),
  title: z.string().optional(),
  updatedAt: z.number().optional(),
  archived: z.boolean().optional(),
  messages: z.array(legacyMessage),
});

export type ImportedMessage = { role: "learner" | "tutor"; text: string; hadImage: boolean };
export type ImportedConversation = {
  legacyId: string;
  title: string;
  archived: boolean;
  updatedAt: Date;
  messages: ImportedMessage[];
};

/** Errors and stops were saved as tutor messages by the old screens. They aren't conversation. */
const NOT_A_REPLY =
  /^(erreur\s*:|génération (arrêtée|annulée)|je n['’]ai pas pu (formuler|générer)|le mode manuel ne peut pas|ai generation is disabled|un service en ligne n['’]a pas répondu)/iu;

export const MAX_IMPORT_MESSAGE_CHARS = 32000;

/** Bad sessions are skipped, not fatal. Pictures are never kept: only the fact that there was one. */
export function readLegacyHistory(value: unknown): { conversations: ImportedConversation[]; skipped: number } {
  if (!Array.isArray(value)) return { conversations: [], skipped: 0 };
  const conversations: ImportedConversation[] = [];
  let skipped = 0;
  for (const raw of value) {
    const parsed = legacySession.safeParse(raw);
    if (!parsed.success) {
      skipped++;
      continue;
    }
    const session = parsed.data;
    const messages: ImportedMessage[] = [];
    for (const message of session.messages) {
      const text = message.text.trim().slice(0, MAX_IMPORT_MESSAGE_CHARS);
      if (!text && !message.image) continue;
      if (message.role === "assistant" && NOT_A_REPLY.test(text)) continue;
      messages.push({
        role: message.role === "user" ? "learner" : "tutor",
        text,
        hadImage: !!message.image,
      });
    }
    // The opening welcome is the screen's, not part of what the learner said.
    while (messages[0]?.role === "tutor") messages.shift();
    if (!messages.some((message) => message.role === "learner")) {
      skipped++;
      continue;
    }
    conversations.push({
      legacyId: session.id,
      title: (session.title?.trim() || messages[0].text || "Conversation").slice(0, 60),
      archived: !!session.archived,
      updatedAt: new Date(session.updatedAt && Number.isFinite(session.updatedAt) ? session.updatedAt : Date.now()),
      messages,
    });
  }
  return { conversations, skipped };
}
