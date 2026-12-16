// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure, jsonBody } from "@/lib/http";
import { z } from "zod";
import { linkPromptToActivity } from "@/lib/server/schedule-links";

/** Records which writing/speaking prompt a planner activity opened. */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const b = z
      .object({
        activityId: z.string().min(1),
        kind: z.enum(["writing", "speaking"]),
        promptId: z.string().min(1),
      })
      .parse(await jsonBody(req));
    return Response.json({ linked: await linkPromptToActivity({ scheduleId: id, ...b }) });
  } catch (error) {
    return failure(error);
  }
}
