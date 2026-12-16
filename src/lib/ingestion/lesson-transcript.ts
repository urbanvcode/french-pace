// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import type { TranscribeResult } from "./transcriber";

/**
 * Keeps a transcription as the lesson's text, with its timed sentences. The lesson's earlier
 * sentence rows go, so this is only for a lesson that has none worth keeping.
 */
export function saveTranscription(lessonId: string, localAudio: string, t: Extract<TranscribeResult, { status: "ok" }>) {
  return db.$transaction([
    db.sentence.deleteMany({ where: { lessonId } }),
    db.lesson.update({
      where: { id: lessonId },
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
}
