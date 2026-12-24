// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SkillMark from "@/components/ui/SkillMark";
import TickBloom from "@/components/ui/TickBloom";
import { ContinueIcon, CorrectIcon, FlagIcon, PlayIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { activityOutcomes } from "@/lib/schedule/daily-blocks";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { instructionParagraphs, studentActivityCopy } from "@/lib/schedule/student-copy";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import { skillColors, skills } from "@/lib/skill-appearance";
import StageLabel from "./StageLabel";
import s from "./ActivityDetail.module.css";

const upper = (text: string) => text.charAt(0).toLocaleUpperCase("fr") + text.slice(1);

/** « Répéter : dites… » and « Écoutez pour… »: the verb says what to do, so it leads. */
function Step({ text, activity }: { text: string; activity: Activity }) {
  const named = text.match(/^(\p{L}[\p{L} ’'-]{1,24}?)\s*:\s+(.+)$/su);
  const [, verb, rest] = named ?? text.match(/^(\p{L}+ez)(\s.+)$/su) ?? [];
  return (
    <span>
      {verb && <b data-named={!!named || undefined}>{verb}</b>}
      <InteractiveText text={named ? upper(rest) : (rest ?? text)} contextText={activity.guidance} />
    </span>
  );
}

/**
 * An activity's window (22 Dec 2026), shared by home, the Planifier and its lists. On one side what it
 * is, in its colour, with the way in; on the other what you will do, from the mission along the method
 * to what you will have made. Words keep their hover and cards.
 */
export default function ActivityDetail({
  activity,
  launch,
  pending,
  preview,
  onLaunch,
  onToggle,
  onClose,
}: {
  activity: Activity;
  launch: { resumed: boolean; label: string };
  pending?: boolean;
  /** The wizard's draft: nothing to start or tick yet. */
  preview?: boolean;
  onLaunch: () => void;
  onToggle?: () => void;
  onClose: () => void;
}) {
  const skill = skillIdOf(activity.skill) ?? "reading";
  const { heading, context, objective } = studentActivityCopy(activity);
  const [lead, ...more] = instructionParagraphs(activity.guidance || "");
  const word = activity.checked ? "Revoir" : launch.resumed ? "Reprendre" : "Commencer";
  const Go = activity.checked ? ContinueIcon : launch.resumed ? RestartIcon : PlayIcon;
  const steps = activity.steps?.length ? activity.steps : ["Pratiquez cette compétence avec un support de votre choix."];
  // Marking it done blooms once on the button, as a card's tick does.
  const [blooms, setBlooms] = useState(0);
  const was = useRef(!!activity.checked);
  useEffect(() => {
    if (activity.checked && !was.current) setBlooms((count) => count + 1);
    was.current = !!activity.checked;
  }, [activity.checked]);
  return (
    <Dialog open closeButton label={heading} title={heading} size="large" className={s.window} onClose={onClose}>
      <div className={s.sides} data-part="activity-detail" style={{ "--tone": skillColors[skill] } as CSSProperties}>
        <section className={s.what} data-part="detail-head" data-tint={skill} data-done={activity.checked || undefined}>
          <p className={s.kind}>
            <SkillMark skill={skill} size="md" />
            <span>
              <b>{skills[skill].label}</b>
              <small>{[activity.checked && "Terminée", formatMinutes(activity.minutes), activity.cefrLevel && `niveau ${activity.cefrLevel}`].filter(Boolean).join(" · ")}</small>
            </span>
          </p>
          <h2>
            <InteractiveText text={heading} />
          </h2>
          {(context || objective) && (
            <p className={s.about}>
              <InteractiveText text={[context, objective].filter(Boolean).join(" ")} />
            </p>
          )}
          <div className={s.picture}>
            <SkillDrawing skill={skill} />
          </div>
          {!preview && (
            <footer className={s.doing}>
              <ControlButton variant="primary" size="row" icon={<Go size={iconSize.md} aria-hidden="true" />} aria-label={launch.label} onClick={onLaunch}>
                {word}
              </ControlButton>
              {onToggle && (
                <span className={s.mark}>
                  <ControlButton
                    variant="quiet"
                    size="row"
                    icon={activity.checked ? <RestartIcon size={iconSize.md} aria-hidden="true" /> : <CorrectIcon size={iconSize.md} aria-hidden="true" />}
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
            </footer>
          )}
        </section>
        <section className={s.how} tabIndex={0} aria-label="Ce que vous allez faire" data-part="detail-how">
          <h3 className={s.unseen}>Votre mission</h3>
          {activity.learningStage && (
            <span className={s.stage}>
              <StageLabel stage={activity.learningStage} />
            </span>
          )}
          {lead && (
            <p className={s.lead}>
              <InteractiveText text={lead} contextText={activity.guidance} />
            </p>
          )}
          {more.map((paragraph) => (
            <p key={paragraph} className={s.more}>
              <InteractiveText text={paragraph} contextText={activity.guidance} />
            </p>
          ))}
          {!!activity.focusItems?.length && !(activity.skill === "vocabulary" && activity.learningStage === "recall") && (
            <ul className={s.words} aria-label="Mots et expressions" data-part="detail-focus">
              {activity.focusItems.map((item) => (
                <li key={item}>
                  <InteractiveText text={item} contextText={activity.guidance} />
                </li>
              ))}
            </ul>
          )}
          <h3 className={s.unseen}>La méthode</h3>
          <ol className={s.way}>
            {steps.map((step, index) => (
              <li key={step} className="motion-enter" style={{ "--motion-order": index + 2 } as CSSProperties}>
                <i aria-hidden="true" />
                <Step text={step} activity={activity} />
              </li>
            ))}
          </ol>
          <div className={`${s.end} motion-enter`} style={{ "--motion-order": steps.length + 2 } as CSSProperties}>
            <i aria-hidden="true">
              <FlagIcon size={iconSize.md} />
            </i>
            <div>
              <h3>À la fin de l’activité</h3>
              <p>
                <InteractiveText text={activity.deliverable || activityOutcomes[activity.skill]} />
              </p>
            </div>
          </div>
        </section>
      </div>
    </Dialog>
  );
}
