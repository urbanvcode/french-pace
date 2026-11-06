import { db } from "@/lib/db";

/** The shared pause, auto-close and job limit. `runner/jobs.ts` reads the same row. */
const settingId = "ai-queue-settings";
type Settings = { paused?: boolean; autoClose?: boolean; maxConcurrent?: number };

export async function queueSettings() {
  const row = await db.practiceSession.findUnique({ where: { id: settingId } });
  const saved = JSON.parse(row?.metaJson || "{}") as Settings;
  return {
    paused: false,
    autoClose: false,
    ...saved,
    maxConcurrent: Number.isSafeInteger(saved.maxConcurrent) && saved.maxConcurrent! >= 1 ? saved.maxConcurrent! : 3,
  };
}
export async function changeQueueSettings(update: Settings) {
  const value = { ...(await queueSettings()), ...update };
  await db.practiceSession.upsert({
    where: { id: settingId },
    create: {
      id: settingId,
      kind: "ai_queue_settings",
      questionsJson: "{}",
      metaJson: JSON.stringify(value),
    },
    update: { metaJson: JSON.stringify(value) },
  });
}
export async function setQueueConcurrency(maxConcurrent: number) {
  if (!Number.isSafeInteger(maxConcurrent) || maxConcurrent < 1)
    throw new Error("Le nombre de requêtes simultanées doit être un entier positif.");
  await changeQueueSettings({ maxConcurrent });
}
export async function setQueueAutoClose(autoClose: boolean) {
  await changeQueueSettings({ autoClose });
}
