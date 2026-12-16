// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import type { CSSProperties } from "react";
import InfoTip from "@/components/ui/InfoTip";
import SectionHeading from "@/components/ui/SectionHeading";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import RingMeter from "@/components/ui/RingMeter";
import SkillBar from "@/components/ui/SkillBar";
import SkillMeter from "@/components/ui/SkillMeter";
import Tooltip from "@/components/ui/Tooltip";
import type { SkillId } from "@/lib/skill-appearance";
import { ChartIcon, StreakIcon } from "@/components/ui/icons";
import {
  activitiesFor,
  formatMinutes,
  validatedMinutes,
  weekday,
  WEEKDAYS,
} from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import { skills } from "./PlannerPrimitives";
import type { ScheduleDayData } from "./ScheduleView";
import t from "@/components/ui/Type.module.css";
import s from "./ScheduleAside.module.css";

/**
 * The Planifier's right column (12.13c, the study app's three panels in the new language):
 * « La semaine en un regard » (a column per day, its time by competence, coloured as it is
 * validated) and « Vos compétences » (the total as a ring and a bar in the six colours, then one
 * row per competence: its meter, and on hover or focus what is done, this week and left). The
 * user removed « Prochaine étape » on 10 Nov; the week tiles and the month reach the next session.
 */
export default function ScheduleAside({
  weekDays,
  selectedDate,
  today,
  skillMinutes,
  done,
  planned,
  carried = 0,
  onOpenDay,
}: {
  weekDays: ScheduleDayData[];
  selectedDate?: string;
  today: string;
  skillMinutes: Record<string, { planned: number; completed: number }>;
  done: number;
  planned: number;
  /** Of `done`, what came from earlier programmes (a recalculation keeps it). */
  carried?: number;
  /** With a competence when one of the day's coloured blocks was clicked. */
  onOpenDay: (dateKey: string, skill?: string) => void;
}) {
  const weeklyDone = weekDays.reduce((sum, d) => sum + validatedMinutes(d), 0);
  const weeklySkills = [...new Set(weekDays.flatMap((d) => activitiesFor(d).map((a) => a.skill)))];
  // This week's validated time by competence, for each row's tooltip.
  const weekByskill: Record<string, number> = {};
  for (const d of weekDays)
    for (const a of activitiesFor(d)) if (d.completed || a.checked) weekByskill[a.skill] = (weekByskill[a.skill] || 0) + a.minutes;
  const longest = Math.max(1, ...weekDays.map((d) => activitiesFor(d).reduce((sum, a) => sum + a.minutes, 0)));
  return (
    <aside className={s.aside} aria-label="Votre semaine et vos compétences">
      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.panel} motion-enter`}
        style={{ "--motion-order": 2 } as CSSProperties}
        aria-label="La semaine en un regard"
        data-part="glance"
      >
        <div className={s.titles}>
          <SectionHeading as="span" icon={StreakIcon} tone="flag-1">
            Votre régularité
          </SectionHeading>
          <h2 className={t.panelTitle}>La semaine en un regard</h2>
        </div>
        <div className={s.chart} role="group" aria-label="Répartition quotidienne des compétences">
          {weekDays.map((d, index) => {
            const list = activitiesFor(d);
            const total = list.reduce((sum, a) => sum + a.minutes, 0);
            const daySkills = [...new Set(list.map((a) => a.skill))];
            const name = WEEKDAYS[weekday(d.dateKey) - 1];
            const parts = daySkills.map((key) => {
              const minutes = list.filter((a) => a.skill === key).reduce((sum, a) => sum + a.minutes, 0);
              const validated = d.completed
                ? minutes
                : list.filter((a) => a.skill === key && a.checked).reduce((sum, a) => sum + a.minutes, 0);
              return { key, id: skillIdOf(key), minutes, validated };
            });
            const said = parts
              .map((p) => `${skills[p.key]?.label || p.key} ${formatMinutes(p.minutes)} prévus, ${formatMinutes(p.validated)} validés`)
              .join(" ; ");
            return (
              <SurfaceButton
                key={d.id}
                className={s.day}
                data-part="glance-day"
                data-rest={d.isRestDay || !total || undefined}
                aria-pressed={d.dateKey === selectedDate}
                aria-current={d.dateKey === today ? "date" : undefined}
                aria-label={`${name} ${Number(d.dateKey.slice(-2))} : ${total ? said : "repos"}. Afficher cette journée.`}
                onClick={(event) => {
                  // A coloured block opens the day on that competence's cards; elsewhere, the day.
                  const block = (event.target as Element).closest<HTMLElement>("[data-part-skill]");
                  onOpenDay(d.dateKey, block?.dataset.partSkill);
                }}
              >
                <span className={s.column}>
                  {!total && <span className={s.restBar} aria-hidden="true" />}
                  {total > 0 && (
                    <span
                      className={`${s.stack} motion-rise`}
                      style={{ "--stack-share": total / longest, "--motion-order": index } as CSSProperties}
                    >
                      {parts.map((p) => (
                        <span
                          key={p.key}
                          className={s.part}
                          data-skill={p.id || undefined}
                          data-part-skill={p.key}
                          style={
                            {
                              flexGrow: p.minutes,
                              "--part-colour": p.id ? `var(--skill-${p.id})` : "var(--action-tone)",
                              "--part-done": p.minutes ? p.validated / p.minutes : 0,
                            } as CSSProperties
                          }
                        />
                      ))}
                    </span>
                  )}
                </span>
                <span className={s.dayName}>{name}</span>
              </SurfaceButton>
            );
          })}
        </div>
        {weeklySkills.length > 0 && (
          <ul className={s.legend} aria-label="Compétences">
            {weeklySkills.map((key) => {
              const id = skillIdOf(key);
              return (
                <li key={key} className={t.meta}>
                  <span className={s.swatch} data-skill={id || undefined} aria-hidden="true" />
                  {skills[key]?.label || "Pratique"}
                </li>
              );
            })}
          </ul>
        )}
        <p className={`${t.meta} ${s.foot}`}>
          <span>
            <strong className={s.value}>{formatMinutes(weeklyDone)}</strong> validées cette semaine
          </span>
          <InfoTip text="Teinte pâle : temps prévu. Couleur pleine : activités validées. Une nouvelle séance commence à zéro." />
        </p>
      </Surface>

      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.panel} motion-enter`}
        style={{ "--motion-order": 3 } as CSSProperties}
        aria-label="Vos compétences"
        data-part="skills-panel"
      >
        <div className={s.titles}>
          <SectionHeading as="span" icon={ChartIcon} tone="flag-3">
            Votre pratique
          </SectionHeading>
          <h2 className={t.panelTitle}>Vos compétences</h2>
        </div>
        <div className={s.total} data-part="skill-summary">
          <RingMeter share={planned ? done / planned : 0} tone="flag-1">
            {planned ? `${Math.round((done / planned) * 100)} %` : "0 %"}
          </RingMeter>
          <p className={s.lead}>
            {done === 0 ? (
              <span className={t.meta}>Vos activités validées rempliront ces barres.</span>
            ) : (
              <>
                <strong>{formatMinutes(done)} validées</strong>{" "}
                <span className={t.meta}>sur {formatMinutes(planned)} planifiées</span>
              </>
            )}
          </p>
        </div>
        <SkillBar
          className={s.totalBar}
          parts={Object.fromEntries(
            Object.entries(skillMinutes)
              .map(([key, value]) => [skillIdOf(key), value.completed] as const)
              .filter((entry): entry is [SkillId, number] => !!entry[0]),
          )}
          share={planned ? done / planned : 0}
          label={`Pratique validée par compétence : ${Object.entries(skillMinutes)
            .filter(([, value]) => value.completed > 0)
            .map(([key, value]) => `${skills[key]?.label || key} ${formatMinutes(value.completed)}`)
            .join(", ") || "rien encore"}`}
        />
        <span className={t.meta}>
          {carried > 0
            ? `Pratique cumulée · avec ${formatMinutes(carried)} de vos programmes précédents`
            : "Pratique cumulée · programme complet"}
        </span>
        <ul className={s.skills} data-part="skills">
          {Object.entries(skillMinutes).map(([key, value], index) => {
            const id = skillIdOf(key);
            const label = skills[key]?.label || "Pratique";
            const thisWeek = weekByskill[key] || 0;
            const left = Math.max(0, value.planned - value.completed);
            const percent = value.planned ? Math.round((value.completed / value.planned) * 100) : 0;
            const said = value.planned
              ? `${label} : ${formatMinutes(value.completed)} validées sur ${formatMinutes(value.planned)} (${percent} %) · ${formatMinutes(thisWeek)} cette semaine · reste ${formatMinutes(left)}`
              : `${label} : pas prévue dans ce programme`;
            return (
              <li key={key}>
                <Tooltip text={said}>
                  <span
                    className={`${s.skill} motion-lift`}
                    tabIndex={0}
                    role="group"
                    aria-label={said}
                    data-part="skill-row"
                    data-skill={id || undefined}
                  >
                    <span className={s.skillName}>
                      {id && <SkillMark skill={id} size="sm" />}
                      <span className={t.body}>{label}</span>
                    </span>
                    <span className={s.skillTime}>
                      <strong className={s.value}>{formatMinutes(value.completed)}</strong>
                      <span className={t.meta}> / {value.planned ? formatMinutes(value.planned) : "—"}</span>
                      <span className={`${t.meta} ${s.percent}`} aria-hidden="true">
                        {value.planned ? `${percent} %` : ""}
                      </span>
                    </span>
                    <span className={s.skillBar} style={{ "--motion-order": index } as CSSProperties}>
                      {id ? (
                        <SkillMeter
                          skill={id}
                          value={value.completed}
                          max={value.planned}
                          label={`${label} : ${value.completed} minutes validées sur ${value.planned} prévues`}
                        />
                      ) : null}
                    </span>
                  </span>
                </Tooltip>
              </li>
            );
          })}
        </ul>
        <p className={`${t.meta} ${s.foot}`}>
          <span>Temps de pratique validé</span>
          <InfoTip text="Les barres suivent le temps de pratique validé, pas un niveau de maîtrise. Elles restent cumulatives quand vous changez de semaine." />
        </p>
      </Surface>

    </aside>
  );
}
