"use client";
import type { CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import InfoTip from "@/components/ui/InfoTip";
import SectionHeading from "@/components/ui/SectionHeading";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ProgressBar } from "@/components/ui/Progress";
import { ChartIcon, ContinueIcon, MilestoneIcon, StreakIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  activitiesFor,
  formatDate,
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
 * validated), « Vos compétences » (six rows, time done over planned) and « Prochaine étape ».
 */
export default function ScheduleAside({
  weekDays,
  selectedDate,
  today,
  skillMinutes,
  done,
  planned,
  milestone,
  nextDay,
  onOpenDay,
  onNext,
}: {
  weekDays: ScheduleDayData[];
  selectedDate?: string;
  today: string;
  skillMinutes: Record<string, { planned: number; completed: number }>;
  done: number;
  planned: number;
  milestone: { week: number; label?: string } | null;
  nextDay?: ScheduleDayData;
  onOpenDay: (dateKey: string) => void;
  onNext: (dateKey: string) => void;
}) {
  const weeklyDone = weekDays.reduce((sum, d) => sum + validatedMinutes(d), 0);
  const weeklySkills = [...new Set(weekDays.flatMap((d) => activitiesFor(d).map((a) => a.skill)))];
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
                onClick={() => onOpenDay(d.dateKey)}
              >
                <span className={s.column}>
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
        <p className={s.lead} data-part="skill-summary">
          {done === 0 ? (
            <span className={t.meta}>Vos activités validées feront progresser ces barres.</span>
          ) : (
            <>
              <strong>{formatMinutes(done)} validées</strong>{" "}
              <span className={t.meta}>sur {formatMinutes(planned)} planifiées</span>
            </>
          )}
        </p>
        <span className={t.meta}>Pratique cumulée · programme complet</span>
        <ul className={s.skills} data-part="skills">
          {Object.entries(skillMinutes).map(([key, value], index) => {
            const id = skillIdOf(key);
            const label = skills[key]?.label || "Pratique";
            return (
              <li key={key} className={s.skill}>
                <span className={s.skillName}>
                  {id && <SkillMark skill={id} size="sm" />}
                  <span className={t.body}>{label}</span>
                </span>
                <span className={s.skillTime}>
                  <strong className={s.value}>{formatMinutes(value.completed)}</strong>
                  <span className={t.meta}> / {value.planned ? formatMinutes(value.planned) : "—"}</span>
                </span>
                <span className={s.skillBar} style={{ "--motion-order": index } as CSSProperties}>
                  <ProgressBar
                    value={value.completed}
                    max={Math.max(1, value.planned)}
                    colour={id ? `var(--skill-${id})` : undefined}
                    label={`${label} : ${value.completed} minutes validées sur ${value.planned} prévues`}
                    arrive
                  />
                </span>
              </li>
            );
          })}
        </ul>
        <p className={`${t.meta} ${s.foot}`}>
          <span>Temps de pratique validé</span>
          <InfoTip text="Les barres suivent le temps de pratique validé, pas un niveau de maîtrise. Elles restent cumulatives quand vous changez de semaine." />
        </p>
      </Surface>

      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.panel} motion-enter`}
        style={{ "--motion-order": 4 } as CSSProperties}
        aria-label="Prochaine étape"
        data-part="next-step"
      >
        <SectionHeading as="span" icon={MilestoneIcon} tone="flag-1">
          Prochaine étape
        </SectionHeading>
        <h2 className={t.panelTitle}>
          {milestone ? `Semaine ${milestone.week}` : nextDay ? formatDate(nextDay.dateKey) : "Consolider vos acquis"}
        </h2>
        <p className={t.meta}>
          <InteractiveText
            text={
              milestone?.label ||
              nextDay?.themeLabel ||
              "Reprenez vos notes et identifiez les compétences à approfondir."
            }
          />
        </p>
        {nextDay && (
          <ControlButton
            variant="quiet"
            size="row"
            className={s.nextLink}
            icon={<ContinueIcon size={iconSize.md} />}
            onClick={() => onNext(nextDay.dateKey)}
          >
            Voir la prochaine séance
          </ControlButton>
        )}
      </Surface>
    </aside>
  );
}
