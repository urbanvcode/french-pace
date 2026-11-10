"use client";
import type { CSSProperties } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Badge from "@/components/ui/Badge";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CorrectIcon, NextIcon, PreviousIcon, TodayIcon, iconSize } from "@/components/ui/icons";
import SectionHeading from "@/components/ui/SectionHeading";
import { activitiesFor, formatMinutes, type Activity } from "@/lib/schedule/planner";
import { ActivityCards } from "./PlannerPrimitives";
import { longDate } from "./ScheduleDayDetail";
import type { ScheduleDayData } from "./ScheduleView";
import t from "@/components/ui/Type.module.css";
import s from "./ScheduleWeek.module.css";

export const weekRange = (days: ScheduleDayData[]) => {
  if (!days.length) return "";
  const first = new Date(`${days[0].dateKey}T12:00:00`);
  const last = new Date(`${days.at(-1)!.dateKey}T12:00:00`);
  const month = (date: Date) => date.toLocaleDateString("fr-FR", { month: "long" });
  return first.getMonth() === last.getMonth()
    ? `${first.getDate()} – ${last.getDate()} ${month(last)}`
    : `${first.getDate()} ${month(first)} – ${last.getDate()} ${month(last)}`;
};

/**
 * « Semaine » (12.13): the whole week in one panel, each study day a heading with its rows (the
 * shared row: tick, title that opens the activity's popup, mark and minutes), rest days one quiet
 * line. A day's heading opens that day in « Aujourd'hui ».
 */
export default function ScheduleWeek({
  week,
  weekDays,
  weekNumbers,
  today,
  pending,
  selectedDate,
  onShiftWeek,
  onOpenDay,
  onToggle,
}: {
  week: number;
  weekDays: ScheduleDayData[];
  weekNumbers: number[];
  today: string;
  pending: boolean;
  /** The day picked in the week list: its heading is highlighted. */
  selectedDate?: string;
  onShiftWeek: (offset: number) => void;
  onOpenDay: (dateKey: string) => void;
  onToggle: (dateKey: string, activity: Activity) => void;
}) {
  const planned = weekDays.reduce((sum, d) => sum + d.totalMinutes, 0);
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={s.panel}
      data-part="week-agenda"
      aria-label={`Semaine ${week}`}
    >
      <header className={s.head}>
        <div className={s.titles}>
          <SectionHeading as="span" icon={TodayIcon} tone="flag-1">
            Semaine {week}
          </SectionHeading>
          <h2 className={t.panelTitle}>{weekRange(weekDays)}</h2>
          <p className={t.meta}>{formatMinutes(planned)} prévues</p>
        </div>
        <ControlGroup aria-label="Semaines">
          <ControlButton
            variant="icon"
            tooltip="Semaine précédente"
            aria-label="Semaine précédente"
            disabled={!weekNumbers.includes(week - 1)}
            onClick={() => onShiftWeek(-1)}
          >
            <PreviousIcon size={iconSize.md} />
          </ControlButton>
          <ControlButton
            variant="icon"
            tooltip="Semaine suivante"
            aria-label="Semaine suivante"
            disabled={!weekNumbers.includes(week + 1)}
            onClick={() => onShiftWeek(1)}
          >
            <NextIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
      </header>
      <div key={week} className="motion-settle">
        {weekDays.map((d, index) => {
          const list = activitiesFor(d);
          const done = list.filter((a) => a.checked).length;
          return (
            <section
              key={d.id}
              className={`${s.day} motion-enter`}
              style={{ "--motion-order": index } as CSSProperties}
              id={`agenda-${d.dateKey}`}
              data-part="agenda-day"
              data-today={d.dateKey === today || undefined}
              data-selected={d.dateKey === selectedDate || undefined}
              aria-label={longDate(d.dateKey)}
            >
              <SurfaceButton
                className={s.dayHead}
                aria-label={`Ouvrir ${longDate(d.dateKey)}`}
                aria-current={d.dateKey === today ? "date" : undefined}
                onClick={() => onOpenDay(d.dateKey)}
              >
                <span className={`${t.body} ${s.dayName}`}>{longDate(d.dateKey)}</span>
                {d.dateKey === today && <Badge>Aujourd’hui</Badge>}
                <span className={t.meta}>
                  {d.isRestDay
                    ? "Repos"
                    : `${done}/${list.length} · ${formatMinutes(d.totalMinutes)}`}
                </span>
                {d.completed && <CorrectIcon size={iconSize.sm} aria-label="Journée validée" />}
              </SurfaceButton>
              {!d.isRestDay && list.length > 0 && (
                <ActivityCards
                  scheduleId={d.scheduleId}
                  compact
                  dashboard
                  showOverview={false}
                  expandNext={false}
                  activities={list}
                  pending={pending}
                  onToggle={(activity) => onToggle(d.dateKey, activity)}
                />
              )}
            </section>
          );
        })}
      </div>
    </Surface>
  );
}
