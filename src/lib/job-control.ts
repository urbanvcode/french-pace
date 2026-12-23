// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type JobControl = "pause" | "resume" | "stop";
/** Asks the queue to act on one of its lines; false when it could not. A pause waits for the end of the call under way. */
export async function controlJob(id: string, action: JobControl) {
  const body = JSON.stringify({ action, id, target: "ai" });
  const reply = await fetch("/api/ai/queue", { method: "PATCH", headers: { "content-type": "application/json" }, body }).catch(() => null);
  return !!reply?.ok;
}
