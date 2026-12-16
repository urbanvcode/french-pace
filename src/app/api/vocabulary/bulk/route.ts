// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { vocabularyStatusPatch } from "@/lib/vocabulary-status";
const selected = z.object({ ids: z.array(z.string().min(1)).min(1).max(5000) });
const schema = z.discriminatedUnion("action", [
  selected.extend({ action: z.literal("favorite"), favorite: z.boolean() }),
  selected.extend({ action: z.literal("status"), status: z.enum(["to_learn", "learning", "mastered", "review"]) }),
  selected.extend({ action: z.literal("difficulty"), difficulty: z.enum(["easy", "medium", "hard"]) }),
  selected.extend({ action: z.literal("list"), listId: z.string().min(1), inList: z.boolean() }),
  selected.extend({ action: z.literal("remove") }),
]);
export async function POST(req: Request) {
  try {
    const body = schema.parse(await jsonBody(req));
    const count = await db.$transaction(async (tx) => {
      const words = await tx.vocabularyItem.findMany({ where: { saved: true, id: { in: [...new Set(body.ids)] } }, select: { id: true } });
      const ids = words.map((word) => word.id);
      if (!ids.length) throw new Error("Aucune fiche sélectionnée n’est encore disponible.");
      if (body.action === "list") {
        await tx.vocabularyList.findUniqueOrThrow({ where: { id: body.listId } });
        if (body.inList) for (const wordId of ids) await tx.vocabularyListWord.upsert({
          where: { listId_wordId: { listId: body.listId, wordId } }, create: { listId: body.listId, wordId }, update: {},
        });
        else await tx.vocabularyListWord.deleteMany({ where: { listId: body.listId, wordId: { in: ids } } });
      } else {
        const data = body.action === "remove" ? { saved: false } : vocabularyStatusPatch(body);
        await tx.vocabularyItem.updateMany({ where: { saved: true, id: { in: ids } }, data });
      }
      return ids.length;
    }, { timeout: 30000 });
    return Response.json({ success: true, count });
  } catch (error) { return failure(error); }
}
