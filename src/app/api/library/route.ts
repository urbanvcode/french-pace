// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";

const itemSchema = z.object({
  id: z.string().min(1),
  kind: z.enum([
    "listening",
    "reading",
    "writing",
    "grammar",
    "vocabulary",
    "speaking",
    "daily-french",
  ]),
  entity: z.enum([
    "lesson",
    "writingPrompt",
    "grammarLesson",
    "dailyWordSet",
    "vocabularyPack",
    "speakingPrompt",
    "dailyConversation",
    "examSet",
  ]),
});

const validKindForEntity = {
  lesson: ["listening", "reading", "writing"],
  writingPrompt: ["writing"],
  grammarLesson: ["grammar"],
  dailyWordSet: ["vocabulary"],
  vocabularyPack: ["vocabulary"],
  speakingPrompt: ["speaking"],
  dailyConversation: ["daily-french"],
  examSet: ["listening", "reading", "writing", "speaking"],
} as const;

export async function DELETE(request: Request) {
  try {
    const { items: requested } = z
      .object({ items: z.array(itemSchema).min(1).max(100) })
      .parse(await jsonBody(request));
    const items = [
      ...new Map(
        requested.map((item) => [`${item.entity}:${item.id}`, item]),
      ).values(),
    ];
    for (const item of items) {
      if (
        !(validKindForEntity[item.entity] as readonly string[]).includes(
          item.kind,
        )
      ) {
        return Response.json(
          { error: "Le contenu sélectionné n’est pas valide." },
          { status: 400 },
        );
      }
    }

    await db.$transaction(async (tx) => {
      for (const item of items) {
        if (item.entity === "examSet") {
          const set = await tx.practiceSession.findFirst({
            where: { id: item.id, kind: "competency_exam_set" },
          });
          if (
            !set ||
            JSON.parse(set.metaJson || "{}").config?.skill !== item.kind
          )
            throw new Error("Épreuve introuvable ou compétence incorrecte.");
          await tx.practiceSession.deleteMany({
            where: { reference: set.id, kind: "competency_exam_attempt" },
          });
          await tx.practiceSession.delete({ where: { id: set.id } });
        } else if (item.entity === "grammarLesson")
          await tx.grammarLesson.delete({ where: { id: item.id } });
        else if (item.entity === "dailyWordSet")
          await tx.dailyWordSet.delete({ where: { id: item.id } });
        else if (item.entity === "vocabularyPack")
          await tx.vocabularyPack.delete({ where: { id: item.id } });
        else if (item.entity === "writingPrompt")
          await tx.writingPrompt.delete({ where: { id: item.id } });
        else if (item.entity === "speakingPrompt")
          await tx.speakingPrompt.delete({ where: { id: item.id } });
        else if (item.entity === "dailyConversation")
          await tx.dailyConversation.delete({ where: { id: item.id } });
        else {
          await tx.practiceSession.deleteMany({
            where: {
              reference: item.id,
              kind: { in: ["reading_exam_set", "reading_exam_attempt"] },
            },
          });
          await tx.quizAttempt.deleteMany({ where: { lessonId: item.id } });
          await tx.lesson.delete({ where: { id: item.id } });
        }
      }
    });
    return Response.json({ deleted: items.length });
  } catch (error) {
    return failure(error);
  }
}
