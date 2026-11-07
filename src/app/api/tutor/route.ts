import { aiQueueStopSignal, withAIQueue, withWordQueueOwner } from "@/lib/ai/request-queue";
import { failure, jsonBody } from "@/lib/http";
import { tutorTurnResponse } from "@/lib/server/tutor-turn";
import { TUTOR_TURN_OWNER } from "@/lib/tutor/request";

/**
 * One turn of the tutor, in the typed contract (`version: 2`). A request in any other shape, such as
 * one from a browser tab still running a page from before the old tutor was removed, gets the typed
 * `bad_request` answer.
 */
async function queuedPOST(request: Request) {
  try {
    return await tutorTurnResponse(await jsonBody(request), aiQueueStopSignal() ?? request.signal);
  } catch (error) {
    return failure(error);
  }
}

const queued = withAIQueue("Tuteur", queuedPOST);

/**
 * A turn belongs to the chat, which shows its wait, its Cancel and how it ended, so the job bar leaves
 * it out, as it does a word's own requests. It is still a job: Stop all reaches it and the usage report
 * reads it.
 */
export function POST(request: Request) {
  return withWordQueueOwner(TUTOR_TURN_OWNER, () => queued(request));
}
