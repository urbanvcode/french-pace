// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import { AiIcon, CollapseIcon, DisclosureIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { skills } from "@/lib/skill-appearance";
import type { GeneratedRoadmapPreview } from "@/lib/ai/schedule-prompt";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import s from "./PlanReview.module.css";

/** « Phase 2 : Entraînement » reads as « Entraînement » under its numbered mark. */
const phaseName = (name: string) => name.replace(/^\s*phase\s*\d+\s*[:·.-]\s*/i, "");

const skillLabel = (skill: string) => {
  const id = skillIdOf(skill);
  return id ? skills[id].shortLabel : "Pratique";
};

/**
 * Step 3 of the new programme (wizard): the roadmap's title with its summary folded to two lines,
 * the phases as a numbered stepper whose line draws itself, and the sample session as one bar split
 * by competence. Motion runs once on arrival; reduced motion shows it settled.
 */
export function RoadmapOverview({
  route,
  status,
}: {
  route: GeneratedRoadmapPreview;
  status: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={s.roadmap}>
      <span className={`${t.label} ${s.kicker}`}>
        <AiIcon size={iconSize.sm} aria-hidden="true" /> Votre feuille de route
        <span className={s.status} aria-live="polite">· {status}</span>
      </span>
      <h3 className={t.panelTitle}>{route.title}</h3>
      <p className={`${t.body} ${s.diagnostic}`} data-open={open || undefined}>
        {route.diagnostic}
      </p>
      <div>
        <ControlButton
          variant="quiet"
          icon={open ? <CollapseIcon size={iconSize.md} /> : <DisclosureIcon size={iconSize.md} />}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Réduire" : "Lire la suite"}
        </ControlButton>
      </div>
      <ol className={s.stepper} style={{ "--phase-count": Math.max(1, route.phases.length) } as CSSProperties}>
        {route.phases.map((phase, i) => (
          <li key={i} className={`${s.phase} motion-enter`} style={{ "--motion-order": i + 1 } as CSSProperties}>
            <span className={`${s.number} motion-mark`} aria-hidden="true">
              {i + 1}
            </span>
            <span className={s.phaseName}>
              <span className={s.visuallyHidden}>Phase {i + 1} : </span>
              {phaseName(phase.name)}
            </span>
            {phase.durationWeeks > 0 && (
              <span className={t.label}>
                {phase.durationWeeks} {phase.durationWeeks > 1 ? "semaines" : "semaine"}
              </span>
            )}
            <span className={`${t.meta} ${s.focus}`}>{phase.focus}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function SessionBar({ activities, minutes }: { activities: Activity[]; minutes: number }) {
  const totals = new Map<string, number>();
  for (const a of activities) totals.set(a.skill, (totals.get(a.skill) || 0) + a.minutes);
  const parts = [...totals.entries()];
  const summary = parts
    .map(([skill, m]) => `${skillLabel(skill)} ${formatMinutes(m)}`)
    .join(", ");
  return (
    <div className={s.session}>
      <div className={s.sessionHead}>
        <h3 className={t.panelTitle}>Un aperçu de votre séance</h3>
        <span className={s.sessionTotal}>{formatMinutes(minutes)}</span>
      </div>
      <div className={s.bar} role="img" aria-label={`Répartition de la séance : ${summary}`}>
        {activities.map((a, i) => (
          <span
            key={a.id || i}
            className={`${s.segment} motion-grow`}
            data-skill={skillIdOf(a.skill) ?? "other"}
            style={{ flexGrow: a.minutes, "--motion-order": i } as CSSProperties}
          />
        ))}
      </div>
      <ul className={s.legend} aria-hidden="true">
        {parts.map(([skill, m]) => {
          const id = skillIdOf(skill);
          return (
            <li key={skill}>
              {id ? <SkillMark skill={id} size="sm" /> : null}
              <span>{skillLabel(skill)}</span>
              <span className={s.legendMinutes}>{formatMinutes(m)}</span>
            </li>
          );
        })}
      </ul>
      <span className={t.meta}>Pauses à ajouter librement, hors temps d’étude.</span>
    </div>
  );
}
