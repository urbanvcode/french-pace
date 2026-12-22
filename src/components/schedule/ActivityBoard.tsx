// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment, useState, type CSSProperties } from "react";
import {
  Info,
  RotateCw,
  Target,
  ListChecks,
  Flag,
} from "lucide-react";
import { CorrectIcon, DurationIcon, PlayIcon, RestartIcon, SelectedIcon, iconSize } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { stageLabels } from "@/lib/schedule/engine";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { skills } from "./PlannerPrimitives";
import ActivityDetail from "./ActivityDetail";
import DayRow, { dayRowClass } from "@/components/dashboard/DayRow";
import s from "./ActivityBoard.module.css";
import StageLabel from "./StageLabel";
import { useActivityLaunch } from "./use-activity-launch";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  studentActivityCopy,
  instructionParagraphs,
} from "@/lib/schedule/student-copy";

export type ActivityBoardProps = {
  scheduleId?: string;
  activities: Activity[];
  pending?: boolean;
  onToggle?: (activity: Activity) => void;
  preview?: boolean;
  compact?: boolean;
  detailOnly?: boolean;
  onDetailClose?: () => void;
  dashboard?: boolean;
  showOverview?: boolean;
  /** Home opens the next activity larger with « Commencer »; the Planifier keeps every row plain. */
  expandNext?: boolean;
  /** « À rattraper »: each row can move its activity into today's session. */
  onAddToday?: (activity: Activity) => void;
};

export default function ActivityBoard({
  scheduleId,
  activities,
  pending,
  onToggle,
  preview = false,
  compact = false,
  detailOnly = false,
  onDetailClose,
  dashboard = false,
  showOverview = true,
  expandNext = true,
  onAddToday,
}: ActivityBoardProps) {
  const [selected, setSelected] = useState<string | null>(
    detailOnly ? activities[0]?.id || null : null,
  );
  const activity = activities.find((a) => a.id === selected);
  const selectedSkill = skills[activity?.skill || "reading"] || skills.reading;
  const SelectedIcon = selectedSkill.icon;
  const remaining = activities
    .filter((a) => !a.checked)
    .reduce((sum, a) => sum + a.minutes, 0);
  const orderedActivities = preview
    ? activities
    : [
        ...activities.filter((a) => !a.checked),
        ...activities.filter((a) => a.checked),
      ];
  const firstCompleted = preview
    ? -1
    : orderedActivities.findIndex((a) => a.checked);
  const { launch, launchState } = useActivityLaunch({
    scheduleId,
    preview,
    onLeave: () => {
      setSelected(null);
      onDetailClose?.();
    },
    onDetails: (a) => setSelected(a.id),
  });
  function actions(a: Activity, withInfo = true) {
    const { resumed, label } = launchState(a);
    return (
      <div className={s.actions}>
        {withInfo && (
          <TooltipButton
            className={s.icon}
            tooltip="Voir les consignes et la méthode"
            aria-label={`Voir les consignes : ${a.title}`}
            onClick={() => setSelected(a.id)}
          >
            <Info size={18} />
          </TooltipButton>
        )}
        {!preview && (
          <TooltipButton
            className={`${s.icon} ${s.launch} ${resumed ? s.resume : ""}`}
            tooltip={label}
            aria-label={label}
            onClick={() => launch(a)}
          >
            {resumed ? (
              <>
                <RotateCw size={17} />
                <span>Reprendre</span>
              </>
            ) : (
              <PlayIcon size={17} />
            )}
          </TooltipButton>
        )}
        {!preview && onToggle && (
          <TooltipButton
            className={`${s.icon} ${a.checked ? s.validated : ""}`}
            tooltip={
              a.checked
                ? "Annuler la validation"
                : "Valider après votre pratique"
            }
            aria-label={`${a.checked ? "Décocher" : "Terminer"} : ${a.title}`}
            aria-pressed={!!a.checked}
            disabled={pending}
            onClick={() => onToggle(a)}
          >
            {a.checked ? <RestartIcon size={17} /> : <CorrectIcon size={18} />}
          </TooltipButton>
        )}
      </div>
    );
  }
  return (
    <div
      className={`${s.board} ${compact ? s.compact : ""} ${dashboard ? s.dashboard : ""}`}
    >
      {!preview && !detailOnly && showOverview && (
        <div className={s.overview}>
          <span>
            {activities.filter((a) => a.checked).length} / {activities.length}{" "}
            validées
          </span>
          <strong>
            <DurationIcon size={15} /> {formatMinutes(remaining)} restantes
          </strong>
        </div>
      )}
      {!detailOnly && (
        <div className={s.grid} aria-label="Activités de la séance">
          {orderedActivities.map((a, index) => {
            const copy = studentActivityCopy(a);
            const skill = skills[a.skill] || skills.reading;
            const Icon = skill.icon;
            return (
              <Fragment key={a.id}>
                {index === firstCompleted && (
                  <div className={s.completedDivider}>Activités terminées</div>
                )}
                <article
                  onClick={(event) => {
                    if (
                      (event.target as Element).closest(
                        "button,a,.interactive-word,.global-word-menu,.selection-tutor-popover",
                      )
                    )
                      return;
                    if (window.getSelection()?.toString().trim()) return;
                    setSelected(a.id);
                  }}
                  key={a.id}
                  id={`task-${a.id}`}
                  className={
                    dashboard
                      ? dayRowClass
                      : `${s.tile} ${a.checked ? s.done : ""}`
                  }
                  data-done={dashboard && a.checked ? "" : undefined}
                  data-next={dashboard && expandNext && index === 0 && !a.checked ? "" : undefined}
                  data-whole-row={dashboard && !expandNext ? "" : undefined}
                  style={{ "--activity-color": skill.color } as CSSProperties}
                >
                  {dashboard ? (
                    <DayRow
                      activity={a}
                      heading={copy.heading}
                      skillLabel={skill.label}
                      next={expandNext && index === 0 && !a.checked}
                      launch={launchState(a)}
                      pending={pending}
                      onDetails={() => setSelected(a.id)}
                      onLaunch={() => launch(a)}
                      onToggle={onToggle ? () => onToggle(a) : undefined}
                      onAddToday={onAddToday && !a.checked ? () => onAddToday(a) : undefined}
                    />
                  ) : (
                    <>
                      <div className={s.meta}>
                        <span className={s.skill}>
                          <Icon size={17} /> {skill.label}
                        </span>
                        <span>
                          <DurationIcon size={13} /> {formatMinutes(a.minutes)}
                        </span>
                      </div>
                      <SurfaceButton
                        className={s.title}
                        aria-label={`Voir les consignes : ${a.title}`}
                        onClick={(event) => {
                          if (
                            (event.target as Element).closest(
                              ".global-word-menu,.interactive-word",
                            )
                          )
                            return;
                          setSelected(a.id);
                        }}
                      >
                        <span className={s.number}>
                          {String(activities.indexOf(a) + 1).padStart(2, "0")}
                        </span>
                        <strong>
                          <InteractiveText text={copy.heading} />
                        </strong>
                      </SurfaceButton>
                      <p className={s.summary}>
                        <InteractiveText
                          text={
                            copy.context ||
                            copy.objective ||
                            instructionParagraphs(a.guidance || "")[0] ||
                            ""
                          }
                        />
                      </p>
                      <div className={s.bottom}>
                        <span className={s.stage}>
                          {a.checked ? (
                            <>
                              <SelectedIcon size={13} /> Validée
                            </>
                          ) : (
                            <>
                              <StageLabel stage={a.learningStage} size={13} />
                              {a.cefrLevel ? ` · ${a.cefrLevel}` : ""}
                            </>
                          )}
                        </span>
                        {actions(a)}
                      </div>
                    </>
                  )}
                </article>
              </Fragment>
            );
          })}
        </div>
      )}
      {activity && (
        <ActivityDetail
          activity={activity}
          launch={launchState(activity)}
          pending={pending}
          preview={preview}
          onLaunch={() => launch(activity)}
          onToggle={onToggle ? () => onToggle(activity) : undefined}
          onClose={() => {
            setSelected(null);
            onDetailClose?.();
          }}
        />
      )}
    </div>
  );
}
