// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import { activitiesFor, type PlannerDay } from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import s from "./DayBar.module.css";

/**
 * A day's time by competence (12.13): one empty track that fills, in each competence's colour, as
 * its activities are done. The week rows and the month share it. `share` sets its width against the
 * longest day around it.
 */
export default function DayBar({ day, share = 1 }: { day: PlannerDay & { completed: boolean }; share?: number }) {
  const list = activitiesFor(day);
  const skills = [...new Set(list.map((a) => a.skill))];
  if (!list.length) return null;
  return (
    <span className={s.bar} data-part="day-time" aria-hidden="true" style={{ "--day-share": share } as CSSProperties}>
      {skills.map((key) => {
        const planned = list.filter((a) => a.skill === key).reduce((sum, a) => sum + a.minutes, 0);
        const done = day.completed
          ? planned
          : list.filter((a) => a.skill === key && a.checked).reduce((sum, a) => sum + a.minutes, 0);
        const id = skillIdOf(key);
        return (
          <span
            key={key}
            className={s.segment}
            style={
              {
                flexGrow: planned,
                "--segment-colour": id ? `var(--skill-${id})` : "var(--action-tone)",
                "--validated-share": planned ? done / planned : 0,
              } as CSSProperties
            }
          />
        );
      })}
    </span>
  );
}
