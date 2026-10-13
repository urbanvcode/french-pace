"use client";

import Link from "next/link";
import { ActivityCards } from "@/components/schedule/PlannerPrimitives";
import type { Activity } from "@/lib/schedule/planner";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock3,
  Flame,
  Headphones,
  Languages,
  LoaderCircle,
  Mic2,
  PenLine,
  SpellCheck,
} from "lucide-react";
import type { HomePlanPreview } from "@/lib/dashboard-summary";

export default function TodayPlanCard({
  initialPlan,
}: {
  initialPlan: HomePlanPreview;
}) {
  const [plan, setPlan] = useState(initialPlan);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setPlan(initialPlan), [initialPlan]);

  const canUpdate =
    !!plan.scheduleId && !!plan.dateKey && plan.activities.length > 0;
  const checkedCount = plan.activities.filter(
    (activity) => activity.checked,
  ).length;
  const allChecked =
    plan.activities.length > 0 && checkedCount === plan.activities.length;
  const totalMinutes = plan.activities.reduce(
    (sum, activity) => sum + (activity.minutes || 0),
    0,
  );

  async function saveActivities(
    activities: HomePlanPreview["activities"],
    completed: boolean,
  ) {
    if (!plan.scheduleId || !plan.dateKey || busy) return;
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
      const remaining = activities.filter(
        (activity) => !activity.checked,
      ).length;
      setPlan((current) => ({
        ...current,
        state: remaining ? "next" : "complete",
        title: remaining
          ? `${remaining} activité${remaining === 1 ? "" : "s"} à faire aujourd’hui`
          : "Votre programme du jour est terminé",
        description: `${activities.length - remaining} terminée${activities.length - remaining === 1 ? "" : "s"} · ${activities.reduce((sum, activity) => sum + (activity.minutes || 0), 0)} min prévues au total`,
        activities,
        dayCompleted: completed,
        remainingActivities: remaining,
      }));
    } catch {
      setError("Impossible d’enregistrer votre progression. Réessayez.");
    } finally {
      setBusy(false);
    }
  }

  function toggleActivity(index: number) {
    const activities = plan.activities.map((activity, activityIndex) =>
      activityIndex === index
        ? { ...activity, checked: !activity.checked }
        : activity,
    );
    const completed =
      activities.length > 0 && activities.every((activity) => activity.checked);
    void saveActivities(activities, completed);
  }

  function toggleWholeDay() {
    const completed = !plan.dayCompleted;
    const activities = plan.activities.map((activity) => ({
      ...activity,
      checked: completed,
    }));
    void saveActivities(activities, completed);
  }

  return (
    <section className={`home-panel home-plan-panel plan-${plan.state}`}>
      <div className="home-section-heading">
        <div>
          <span className="eyebrow">VOTRE PARCOURS</span>
          <h2>Aujourd’hui dans Planifier</h2>
        </div>
        <CalendarCheck size={18} />
      </div>
      <div className="home-plan-content">
        <span className="home-plan-icon">
          {plan.state === "complete" ? (
            <CheckCircle2 size={21} />
          ) : plan.state === "rest" ? (
            <Flame size={21} />
          ) : (
            <CalendarCheck size={21} />
          )}
        </span>
        <div className="home-plan-summary-copy">
          <b>{plan.title}</b>
          <p>{plan.description}</p>
        </div>
        {plan.activities.length > 0 && (
          <span className="home-plan-total">
            <strong>
              {Math.floor(totalMinutes / 60) > 0
                ? `${Math.floor(totalMinutes / 60)} h `
                : ""}
              {totalMinutes % 60 > 0 ? `${totalMinutes % 60} min` : ""}
            </strong>
            <small>au programme</small>
          </span>
        )}
      </div>

      {plan.activities.length > 0 && (
        <>
          <div
            className="home-plan-progress"
            aria-label={`${checkedCount} activité${checkedCount === 1 ? "" : "s"} terminée${checkedCount === 1 ? "" : "s"} sur ${plan.activities.length}`}
          >
            <div className="home-plan-progress-label">
              <b>Votre séance</b>
              <small>
                {checkedCount} sur {plan.activities.length} blocs terminés
              </small>
            </div>
            <span>
              <span
                style={{
                  width: `${(checkedCount / plan.activities.length) * 100}%`,
                }}
              />
            </span>
          </div>
          <ActivityCards
            scheduleId={plan.scheduleId || undefined}
            compact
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
            onToggle={(activity) =>
              toggleActivity(
                plan.activities.findIndex((a) => a.id === activity.id),
              )
            }
          />
          {error && (
            <p role="alert" className="home-plan-error">
              {error}
            </p>
          )}
        </>
      )}

      <div className="home-plan-actions">
        {canUpdate && (
          <button
            type="button"
            className={`button small home-plan-bulk-action ${allChecked ? "is-complete" : "primary"}`}
            disabled={busy}
            onClick={toggleWholeDay}
          >
            {busy ? (
              <LoaderCircle size={15} className="home-plan-spinner" />
            ) : allChecked ? (
              <CheckCircle2 size={15} />
            ) : (
              <Check size={15} />
            )}
            {allChecked ? "Annuler la validation" : "Valider tous les blocs"}
          </button>
        )}
        <Link href={plan.href} className="button small home-plan-open">
          <CalendarCheck size={15} />
          Voir le planning
          <ArrowRight size={14} />
        </Link>
      </div>
    </section>
  );
}
