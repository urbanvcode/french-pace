// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { readQueueChoices, type QueueChoices } from "@/lib/job-queue-settings";

/** The shared pause, auto-close and job limit. `runner/jobs.ts` reads the same row. */
const settingId = "ai-queue-settings";
type Settings = { paused?: boolean; maxConcurrent?: number } & Partial<QueueChoices>;

export async function queueSettings() {
  const row = await db.practiceSession.findUnique({ where: { id: settingId } });
  const saved = JSON.parse(row?.metaJson || "{}") as Settings;
  return {
    paused: false,
    ...saved,
    ...readQueueChoices(saved),
    maxConcurrent: Number.isSafeInteger(saved.maxConcurrent) && saved.maxConcurrent! >= 1 ? saved.maxConcurrent! : 3,
  };
}
/** Changes the named settings and keeps the others. It is one statement on the row, not a read
 * and then a write: a pause and a new limit made together used to overwrite each other, and the
 * limit went back to the old one (83 of 100 tries, in a test). */
export async function changeQueueSettings(update: Settings) {
  const patch = JSON.stringify(update);
  await db.practiceSession.upsert({
    where: { id: settingId },
    create: { id: settingId, kind: "ai_queue_settings", questionsJson: "{}", metaJson: patch },
    update: {},
  });
  await db.$executeRaw`UPDATE PracticeSession SET metaJson = json_patch(CASE WHEN json_valid(metaJson) THEN metaJson ELSE '{}' END, ${patch}) WHERE id = ${settingId}`;
}
export async function setQueueConcurrency(maxConcurrent: number) {
  if (!Number.isSafeInteger(maxConcurrent) || maxConcurrent < 1)
    throw new Error("Le nombre de requêtes simultanées doit être un entier positif.");
  await changeQueueSettings({ maxConcurrent });
}
export async function setQueueChoices(choices: Partial<QueueChoices>) {
  await changeQueueSettings(choices);
}
export async function setQueueAutoClose(autoClose: boolean) {
  await changeQueueSettings({ autoClose });
}
