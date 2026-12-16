// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure } from "@/lib/http";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await db.$transaction(async (tx) => {
      const submission = await tx.writingSubmission.findUniqueOrThrow({
        where: { id },
      });
      await tx.writingAIRequest.deleteMany({
        where: { promptId: submission.promptId, operation: "evaluation" },
      });
      await tx.writingSubmission.delete({ where: { id } });
    });
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
