import { z } from "zod";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { validateActivityExercise } from "@/lib/schedule/activity-content";
import { prepareSessionListeningAudio } from "@/lib/server/listening-session-audio";
import { listeningAudioStream } from "@/lib/server/listening-audio-stream";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const input = z
      .object({
        attemptId: z.string().min(1).max(100),
        voices: z.record(z.string().max(40), z.string().max(100)).default({}),
        channels: z
          .record(
            z.string().max(40),
            z.enum(["direct", "phone", "voicemail", "loudspeaker"]),
          )
          .default({}),
      })
      .parse(await jsonBody(request));
    const attempt = await db.scheduledActivityAttempt.findUniqueOrThrow({
      where: { id: input.attemptId },
    });
    const exercise = validateActivityExercise(
      JSON.parse(attempt.generatedJson),
    );
    if (exercise.format !== "listening")
      throw new Error("Cette activité n’a pas de document sonore.");
    if (request.headers.get("accept")?.includes("application/x-ndjson"))
      return listeningAudioStream((onProgress) =>
        prepareSessionListeningAudio(attempt.id, exercise, input.voices, {
          channels: input.channels,
          onProgress,
        }),
      );
    return Response.json(
      await prepareSessionListeningAudio(attempt.id, exercise, input.voices, {
        channels: input.channels,
      }),
    );
  } catch (error) {
    return failure(error);
  }
}
