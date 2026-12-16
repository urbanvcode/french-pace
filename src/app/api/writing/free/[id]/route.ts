// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure } from "@/lib/http";
import { readFreeWriting } from "@/lib/writing/free-writing";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const entry = await db.writingSubmission.findFirst({
      where: { id, prompt: { promptType: "free-writing" } },
    });
    if (!entry)
      return Response.json({ error: "Écrit introuvable." }, { status: 404 });
    const result = readFreeWriting(entry.feedbackJson);
    if (!result)
      return Response.json(
        { error: "Cette correction enregistrée ne peut plus être lue." },
        { status: 422 },
      );
    return Response.json({ id: entry.id, text: entry.userText, result });
  } catch (error) {
    return failure(error);
  }
}
