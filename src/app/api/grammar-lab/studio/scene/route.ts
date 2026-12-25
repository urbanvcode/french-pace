// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { generate, providers, turnDeadline } from "@/lib/ai/client";
import { reportAIQueueStage, withAIQueue } from "@/lib/ai/request-queue";
import { db } from "@/lib/db";
import { renewedSchema, type Renewed } from "@/lib/grammar-guide/format";
import { hasGuide } from "@/lib/grammar-guide/to-studio";
import { renewScene } from "@/lib/grammar-guide/write";
import { resolveStudioLesson, studioRevisionId } from "@/lib/grammar-lab/studio-exercises";
import { failure, jsonBody } from "@/lib/http";

export const maxDuration = 600;
const MODE = "guide-scene";
const lessonId = z.string().min(1).max(60);
async function lessonOf(id: string) {
  const lesson = await resolveStudioLesson(id);
  if (!hasGuide(lesson)) throw new Error("Cette leçon a l’ancienne présentation. Refaites-la pour avoir de nouvelles scènes.");
  const revisionId = studioRevisionId(lesson);
  const rows = await db.grammarLabSession.findMany({ where: { revisionId, mode: MODE }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { checksJson: true } });
  return { lesson, revisionId, scenes: rows.flatMap((row): Renewed[] => { const one = renewedSchema.safeParse(JSON.parse(row.checksJson)); return one.success ? [one.data] : []; }) };
}
/** The scenes a lesson has gathered, oldest first; the lesson's own is not among them. */
export async function GET(req: Request) {
  try {
    return Response.json({ scenes: (await lessonOf(lessonId.parse(new URL(req.url).searchParams.get("lessonId")))).scenes });
  } catch (error) { return failure(error); }
}
async function handler(req: Request) {
  try {
    const body = z.object({ lessonId, provider: z.enum(providers).refine((provider) => provider !== "manual"), requestId: z.string().uuid() }).parse(await jsonBody(req));
    const { lesson, revisionId, scenes } = await lessonOf(body.lessonId), id = `guide-scene:${body.requestId}`;
    const saved = await db.grammarLabSession.findUnique({ where: { id } });
    if (saved) return Response.json({ scene: renewedSchema.parse(JSON.parse(saved.checksJson)) });
    await reportAIQueueStage("Studio · Une nouvelle scène");
    const scene = await renewScene(lesson.guide, lesson.level, scenes, (prompt) => generate(body.provider, prompt, { feature: "studio-examples", task: "atelier-check", deadlines: [turnDeadline(4 * 60_000)] }));
    await db.grammarLabSession.create({ data: { id, revisionId, mode: MODE, status: "completed", checksJson: JSON.stringify(scene) } });
    return Response.json({ scene });
  } catch (error) { return failure(error); }
}
export const POST = withAIQueue("Grammaire · Une nouvelle scène", handler);
