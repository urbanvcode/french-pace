// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
export async function GET(request: Request) {
  const promptId = new URL(request.url).searchParams.get("promptId") || "";
  return Response.json({
    draft: await db.writingDraft.findUnique({ where: { promptId } }),
  });
}
export async function PUT(request: Request) {
  try {
    const body = z
      .object({
        promptId: z.string(),
        text: z.string().max(20000),
        revision: z.number().int().min(0),
        snapshot: z.boolean().default(false),
      })
      .parse(await jsonBody(request));
    await db.writingDraft.upsert({
      where: { promptId: body.promptId },
      create: { promptId: body.promptId },
      update: {},
    });
    const current = await db.writingDraft.findUniqueOrThrow({
      where: { promptId: body.promptId },
    });
    if (current.revision !== body.revision)
      return Response.json(
        {
          error:
            "Ce brouillon a changé dans un autre onglet. Rechargez la version enregistrée ou conservez votre copie locale.",
          conflict: true,
          draft: current,
        },
        { status: 409 },
      );
    const snapshots = JSON.parse(current.snapshotsJson) as Array<{
      text: string;
      createdAt: string;
    }>;
    if (body.snapshot && current.text && current.text !== body.text)
      snapshots.unshift({
        text: current.text,
        createdAt: new Date().toISOString(),
      });
    const updated = await db.writingDraft.updateMany({
      where: { promptId: body.promptId, revision: body.revision },
      data: {
        text: body.text,
        revision: { increment: 1 },
        snapshotsJson: JSON.stringify(snapshots.slice(0, 20)),
      },
    });
    if (!updated.count)
      return Response.json(
        {
          error: "Un autre onglet vient de modifier ce brouillon.",
          conflict: true,
        },
        { status: 409 },
      );
    return Response.json({
      draft: {
        ...current,
        text: body.text,
        revision: body.revision + 1,
        snapshotsJson: JSON.stringify(snapshots.slice(0, 20)),
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    return failure(error);
  }
}
