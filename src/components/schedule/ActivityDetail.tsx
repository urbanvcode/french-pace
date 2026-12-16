// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import TickBloom from "@/components/ui/TickBloom";
import ControlButton from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import {
  CorrectIcon,
  DurationIcon,
  FlagIcon,
  LevelIcon,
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
 * An activity's popup (12.13, reworked 12.13c), shared by home and the Planifier: a head tinted in
 * the activity's competence (its mark, time, stage, level), the mission as the lead with its words
 * and grammar point as readable chips, the method as numbered steps, what it ends with as a closing
 * line, and « Marquer comme fait » (blooms once) with a labelled « Commencer ». Words keep their
 * hover and cards. The sections arrive in order.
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
  // The popup is one activity of one competence: its head and headings take that colour.
  const tone = id || "flag-1";
  // Marking it done blooms once on the button, as a card's tick does.
  const [blooms, setBlooms] = useState(0);
  const was = useRef(!!activity.checked);
  useEffect(() => {
    if (activity.checked && !was.current) setBlooms((count) => count + 1);
    was.current = !!activity.checked;
  }, [activity.checked]);
  return (
    <div className={s.detail} data-part="activity-detail">
      <div className={`${s.head} motion-enter`} data-tint={id || undefined} data-part="detail-head">
        {id && <SkillMark skill={id} size="md" />}
        <div className={s.headText}>
          <span className={`${t.label} ${s.skill}`}>{skillLabel}</span>
          <span className={s.marks}>
            <Badge icon={<DurationIcon size={iconSize.sm} aria-hidden="true" />}>{formatMinutes(activity.minutes)}</Badge>
            {activity.learningStage && (
              <Badge>
                <StageLabel stage={activity.learningStage} />
              </Badge>
            )}
            {activity.cefrLevel && (
              <Badge icon={<LevelIcon size={iconSize.sm} aria-hidden="true" />} aria-label={`Niveau ${activity.cefrLevel}`}>
                {activity.cefrLevel}
              </Badge>
            )}
          </span>
        </div>
      </div>
      {(context || objective) && (
        <p className={`${t.meta} motion-enter`} style={{ "--motion-order": 1 } as CSSProperties}>
          <InteractiveText text={[context, objective].filter(Boolean).join(" ")} />
        </p>
      )}
      <section className={`${s.section} motion-enter`} style={{ "--motion-order": 2 } as CSSProperties}>
        <SectionHeading as="h3" icon={MilestoneIcon} tone={tone}>
          Votre mission
        </SectionHeading>
        <div className={s.mission}>
          {paragraphs.map((paragraph, i) => (
            <p key={i} className={i === 0 ? s.lead : t.body}>
              <InteractiveText text={paragraph} contextText={activity.guidance} />
            </p>
          ))}
        </div>
        {!!activity.focusItems?.length && (
          <ul className={s.words} aria-label="Mots et expressions" data-part="detail-focus">
            {activity.focusItems.map((word, i) => (
              <li key={i}>
                <Badge tone="word" size="large" className={s.focus} data-skill={id || undefined}>
                  <span className={s.dot} aria-hidden="true" />
                  <InteractiveText text={word} contextText={activity.guidance} />
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={`${s.section} motion-enter`} style={{ "--motion-order": 3 } as CSSProperties}>
        <SectionHeading as="h3" icon={ReviewNextIcon} tone={tone}>
          La méthode
        </SectionHeading>
        {activity.steps?.length ? (
          <ol className={s.steps} data-tint={id || undefined}>
            {activity.steps.map((step, i) => (
              <li key={i} className={s.step}>
                <span className={s.stepMark} aria-hidden="true">
                  {i + 1}
                </span>
                <span className={t.body}>
                  <InteractiveText text={step} contextText={activity.guidance} />
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={t.body}>Pratiquez cette compétence avec un support de votre choix.</p>
        )}
      </section>
      <section className={`${s.section} ${s.outcome} motion-enter`} style={{ "--motion-order": 4 } as CSSProperties}>
        <SectionHeading as="h3" icon={FlagIcon} tone={tone}>
          À la fin de l’activité
        </SectionHeading>
        <p className={`${t.body} ${s.outcomeText}`}>
          <InteractiveText text={outcome} />
        </p>
      </section>
      {!preview && (
        <DialogActions>
          {onToggle && (
            <span className={s.toggle}>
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
            <TickBloom trigger={blooms} />
            </span>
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
