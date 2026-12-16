// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { jsonBody } from "@/lib/http";
import { runActionRequest } from "@/lib/server/tutor-actions";
import { tutorActionRequestSchema, type TutorActionResult } from "@/lib/tutor/actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const failed = (status: number, message: string) =>
  Response.json({ result: { status: "failed", message } satisfies TutorActionResult }, { status });

/** Only ever from the learner's click on a reply's button. No AI call starts here. */
export async function POST(request: Request) {
  try {
    const input = tutorActionRequestSchema.parse(await jsonBody(request));
    const result = await runActionRequest(input);
    if (result.status === "done" && input.action.type !== "save-note") revalidatePath("/");
    return Response.json({ result });
  } catch (error) {
    if (error instanceof z.ZodError) return failed(400, "Ce bouton n’a pas pu agir. Sa demande est incomplète.");
    console.error("[tutor] action failed", error);
    return failed(500, "Cela n’a pas pu se faire. Réessayez.");
  }
}
