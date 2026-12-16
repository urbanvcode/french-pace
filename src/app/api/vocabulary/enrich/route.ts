// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { db } from "@/lib/db";
import { providers } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import { advanceCardJob } from "@/lib/vocabulary-jobs";
import {
  contentMetadata,
  validateComplete,
  CARD_CONTENT_VERSION,
} from "@/lib/vocabulary-cards";
async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        id: z.string(),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(250000).optional(),
        onlyIfIncomplete: z.boolean().default(false),
        draftId: z.string().optional(),
      })
      .parse(await jsonBody(req));
    const word = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: b.id },
    });
    if (b.onlyIfIncomplete)
      try {
        const details = validateComplete(
          JSON.parse(word.detailsJson || "null"),
        );
        if (
          (await contentMetadata(b.id))?.cardContentVersion ===
          CARD_CONTENT_VERSION
        )
          return Response.json({ ok: true, details, reused: true });
      } catch {}
    let draftId = b.draftId;
    if (!draftId) {
      const draft = await db.practiceSession.create({
        data: {
          kind: "word_enrichment_draft",
          status: "paused",
          questionsJson: JSON.stringify([{ id: b.id, state: "pending" }]),
          metaJson: JSON.stringify({
            mode: "update",
            cursor: 0,
            provider: b.provider,
          }),
        },
      });
      draftId = draft.id;
    }
    const draft = await db.practiceSession.findUniqueOrThrow({
      where: { id: draftId },
    });
    if (
      draft.kind !== "word_enrichment_draft" ||
      JSON.parse(draft.questionsJson)[0]?.id !== b.id
    )
      throw new Error("Aperçu incompatible.");
    const result = await advanceCardJob(draftId, b.provider, b.response);
    if (result.failed)
      throw new Error(result.failures[0]?.error || "Fiche invalide.");
    if (!result.ready) return Response.json({ ...result, draftId });
    const saved = await db.vocabularyItem.findUniqueOrThrow({
      where: { id: b.id },
    });
    return Response.json({
      ok: true,
      ready: true,
      details: JSON.parse(saved.detailsJson || "null"),
    });
  } catch (error) {
    return failure(error);
  }
}

export const POST = withAIQueue("Vocabulaire", queuedPOST);
