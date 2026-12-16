// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import RingMeter from "@/components/ui/RingMeter";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import { PlannerIcon, TodayIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { WEEKDAYS, formatDate, formatMinutes, type PlanMode, type plannerPreview } from "@/lib/schedule/planner";
import s from "./PlanSummary.module.css";

/** The most a pace allows per day (the wizard's largest chip), so the daily ring reads as a share of it. */
const MAX_DAILY_MINUTES = 210;

/**
 * The new programme's live summary (wizard side panel): the stretch of levels lit on a ladder, the
 * study week as seven dots, two rings for daily time and coverage, and the end date as its own tile.
 * Every part glides or re-marks itself when a choice changes; reduced motion shows it settled.
 */
export default function PlanSummary({
  levels,
  currentLevel,
  targetLevel,
  trackLabel,
  selectedWeekdays,
  planMode,
  preview,
}: {
  levels: string[];
  currentLevel: string;
  targetLevel: string;
  trackLabel: string;
  selectedWeekdays: number[];
  planMode: PlanMode;
  preview: ReturnType<typeof plannerPreview> | null;
}) {
  const from = levels.indexOf(currentLevel);
  const to = levels.indexOf(targetLevel);
  const step = 100 / (levels.length - 1);
  const studyDays = selectedWeekdays.length;
  const coverage = preview ? preview.scheduledMinutes / (preview.totalHours * 60) : 0;
  const weeks = preview ? Math.max(1, Math.round(preview.calendarDays / 7)) : 0;
  const lastSession =
    preview?.actualEndDate && preview.actualEndDate !== preview.endDate ? preview.actualEndDate : null;

  return (
    <Surface as="aside" material="panel" padding="none" className={s.summary} aria-live="polite" aria-label="Votre parcours en direct">
      <SectionHeading as="span" icon={PlannerIcon} tone="flag-3">
        Votre parcours en direct
      </SectionHeading>

      <div className={s.block}>
        <p className={s.route}>
          <span key={`f${currentLevel}`} className="motion-mark">{currentLevel}</span>
          <span className={s.arrow} aria-hidden="true">→</span>
          <span key={`t${targetLevel}`} className="motion-mark">{targetLevel}</span>
        </p>
        <span className={t.meta}>{trackLabel}</span>
        <div
          className={s.ladder}
          aria-hidden="true"
          style={{ "--ladder-from": `${from * step}%`, "--ladder-span": `${(to - from) * step}%` } as CSSProperties}
        >
          <span className={s.rail} />
          <span className={s.reach} />
          {levels.map((level, i) => (
            <span
              key={level}
              className={s.rung}
              data-state={i === from ? "from" : i === to ? "to" : i > from && i < to ? "between" : "off"}
              style={{ left: `${i * step}%` }}
            >
              <span className={s.dot} />
              <span className={s.rungLabel}>{level}</span>
            </span>
          ))}
        </div>
      </div>

      <div className={s.block}>
        <ol className={s.week} aria-hidden="true">
          {WEEKDAYS.map((day, i) => {
            const on = selectedWeekdays.includes(i + 1);
            return (
              <li key={day} className={s.day} data-on={on || undefined}>
                <span className={s.dayDot} />
                <span className={s.dayLabel}>{day.charAt(0)}</span>
              </li>
            );
          })}
        </ol>
        <span className={t.meta}>
          {studyDays} {studyDays > 1 ? "jours" : "jour"} d’étude · {7 - studyDays} de repos par semaine
        </span>
      </div>

      {preview ? (
        <>
          <div className={s.rings}>
            <div className={s.ringCell}>
              <RingMeter share={(preview.requiredHoursPerDay * 60) / MAX_DAILY_MINUTES} size="lg">
                <span key={preview.requiredHoursPerDay} className={`motion-mark ${s.ringValue}`}>
                  {formatMinutes(preview.requiredHoursPerDay * 60)}
                </span>
              </RingMeter>
              <span className={t.meta}>{planMode === "goal" ? "requis par jour" : "par jour d’étude"}</span>
              {Math.round(preview.dailyMinutes) !== Math.round(preview.requiredHoursPerDay * 60) && (
                <span className={t.meta}>{formatMinutes(preview.dailyMinutes)} d’activités planifiées</span>
              )}
            </div>
            <div className={s.ringCell}>
              <RingMeter share={coverage} tone="flag-3" size="lg">
                <span key={Math.round(coverage * 100)} className={`motion-mark ${s.ringValue}`}>
                  {Math.round(coverage * 100)} %
                </span>
              </RingMeter>
              <span className={t.meta}>
                {formatMinutes(preview.scheduledMinutes)} sur {preview.totalHours} h planifiées
              </span>
            </div>
          </div>

          <div className={s.finish}>
            <span className={s.finishMark} aria-hidden="true">
              <TodayIcon size={iconSize.lg} />
            </span>
            <span className={s.finishText}>
              <span className={t.label}>
                {planMode === "goal" ? "Date cible" : planMode === "open" ? "Prévu jusqu’au" : "Fin estimée"}
              </span>
              <span key={preview.endDate} className={`motion-unfold ${s.finishDate}`}>
                {formatDate(preview.endDate)}
              </span>
              <span className={t.meta}>
                ≈ {weeks} {weeks > 1 ? "semaines" : "semaine"}
                {planMode === "open"
                  ? " · puis de nouvelles semaines au fil de l’eau"
                  : lastSession
                    ? ` · dernière séance le ${formatDate(lastSession)}`
                    : ""}
              </span>
            </span>
          </div>

          {preview.uncoveredMinutes > 0 && (
            <p className={t.meta}>
              {formatMinutes(preview.uncoveredMinutes)} du parcours restent à programmer après la date cible.
            </p>
          )}
        </>
      ) : (
        <p className={t.meta}>Complétez votre routine pour calculer le calendrier.</p>
      )}
      <p className={`${t.meta} ${s.note}`}>Une estimation de pratique, pas une garantie de niveau CECR.</p>
    </Surface>
  );
}
