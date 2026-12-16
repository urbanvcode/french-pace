// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { localDate } from "@/lib/schedule/planner";
import { STREAK_CHECK_EVENT, STREAK_EVENT } from "@/lib/streak/announce";
import type { StreakSummary } from "@/lib/streak/engine";
import StreakSecured from "./StreakSecured";

/** The date « Série assurée ! » last played on this device. */
const CELEBRATED_KEY = "frenchprep:streak-celebrated";

/**
 * « Série assurée ! » wherever today becomes counted (30 Nov 2026): after an activity is ticked on any
 * screen, after Français libre, or when the learner comes back from finishing something elsewhere.
 * It asks the server when told something changed, on each new screen and when the window comes back;
 * it plays once a day, and again only if the day stopped counting and then counts again.
 */
export default function StreakWatcher() {
  const pathname = usePathname();
  const [secured, setSecured] = useState<{ n: number; days: number } | null>(null);
  const busy = useRef(false);
  const check = useCallback(async () => {
    if (busy.current || pathname?.startsWith("/design")) return;
    busy.current = true;
    try {
      const today = localDate();
      const response = await fetch(`/api/streak?date=${today}`, { cache: "no-store" });
      if (!response.ok) return;
      const streak = (await response.json()) as StreakSummary;
      // Every screen that shows the streak follows the server's answer.
      window.dispatchEvent(new CustomEvent<StreakSummary>(STREAK_EVENT, { detail: streak }));
      const celebrated = localStorage.getItem(CELEBRATED_KEY) === today;
      if (streak.todayCounted && !celebrated) {
        localStorage.setItem(CELEBRATED_KEY, today);
        setSecured({ n: Date.now(), days: streak.currentStreak });
      } else if (!streak.todayCounted && celebrated) {
        localStorage.removeItem(CELEBRATED_KEY);
      }
    } catch {
      /* The next change or visit asks again. */
    } finally {
      busy.current = false;
    }
  }, [pathname]);
  useEffect(() => {
    void check();
  }, [check]);
  useEffect(() => {
    const onChange = () => void check();
    const onVisible = () => document.visibilityState === "visible" && void check();
    window.addEventListener(STREAK_CHECK_EVENT, onChange);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(STREAK_CHECK_EVENT, onChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);
  return <StreakSecured trigger={secured?.n || 0} days={secured?.days || 1} />;
}
