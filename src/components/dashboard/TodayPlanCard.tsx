"use client";

import Link from "next/link";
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

  function getSkill(skill?: string) {
    switch (skill) {
      case "listening":
        return { label: "Écoute", className: "listening", Icon: Headphones };
      case "reading":
        return { label: "Lecture", className: "reading", Icon: BookOpen };
      case "grammar":
        return { label: "Grammaire", className: "grammar", Icon: SpellCheck };
      case "vocabulary":
        return {
          label: "Vocabulaire",
          className: "vocabulary",
          Icon: Languages,
        };
      case "speaking":
        return { label: "Oral", className: "speaking", Icon: Mic2 };
      case "writing":
        return { label: "Écrit", className: "writing", Icon: PenLine };
      default:
        return { label: "Activité", className: "default", Icon: BookOpen };
    }
  }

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
          <div className="home-plan-activities">
            {plan.activities.map((activity, index) => (
              <article
                className={`home-plan-activity ${activity.checked ? "is-checked" : ""}`}
                key={activity.id}
              >
                <button
                  type="button"
                  className="home-plan-check"
                  aria-label={
                    activity.checked
                      ? `Marquer ${activity.title} comme à faire`
                      : `Terminer ${activity.title}`
                  }
                  aria-pressed={activity.checked}
                  disabled={!canUpdate || busy}
                  onClick={() => toggleActivity(index)}
                >
                  {busy ? (
                    <LoaderCircle size={15} className="home-plan-spinner" />
                  ) : activity.checked ? (
                    <Check size={15} />
                  ) : null}
                </button>
                {(() => {
                  const { label, className, Icon } = getSkill(
                    typeof activity.source.skill === "string"
                      ? activity.source.skill
                      : undefined,
                  );
                  return (
                    <div
                      className={`home-plan-activity-main skill-${className}`}
                    >
                      <div className="home-plan-activity-meta">
                        <span>
                          <Icon size={13} /> Bloc {index + 1} <i>·</i> {label}
                        </span>
                        {typeof activity.minutes === "number" && (
                          <small>
                            <Clock3 size={12} /> {activity.minutes} min
                          </small>
                        )}
                      </div>
                      <div className="home-plan-activity-copy">
                        <b>{activity.title}</b>
                        {activity.description && <p>{activity.description}</p>}
                      </div>
                      {activity.href && (
                        <Link
                          href={activity.href}
                          className="home-plan-activity-link"
                        >
                          {activity.linkLabel || "Ouvrir"}
                          <ArrowRight size={14} />
                        </Link>
                      )}
                    </div>
                  );
                })()}
              </article>
            ))}
          </div>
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
