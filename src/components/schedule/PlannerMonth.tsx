// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { MilestoneIcon, RestDayIcon, iconSize } from "@/components/ui/icons";
import { formatMinutes } from "@/lib/schedule/planner";
import { skillColors } from "@/lib/skill-appearance";
import { at, longDate, many, say, skillOf, type Day } from "./planner-parts";
import s from "./Planner.module.css";

const WEEKDAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

/** A month at a glance: what each day trains, and what is done. */
export default function PlannerMonth({ days, month, chosen, today, end, onDay }: { days: Map<string, Day>; month: string; chosen?: string; today: string; end: string; onDay: (key: string) => void }) {
  const first = at(`${month}-01`);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return (
    <div className={s.month} data-part="calendar" role="group" aria-label={say(`${month}-01`, { month: "long", year: "numeric" })}>
      {WEEKDAYS.map((name) => (
        <span key={name} className={s.monthName} aria-hidden="true">
          {name}
        </span>
      ))}
      {Array.from({ length: lead }, (_, index) => (
        <span key={`lead-${index}`} aria-hidden="true" />
      ))}
      {Array.from({ length: count }, (_, index) => {
        const key = `${month}-${String(index + 1).padStart(2, "0")}`;
        const day = days.get(key);
        const body = (
          <>
            <b>{index + 1}</b>
            {key === end ? (
              <MilestoneIcon size={iconSize.md} aria-hidden="true" />
            ) : day?.rest ? (
              <RestDayIcon size={iconSize.sm} aria-hidden="true" />
            ) : (
              <span className={s.dots}>
                {day?.activities.map((activity) => (
                  <i key={activity.id} data-done={activity.checked || undefined} style={{ "--tone": skillColors[skillOf(activity)] } as CSSProperties} />
                ))}
              </span>
            )}
          </>
        );
        return day ? (
          <SurfaceButton key={key} className={s.date} data-part="month-day" aria-current={key === today ? "date" : undefined} data-today={key === today || undefined} data-past={key < today || undefined} aria-pressed={key === chosen} aria-label={`${longDate(key)} : ${day.rest ? "repos" : `${many(day.activities.length, "activité")}, ${formatMinutes(day.total)}`}`} onClick={() => onDay(key)}>
            {body}
          </SurfaceButton>
        ) : (
          <span key={key} className={s.date} data-empty>
            {body}
          </span>
        );
      })}
    </div>
  );
}
