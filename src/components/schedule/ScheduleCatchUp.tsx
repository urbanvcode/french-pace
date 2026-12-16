// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import Chip from "@/components/ui/Chip";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import { CorrectIcon, DurationIcon, LaterIcon, iconSize } from "@/components/ui/icons";
import InfoTip, { HelpTip } from "@/components/ui/InfoTip";
import SectionHeading from "@/components/ui/SectionHeading";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import { ActivityCards, skills } from "./PlannerPrimitives";
import { longDate } from "./ScheduleDayDetail";
import type { ScheduleDayData } from "./ScheduleView";
import t from "@/components/ui/Type.module.css";
import s from "./ScheduleCatchUp.module.css";

/**
 * « À rattraper » (12.13): past activities left undone, in one panel. One row of filters, one count
 * line, then each day as a heading with its rows (the shared row: the tick validates it on its
 * original day, the whole row opens the activity's popup), as in « Semaine ».
 */
export default function ScheduleCatchUp({
  entries,
  pending,
  onComplete,
  onAddToday,
  slot = false,
}: {
  entries: { day: ScheduleDayData; activity: Activity }[];
  pending: boolean;
  onComplete: (dateKey: string, activity: Activity) => void;
  /** Moves a missed activity into today's session. */
  onAddToday?: (dateKey: string, activity: Activity) => void;
  /** The weekly catch-up slot: the week's misses, shown on its lighter day. */
  slot?: boolean;
}) {
  const [skillFilter, setSkillFilter] = useState("all");
  const [shortOnly, setShortOnly] = useState(false);
  const visible = entries.filter(
    ({ activity }) =>
      (skillFilter === "all" || activity.skill === skillFilter) &&
      (!shortOnly || activity.minutes <= 30),
  );
  const total = entries.reduce((sum, { activity }) => sum + activity.minutes, 0);
  const shown = visible.reduce((sum, { activity }) => sum + activity.minutes, 0);
  const availableSkills = [...new Set(entries.map(({ activity }) => activity.skill))];
  const groups: { day: ScheduleDayData; activities: Activity[] }[] = [];
  for (const { day, activity } of visible) {
    const group = groups.find((g) => g.day.dateKey === day.dateKey);
    if (group) group.activities.push(activity);
    else groups.push({ day, activities: [activity] });
  }
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={s.panel}
      data-part="catch-up"
      aria-label={slot ? "Rattrapage de la semaine" : "À rattraper"}
      aria-busy={pending}
    >
      <header className={s.head}>
        <SectionHeading as="span" icon={LaterIcon} tone="flag-1">
          À votre rythme
        </SectionHeading>
        <h2 className={`${t.panelTitle} ${s.titleTip}`}>
          {slot ? "Rattrapage de la semaine" : "À rattraper"}
          <HelpTip
            text={
              slot
                ? "Activities you missed earlier this week. This shorter day leaves room to do them; tick one and it counts on its original day."
                : "Past activities you haven't ticked yet. Do them when you have a moment, or add one to today's session. Anything still here when its week ends moves to the end of your programme."
            }
          />
        </h2>
        <p className={`${t.meta} ${s.metaLine}`}>
          {entries.length
            ? `${entries.length} activité${entries.length > 1 ? "s" : ""} ${slot ? "manquée" + (entries.length > 1 ? "s" : "") + " cette semaine" : "des jours passés"} · ${formatMinutes(total)}`
            : "Rien à rattraper."}
          {entries.length > 0 && (
            <InfoTip text="À reprendre quand vous avez un moment. Validez après votre pratique : l’activité quitte cette liste et sa séance d’origine est mise à jour." />
          )}
        </p>
      </header>
      {entries.length > 0 ? (
        <>
          <div className={s.filters}>
            <div className={s.chips} role="group" aria-label="Compétence">
              <Chip selected={skillFilter === "all"} onClick={() => setSkillFilter("all")}>
                Toutes
              </Chip>
              {availableSkills.map((key) => {
                const id = skillIdOf(key);
                return (
                  <Chip
                    key={key}
                    selected={skillFilter === key}
                    icon={id ? <SkillMark skill={id} size="sm" /> : undefined}
                    onClick={() => setSkillFilter(key)}
                  >
                    {skills[key]?.label || key}
                  </Chip>
                );
              })}
            </div>
            <Chip
              selected={shortOnly}
              icon={<DurationIcon size={iconSize.sm} />}
              onClick={() => setShortOnly(!shortOnly)}
            >
              30 min ou moins
            </Chip>
          </div>
          <p className={t.meta} role="status">
            {visible.length} activité{visible.length > 1 ? "s" : ""} · {formatMinutes(shown)}
          </p>
          {groups.map(({ day, activities }, index) => (
            <section key={day.dateKey} className={`${s.day} motion-enter`} style={{ "--motion-order": index } as React.CSSProperties} aria-label={longDate(day.dateKey)}>
              <span className={`${t.body} ${s.dayName}`}>{longDate(day.dateKey)}</span>
              <ActivityCards
                scheduleId={day.scheduleId}
                compact
                dashboard
                showOverview={false}
                expandNext={false}
                activities={activities}
                pending={pending}
                onToggle={(activity) => onComplete(day.dateKey, activity)}
                onAddToday={onAddToday ? (activity) => onAddToday(day.dateKey, activity) : undefined}
              />
            </section>
          ))}
          {!visible.length && (
            <p className={t.meta}>Aucune activité avec ces filtres. Essayez une autre compétence ou durée.</p>
          )}
        </>
      ) : (
        <div className={s.empty}>
          <CorrectIcon size={iconSize.xl} aria-hidden="true" />
          <p className={t.body}>Vous êtes à jour.</p>
          <p className={t.meta}>
            Les activités non validées apparaissent ici dès le lendemain.
          </p>
        </div>
      )}
    </Surface>
  );
}
