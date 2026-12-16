// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { schedule } from "@/lib/ai/srs";
import { failure, jsonBody } from "@/lib/http";
import { addVocabularyThemeTags } from "@/lib/vocabulary-themes";
import { wordDetailsSchema } from "@/lib/vocabulary";
export async function POST(req: Request) {
  try {
    const b = z
      .discriminatedUnion("action", [
        z.object({ action: z.literal("save"), id: z.string() }),
        z.object({
          action: z.literal("review"),
          id: z.string(),
          grade: z.enum(["again", "hard", "good", "easy"]),
        }),
        z.object({ action: z.literal("connector"), id: z.string() }),
      ])
      .parse(await jsonBody(req));
    let enrichment: { itemId: string; needsEnrichment: boolean } | null = null;
    if (b.action === "save") {
      const item = await db.vocabularyItem.findUniqueOrThrow({
        where: { id: b.id },
      });
      let details: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(item.detailsJson || "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
          details = parsed as Record<string, unknown>;
      } catch {}
      const classified = addVocabularyThemeTags({
        ...details,
        french: item.french,
        english: item.english,
        definitionFrench: item.definitionFrench,
        grammarFrench: item.grammarFrench,
        notes: item.notes,
      });
      await db.vocabularyItem.update({
        where: { id: b.id },
        data: { saved: true, detailsJson: JSON.stringify(classified) },
      });
      enrichment = {
        itemId: item.id,
        needsEnrichment: !wordDetailsSchema.safeParse(classified).success,
      };
    } else if (b.action === "connector") {
      let c = await db.lessonConnector.findUnique({
        where: { id: b.id },
      });
      if (!c) {
        c = await db.lessonConnector.findFirst({
          where: { connector: b.id },
        });
      }
      const firstLesson = !c
        ? await db.lesson.findFirst({ select: { id: true } })
        : null;
      // A connector saved before any lesson exists has no lesson; "general" is not a valid lesson id.
      const lessonId = c?.lessonId || firstLesson?.id || null;
      const french = c?.connector || b.id;
      const english = c?.explanation || "Connecteur logique";
      const notes = c?.register || "courant";

      const existing = await db.vocabularyItem.findFirst({
        where: { french },
      });
      if (existing) {
        let details: Record<string, unknown> = {};
        try {
          const parsed: unknown = JSON.parse(existing.detailsJson || "{}");
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
            details = parsed as Record<string, unknown>;
        } catch {}
        await db.vocabularyItem.update({
          where: { id: existing.id },
          data: {
            saved: true,
            detailsJson: JSON.stringify(
              addVocabularyThemeTags({
                ...details,
                french: existing.french,
                english: existing.english,
                notes: existing.notes,
                tags: [
                  ...(Array.isArray(details.tags)
                    ? details.tags.filter(
                        (tag): tag is string => typeof tag === "string",
                      )
                    : []),
                  "connecteur",
                ],
              }),
            ),
          },
        });
        enrichment = {
          itemId: existing.id,
          needsEnrichment: !wordDetailsSchema.safeParse(details).success,
        };
      } else {
        const item = await db.vocabularyItem.create({
          data: {
            lessonId,
            french,
            english,
            notes,
            partOfSpeech: "connecteur",
            saved: true,
            status: "to_learn",
            detailsJson: JSON.stringify(
              addVocabularyThemeTags({
                french,
                english,
                notes,
                partOfSpeech: "connecteur",
                tags: ["connecteur"],
              }),
            ),
          },
        });
        enrichment = { itemId: item.id, needsEnrichment: true };
      }
    } else
      await db.$transaction(async (tx) => {
        const card = await tx.vocabularyItem.findUniqueOrThrow({
          where: { id: b.id },
        });
        if (!card.saved || card.nextReviewDate > new Date())
          throw new Error("This card is not due yet.");
        await tx.vocabularyItem.update({
          where: { id: b.id },
          data: schedule(card, b.grade),
        });
        await tx.reviewLog.create({
          data: { vocabularyId: b.id, grade: b.grade },
        });
      });
    return Response.json({ ok: true, ...(enrichment || {}) });
  } catch (e) {
    return failure(e);
  }
}
