import { z } from "zod";
import { db } from "@/lib/db";
import { transcribeAudio, cacheRfiAudio } from "@/lib/ingestion/audio-uploader";
import { failure, jsonBody } from "@/lib/http";
export async function POST(req: Request) {
  try {
    const b = z
      .object({
        lessonId: z.string(),
        text: z.string().trim().min(1).max(60000).optional(),
        transcribe: z.boolean().default(false),
      })
      .parse(await jsonBody(req));
    const lesson = await db.lesson.findUniqueOrThrow({
      where: { id: b.lessonId },
    });
    // Replacing the transcript removes its sentences, which finished parts are written on.
    if (lesson.analysisStatus === "ready" || lesson.analysisStatus === "partial")
      throw new Error("Create a new lesson to replace an analyzed transcript.");
    if (b.transcribe) {
      if (!lesson.audioUrl) throw new Error("This lesson has no audio.");
      const localAudio = lesson.audioUrl.startsWith("/api/audio/")
        ? lesson.audioUrl
        : await cacheRfiAudio(lesson.audioUrl);
      const t = await transcribeAudio(localAudio, lesson.rawText || undefined);
      await db.$transaction([
        db.sentence.deleteMany({ where: { lessonId: lesson.id } }),
        db.lesson.update({
          where: { id: lesson.id },
          data: {
            audioUrl: localAudio,
            rawText: t.rawText,
            timingSource: t.timingSource,
            sentences: {
              create: t.segments.map((s, i) => ({
                orderIndex: i,
                frenchText: s.text,
                englishText: "",
                startTimeMs: s.startTimeMs,
                endTimeMs: s.endTimeMs,
              })),
            },
          },
        }),
      ]);
    } else {
      if (!b.text) throw new Error("Paste a transcript.");
      await db.$transaction([
        db.sentence.deleteMany({ where: { lessonId: lesson.id } }),
        db.lesson.update({
          where: { id: lesson.id },
          data: { rawText: b.text, timingSource: "none" },
        }),
      ]);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
