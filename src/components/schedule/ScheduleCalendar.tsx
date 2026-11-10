"use client";
import { useEffect, useState } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Badge from "@/components/ui/Badge";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  CorrectIcon,
  NextIcon,
  PreviousIcon,
  TodayIcon,
  iconSize,
} from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import {
  dailyGoal,
  activitiesFor,
  addDays,
  weekday,
  WEEKDAYS,
  localDate,
} from "@/lib/schedule/planner";
import type { ScheduleDayData } from "./ScheduleView";
import { skills } from "./PlannerPrimitives";
import DayBar from "./DayBar";
import s from "./ScheduleCalendar.module.css";
import t from "@/components/ui/Type.module.css";

/**
 * The Planifier's month (12.13): one glass panel, a quiet grid. Each day is its date, a tick when
 * validated, « Aujourd'hui » for today, and the same competence bar as the week rows.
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
  const maxMinutes = Math.max(
    1,
    ...days.map((d) => activitiesFor(d).reduce((sum, a) => sum + a.minutes, 0)),
  );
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
        <div className={s.titles}>
          <SectionHeading as="span" icon={TodayIcon} tone="flag-1">
            Mois
          </SectionHeading>
          <h2 className={`${t.panelTitle} ${s.title}`}>
            {new Date(`${first}T12:00:00`).toLocaleDateString("fr-FR", {
              month: "long",
              year: "numeric",
            })}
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
          const total = dayActivities.reduce((sum, activity) => sum + activity.minutes, 0);
          return (
            <SurfaceButton
              key={key}
              className={s.day}
              disabled={!day}
              data-outside={key.slice(0, 7) !== month || undefined}
              data-rest={day?.isRestDay || undefined}
              aria-pressed={selectedDate === key}
              aria-current={key === today ? "date" : undefined}
              aria-label={`${key}${day ? `${day.isRestDay ? ", repos" : day.completed ? ", terminée" : dailyGoal(day).met ? ", objectif du jour atteint" : `, ${total} minutes`}${skillNames ? ` · ${skillNames}` : ""}` : ", aucune séance"}`}
              onClick={() => onSelectDate(key)}
            >
              <span className={s.top}>
                <strong className={s.number}>{Number(key.slice(-2))}</strong>
                {day?.completed && <CorrectIcon size={iconSize.sm} aria-hidden="true" />}
              </span>
              {key === today && (
                <span className={s.today}>
                  <Badge>Aujourd’hui</Badge>
                </span>
              )}
              {day && total > 0 && <DayBar day={day} share={Math.min(1, total / maxMinutes)} />}
            </SurfaceButton>
          );
        })}
      </div>
      <p className={t.meta}>Sélectionnez une date pour afficher sa séance.</p>
    </Surface>
  );
}
