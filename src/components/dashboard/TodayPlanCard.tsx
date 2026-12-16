// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { announceStreakCheck } from "@/lib/streak/announce";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ControlLink } from "@/components/ui/ControlButton";
import { PlanIcon, TodayIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import LiquidGlass from "@/components/ui/LiquidGlass";
import MomentMark from "@/components/ui/MomentMark";
import { ProgressBar } from "@/components/ui/Progress";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import { ActivityCards } from "@/components/schedule/PlannerPrimitives";
import { swellWash } from "@/lib/page-wash";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { useGlide } from "@/lib/use-glide";
import type { HomePlanPreview } from "@/lib/dashboard-summary";
import s from "./Dashboard.module.css";

export default function TodayPlanCard({
  initialPlan,
}: {
  initialPlan: HomePlanPreview;
}) {
  const [plan, setPlan] = useState(initialPlan);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The day just finished: a moment over the count, and the wash swells once.
  const [finishes, setFinishes] = useState(0);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => setPlan(initialPlan), [initialPlan]);
  const checkedCount = plan.activities.filter(
    (activity) => activity.checked,
  ).length;
  const remainingMinutes = plan.activities
    .filter((activity) => !activity.checked)
    .reduce((sum, activity) => sum + (activity.minutes || 0), 0);
  const canUpdate = !!plan.scheduleId && !!plan.dateKey;
  const finished =
    plan.activities.length > 0 && checkedCount === plan.activities.length;
  // A finished row moves down to the others: it glides there rather than jumping.
  useGlide(panel, "article", checkedCount);

  async function toggleActivity(id: string) {
    if (!plan.scheduleId || !plan.dateKey || busy) return;
    const activities = plan.activities.map((activity) =>
      activity.id === id
        ? { ...activity, checked: !activity.checked }
        : activity,
    );
    const completed = activities.every((activity) => activity.checked);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/schedule/${encodeURIComponent(plan.scheduleId)}/day`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dateKey: plan.dateKey,
            completed,
            activitiesJson: JSON.stringify(
              activities.map((activity) => ({
                ...activity.source,
                checked: activity.checked,
              })),
            ),
          }),
        },
      );
      if (!response.ok) throw new Error("update failed");
      announceStreakCheck();
      setPlan((current) => ({
        ...current,
        state: completed ? "complete" : "next",
        activities,
        dayCompleted: completed,
      }));
      if (completed) {
        setFinishes((count) => count + 1);
        swellWash();
      }
    } catch {
      setError("Impossible d’enregistrer votre progression. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Surface
      as="section"
      ref={panel}
      material="panel"
      padding="none"
      className={`${s.panel} ${s.schedule} motion-enter`}
      style={{ "--motion-order": 4 } as CSSProperties}
      aria-label="Programme du jour"
    >
      <div className={s.scheduleHead}>
        <SectionHeading as="span" icon={TodayIcon} tone="flag-1">
          Aujourd’hui
        </SectionHeading>
        {plan.activities.length > 0 && (
          <LiquidGlass guardReading carriesText className={s.count} aria-hidden="true" data-home-badge>
            {checkedCount}/{plan.activities.length}
            <MomentMark name="results" trigger={finishes} size="lg" />
          </LiquidGlass>
        )}
      </div>
      {plan.activities.length > 0 ? (
        <>
          <ProgressBar
            className={s.progress}
            max={plan.activities.length}
            value={checkedCount}
            label="Progression du programme du jour"
          />
          <ActivityCards
            scheduleId={plan.scheduleId}
            compact
            dashboard
            showOverview={false}
            activities={plan.activities.map(
              (a) =>
                ({
                  ...a.source,
                  id: a.id,
                  title: a.title,
                  guidance: a.description,
                  minutes: a.minutes || 0,
                  checked: a.checked,
                  appLink: a.href,
                  appLinkLabel: a.linkLabel,
                }) as Activity,
            )}
            pending={busy || !canUpdate}
            onToggle={(activity) => void toggleActivity(activity.id)}
          />
          {error && (
            <p role="alert" className={s.problem}>
              <WarningIcon size={iconSize.md} />
              {error}
            </p>
          )}
          <div className={s.scheduleFoot}>
            <span aria-live="polite">
              {finished
                ? "Programme terminé. Bravo."
                : `Encore ${formatMinutes(remainingMinutes)}`}
            </span>
            <ControlLink
              href={plan.href}
              variant="quiet"
              size="row"
              icon={<TodayIcon size={iconSize.md} />}
            >
              Voir le planning complet
            </ControlLink>
          </div>
        </>
      ) : (
        <div className={s.empty}>
          <p>{plan.title}</p>
          <small>{plan.description}</small>
          <ControlLink
            href={plan.href}
            size="comfortable"
            icon={
              plan.state === "none" ? (
                <PlanIcon size={iconSize.md} />
              ) : (
                <TodayIcon size={iconSize.md} />
              )
            }
          >
            {plan.state === "none"
              ? "Créer mon programme"
              : "Voir le planning complet"}
          </ControlLink>
        </div>
      )}
    </Surface>
  );
}
