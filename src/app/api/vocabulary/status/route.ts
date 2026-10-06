import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";

const statusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["to_learn", "learning", "mastered", "review"]).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  favorite: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const body = statusSchema.parse(await jsonBody(req));

    const updateData: Record<string, unknown> = {};

    if (body.status !== undefined) {
      updateData.status = body.status;
      if (body.status === "mastered") {
        updateData.learnedAt = new Date();
      } else if (body.status === "to_learn" || body.status === "review") {
        updateData.learnedAt = null;
      }
    }

    if (body.difficulty !== undefined) {
      updateData.difficulty = body.difficulty;
    }

    if (body.favorite !== undefined) {
      updateData.favorite = body.favorite;
    }

    const updated = await db.vocabularyItem.update({
      where: { id: body.id },
      data: updateData,
    });

    return Response.json({
      success: true,
      item: {
        id: updated.id,
        french: updated.french,
        status: updated.status,
        difficulty: updated.difficulty,
        favorite: updated.favorite,
        learnedAt: updated.learnedAt,
      },
    });
  } catch (e) {
    return failure(e);
  }
}
