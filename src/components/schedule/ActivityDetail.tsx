"use client";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import {
  CorrectIcon,
  FlagIcon,
  MilestoneIcon,
  PlayIcon,
  RestartIcon,
  ReviewNextIcon,
  iconSize,
} from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import { DialogActions } from "./PlannerPrimitives";
import StageLabel from "./StageLabel";
import t from "@/components/ui/Type.module.css";
import s from "./ActivityDetail.module.css";

/**
 * An activity's popup (12.13), shared by home and the Planifier: one meta line, the mission as the
 * lead, the method as a clean list, what it ends with as a quiet row, and a labelled « Commencer »
 * with « Marquer comme fait » beside it. Words keep their hover and cards.
 */
export default function ActivityDetail({
  activity,
  skillLabel,
  context,
  objective,
  paragraphs,
  outcome,
  launch,
  pending,
  preview,
  onLaunch,
  onToggle,
}: {
  activity: Activity;
  skillLabel: string;
  context?: string;
  objective?: string;
  paragraphs: string[];
  outcome: string;
  launch: { resumed: boolean; label: string };
  pending?: boolean;
  preview?: boolean;
  onLaunch: () => void;
  onToggle?: () => void;
}) {
  const id = skillIdOf(activity.skill);
  // The popup is one activity of one competence: its headings take that colour.
  const tone = id || "flag-1";
  return (
    <div className={s.detail} data-part="activity-detail">
      <p className={`${t.meta} ${s.meta}`}>
        {id && <SkillMark skill={id} size="sm" />}
        <span>{skillLabel}</span>
        <span aria-hidden="true">·</span>
        <span>{formatMinutes(activity.minutes)}</span>
        {activity.learningStage && (
          <>
            <span aria-hidden="true">·</span>
            <StageLabel stage={activity.learningStage} />
          </>
        )}
        {activity.cefrLevel && (
          <>
            <span aria-hidden="true">·</span>
            <span aria-label={`Niveau ${activity.cefrLevel}`}>{activity.cefrLevel}</span>
          </>
        )}
      </p>
      {(context || objective) && (
        <p className={t.meta}>
          <InteractiveText text={[context, objective].filter(Boolean).join(" ")} />
        </p>
      )}
      <section className={s.section}>
        <SectionHeading as="h3" icon={MilestoneIcon} tone={tone}>
          Votre mission
        </SectionHeading>
        <div className={s.mission}>
          {paragraphs.map((paragraph, i) => (
            <p key={i} className={s.lead}>
              <InteractiveText text={paragraph} contextText={activity.guidance} />
            </p>
          ))}
        </div>
        {!!activity.focusItems?.length && (
          <ul className={s.words} aria-label="Mots et expressions">
            {activity.focusItems.map((word, i) => (
              <li key={i}>
                <Badge>
                  <InteractiveText text={word} contextText={activity.guidance} />
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={s.section}>
        <SectionHeading as="h3" icon={ReviewNextIcon} tone={tone}>
          La méthode
        </SectionHeading>
        {activity.steps?.length ? (
          <ol className={s.steps}>
            {activity.steps.map((step, i) => (
              <li key={i} className={t.body}>
                <InteractiveText text={step} contextText={activity.guidance} />
              </li>
            ))}
          </ol>
        ) : (
          <p className={t.body}>Pratiquez cette compétence avec un support de votre choix.</p>
        )}
      </section>
      <section className={`${s.section} ${s.outcome}`}>
        <SectionHeading as="h3" icon={FlagIcon} tone={tone}>
          À la fin de l’activité
        </SectionHeading>
        <p className={t.meta}>
          <InteractiveText text={outcome} />
        </p>
      </section>
      {!preview && (
        <DialogActions>
          {onToggle && (
            <ControlButton
              variant="secondary"
              size="row"
              icon={activity.checked ? <RestartIcon size={iconSize.md} /> : <CorrectIcon size={iconSize.md} />}
              aria-label={`${activity.checked ? "Décocher" : "Terminer"} : ${activity.title}`}
              aria-pressed={!!activity.checked}
              disabled={pending}
              onClick={onToggle}
            >
              {activity.checked ? "Annuler la validation" : "Marquer comme fait"}
            </ControlButton>
          )}
          <ControlButton
            variant="primary"
            size="row"
            icon={launch.resumed ? <RestartIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
            aria-label={launch.label}
            onClick={onLaunch}
          >
            {launch.resumed ? "Reprendre" : "Commencer"}
          </ControlButton>
        </DialogActions>
      )}
    </div>
  );
}
