// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState, type CSSProperties } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SectionHeading from "@/components/ui/SectionHeading";
import SelectionGlide, { selectionFallback } from "@/components/ui/SelectionGlide";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  CorrectIcon,
  MilestoneIcon,
  MonthIcon,
  NextIcon,
  PreviousIcon,
  RestDayIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  dailyGoal,
  activitiesFor,
  addDays,
  weekday,
  WEEKDAYS,
  localDate,
} from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import type { ScheduleDayData } from "./ScheduleView";
import { skills } from "./PlannerPrimitives";
import s from "./ScheduleCalendar.module.css";
import t from "@/components/ui/Type.module.css";

const monthName = (first: string) => {
  const name = new Date(`${first}T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/**
 * The Planifier's month (12.13c, the study app's grid in the new language): each day is its date,
 * up to three competence marks and its minutes, or a tick once validated, a target once the day's
 * goal is reached, a leaf on a rest day. Days outside the month are faint, today is marked under
 * its date, and the selected day's outline glides from cell to cell.
 */
export default function ScheduleCalendar({
  days,
  selectedDate,
  onSelectDate,
}: {
  days: ScheduleDayData[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}) {
  const [month, setMonth] = useState(selectedDate.slice(0, 7));
  useEffect(() => setMonth(selectedDate.slice(0, 7)), [selectedDate]);
  const today = localDate();
  const first = `${month}-01`;
  const gridStart = addDays(first, 1 - weekday(first));
  const map = new Map(days.map((d) => [d.dateKey, d]));
  function move(offset: number) {
    const d = new Date(`${first}T12:00:00`);
    d.setMonth(d.getMonth() + offset);
    setMonth(localDate(d).slice(0, 7));
  }
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={`${s.panel} motion-enter`}
      style={{ "--motion-order": 1 } as CSSProperties}
      data-part="calendar"
      aria-label="Mois"
    >
      <header className={s.head}>
        <div className={s.titles}>
          <SectionHeading as="span" icon={MonthIcon} tone="flag-1">
            Votre mois
          </SectionHeading>
          <h2 className={`${t.panelTitle} ${s.title}`}>
            {monthName(first)}
          </h2>
        </div>
        <ControlGroup aria-label="Mois">
          <ControlButton
            variant="icon"
            tooltip="Mois précédent"
            aria-label="Mois précédent"
            onClick={() => move(-1)}
          >
            <PreviousIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton
            variant="icon"
            tooltip="Mois suivant"
            aria-label="Mois suivant"
            onClick={() => move(1)}
          >
            <NextIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
      </header>
      <div className={s.labels} aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <span className={s.label} key={d}>
            {d}
          </span>
        ))}
      </div>
      <div className={s.grid} data-part="month-grid" key={month}>
        {Array.from({ length: 42 }, (_, i) => {
          const key = addDays(gridStart, i);
          const day = map.get(key);
          const dayActivities = day ? activitiesFor(day) : [];
          const daySkills = [...new Set(dayActivities.map((activity) => activity.skill))];
          const skillNames = daySkills.map((skill) => skills[skill]?.label || skill).join(", ");
          const total = dayActivities.reduce((sum, activity) => sum + activity.minutes, 0);
          const goalMet = !!day && !day.isRestDay && !day.completed && total > 0 && dailyGoal(day).met;
          const state = !day
            ? "none"
            : day.isRestDay || !total
              ? "rest"
              : day.completed
                ? "done"
                : key < today
                  ? "past"
                  : "open";
          return (
            <SurfaceButton
              key={key}
              className={`${s.day} ${selectionFallback}`}
              disabled={!day}
              data-part="month-day"
              data-state={state}
              data-outside={key.slice(0, 7) !== month || undefined}
              aria-pressed={selectedDate === key}
              aria-current={key === today ? "date" : undefined}
              aria-label={`${key}${day ? `${day.isRestDay ? ", repos" : day.completed ? ", terminée" : goalMet ? ", objectif du jour atteint" : `, ${total} minutes`}${skillNames ? ` · ${skillNames}` : ""}` : ", aucune séance"}`}
              onClick={() => onSelectDate(key)}
            >
              <strong className={s.number}>{Number(key.slice(-2))}</strong>
              {daySkills.length > 0 && (
                <span className={s.marks} aria-hidden="true">
                  {daySkills.slice(0, 3).map((skill) => {
                    const id = skillIdOf(skill);
                    return id ? <SkillMark key={skill} skill={id} size="sm" className={s.mark} /> : null;
                  })}
                </span>
              )}
              <span className={s.status}>
                {state === "done" ? (
                  <CorrectIcon size={iconSize.sm} aria-hidden="true" />
                ) : goalMet ? (
                  <MilestoneIcon size={iconSize.sm} aria-hidden="true" />
                ) : state === "rest" ? (
                  <RestDayIcon size={iconSize.sm} aria-hidden="true" />
                ) : day ? (
                  `${total} min`
                ) : (
                  ""
                )}
              </span>
            </SurfaceButton>
          );
        })}
        <SelectionGlide watch={`${month}:${selectedDate}`} />
      </div>
      <p className={t.meta}>Sélectionnez une date pour afficher ses activités ci-dessous.</p>
    </Surface>
  );
}
