"use client";

import { Fragment, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { scheduledActivityLink } from "@/lib/schedule/activity-launch";
import {
  rememberPlannerActivity,
  usePlannerProgress,
} from "@/lib/schedule/activity-progress";
import {
  CheckCircle2,
  Info,
  RotateCw,
  Target,
  ListChecks,
  Flag,
} from "lucide-react";
import { CorrectIcon, DurationIcon, PlayIcon, RestartIcon } from "@/components/ui/icons";
import TooltipButton from "@/components/ui/TooltipButton";
import { stageLabels } from "@/lib/schedule/engine";
import { preparePlannerLesson } from "@/lib/schedule/lesson-draft";
import { vocabularyLaunchLink } from "@/lib/schedule/vocabulary-draft";
import { activityOutcomes } from "@/lib/schedule/daily-blocks";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { PlanifierDialog, skills } from "./PlannerPrimitives";
import DayRow, { dayRowClass } from "@/components/dashboard/DayRow";
import s from "./ActivityBoard.module.css";
import StageLabel from "./StageLabel";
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
}: ActivityBoardProps) {
  const router = useRouter();
  const progress = usePlannerProgress(preview ? undefined : scheduleId);
  const [selected, setSelected] = useState<string | null>(
    detailOnly ? activities[0]?.id || null : null,
  );
  const activity = activities.find((a) => a.id === selected);
  const selectedSkill = skills[activity?.skill || "reading"] || skills.reading;
  const SelectedIcon = selectedSkill.icon;
  const detailCopy = activity ? studentActivityCopy(activity) : null;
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
  function launch(a: Activity) {
    const previous = progress[a.id];
    if (scheduleId) rememberPlannerActivity(scheduleId, a.id);
    const activityLink = scheduledActivityLink(a, scheduleId);
    if ((!activityLink || a.skill !== "listening") && previous?.href?.startsWith("/") && !previous.href.startsWith("//")) {
      setSelected(null);
      onDetailClose?.();
      router.push(previous.href);
      return;
    }
    if (activityLink) {
      setSelected(null);
      onDetailClose?.();
      const attemptId =
        previous?.resumeAttemptId || previous?.preparedAttemptId;
      router.push(
        attemptId
          ? `${activityLink}&attempt=${encodeURIComponent(attemptId)}`
          : activityLink,
      );
      return;
    }
    if (a.lessonDraft || a.appLink?.startsWith("/")) {
      setSelected(null);
      onDetailClose?.();
    }
    if (a.lessonDraft)
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", {
          detail: {
            ...preparePlannerLesson(a.lessonDraft, a),
            scheduleId,
            activityId: a.id,
          },
        }),
      );
    else if (a.appLink?.startsWith("/"))
      router.push(
        a.skill === "vocabulary" ? vocabularyLaunchLink(a) : a.appLink,
      );
    else setSelected(a.id);
  }
  function launchState(a: Activity) {
    const entry = progress[a.id];
    // Advance preparation alone does not make an activity "started".
    const resumed =
      !!entry &&
      !a.checked &&
      !(entry.preparedAttemptId && !entry.resumeAttemptId);
    const label = resumed
      ? "Reprendre l’activité"
      : entry?.preparedAttemptId
        ? "Commencer l’activité · déjà préparée"
        : scheduledActivityLink(a, scheduleId)
          ? "Ouvrir l’activité"
          : a.appLinkLabel || "Préparer l’activité";
    return { resumed, label };
  }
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
                      <button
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
                      </button>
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
                              <CheckCircle2 size={13} /> Validée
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
        <PlanifierDialog
          wide
          titleIcon={
            <span
              className={s.heroIcon}
              style={
                { "--activity-color": selectedSkill.color } as CSSProperties
              }
            >
              <SelectedIcon size={27} />
            </span>
          }
          title={detailCopy!.heading}
          onClose={() => {
            setSelected(null);
            onDetailClose?.();
          }}
        >
          <div
            className={s.detail}
            style={{ "--activity-color": selectedSkill.color } as CSSProperties}
          >
            <div className={s.detailMeta}>
              <span>{skills[activity.skill]?.label}</span>
              <span>{formatMinutes(activity.minutes)}</span>
              <span>
                <StageLabel stage={activity.learningStage} />
              </span>
              {activity.cefrLevel && (
                <span aria-label={`Niveau ${activity.cefrLevel}`}>
                  {activity.cefrLevel}
                </span>
              )}
            </div>
            {detailCopy!.context && (
              <p className={s.context}>
                <InteractiveText text={detailCopy!.context} />
              </p>
            )}
            {detailCopy!.objective && (
              <p className={s.objective}>
                <InteractiveText text={detailCopy!.objective} />
              </p>
            )}
            <h3>
              <Target size={17} /> <InteractiveText text="Votre mission" />
            </h3>
            <div className={s.mission}>
              {instructionParagraphs(activity.guidance || "").map(
                (paragraph, i) => (
                  <p key={i}>
                    <InteractiveText
                      text={paragraph}
                      contextText={activity.guidance}
                    />
                  </p>
                ),
              )}
            </div>
            {!!activity.focusItems?.length && (
              <ul className={s.chips}>
                {activity.focusItems.map((word, i) => (
                  <li key={i}>
                    <InteractiveText
                      text={word}
                      contextText={activity.guidance}
                    />
                  </li>
                ))}
              </ul>
            )}
            <h3>
              <ListChecks size={17} /> <InteractiveText text="La méthode" />
            </h3>
            {activity.steps?.length ? (
              <ol>
                {activity.steps.map((step, i) => (
                  <li key={i}>
                    <InteractiveText
                      text={step}
                      contextText={activity.guidance}
                    />
                  </li>
                ))}
              </ol>
            ) : (
              <p>Pratiquez cette compétence avec un support de votre choix.</p>
            )}
            <div className={s.outcome}>
              <h3>
                <Flag size={17} />{" "}
                <InteractiveText text="À la fin de l’activité" />
              </h3>
              <p>
                <InteractiveText
                  text={
                    activity.deliverable || activityOutcomes[activity.skill]
                  }
                />
              </p>
            </div>
            {!preview && (
              <div className={s.detailActions}>
                <span>À valider après votre pratique</span>
                {actions(activity, false)}
              </div>
            )}
          </div>
        </PlanifierDialog>
      )}
    </div>
  );
}
