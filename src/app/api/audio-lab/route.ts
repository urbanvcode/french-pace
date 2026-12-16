// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import {
  createLabRun,
  deleteLabRun,
  labCapabilities,
  listLabRuns,
  rateLabRun,
  readLabRun,
} from "@/lib/server/audio-lab";
import type { LabRating } from "@/lib/audio-lab";
import { elevenLabConfigSchema } from "@/lib/audio-lab-elevenlabs";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const [availability, runs] = await Promise.all([
      labCapabilities(new URL(request.url).searchParams.has("refresh")),
      listLabRuns(),
    ]);
    return Response.json(
      { availability, runs },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const body = await jsonBody(request);
    const action = z
      .enum(["generate", "regenerate", "rate", "delete"])
      .parse(body.action);
    if (action === "generate") {
      const input = z
        .object({
          profileId: z.string().max(50),
          scenarioId: z.string().max(50),
          order: z.enum(["speaker", "dialogue"]).default("speaker"),
          elevenlabs: elevenLabConfigSchema.optional(),
        })
        .parse(body);
      // A paid trial starts only with the amount the learner was shown and confirmed.
      return Response.json({
        run: await createLabRun(input, {
          confirmation: { credits: body.confirmedCredits },
        }),
      });
    }
    const id = z.string().uuid().parse(body.id);
    if (action === "delete") {
      await deleteLabRun(id);
      return Response.json({ ok: true });
    }
    if (action === "rate")
      return Response.json({
        run: await rateLabRun(id, body.rating as LabRating),
      });
    const old = await readLabRun(id);
    return Response.json({
      run: await createLabRun({
        profileId: old.profile.id,
        scenarioId: old.scenario.id,
        order: old.order,
        replacesId: old.id,
        elevenlabs: old.elevenlabs?.config,
      }, { confirmation: { credits: body.confirmedCredits } }),
    });
  } catch (error) {
    return failure(error);
  }
}
