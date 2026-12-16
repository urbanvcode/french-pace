// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import type { CSSProperties } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SectionHeading from "@/components/ui/SectionHeading";
import SelectionGlide, { selectionFallback } from "@/components/ui/SelectionGlide";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CorrectIcon, NextIcon, PreviousIcon, RestDayIcon, WeekIcon, iconSize } from "@/components/ui/icons";
import { activitiesFor, formatMinutes, weekday, WEEKDAYS } from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import DayBar from "./DayBar";
import { skills } from "./PlannerPrimitives";
import type { ScheduleDayData } from "./ScheduleView";
import t from "@/components/ui/Type.module.css";
import s from "./ScheduleWeekStrip.module.css";

/**
 * « Semaine n » (12.13c, the study app's week in the new language): seven day tiles with the day,
 * its date, its time (a tick once validated, a leaf on a rest day) and its competences. Today is
 * marked under its date; the selected day's outline glides from tile to tile; the day's time by
 * competence fills as it is validated.
 */
export default function ScheduleWeekStrip({
  week,
  weekDays,
  today,
  selectedDate,
  canPrevious,
  canNext,
  onShift,
  onSelect,
}: {
  week: number;
  weekDays: ScheduleDayData[];
  today: string;
  selectedDate?: string;
  canPrevious: boolean;
  canNext: boolean;
  onShift: (offset: number) => void;
  onSelect: (dateKey: string) => void;
}) {
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={`${s.panel} motion-enter`}
      style={{ "--motion-order": 1 } as CSSProperties}
      aria-label={`Semaine ${week}`}
      data-part="week-strip"
    >
      <header className={s.head}>
        <div className={s.titles}>
          <SectionHeading as="span" icon={WeekIcon} tone="flag-1">
            Votre organisation
          </SectionHeading>
          <h2 className={t.panelTitle}>Semaine {week}</h2>
        </div>
        <ControlGroup aria-label="Semaines">
          <ControlButton
            variant="icon"
            tooltip="Semaine précédente"
            aria-label="Semaine précédente"
            disabled={!canPrevious}
            onClick={() => onShift(-1)}
          >
            <PreviousIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton
            variant="icon"
            tooltip="Semaine suivante"
            aria-label="Semaine suivante"
            disabled={!canNext}
            onClick={() => onShift(1)}
          >
            <NextIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
      </header>
      <div className={s.tiles} key={week} data-part="week">
        {weekDays.map((d, index) => {
          const list = activitiesFor(d);
          const minutes = list.reduce((sum, a) => sum + a.minutes, 0);
          const daySkills = [...new Set(list.map((a) => a.skill))];
          const names = daySkills.map((key) => skills[key]?.label || key).join(", ");
          const name = WEEKDAYS[weekday(d.dateKey) - 1];
          const state = d.isRestDay || !list.length ? "rest" : d.completed ? "done" : d.dateKey < today ? "past" : "open";
          return (
            <SurfaceButton
              key={d.id}
              className={`${s.tile} ${selectionFallback} motion-enter`}
              style={{ "--motion-order": index } as CSSProperties}
              data-part="week-day"
              data-state={state}
              aria-pressed={d.dateKey === selectedDate}
              aria-current={d.dateKey === today ? "date" : undefined}
              aria-label={`${name} ${Number(d.dateKey.slice(-2))}, ${state === "rest" ? "repos" : d.completed ? "terminée" : formatMinutes(minutes)}${names ? ` · ${names}` : ""}`}
              onClick={() => onSelect(d.dateKey)}
            >
              <span className={s.name}>{name}</span>
              <span className={s.number}>{Number(d.dateKey.slice(-2))}</span>
              <span className={s.time}>
                {state === "rest" ? (
                  <RestDayIcon size={iconSize.sm} aria-hidden="true" />
                ) : d.completed ? (
                  <CorrectIcon size={iconSize.sm} aria-hidden="true" />
                ) : (
                  formatMinutes(minutes)
                )}
              </span>
              {daySkills.length > 0 && (
                <span className={s.marks} data-part="day-skills" aria-hidden="true">
                  {daySkills.slice(0, 4).map((key) => {
                    const id = skillIdOf(key);
                    return id ? <SkillMark key={key} skill={id} size="sm" /> : null;
                  })}
                </span>
              )}
              {minutes > 0 && (
                <span className={s.bar}>
                  <DayBar day={d} />
                </span>
              )}
            </SurfaceButton>
          );
        })}
        <SelectionGlide watch={`${week}:${selectedDate}`} />
      </div>
    </Surface>
  );
}
