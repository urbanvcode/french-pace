// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { TutorPart } from "./parts";

/** What a chat sends in `accept` to get its turn as a stream of lines. */
export const TURN_STREAM_TYPE = "application/x-ndjson";

/**
 * One line of a streamed turn. `preview` lines are only for showing: `parts` comes only when it changed,
 * and `writing` is the text still being written. The `done` line holds what the plain request answers.
 */
export type TurnStreamEvent =
  | { type: "preview"; writing: string | null; parts?: TutorPart[] }
  | { type: "reset" }
  | { type: "done"; status: number; body: unknown };

/** Splits a stream's bytes into its events, keeping a line cut in two for the next chunk. */
export function turnStreamDecoder() {
  const decoder = new TextDecoder();
  let pending = "";
  return (chunk: Uint8Array | undefined, last = false): TurnStreamEvent[] => {
    pending += chunk ? decoder.decode(chunk, { stream: !last }) : decoder.decode();
    const lines = pending.split("\n");
    pending = last ? "" : (lines.pop() ?? "");
    const events: TurnStreamEvent[] = [];
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        events.push(JSON.parse(line) as TurnStreamEvent);
      } catch {
        // A broken line is one preview less; the `done` line decides.
      }
    }
    return events;
  };
}
