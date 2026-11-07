"use client";

import { useEffect, useState } from "react";
import { ControlLink } from "@/components/ui/ControlButton";
import { PlanIcon, TodayIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { ProgressBar } from "@/components/ui/Progress";
import Badge from "@/components/ui/Badge";
import Surface from "@/components/ui/Surface";
import { ActivityCards } from "@/components/schedule/PlannerPrimitives";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import type { HomePlanPreview } from "@/lib/dashboard-summary";
import PanelHeading from "./PanelHeading";
import s from "./Dashboard.module.css";

export default function TodayPlanCard({
  initialPlan,
}: {
  initialPlan: HomePlanPreview;
}) {
  const [plan, setPlan] = useState(initialPlan);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setPlan(initialPlan), [initialPlan]);
  const checkedCount = plan.activities.filter(
    (activity) => activity.checked,
  ).length;
  const remainingMinutes = plan.activities
    .filter((activity) => !activity.checked)
    .reduce((sum, activity) => sum + (activity.minutes || 0), 0);
  const canUpdate = !!plan.scheduleId && !!plan.dateKey;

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
      setPlan((current) => ({
        ...current,
        state: completed ? "complete" : "next",
        activities,
        dayCompleted: completed,
      }));
    } catch {
      setError("Impossible d’enregistrer votre progression. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Surface
      as="section"
      className={`${s.panel} ${s.plan}`}
      aria-label="Programme du jour"
    >
      <PanelHeading
        kicker="VOTRE SÉANCE · AUJOURD’HUI"
        title={
          plan.state === "complete"
            ? "Programme du jour terminé"
            : "Votre programme du jour"
        }
        end={
          plan.activities.length > 0 && (
            <Badge aria-hidden="true">
              {checkedCount}/{plan.activities.length}
            </Badge>
          )
        }
      />
      {plan.activities.length > 0 ? (
        <>
          <div className={s.planSummary} aria-live="polite">
            <span>
              {checkedCount} / {plan.activities.length}{" "}
              {checkedCount === 1 ? "activité terminée" : "activités terminées"}
            </span>
            <strong>{formatMinutes(remainingMinutes)} restantes</strong>
          </div>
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
        </>
      ) : (
        <div className={s.emptyPlan}>
          <h3>{plan.title}</h3>
          <p>{plan.description}</p>
        </div>
      )}
      <div className={s.planFooter}>
        <span>Toutes vos activités du jour</span>
        <ControlLink
          href={plan.href}
          size="row"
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
    </Surface>
  );
}
