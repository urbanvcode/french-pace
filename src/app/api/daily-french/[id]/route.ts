// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { failure } from "@/lib/http";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await db.dailyConversation.delete({ where: { id } });
    return Response.json({ success: true });
  } catch (error) {
    return failure(error);
  }
}
