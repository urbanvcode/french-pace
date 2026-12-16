// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { providers } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { failure, jsonBody } from "@/lib/http";
import { activityAudioChoice } from "@/lib/activity-audio-versions";
import { requirePremiumConfirmation } from "@/lib/audio/premium-flow";
import { LESSON_NARRATOR_GENDERS } from "@/lib/audio/lesson-script";
import { activityAudioView } from "@/lib/server/activity-audio-versions";
import {
  deleteLessonAudio,
  lessonAudioBlocker,
  lessonAudioResumeState,
  listLessonAudio,
  quoteLessonAudio,
  startLessonAudio,
} from "@/lib/server/lesson-audio-versions";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";

export const runtime = "nodejs";

const lessonFor = (id: string) =>
  db.lesson.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      title: true,
      sourceType: true,
      analysisStatus: true,
      sentences: {
        orderBy: { orderIndex: "asc" },
        select: { frenchText: true },
      },
    },
  });

/** A lesson's own recordings. Its real audio, if any, is on the lesson and is never touched here. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const lesson = await lessonFor((await params).id);
    return Response.json(
      {
        versions: await listLessonAudio(lesson),
        blocker: lessonAudioBlocker(lesson),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    assertLocalSettingsOrigin(request);
    const body = await jsonBody(request);
    const lesson = await lessonFor((await params).id);
    if (body.action === "quote")
      return Response.json(
        await quoteLessonAudio(lesson, activityAudioChoice.parse(body.choice), {
          narrator: z
            .enum(LESSON_NARRATOR_GENDERS)
            .default("female")
            .parse(body.narrator),
          provider: z.enum(providers).parse(body.aiProvider),
        }),
      );
    const id = z.string().uuid().parse(body.id);
    if (body.action === "generate") {
      // A paid voice starts only with the amount the learner was shown and confirmed.
      requirePremiumConfirmation(
        (await listLessonAudio(lesson)).find((item) => item.id === id),
        body.confirmedCredits,
      );
      return Response.json({
        version: activityAudioView(
          await startLessonAudio(lesson, id, undefined, {
            // Agreeing to pay again for one block is never assumed: only an explicit true counts.
            payAgain: body.payAgain === true,
          }),
        ),
      });
    }
    if (body.action === "resume-state")
      return Response.json(await lessonAudioResumeState(lesson, id));
    if (body.action === "delete") {
      await deleteLessonAudio(lesson, id);
      return Response.json({ ok: true });
    }
    throw new Error("Action audio inconnue.");
  } catch (error) {
    return failure(error);
  }
}
