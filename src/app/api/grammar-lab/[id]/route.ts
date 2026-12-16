// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { loadLabLesson } from "@/lib/grammar-lab/store";
import { publicLabLesson } from "@/lib/grammar-lab/schema";
import { failure } from "@/lib/http";
import { db } from "@/lib/db";
import { jsonBody } from "@/lib/http";
import { z } from "zod";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const record = await loadLabLesson(
      id,
      new URL(req.url).searchParams.get("revision") || undefined,
    );
    if (!record)
      return Response.json({ error: "Leçon introuvable." }, { status: 404 });
    return Response.json({ ...record, lesson: publicLabLesson(record.lesson) });
  } catch (error) {
    return failure(error);
  }
}
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = z
      .object({ revisionId: z.string().min(1) })
      .parse(await jsonBody(req));
    const removed = await db.$transaction(async (tx) => {
      const root = await tx.grammarLabLesson.findUnique({ where: { id } });
      if (!root) return "missing";
      if (root.activeRevisionId !== body.revisionId) return "stale";
      const revision = await tx.grammarLabRevision.findUniqueOrThrow({
        where: { id: body.revisionId },
      });
      if (JSON.parse(revision.metadataJson).provider === "reference")
        return "reference";
      await tx.grammarLabLesson.delete({ where: { id } });
      return "deleted";
    });
    if (removed === "missing")
      return Response.json({ error: "Leçon introuvable." }, { status: 404 });
    if (removed === "stale")
      return Response.json(
        {
          error:
            "Une version plus récente existe. Actualisez la liste avant de supprimer.",
        },
        { status: 409 },
      );
    if (removed === "reference")
      return Response.json(
        { error: "Les parcours de référence ne sont pas des leçons générées." },
        { status: 400 },
      );
    return Response.json({ id, deleted: true });
  } catch (e) {
    return failure(e);
  }
}
