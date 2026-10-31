"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { ActivityCards } from "@/components/schedule/PlannerPrimitives";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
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
    <section className={`home-panel ${s.plan}`} aria-label="Programme du jour">
      <div className="home-section-heading">
        <div>
          <span className={s.kicker}>VOTRE SÉANCE · AUJOURD’HUI</span>
          <h2>
            {plan.state === "complete"
              ? "Programme du jour terminé"
              : "Votre programme du jour"}
          </h2>
        </div>
        <div
          className={s.completionRing}
          style={
            {
              "--completion": `${plan.activities.length ? (checkedCount / plan.activities.length) * 100 : 0}%`,
            } as CSSProperties
          }
          aria-hidden="true"
        >
          <span>
            {checkedCount}
            <small>/{plan.activities.length}</small>
          </span>
        </div>
      </div>
      {plan.activities.length > 0 ? (
        <>
          <div className={s.planSummary} aria-live="polite">
            <span>
              {checkedCount} / {plan.activities.length}{" "}
              {checkedCount === 1 ? "activité terminée" : "activités terminées"}
            </span>
            <strong>{formatMinutes(remainingMinutes)} restantes</strong>
          </div>
          <progress
            className={s.progress}
            max={plan.activities.length}
            value={checkedCount}
            aria-label="Progression du programme du jour"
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
            <p role="alert" className="home-plan-error">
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
        <Link href={plan.href} className="button small">
          {plan.state === "none"
            ? "Créer mon programme"
            : "Voir le planning complet"}
          <ArrowRight size={15} />
        </Link>
      </div>
    </section>
  );
}
