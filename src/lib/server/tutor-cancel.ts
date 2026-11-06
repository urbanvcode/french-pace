import { db } from "@/lib/db";
import { REQUEST_RECIPES, requestSeed } from "@/lib/ai/request-jobs";
import { changeAIQueue } from "@/lib/ai/request-queue";

const STOPPABLE = ["queued", "processing", "paused", "pausing"];

/**
 * Cancel in the chat is the job list's own Stop, found by the turn's id: the browser doesn't know the
 * job's id, because the job is made inside the route it is waiting on.
 */
export async function stopTutorTurn(turnId: string) {
  const rows = await db.generationJob.findMany({
    where: { recipe: { in: REQUEST_RECIPES }, status: { in: STOPPABLE }, telemetryJson: { contains: turnId } },
    select: { id: true, telemetryJson: true },
  });
  let stopped = 0;
  for (const row of rows) {
    const seed = requestSeed(row);
    if (!seed.path.startsWith("/api/tutor")) continue;
    let body: { turnId?: unknown } = {};
    try {
      body = JSON.parse(seed.body) as { turnId?: unknown };
    } catch {
      continue;
    }
    if (body.turnId !== turnId) continue;
    await changeAIQueue("stop", row.id);
    stopped++;
  }
  return stopped;
}
