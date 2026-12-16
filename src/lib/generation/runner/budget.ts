// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { TurnPhase } from "@/lib/ai/gateway";
import { MAX_TIMER_MS } from "./jobs";

type Alarm = { reserveMs: number; fire(): void; timer?: ReturnType<typeof setTimeout> };

/**
 * One run's time budget. It stops counting while the job only waits for its turn at an AI
 * call: at least one call is in line and none of the job's calls holds a turn. A call
 * under way keeps it counting, so parallel parts can't stretch a job's real work.
 *
 * That stopped time is what the wait limit counts, across every run of the job, so a job
 * can't stay in line forever behind a provider that never frees up.
 */
export function jobBudget(
  deadlineAt: Date,
  wait: { waitedMs: number; limitMs: number; onLimit(): void },
) {
  let deadline = deadlineAt.getTime();
  let stoppedAt: number | null = null;
  let waitedMs = wait.waitedMs;
  let limitTimer: ReturnType<typeof setTimeout> | undefined;
  let waiting = 0;
  let holding = 0;
  const alarms = new Set<Alarm>();

  const arm = (alarm: Alarm) => {
    // A budget beyond what a timer can hold fires at that point at the latest.
    const ms = Math.min(MAX_TIMER_MS, Math.max(0, deadline - alarm.reserveMs - Date.now()));
    alarm.timer = setTimeout(() => {
      alarms.delete(alarm);
      alarm.fire();
    }, ms);
    alarm.timer.unref?.();
  };

  const sync = () => {
    if (waiting > 0 && holding === 0) {
      if (stoppedAt !== null) return;
      stoppedAt = Date.now();
      for (const alarm of alarms) clearTimeout(alarm.timer);
      limitTimer = setTimeout(wait.onLimit, Math.min(MAX_TIMER_MS, Math.max(0, wait.limitMs - waitedMs)));
      limitTimer.unref?.();
    } else if (stoppedAt !== null) {
      clearTimeout(limitTimer);
      deadline += Date.now() - stoppedAt;
      waitedMs += Date.now() - stoppedAt;
      stoppedAt = null;
      for (const alarm of alarms) arm(alarm);
    }
  };
  const inLine = () => (stoppedAt === null ? 0 : Date.now() - stoppedAt);

  return {
    /** Where the deadline stands now, including a wait still under way. */
    current: () => new Date(deadline + inLine()),
    /** All the time this job has spent only waiting, including a wait still under way. */
    waited: () => waitedMs + inLine(),
    beforeDeadline(reserveMs: number, fire: () => void) {
      if (stoppedAt === null && deadline - reserveMs - Date.now() <= 0) {
        fire();
        return () => {};
      }
      const alarm: Alarm = { reserveMs, fire };
      alarms.add(alarm);
      if (stoppedAt === null) arm(alarm);
      return () => {
        clearTimeout(alarm.timer);
        alarms.delete(alarm);
      };
    },
    trackTurn() {
      let phase: TurnPhase | null = null;
      return (next: TurnPhase) => {
        if (phase === "waiting") waiting -= 1;
        if (phase === "holding") holding -= 1;
        if (next === "waiting") waiting += 1;
        if (next === "holding") holding += 1;
        phase = next;
        sync();
      };
    },
    close() {
      clearTimeout(limitTimer);
      for (const alarm of alarms) clearTimeout(alarm.timer);
      alarms.clear();
    },
  };
}
