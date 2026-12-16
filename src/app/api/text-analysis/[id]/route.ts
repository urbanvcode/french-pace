// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import {
  analysisInclude,
  cancelAnalysisGeneration,
} from "@/lib/server/text-analysis";
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, context: Context) {
  try {
    return Response.json(
      await db.textAnalysis.findUniqueOrThrow({
        where: { id: (await context.params).id },
        include: analysisInclude,
      }),
    );
  } catch (e) {
    return failure(e);
  }
}
export async function PATCH(req: Request, context: Context) {
  try {
    const { id } = await context.params;
    const body = z
      .discriminatedUnion("action", [
        z.object({
          action: z.literal("rename"),
          title: z.string().trim().min(1).max(100),
        }),
        z.object({ action: z.literal("pause") }),
      ])
      .parse(await jsonBody(req));
    if (body.action === "pause") cancelAnalysisGeneration(id);
    if (body.action === "pause")
      await db.textAnalysis.updateMany({
        where: { id, status: { not: "complete" } },
        data: { leaseToken: null, leaseUntil: null, status: "paused" },
      });
    else
      await db.textAnalysis.update({
        where: { id },
        data: { title: body.title },
      });
    const record = await db.textAnalysis.findUniqueOrThrow({
      where: { id },
      include: analysisInclude,
    });
    return Response.json(record);
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(_: Request, context: Context) {
  try {
    const { id } = await context.params;
    cancelAnalysisGeneration(id);
    await db.textAnalysis.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (e) {
    return failure(e);
  }
}
