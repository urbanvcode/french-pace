// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { post } from "@/components/ui";
import type { FreeLog, FreeOption, FreePick } from "@/lib/free-french";
import { localDate } from "@/lib/schedule/planner";
import type { StreakSummary } from "@/lib/streak/engine";
import { useAIProvider } from "@/lib/use-ai-provider";
import { announceStreakCheck } from "@/lib/streak/announce";
import FreeFrench from "./FreeFrench";

type Today = { options: FreeOption[]; pick: FreePick | null; minutes: number; logs: FreeLog[]; streak: StreakSummary };

/**
 * « Français libre » in the Planifier's « Aujourd'hui » (30 Nov 2026): today's options from the
 * learner's sources, the day's pick (asked of the AI once a day when an automatic provider is set),
 * and « J'ai terminé », which saves the minutes and hands the new streak back to the Planifier.
 */
export default function FreeFrenchCard({
  onStreak,
  streak,
}: {
  onStreak?: (streak: StreakSummary) => void;
  /** The Planifier's streak, newer than the card's after an activity is ticked or unticked. */
  streak?: Partial<StreakSummary>;
}) {
  const { provider, ready } = useAIProvider();
  const [date] = useState(localDate);
  const [today, setToday] = useState<Today | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    void fetch(`/api/free-french?date=${date}${round ? "&refresh=1" : ""}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: Today) => live && setToday(data))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [date, round]);
  // The day's pick: once a day, by the AI, when it hasn't chosen yet.
  useEffect(() => {
    if (!today || !ready || provider === "manual" || today.pick?.by === "ai" || !today.options.length) return;
    let live = true;
    void post<{ pick: FreePick | null }>("/api/free-french/pick", { date, provider })
      .then(({ pick }) => live && pick && setToday((t) => (t ? { ...t, pick } : t)))
      .catch(() => {});
    return () => {
      live = false;
    };
    // Asked once the day's options are in, and again after « Actualiser ».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!today, ready, provider, round]);
  if (failed) return null;
  return (
    <FreeFrench
      loading={!today}
      onRefresh={() => {
        setToday(null);
        setRound((n) => n + 1);
      }}
      options={today?.options || []}
      pick={today?.pick || null}
      streak={streak?.streakBeforeToday ?? today?.streak.streakBeforeToday ?? 0}
      minutes={today?.minutes || 0}
      todayCounted={!!(streak?.todayCounted ?? today?.streak.todayCounted)}
      logs={today?.logs || []}
      onRemove={async (id) => {
        const response = await fetch("/api/free-french/log", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, date }),
        });
        if (!response.ok) throw new Error();
        const result = (await response.json()) as { logs: FreeLog[]; minutes: number; streak: StreakSummary };
        setToday((t) => (t ? { ...t, logs: result.logs, minutes: result.minutes, streak: result.streak } : t));
        onStreak?.(result.streak);
        announceStreakCheck();
      }}
      onLog={async ({ option, minutes, note }) => {
        const result = await post<{ log: FreeLog; minutes: number; streak: StreakSummary }>("/api/free-french/log", {
          date,
          kind: option.kind,
          source: option.source,
          title: option.title,
          minutes,
          note,
        });
        setToday((t) => (t ? { ...t, logs: [...t.logs, result.log], minutes: result.minutes, streak: result.streak } : t));
        onStreak?.(result.streak);
        announceStreakCheck();
      }}
    />
  );
}
