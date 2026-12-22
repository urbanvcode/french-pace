// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import StreakBadge from "@/components/game/StreakBadge";
import AnimatedWord from "@/components/ui/AnimatedWord";
import ControlButton from "@/components/ui/ControlButton";
import RingMeter from "@/components/ui/RingMeter";
import RoomWash from "@/components/ui/RoomWash";
import { AddIcon, iconSize } from "@/components/ui/icons";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
import type { DashboardSummary } from "@/lib/dashboard-summary";
import { swellWash } from "@/lib/page-wash";
import type { Road } from "@/lib/progress";
import { formatMinutes } from "@/lib/schedule/planner";
import { announceStreakCheck } from "@/lib/streak/announce";
import type { StreakSummary } from "@/lib/streak/engine";
import { openCreator } from "@/components/create/events";
import DayCard, { skillOf } from "./DayCard";
import ShortBreak from "./ShortBreak";
import WordOfDay from "./WordOfDay";
import s from "./Dashboard.module.css";

/** How long the page stays in the French colours before it goes to the activity in front. */
const HELLO_MS = 650;

/**
 * The home page (redesigned 22 Dec 2026): one screen about today. The day leads, as a path and the one
 * activity in front of the learner; then the word of the day on its own colour, and three small things
 * for a short moment. No totals and no backlog counts: « Mes progrès » and « Révision » hold those.
 */
export default function Dashboard({ data, discoveries, road, streak: loaded, name, hour }: { data: DashboardSummary; discoveries: DashboardDiscoveries; road: Road | null; streak: StreakSummary; name: string; hour: number }) {
  const { plan } = data;
  const [activities, setActivities] = useState(plan.activities);
  const [streak, setStreak] = useState(loaded);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ticked, setTicked] = useState({ id: "", count: 0 });
  const [finishes, setFinishes] = useState(0);

  // The page opens in the French colours, then goes to the next activity and takes its colour.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setArrived(true), HELLO_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // What is done sits first, so the path always reads from left to right.
  const steps = [...activities].sort((a, b) => Number(b.checked) - Number(a.checked));
  const picked = steps.findIndex((step) => step.id === chosen);
  const open = picked >= 0 ? picked : steps.findIndex((step) => !step.checked);
  const left = steps.filter((step) => !step.checked).reduce((sum, step) => sum + (step.minutes || 0), 0);
  const unfinished = steps.some((step) => !step.checked);

  async function toggle(id: string) {
    if (!plan.scheduleId || !plan.dateKey || busy) return;
    const next = activities.map((step) => (step.id === id ? { ...step, checked: !step.checked } : step));
    const completed = next.every((step) => step.checked);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/schedule/${encodeURIComponent(plan.scheduleId)}/day`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateKey: plan.dateKey, completed, activitiesJson: JSON.stringify(next.map((step) => ({ ...step.source, checked: step.checked }))) }),
      });
      if (!response.ok) throw new Error("update failed");
      setActivities(next);
      if (next.find((step) => step.id === id)?.checked) {
        // The next activity comes forward.
        setChosen(null);
        setTicked((last) => ({ id, count: last.count + 1 }));
      } else setChosen(id);
      if (completed) {
        setFinishes((count) => count + 1);
        swellWash();
      }
      announceStreakCheck();
      void fetch(`/api/streak?date=${plan.dateKey}`, { cache: "no-store" })
        .then((answer) => (answer.ok ? (answer.json() as Promise<StreakSummary>) : null))
        .then((summary) => summary?.week && setStreak(summary))
        .catch(() => {});
    } catch {
      setError("Impossible d’enregistrer votre progression. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  const date = new Date(`${discoveries.dateKey}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const hello = `${hour >= 18 || hour < 5 ? "Bonsoir" : "Bonjour"}${name ? ` ${name}` : ""}`;
  return (
    <div className={`home-dashboard ${s.dashboard}`}>
      <RoomWash tone={arrived && steps[open] ? skillOf(steps[open]) : undefined} />
      <header className={`${s.top} motion-fade-in`}>
        <div>
          <span className={s.date}>{date}</span>
          <h1 aria-label={hello}>
            <AnimatedWord text={hello} />
          </h1>
          <p className={s.headline} aria-live="polite">
            {!steps.length ? (
              plan.state === "none" ? (
                "Par quoi commençons-nous ?"
              ) : (
                "Rien de prévu aujourd’hui."
              )
            ) : !unfinished ? (
              "Votre journée est faite."
            ) : left ? (
              <>
                Encore <strong>{formatMinutes(left)}</strong> et votre journée est faite.
              </>
            ) : (
              "Votre journée vous attend."
            )}
          </p>
        </div>
        <div className={s.pills}>
          <StreakBadge days={streak.currentStreak} todayCounted={streak.todayCounted} week={[]} href="/serie" />
          {road && (
            <Link href="/progress" className={s.goal} aria-label={`Objectif ${road.to} dans ${road.daysLeft} jours : voir mes progrès`}>
              <span className={s.goalRing}>
                <RingMeter share={road.planned ? road.validated / road.planned : 0} size="sm" />
              </span>
              <strong>{road.to}</strong>
              <span>{road.daysLeft ? `dans ${road.daysLeft} jour${road.daysLeft > 1 ? "s" : ""}` : "aujourd’hui"}</span>
            </Link>
          )}
          <ControlButton variant="primary" size="comfortable" icon={<AddIcon size={iconSize.lg} aria-hidden="true" />} aria-label="Créer une activité ou une leçon" onClick={() => openCreator("activity")}>
            Créer
          </ControlButton>
        </div>
      </header>
      <DayCard plan={plan} steps={steps} open={open} arrived={arrived} onOpen={setChosen} busy={busy} error={error} ticked={ticked} finishes={finishes} onToggle={(id) => void toggle(id)} />
      <WordOfDay words={discoveries.words} />
      <ShortBreak mistakes={data.dueMistakes} resume={data.resumable[0]} dueWords={discoveries.dueWords} news={discoveries.news} dateKey={discoveries.dateKey} />
    </div>
  );
}
