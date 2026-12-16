// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { TURN_STREAM_TYPE, type TurnStreamEvent } from "@/lib/tutor/stream-events";
import { listenToTurn, type TurnPreview } from "./tutor-stream";

/** Previews closer together than this go out as one, the latest. */
export const PREVIEW_EVERY_MS = 60;

export function wantsTurnStream(request: Request) {
  return (request.headers.get("accept") ?? "").includes(TURN_STREAM_TYPE);
}

/**
 * The turn's request, answered as a stream of lines: previews while the reply is written, then the
 * very answer the plain request would have had, status and body, as the last line. Nothing about the
 * turn itself changes: the same queued job runs, saves and fails as it always does.
 */
export async function streamTurnResponse(request: Request, run: (request: Request) => Promise<Response>) {
  const body = await request.text();
  let turnId = "";
  try {
    const value = JSON.parse(body) as { turnId?: unknown };
    if (typeof value.turnId === "string") turnId = value.turnId;
  } catch {
    // The plain route answers a body it can't read; so does the last line here.
  }
  const replay = new Request(request.url, {
    method: request.method,
    headers: { "content-type": request.headers.get("content-type") ?? "application/json" },
    body,
  });
  const encoder = new TextEncoder();
  let stopListening = () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  let open = true;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let sentParts = "";
      let waiting: TurnPreview | null | undefined;
      const send = (event: TurnStreamEvent) => {
        if (open) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const flush = () => {
        timer = null;
        if (waiting === undefined) return;
        const preview = waiting;
        waiting = undefined;
        if (!preview) {
          sentParts = "";
          return send({ type: "reset" });
        }
        const parts = JSON.stringify(preview.parts);
        // The cards already shown aren't sent again with each new word.
        send(parts === sentParts ? { type: "preview", writing: preview.writing } : { type: "preview", writing: preview.writing, parts: preview.parts });
        sentParts = parts;
      };
      if (turnId)
        stopListening = listenToTurn(turnId, (preview) => {
          if (preview === null && waiting !== undefined && waiting !== null) {
            // A reset overtakes a preview that hadn't gone out.
            waiting = null;
            return flush();
          }
          waiting = preview;
          timer ??= setTimeout(flush, PREVIEW_EVERY_MS);
        });
      void run(replay)
        .then(async (response) => {
          const text = await response.text();
          let value: unknown = null;
          try {
            value = JSON.parse(text);
          } catch {
            value = null;
          }
          return { status: response.status, value };
        })
        .catch(() => ({ status: 500, value: null }))
        .then(({ status, value }) => {
          stopListening();
          if (timer) clearTimeout(timer);
          timer = null;
          send({ type: "done", status, body: value });
          if (!open) return;
          open = false;
          controller.close();
        });
    },
    cancel() {
      open = false;
      // The browser left: the turn goes on, as a plain request's does, and its own Cancel stops it.
      stopListening();
      if (timer) clearTimeout(timer);
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": `${TURN_STREAM_TYPE}; charset=utf-8`,
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
