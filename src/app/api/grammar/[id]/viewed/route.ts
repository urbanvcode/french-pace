// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await db.grammarLesson.updateMany({ where: { id }, data: { lastViewedAt: new Date() } });
  if (result.count === 0) return Response.json({ error: "Lesson not found" }, { status: 404 });
  return Response.json({ ok: true });
}
