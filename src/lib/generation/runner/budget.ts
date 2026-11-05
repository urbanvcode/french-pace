import type { TurnPhase } from "@/lib/ai/gateway";
import { MAX_TIMER_MS } from "./jobs";

type Alarm = { reserveMs: number; fire(): void; timer?: ReturnType<typeof setTimeout> };

/**
 * One run's time budget. It stops counting while the job only waits for its turn at an AI
 * call: at least one call is in line and none of the job's calls holds a turn. A call
 * under way keeps it counting, so parallel parts can't stretch a job's real work.
 */
export function jobBudget(deadlineAt: Date) {
  let deadline = deadlineAt.getTime();
  let stoppedAt: number | null = null;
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
    } else if (stoppedAt !== null) {
      deadline += Date.now() - stoppedAt;
      stoppedAt = null;
      for (const alarm of alarms) arm(alarm);
    }
  };

  return {
    /** Where the deadline stands now, including a wait still under way. */
    current: () => new Date(stoppedAt === null ? deadline : deadline + Date.now() - stoppedAt),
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
      for (const alarm of alarms) clearTimeout(alarm.timer);
      alarms.clear();
    },
  };
}
