// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ComponentProps } from "react";
import { HelpTip } from "@/components/ui/InfoTip";
import Toggle from "@/components/ui/Toggle";
import ControlButton from "@/components/ui/ControlButton";
import RingMeter from "@/components/ui/RingMeter";
import {
  CatchUpIcon,
  ContinueIcon,
  CorrectIcon,
  DurationIcon,
  StreakIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import {
  WEEKDAYS,
  formatDate,
  formatMinutes,
  type PlanMode,
  type plannerPreview,
  type realRhythm,
} from "@/lib/schedule/planner";
import s from "./PlanRecalc.module.css";

/** The programme a recalculation starts from, or the stretch « Niveau suivant » follows. */
export type SetupSource = {
  mode: "recalculate" | "next";
  id: string;
  title: string;
  track: "learning" | "exam";
  examType: string | null;
  currentLevel: string;
  targetLevel: string;
  priorityFocus: string;
  selectedWeekdays: number[];
  planMode: PlanMode;
  hoursPerDay: number;
  endDate: string;
  /** Minutes validated in this programme. */
  validatedMinutes: number;
  /** Minutes it already carried from the programme it recalculated. */
  creditedMinutes: number;
  missedWeeks: number;
  missedActivities: number;
  /** The volume still to do in this programme, by its own benchmark. */
  remainingMinutes: number;
  catchUp: boolean;
  slideMissed: boolean;
};
type Rhythm = ReturnType<typeof realRhythm>;
type Preview = ReturnType<typeof plannerPreview>;

/** The day names the planner uses, written out for sentences. */
const LONG_DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
export const dayName = (weekday: number) => LONG_DAYS[weekday - 1] || WEEKDAYS[weekday - 1];

/**
 * « Où vous en êtes »: what the programme being recalculated holds, as three quiet figures: the
 * practice validated, the weeks with nothing validated, and the real rhythm of the last four weeks.
 */
export function RecalcStatus({ source, rhythm }: { source: SetupSource; rhythm: Rhythm }) {
  const items = [
    {
      icon: <CorrectIcon size={iconSize.md} aria-hidden="true" />,
      label: "Pratique validée",
      value: formatMinutes(source.validatedMinutes + source.creditedMinutes),
      meta: source.creditedMinutes
        ? `dont ${formatMinutes(source.creditedMinutes)} d’un programme précédent`
        : `dans « ${source.title} »`,
    },
    {
      icon: <CatchUpIcon size={iconSize.md} aria-hidden="true" />,
      label: "Semaines sans pratique",
      value: String(source.missedWeeks),
      meta: `${source.missedActivities} activité${source.missedActivities > 1 ? "s" : ""} en retard, non reprises`,
    },
    {
      icon: <StreakIcon size={iconSize.md} aria-hidden="true" />,
      label: "Votre rythme réel",
      value: `${formatMinutes(rhythm.perWeek)} / semaine`,
      meta: "en moyenne, ces 4 dernières semaines",
    },
  ];
  return (
    <section className={s.status} aria-label="Où vous en êtes" data-part="recalc-status">
      <span className={`${t.label} ${s.withTip}`}>
        Où vous en êtes
        <HelpTip text="A snapshot of your current programme: the practice you ticked as done, the weeks where nothing was ticked, and your real pace over the last 4 weeks. Recalculating starts a fresh programme from today with new activities; the old one stays in « Vos programmes » and you can switch back." />
      </span>
      <ul className={s.figures}>
        {items.map((item, i) => (
          <li key={item.label} className={`${s.figure} motion-enter`} style={{ "--motion-order": i } as CSSProperties}>
            <span className={s.mark}>{item.icon}</span>
            <span className={s.figureText}>
              <span className={t.meta}>{item.label}</span>
              <strong className={s.value}>{item.value}</strong>
              <span className={t.meta}>{item.meta}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className={t.meta}>
        Le programme repart d’aujourd’hui avec de nouvelles activités. L’ancien reste dans « Vos programmes », avec ce que vous
        avez validé, et vous pouvez y revenir.
      </p>
    </section>
  );
}

/** A time per day far above what was really done lately: more than this share of the real rhythm. */
const STRETCH = 1.5;
/** The time per day the wizard offers, in hours. */
export const DAILY_CHOICES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5];

/**
 * The routine step's reality check: the real rhythm per study day over the last four weeks, and a
 * gentle warning with a one-click fix when the chosen time per day is far above it.
 */
export function RhythmNote({
  rhythm,
  minutes,
  onAdopt,
}: {
  rhythm: Rhythm;
  minutes: number;
  onAdopt?: (hours: number) => void;
}) {
  const real = rhythm.perStudyDay;
  const stretched = minutes > Math.max(30, real * STRETCH);
  const suggestion = DAILY_CHOICES.find((h) => h * 60 >= Math.max(30, real)) ?? DAILY_CHOICES.at(-1)!;
  return (
    <div className={s.rhythm} data-part="rhythm" data-stretched={stretched || undefined}>
      <RingMeter share={Math.min(1, real / Math.max(1, minutes))} tone="flag-3">
        <DurationIcon size={iconSize.sm} aria-hidden="true" />
      </RingMeter>
      <span className={s.rhythmText}>
        <span className={t.body}>
          {real
            ? `Ces 4 dernières semaines : ${formatMinutes(real)} par jour d’étude en moyenne.`
            : "Aucune pratique validée ces 4 dernières semaines."}
        </span>
        <HelpTip text="Your real pace: the minutes you ticked as done over the last 4 weeks, divided by your study days. A daily time close to this is much easier to keep up than a big jump." />
        {stretched && (
          <span className={t.meta}>
            {formatMinutes(minutes)} par jour, c’est bien plus que votre rythme récent. Un départ plus léger se tient mieux ;
            vous pourrez recalculer ensuite.
          </span>
        )}
      </span>
      {stretched && onAdopt && suggestion * 60 < minutes && (
        <ControlButton
          variant="secondary"
          size="row"
          icon={<ContinueIcon size={iconSize.md} />}
          onClick={() => onAdopt(suggestion)}
        >
          Commencer à {formatMinutes(suggestion * 60)}
        </ControlButton>
      )}
    </div>
  );
}

/**
 * Step 3 of a recalculation: the programme before and after, row by row — end date, time per day,
 * study days and the volume left to plan — with what changed marked.
 */
export function PlanCompare({
  source,
  preview,
  planMode,
  hoursPerDay,
}: {
  source: SetupSource;
  preview: Preview;
  planMode: PlanMode;
  hoursPerDay: number;
}) {
  const after = {
    end:
      planMode === "open"
        ? "Sans date de fin"
        : formatDate(planMode === "goal" ? preview.endDate : preview.actualEndDate || preview.endDate),
    daily: formatMinutes((planMode === "goal" ? preview.requiredHoursPerDay : hoursPerDay) * 60),
    week: `${preview.selectedWeekdays.length} jours`,
    volume: planMode === "open" ? `${preview.totalHours} h sur 4 semaines` : `${preview.totalHours} h`,
  };
  const before = {
    end: source.planMode === "open" ? "Sans date de fin" : formatDate(source.endDate),
    daily: formatMinutes(source.hoursPerDay * 60),
    week: `${source.selectedWeekdays.length} jours`,
    volume: formatMinutes(source.remainingMinutes),
  };
  const rows: { key: keyof typeof after; label: string }[] = [
    { key: "end", label: planMode === "goal" ? "Date cible" : "Dernière séance" },
    { key: "daily", label: "Temps par jour d’étude" },
    { key: "week", label: "Jours d’étude par semaine" },
    { key: "volume", label: "Volume restant" },
  ];
  return (
    <section className={s.compare} aria-label="Avant et après" data-part="plan-compare">
      <div className={s.compareHead}>
        <span className={s.withTip}>
          <HelpTip text="Your current programme (Avant) next to the one you are about to create (Après). Values that change are highlighted. « Volume restant » is the practice still to plan." />
        </span>
        <span className={t.label}>Avant</span>
        <span className={t.label}>Après</span>
      </div>
      <dl className={s.rows}>
        {rows.map((row, i) => {
          const changed = before[row.key] !== after[row.key];
          return (
            <div
              key={row.key}
              className={`${s.row} motion-enter`}
              data-changed={changed || undefined}
              style={{ "--motion-order": i } as CSSProperties}
            >
              <dt className={t.meta}>{row.label}</dt>
              <dd className={s.before}>
                <span className={s.visuallyHidden}>Avant : </span>
                {before[row.key]}
              </dd>
              <dd className={s.after}>
                <span className={s.visuallyHidden}>Après : </span>
                <span key={after[row.key]} className="motion-mark">
                  {after[row.key]}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      {preview.creditedMinutes > 0 && (
        <p className={t.meta}>
          Vos {formatMinutes(preview.creditedMinutes)} validées sont déduites des {preview.benchmarkHours} h de référence.
        </p>
      )}
    </section>
  );
}

/**
 * « Options du parcours »: each option on its own row of one quiet panel, the switch at the end and a
 * « ? » that explains it in English, so the French lines can stay short.
 */
export function PlanOptions({ children }: { children: React.ReactNode }) {
  return (
    <section className={s.options} aria-label="Options du parcours" data-part="plan-options">
      <span className={t.label}>Options du parcours</span>
      <ul className={s.optionList}>{children}</ul>
    </section>
  );
}
export function PlanOption({ help, ...toggle }: ComponentProps<typeof Toggle> & { help: string }) {
  return (
    <li className={s.option}>
      <Toggle layout="row" className={s.optionToggle} {...toggle} />
      <HelpTip text={help} />
    </li>
  );
}
