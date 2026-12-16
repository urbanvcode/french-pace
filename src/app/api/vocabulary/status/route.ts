// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { vocabularyStatusPatch } from "@/lib/vocabulary-status";

const statusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["to_learn", "learning", "mastered", "review"]).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  favorite: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const body = statusSchema.parse(await jsonBody(req));

    const updateData = vocabularyStatusPatch(body);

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
