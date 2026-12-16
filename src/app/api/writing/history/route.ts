// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const promptId = query.get("promptId") || "";
  const parsed = Number(query.get("offset") || 0);
  const offset = Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
  const [items, total] = await Promise.all([
    db.writingSubmission.findMany({
      where: { promptId },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      skip: offset,
      take: 20,
    }),
    db.writingSubmission.count({ where: { promptId } }),
  ]);
  return Response.json({ items, total });
}
