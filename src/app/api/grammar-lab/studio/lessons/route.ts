// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { studioAvailability } from "@/lib/grammar-lab/studio-availability";
import { studioLibrary } from "@/lib/grammar-lab/studio-library";
import { db } from "@/lib/db";
import { resolveStudioLesson } from "@/lib/grammar-lab/studio-exercises";
import { STUDIO_LESSONS } from "@/lib/grammar-lab/studio-fixtures";
import { failure, jsonBody } from "@/lib/http";
import { z } from "zod";
import { publicStudioLesson } from "@/lib/grammar-lab/studio-public";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const url = new URL(req.url),
      id = url.searchParams.get("id");
    if (url.searchParams.get("availability") === "1")
      return Response.json({ lessons: await studioAvailability() });
    if (id)
      return Response.json({
        lesson: publicStudioLesson(
          await resolveStudioLesson(z.string().max(60).parse(id)),
        ),
      });
    return Response.json({
      ...(await studioLibrary(url)),
      references: STUDIO_LESSONS.map((l) => ({
        id: l.id,
        title: l.title,
        level: l.level,
      })),
    });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const { id } = z
      .object({
        id: z
          .string()
          .regex(
            /^g-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          ),
      })
      .parse(await jsonBody(req));
    const result = await db.grammarLabLesson.deleteMany({
      where: { id: "studio:" + id },
    });
    if (!result.count)
      return Response.json({ error: "Leçon introuvable." }, { status: 404 });
    return Response.json({ deleted: true });
  } catch (error) {
    return failure(error);
  }
}
