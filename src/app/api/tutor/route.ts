// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { aiQueueStopSignal, withAIQueue, withWordQueueOwner } from "@/lib/ai/request-queue";
import { failure, jsonBody } from "@/lib/http";
import { tutorTurnResponse } from "@/lib/server/tutor-turn";
import { streamTurnResponse, wantsTurnStream } from "@/lib/server/tutor-stream-response";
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
 * reads it. A chat that asks for a stream gets the reply as it is written, then the same final answer.
 */
export function POST(request: Request) {
  const run = (input: Request) => withWordQueueOwner(TUTOR_TURN_OWNER, () => queued(input));
  return wantsTurnStream(request) ? streamTurnResponse(request, run) : run(request);
}
