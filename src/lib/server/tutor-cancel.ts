import { db } from "@/lib/db";
import { REQUEST_RECIPES, requestSeed } from "@/lib/ai/request-jobs";
import { changeAIQueue } from "@/lib/ai/request-queue";

const STOPPABLE = ["queued", "processing", "paused", "pausing"];
const ENDED = ["completed", "failed", "stopped"];

async function jobsOfTurn(turnId: string, statuses: string[]) {
  const rows = await db.generationJob.findMany({
    where: { recipe: { in: REQUEST_RECIPES }, status: { in: statuses }, telemetryJson: { contains: turnId } },
    select: { id: true, telemetryJson: true },
  });
  return rows.filter((row) => {
    const seed = requestSeed(row);
    if (!seed.path.startsWith("/api/tutor")) return false;
    try {
      return (JSON.parse(seed.body) as { turnId?: unknown }).turnId === turnId;
    } catch {
      return false;
    }
  });
}

/**
 * Cancel in the chat is the job list's own Stop, found by the turn's id: the browser doesn't know the
 * job's id, because the job is made inside the route it is waiting on.
 */
export async function stopTutorTurn(turnId: string) {
  const rows = await jobsOfTurn(turnId, STOPPABLE);
  for (const row of rows) await changeAIQueue("stop", row.id);
  return rows.length;
}

/**
 * Takes an ended turn off the job list, as « Effacer » does: the chat has already told the learner how
 * it went, and a « n'a pas abouti » left floating on every page would say it twice. The usage report
 * keeps the row. A turn still running is left alone.
 */
export async function clearTutorTurn(turnId: string) {
  const rows = await jobsOfTurn(turnId, ENDED);
  for (const row of rows) await changeAIQueue("delete", row.id);
  return rows.length;
}
