// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { createNote, listNotes } from "@/lib/server/tutor-store";

export const dynamic = "force-dynamic";

const body = z.object({
  text: z.string().trim().min(1).max(2000),
  conversationId: z.string().trim().min(1).max(60).optional(),
});

export async function GET() {
  try {
    return Response.json({ notes: await listNotes() });
  } catch (error) {
    return failure(error);
  }
}

/** "Garder en note": only ever from the learner's click. */
export async function POST(request: Request) {
  try {
    const { text, conversationId } = body.parse(await jsonBody(request));
    return Response.json({ note: await createNote(text, conversationId) }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}
