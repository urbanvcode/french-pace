// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ListeningAudio, ListeningAudioProgress } from "../listening-audio";

export function listeningAudioStream(
  prepare: (onProgress: (progress: ListeningAudioProgress) => void) => Promise<ListeningAudio>,
) {
  const encoder = new TextEncoder();
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (value: unknown) => {
        if (!closed) controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      };
      void Promise.resolve()
        .then(() => prepare(progress => send({ type: "progress", progress })))
        .then(audio => send({ type: "ready", audio }))
        .catch(error => send({ type: "error", error: error instanceof Error ? error.message : "La préparation audio a échoué." }))
        .finally(() => { if (!closed) { closed = true; controller.close(); } });
    },
    // Leaving the page detaches this viewer, without cancelling a shared render.
    cancel() { closed = true; },
  });
  return new Response(body, { headers: {
    "Content-Type": "application/x-ndjson; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Accel-Buffering": "no",
  } });
}
