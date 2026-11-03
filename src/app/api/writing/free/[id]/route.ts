import { db } from "@/lib/db";
import { failure } from "@/lib/http";
import { validateFreeWriting } from "@/lib/writing/free-writing";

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
    return Response.json({
      id: entry.id,
      text: entry.userText,
      result: validateFreeWriting(
        JSON.parse(entry.feedbackJson),
        entry.userText,
      ),
    });
  } catch (error) {
    return failure(error);
  }
}
