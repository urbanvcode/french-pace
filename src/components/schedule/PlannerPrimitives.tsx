"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  ArrowRight,
  Headphones,
  Mic,
  BookOpen,
  PenLine,
  SpellCheck,
  Languages,
  X,
} from "lucide-react";
import { vocabularyLaunchLink } from "@/lib/schedule/vocabulary-draft";
import { activityOutcomes } from "@/lib/schedule/daily-blocks";
import { formatMinutes, WEEKDAYS, type Activity } from "@/lib/schedule/planner";
import { skillColors } from "@/lib/skill-appearance";

export const skills: Record<
  string,
  { label: string; icon: typeof Mic; color: string }
> = {
  listening: {
    label: "Écoute",
    icon: Headphones,
    color: skillColors.listening,
  },
  speaking: { label: "Oral", icon: Mic, color: skillColors.speaking },
  reading: { label: "Lecture", icon: BookOpen, color: skillColors.reading },
  writing: { label: "Écrit", icon: PenLine, color: skillColors.writing },
  grammar: { label: "Grammaire", icon: SpellCheck, color: skillColors.grammar },
  vocabulary: {
    label: "Vocabulaire",
    icon: Languages,
    color: skillColors.vocabulary,
  },
};
export function WeekdayPicker({
  value,
  onChange,
}: {
  value: number[];
  onChange: (days: number[]) => void;
}) {
  return (
    <div className="pl-weekdays" role="group" aria-label="Jours d’étude">
      {WEEKDAYS.map((label, i) => (
        <button
          key={label}
          type="button"
          aria-pressed={value.includes(i + 1)}
          onClick={() =>
            onChange(
              value.includes(i + 1)
                ? value.filter((d) => d !== i + 1)
                : [...value, i + 1].sort(),
            )
          }
        >
          {label}
          <span>{value.includes(i + 1) ? <Check size={13} /> : "—"}</span>
        </button>
      ))}
    </div>
  );
}
export function ActivityCards({
  activities,
  pending,
  onToggle,
  preview = false,
}: {
  activities: Activity[];
  pending?: boolean;
  onToggle?: (activity: Activity) => void;
  preview?: boolean;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const next = activities.find((a) => !a.checked);
  return (
    <>
      {!preview && next && (
        <div className="pl-session-action">
          <div>
            <strong>
              {formatMinutes(
                activities
                  .filter((a) => !a.checked)
                  .reduce((n, a) => n + a.minutes, 0),
              )}
            </strong>
            <span>restantes dans cette séance</span>
          </div>
          {next.lessonDraft ? (
            <button
              className="pl-primary"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("frenchprep:create-lesson", {
                    detail: next.lessonDraft,
                  }),
                )
              }
            >
              Préparer l’activité <ArrowRight size={16} />
            </button>
          ) : next.appLink?.startsWith("/") ? (
            <Link
              className="pl-primary"
              href={
                next.skill === "vocabulary"
                  ? vocabularyLaunchLink(next)
                  : next.appLink
              }
            >
              {activities.some((a) => a.checked) ? "Continuer" : "Commencer"}
              <ArrowRight size={16} />
            </Link>
          ) : (
            <button
              className="pl-primary"
              onClick={() => {
                setExpanded(next.id);
                document
                  .getElementById(`task-${next.id}`)
                  ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
              }}
            >
              Voir les consignes
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      )}
      <div className="pl-activities">
        {activities.map((activity, blockIndex) => {
          const skill = skills[activity.skill] || {
            label: "Pratique",
            icon: BookOpen,
            color: "#398676",
          };
          const Icon = skill.icon;
          return (
            <article
              id={`task-${activity.id}`}
              key={activity.id}
              className={`pl-activity ${activity.checked ? "is-done" : ""}`}
              style={{ "--skill": skill.color } as React.CSSProperties}
            >
              {!preview && (
                <button
                  className="pl-check"
                  disabled={pending}
                  aria-label={`${activity.checked ? "Décocher" : "Terminer"} : ${activity.title}`}
                  aria-pressed={!!activity.checked}
                  onClick={() => onToggle?.(activity)}
                >
                  {activity.checked ? (
                    <Check size={17} strokeWidth={3} />
                  ) : null}
                </button>
              )}
              <div className="pl-skill-icon">
                <Icon size={19} />
              </div>
              <div className="pl-activity-copy">
                <span className="pl-kicker">
                  Bloc {blockIndex + 1} · {skill.label} ·{" "}
                  {formatMinutes(activity.minutes)}
                </span>
                <strong>{activity.title}</strong>
                <div className="pl-task-brief">
                  <span className="pl-task-label">
                    {activity.skill === "grammar"
                      ? "Notion à travailler"
                      : activity.skill === "vocabulary"
                        ? "À apprendre"
                        : "Votre mission"}
                  </span>
                  <p className="pl-activity-target">{activity.guidance}</p>
                  {!!activity.focusItems?.length && (
                    <ul className="pl-focus-items">
                      {activity.focusItems.map((item, index) => (
                        <li key={`${item}-${index}`}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="pl-task-outcome">
                  <span className="pl-task-label">À la fin du bloc</span>
                  <p>
                    {activity.deliverable || activityOutcomes[activity.skill]}
                  </p>
                </div>
                {!preview && (
                  <div className="pl-task-launch">
                    {activity.lessonDraft ? (
                      <button
                        className="pl-secondary"
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent("frenchprep:create-lesson", {
                              detail: activity.lessonDraft,
                            }),
                          )
                        }
                      >
                        {activity.appLinkLabel || "Préparer l’activité"}
                        <ArrowRight size={14} />
                      </button>
                    ) : (
                      activity.appLink?.startsWith("/") && (
                        <Link
                          className="pl-secondary"
                          href={
                            activity.skill === "vocabulary"
                              ? vocabularyLaunchLink(activity)
                              : activity.appLink
                          }
                        >
                          {activity.appLinkLabel || `Ouvrir ${skill.label}`}
                          <ArrowRight size={14} />
                        </Link>
                      )
                    )}
                    <span>
                      {activity.checked
                        ? "Bloc validé"
                        : "À valider après votre pratique"}
                    </span>
                  </div>
                )}
                <button
                  className="pl-text-button"
                  aria-expanded={expanded === activity.id}
                  aria-controls={`instructions-${activity.id}`}
                  onClick={() =>
                    setExpanded(expanded === activity.id ? null : activity.id)
                  }
                >
                  {expanded === activity.id
                    ? "Masquer la méthode"
                    : "Voir la méthode"}
                </button>
                {expanded === activity.id && (
                  <div
                    id={`instructions-${activity.id}`}
                    className="pl-instructions"
                  >
                    {activity.steps?.length ? (
                      <ol>
                        {activity.steps.map((step, index) => (
                          <li key={`${activity.id}-step-${index}`}>{step}</li>
                        ))}
                      </ol>
                    ) : (
                      <p>
                        {activity.guidance ||
                          "Pratiquez cette compétence avec un support de votre choix."}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
export function PlannerDialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => previous?.focus();
  }, []);
  return (
    <dialog
      className="pl-dialog"
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button
          className="pl-icon-button"
          aria-label="Fermer"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>
      <div className="pl-dialog-body">{children}</div>
    </dialog>
  );
}
