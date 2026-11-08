"use client";
import TooltipButton from "@/components/ui/TooltipButton";
import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Leaf,
  Target,
} from "lucide-react";
import { CorrectIcon } from "@/components/ui/icons";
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
    <section className="pl-panel material-panel pl-calendar">
      <header>
        <h2>
          {new Date(`${first}T12:00:00`).toLocaleDateString("fr-FR", {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <div>
          <TooltipButton
            tooltip="Mois précédent"
            className="pl-icon-button"
            aria-label="Mois précédent"
            onClick={() => move(-1)}
          >
            <ChevronLeft size={18} />
          </TooltipButton>
          <TooltipButton
            tooltip="Mois suivant"
            className="pl-icon-button"
            aria-label="Mois suivant"
            onClick={() => move(1)}
          >
            <ChevronRight size={18} />
          </TooltipButton>
        </div>
      </header>
      <div className="pl-month-grid">
        {WEEKDAYS.map((d) => (
          <span className="pl-month-label" key={d}>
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
          const dayColor = skills[daySkills[0]]?.color || "var(--green)";
          const skillNames = daySkills
            .map((skill) => skills[skill]?.label || skill)
            .join(", ");
          return (
            <button
              key={key}
              disabled={!day}
              aria-pressed={selectedDate === key}
              aria-current={key === today ? "date" : undefined}
              aria-label={`${key}${day ? `${day.isRestDay ? ", repos" : day.completed ? ", terminée" : dailyGoal(day).met ? ", objectif du jour atteint" : `, ${day.totalMinutes} minutes`}${skillNames ? ` · ${skillNames}` : ""}` : ", aucune séance"}`}
              onClick={() => onSelectDate(key)}
              className={`${key.slice(0, 7) !== month ? "outside " : ""}${key < today ? "is-past " : ""}${daySkills.length ? "has-activities" : day?.isRestDay ? "is-rest" : ""}`}
              style={{ "--day-color": dayColor } as React.CSSProperties}
            >
              <strong>{Number(key.slice(-2))}</strong>
              {daySkills.length > 0 && (
                <span className="pl-month-skills" aria-hidden="true">
                  {daySkills.slice(0, 3).map((skill) => {
                    const SkillIcon = skills[skill]?.icon;
                    return SkillIcon ? (
                      <i
                        key={skill}
                        style={
                          {
                            "--skill-color": skills[skill].color,
                          } as React.CSSProperties
                        }
                      >
                        <SkillIcon size={10} />
                      </i>
                    ) : null;
                  })}
                </span>
              )}
              <span className="pl-month-status">
                {day?.completed ? (
                  <CorrectIcon size={13} />
                ) : day && !day.isRestDay && dailyGoal(day).met ? (
                  <Target size={13} />
                ) : day?.isRestDay ? (
                  <Leaf size={13} />
                ) : day ? (
                  `${day.totalMinutes} min`
                ) : (
                  ""
                )}
              </span>
            </button>
          );
        })}
      </div>
      <p className="pl-muted">
        Sélectionnez une date pour afficher ses activités ci-dessous.
      </p>
    </section>
  );
}
