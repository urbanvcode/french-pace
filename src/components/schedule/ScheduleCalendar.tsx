"use client";
import { useEffect, useState } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  CorrectIcon,
  MilestoneIcon,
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

/** The Planifier's month (12.13): one glass panel, a day per cell, its competences as marks. */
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
      className={s.panel}
      data-part="calendar"
      aria-label="Mois"
    >
      <header className={s.head}>
        <h2 className={s.title}>
          {new Date(`${first}T12:00:00`).toLocaleDateString("fr-FR", {
            month: "long",
            year: "numeric",
          })}
        </h2>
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
      <div className={s.grid} data-part="month-grid">
        {WEEKDAYS.map((d) => (
          <span className={s.label} key={d}>
            {d}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const key = addDays(gridStart, i);
          const day = map.get(key);
          const dayActivities = day ? activitiesFor(day) : [];
          const daySkills = [
            ...new Set(dayActivities.map((activity) => activity.skill)),
          ];
          const skillNames = daySkills
            .map((skill) => skills[skill]?.label || skill)
            .join(", ");
          return (
            <SurfaceButton
              key={key}
              className={s.day}
              disabled={!day}
              data-outside={key.slice(0, 7) !== month || undefined}
              data-past={key < today || undefined}
              data-rest={day?.isRestDay || undefined}
              aria-pressed={selectedDate === key}
              aria-current={key === today ? "date" : undefined}
              aria-label={`${key}${day ? `${day.isRestDay ? ", repos" : day.completed ? ", terminée" : dailyGoal(day).met ? ", objectif du jour atteint" : `, ${day.totalMinutes} minutes`}${skillNames ? ` · ${skillNames}` : ""}` : ", aucune séance"}`}
              onClick={() => onSelectDate(key)}
            >
              <strong className={s.number}>{Number(key.slice(-2))}</strong>
              {daySkills.length > 0 && (
                <span className={s.marks} data-part="month-skills" aria-hidden="true">
                  {daySkills.slice(0, 3).map((skill) => {
                    const id = skillIdOf(skill);
                    return id ? <SkillMark key={skill} skill={id} size="sm" /> : null;
                  })}
                </span>
              )}
              <span className={s.state}>
                {day?.completed ? (
                  <CorrectIcon size={iconSize.sm} />
                ) : day && !day.isRestDay && dailyGoal(day).met ? (
                  <MilestoneIcon size={iconSize.sm} />
                ) : day?.isRestDay ? (
                  <RestDayIcon size={iconSize.sm} />
                ) : day ? (
                  `${day.totalMinutes} min`
                ) : (
                  ""
                )}
              </span>
            </SurfaceButton>
          );
        })}
      </div>
      <span className={s.note}>
        Sélectionnez une date pour afficher ses activités ci-dessous.
      </span>
    </Surface>
  );
}
