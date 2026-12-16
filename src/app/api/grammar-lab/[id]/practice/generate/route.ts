// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "@/lib/db";
import { generate, providers } from "@/lib/ai/client";
import { withAIQueue } from "@/lib/ai/request-queue";
import { generateLabPractice } from "@/lib/grammar-lab/generation";
import { loadLabLesson, startLabSession } from "@/lib/grammar-lab/store";
import { labCheckSchema, publicLabCheck } from "@/lib/grammar-lab/schema";
import { jsonBody, failure } from "@/lib/http";
export const maxDuration = 600;
async function handler(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = z
      .object({
        revisionId: z.string().min(1),
        count: z.number().int().min(3).max(10).default(5),
        focus: z.string().max(800).default(""),
        provider: z.enum(providers).refine((p) => p !== "manual"),
      })
      .parse(await jsonBody(req));
    const record = await loadLabLesson(id, body.revisionId);
    if (!record) throw new Error("Version introuvable.");
    const recent = await db.grammarLabSession.findMany({
      where: { revisionId: body.revisionId, mode: "practice" },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { checksJson: true },
    });
    const avoid = recent.flatMap((s) =>
      labCheckSchema.array().parse(JSON.parse(s.checksJson)),
    );
    const checks = await generateLabPractice(
      record.lesson,
      body.count,
      body.focus,
      (p) => generate(body.provider, p, { feature: "grammar-lab-practice", task: "grammar-analysis" }),
      avoid,
    );
    const session = await startLabSession(record, "practice", checks);
    return Response.json({
      id,
      sessionId: session.id,
      href: `/grammar-lab/${id}?revision=${encodeURIComponent(body.revisionId)}&view=practice&session=${encodeURIComponent(session.id)}`,
      revisionId: body.revisionId,
      checks: checks.map(publicLabCheck),
      answers: {},
    });
  } catch (error) {
    return failure(error);
  }
}
export const POST = withAIQueue(
  "Grammaire Lab · Préparer et vérifier les exercices",
  handler,
);
