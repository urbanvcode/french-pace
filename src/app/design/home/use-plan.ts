"use client";

import { useCallback, useState } from "react";
import type { PlanItem } from "./data";

/**
 * The day's programme as the samples hold it, so ticking an activity moves everything that
 * depends on it: the progress, the next step, the time left and the finished state.
 */
export function usePlan(initial: PlanItem[]) {
  const [items, setItems] = useState(initial);
  // Which activity was just ticked, and how many times, so its mark blooms once per tick.
  const [bloom, setBloom] = useState<{ id: string; n: number } | null>(null);
  // Counts the moments the whole day became complete.
  const [finished, setFinished] = useState(0);

  const toggle = useCallback(
    (id: string) => {
      const target = items.find((item) => item.id === id);
      if (!target) return;
      setItems(items.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)));
      if (!target.checked) {
        setBloom((current) => ({ id, n: (current?.n ?? 0) + 1 }));
        if (items.filter((item) => !item.checked).length === 1) setFinished((n) => n + 1);
      }
    },
    [items],
  );
  const reset = useCallback(() => {
    setItems(initial);
    setBloom(null);
  }, [initial]);

  const done = items.filter((item) => item.checked).length;
  const next = items.find((item) => !item.checked) ?? null;
  const remainingMinutes = items
    .filter((item) => !item.checked)
    .reduce((sum, item) => sum + item.minutes, 0);
  return {
    items,
    toggle,
    reset,
    bloom,
    finished,
    done,
    total: items.length,
    next,
    allDone: done === items.length,
    remaining: `${remainingMinutes} min`,
  };
}

export type Plan = ReturnType<typeof usePlan>;
