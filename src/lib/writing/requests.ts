// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
// The unique database key protects calls across browser tabs and server workers.
export async function writingRequest<T>(
  key: string,
  promptId: string,
  operation: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    await db.writingAIRequest.create({ data: { key, promptId, operation } });
  } catch (error) {
    const existing = await db.writingAIRequest.findUnique({ where: { key } });
    if (!existing) throw error;
    if (existing.status === "complete" && existing.resultJson)
      return JSON.parse(existing.resultJson) as T;
    if (existing.status === "pending")
      throw new Error(
        "Une demande identique est déjà en cours. Attendez sa fin, puis rouvrez le résultat. Aucune nouvelle génération n’a été lancée.",
      );
    const claimed = await db.writingAIRequest.updateMany({
      where: { key, status: "failed" },
      data: { status: "pending", resultJson: null },
    });
    if (!claimed.count) throw new Error("Cette demande est déjà en cours.");
  }
  try {
    const result = await run();
    await db.writingAIRequest.update({
      where: { key },
      data: { status: "complete", resultJson: JSON.stringify(result) },
    });
    return result;
  } catch (error) {
    await db.writingAIRequest.updateMany({
      where: { key },
      data: { status: "failed" },
    });
    throw error;
  }
}
