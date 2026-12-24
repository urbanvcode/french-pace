// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import { ActivityCards } from "@/components/schedule/PlannerPrimitives";
import { useActivityLaunch } from "@/components/schedule/use-activity-launch";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import PieceRing from "@/components/ui/PieceRing";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TickBloom from "@/components/ui/TickBloom";
import { CorrectIcon, InfoIcon, PlanIcon, PlannerIcon, PlayIcon, RestDayIcon, RestartIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import type { HomePlanPreview } from "@/lib/dashboard-summary";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import s from "./Dashboard.module.css";

export type Step = HomePlanPreview["activities"][number];

export const skillOf = (step: Step): SkillId => (Object.hasOwn(skills, String(step.source.skill)) ? (step.source.skill as SkillId) : "reading");
const activityOf = (step: Step) =>
  ({ ...step.source, id: step.id, title: step.title, guidance: step.description, minutes: step.minutes || 0, checked: step.checked, appLink: step.href, appLinkLabel: step.linkLabel }) as Activity;

/** The day as a path: what is done, where you are, what follows. Choosing a step opens it below. */
function DayPath({ steps, open, arrived, ticked, onOpen }: { steps: Step[]; open: number; arrived: boolean; ticked: { id: string; count: number }; onOpen: (id: string) => void }) {
  const done = steps.filter((step) => step.checked).length;
  return (
    <div className={s.road} style={{ "--steps": steps.length, "--done": Math.min(done, steps.length - 1), "--open": open } as CSSProperties}>
      {/* It sets off from the far end of the road, in the French colours. */}
      {open >= 0 && <span className={s.ring} data-far={arrived ? undefined : open < steps.length / 2 ? "end" : "start"} aria-hidden="true" />}
      <ol className={s.path} aria-label={`Les étapes du jour : ${done} sur ${steps.length} terminée${done > 1 ? "s" : ""}`}>
        {steps.map((step, index) => {
          const skill = skillOf(step);
          const Icon = step.checked ? CorrectIcon : skillIcons[skill];
          return (
            <li key={step.id} style={{ "--motion-order": index } as CSSProperties}>
              <SurfaceButton
                className={s.step}
                style={{ "--tone": skillColors[skill] } as CSSProperties}
                data-open={index === open || undefined}
                data-done={step.checked || undefined}
                aria-current={index === open ? "step" : undefined}
                aria-label={`${step.title}, ${formatMinutes(step.minutes || 0)}${step.checked ? ", terminée" : ""}`}
                onClick={() => onOpen(step.id)}
              >
                <span className={s.dot}>
                  <Icon size={iconSize.lg} aria-hidden="true" className={step.checked ? "motion-mark" : ""} />
                  <TickBloom trigger={ticked.id === step.id ? ticked.count : 0} />
                </span>
                <span className={s.stepName}>{skills[skill].shortLabel}</span>
              </SurfaceButton>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** « Repérez le décor… »: the verb says what to do, so it leads. Text that opens otherwise stays plain. */
function Task({ text }: { text: string }) {
  const [, verb, rest] = text.match(/^(\p{L}+ez|\p{L}+(?= :))(.*)$/su) ?? [];
  return (
    <span>
      {verb && <b>{verb}</b>}
      <French text={verb ? rest : text} />
    </span>
  );
}

/**
 * The learner's day on one card: the path, then the one activity in front of them. It leads with the
 * next one; any other step opens in its place. Launching, resuming and the method are the Planifier's.
 */
export default function DayCard({
  plan,
  steps,
  open,
  arrived,
  onOpen,
  busy,
  error,
  ticked,
  finishes,
  onToggle,
}: {
  plan: HomePlanPreview;
  steps: Step[];
  /** The step shown below the path; -1 when the day is done and none is chosen. */
  open: number;
  /** False while the page still wears the French colours, on its way to the open step. */
  arrived: boolean;
  onOpen: (id: string) => void;
  busy: boolean;
  error: string;
  /** The last step ticked here, and how many were: its dot blooms. */
  ticked: { id: string; count: number };
  /** How many times the day was finished here: each plays its moment once. */
  finishes: number;
  onToggle: (id: string) => void;
}) {
  const [method, setMethod] = useState<string | null>(null);
  const { launch, launchState } = useActivityLaunch({ scheduleId: plan.scheduleId, onDetails: (activity) => setMethod(activity.id) });
  const card = useRef<HTMLElement>(null);
  const step = steps[open];
  const skill = step && skillOf(step);
  const activity = step && activityOf(step);
  const first = open === steps.findIndex((item) => !item.checked);
  const tasks = ((step?.source.steps as string[] | undefined) ?? []).slice(0, 3);
  const shown = steps.find((item) => item.id === method);
  const canSave = !!plan.scheduleId && !!plan.dateKey;
  // The tick's own button has left with its activity: the keyboard goes on from the next one.
  useEffect(() => {
    if (ticked.count) card.current?.querySelector<HTMLElement>("[data-lead]")?.focus({ preventScroll: true });
  }, [ticked.count]);
  const { resumed } = activity ? launchState(activity) : { resumed: false };
  const start = step?.checked ? "Revoir" : resumed ? "Reprendre" : "Commencer";
  return (
    <section ref={card} className={`${s.card} motion-enter`} aria-label="Programme du jour" style={{ "--motion-order": 1, "--home-tone": arrived && skill ? skillColors[skill] : "var(--tint-flag-a)" } as CSSProperties}>
      {steps.length > 0 && <DayPath steps={steps} open={open} arrived={arrived} ticked={ticked} onOpen={onOpen} />}
      {step && activity && skill ? (
        <div className={`${s.stage} motion-step-forward`} key={step.id}>
          <div className={s.stageMain}>
            <span className={s.over}>
              <b>{step.checked ? "Terminé" : first ? "Maintenant" : "Plus tard"}</b>
              {skills[skill].label} · {formatMinutes(step.minutes || 0)}
            </span>
            <h2>
              <French text={studentActivityCopy(activity).heading} />
            </h2>
            <div className={s.stageActions}>
              <ControlButton
                size="row"
                variant="primary"
                data-lead
                aria-label={`${start} : ${step.title}`}
                icon={start === "Commencer" ? <PlayIcon size={iconSize.md} aria-hidden="true" /> : <RestartIcon size={iconSize.md} aria-hidden="true" />}
                onClick={() => launch(activity)}
              >
                {start}
              </ControlButton>
              {canSave && (
                <ControlButton
                  variant="icon"
                  size="row"
                  tooltip={step.checked ? "Annuler la validation" : "Valider après votre pratique"}
                  aria-label={`${step.checked ? "Décocher" : "Terminer"} : ${step.title}`}
                  aria-pressed={step.checked}
                  disabled={busy}
                  onClick={() => onToggle(step.id)}
                >
                  <CorrectIcon size={iconSize.md} aria-hidden="true" />
                </ControlButton>
              )}
              <ControlButton variant="icon" size="row" tooltip="Voir les consignes et la méthode" aria-label={`Voir les consignes : ${step.title}`} onClick={() => setMethod(step.id)}>
                <InfoIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
              <ControlLink href="/schedule" variant="icon" size="row" tooltip="Ouvrir le Planifier">
                <PlannerIcon size={iconSize.md} aria-hidden="true" />
              </ControlLink>
            </div>
          </div>
          <div className={s.scene}>
            <SkillDrawing skill={skill} />
            {tasks.length > 0 && (
              <ul className={s.tasks} aria-label="Ce que vous allez faire">
                {tasks.map((task, index) => (
                  <li key={task} className="motion-enter" style={{ "--motion-order": index + 4 } as CSSProperties}>
                    <Task text={task} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className={`${s.calm} motion-step-forward`}>
          {steps.length > 0 && (
            // The day just finished closes its ring, one piece for each activity; found finished, it is closed.
            <PieceRing key={finishes} size="md" play={finishes > 0} pieces={steps.map(() => "done")}><CorrectIcon size={iconSize.xl} aria-hidden="true" /></PieceRing>
          )}
          {!steps.length && <span className={s.calmMark}>
            {plan.state === "none" ? <PlannerIcon size={iconSize.xl} aria-hidden="true" /> : <RestDayIcon size={iconSize.xl} aria-hidden="true" />}
          </span>}
          <div>
            <h2>{steps.length ? "Programme terminé. Bravo." : plan.title}</h2>
            <p>
              {steps.length
                ? `${steps.length} activité${steps.length > 1 ? "s" : ""}, ${formatMinutes(steps.reduce((sum, item) => sum + (item.minutes || 0), 0))} de français. Touchez une étape pour la revoir.`
                : plan.description}
            </p>
          </div>
          <ControlLink href="/schedule" size="comfortable" data-lead icon={plan.state === "none" ? <PlanIcon size={iconSize.md} aria-hidden="true" /> : <PlannerIcon size={iconSize.md} aria-hidden="true" />}>
            {plan.state === "none" ? "Créer mon programme" : "Voir la suite"}
          </ControlLink>
        </div>
      )}
      {error && (
        <p role="alert" className={s.problem}>
          <WarningIcon size={iconSize.md} aria-hidden="true" />
          {error}
        </p>
      )}
      {shown && (
        <ActivityCards detailOnly scheduleId={plan.scheduleId} activities={[activityOf(shown)]} pending={busy} onToggle={canSave ? () => onToggle(shown.id) : undefined} onDetailClose={() => setMethod(null)} />
      )}
    </section>
  );
}
