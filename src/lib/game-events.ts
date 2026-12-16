// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Counts the game keeps itself (8 Dec 2026), for the badges the database can't count on its own:
 * word cards opened, speaking scenes played to the end and the pressure held in them. Sent and
 * forgotten: a count that fails to arrive never gets in the learner's way.
 */
export type GameEvent = "cards" | "scenes" | "pressure" | "rescues";

export function countGameEvent(event: GameEvent, by = 1) {
  if (typeof window === "undefined" || by < 1) return;
  void fetch("/api/streak/game", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "event", event, by: Math.min(50, Math.round(by)) }),
    keepalive: true,
  }).catch(() => undefined);
}
