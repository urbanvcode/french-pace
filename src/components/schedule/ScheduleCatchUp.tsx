"use client";
import { useState } from "react";
import Badge from "@/components/ui/Badge";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  CorrectIcon,
  DisclosureIcon,
  DurationIcon,
  RestDayIcon,
  RestartIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  formatDate,
  formatMinutes,
  type Activity,
} from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import { ActivityCards, skills } from "./PlannerPrimitives";
import type { ScheduleDayData } from "./ScheduleView";
import s from "./ScheduleCatchUp.module.css";

/** « À rattraper » (12.13): past activities left undone, filtered by competence or by length. */
export default function ScheduleCatchUp({
  entries,
  pending,
  onComplete,
}: {
  entries: { day: ScheduleDayData; activity: Activity }[];
  pending: boolean;
  onComplete: (dateKey: string, activity: Activity) => void;
}) {
  const [skillFilter, setSkillFilter] = useState("all");
  const [shortOnly, setShortOnly] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const visible = entries.filter(
    ({ activity }) =>
      (skillFilter === "all" || activity.skill === skillFilter) &&
      (!shortOnly || activity.minutes <= 30),
  );
  const total = entries.reduce((sum, { activity }) => sum + activity.minutes, 0);
  const availableSkills = [...new Set(entries.map(({ activity }) => activity.skill))];
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={s.panel}
      data-part="catch-up"
      aria-label="À rattraper"
      aria-busy={pending}
    >
      <header className={s.head}>
        <div>
          <span className={s.kicker}>À votre rythme</span>
          <h2 className={s.title}>
            <RestartIcon size={iconSize.lg} aria-hidden="true" /> À rattraper
          </h2>
          <span className={s.muted}>
            Les activités des jours passés, à reprendre quand vous avez un moment.
          </span>
        </div>
        <Badge>{formatMinutes(total)}</Badge>
      </header>
      <div className={s.overview}>
        <strong>
          {entries.length} activité{entries.length > 1 ? "s" : ""}
        </strong>
        <span className={s.muted}>
          <RestDayIcon size={iconSize.sm} aria-hidden="true" /> Idéal pour une journée libre
        </span>
      </div>
      {entries.length > 0 ? (
        <>
          <div className={s.filters}>
            <div className={s.chips} role="group" aria-label="Compétence">
              <Chip
                selected={skillFilter === "all"}
                count={entries.length}
                onClick={() => setSkillFilter("all")}
              >
                Toutes
              </Chip>
              {availableSkills.map((key) => {
                const id = skillIdOf(key);
                return (
                  <Chip
                    key={key}
                    selected={skillFilter === key}
                    icon={id ? <SkillMark skill={id} size="sm" /> : undefined}
                    count={entries.filter(({ activity }) => activity.skill === key).length}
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
          <span className={s.muted} role="status">
            {visible.length} activité{visible.length > 1 ? "s" : ""} ·{" "}
            {formatMinutes(visible.reduce((sum, { activity }) => sum + activity.minutes, 0))}
          </span>
          <ul className={s.list}>
            {visible.map(({ day, activity }) => {
              const key = `${day.dateKey}-${activity.id}`;
              const id = skillIdOf(activity.skill);
              const open = expanded === key;
              return (
                <li className={s.item} key={key} data-open={open || undefined}>
                  <div className={s.row}>
                    <SurfaceButton
                      className={s.expand}
                      aria-expanded={open}
                      aria-controls={`catchup-${key}`}
                      onClick={() => setExpanded(open ? null : key)}
                    >
                      {id && <SkillMark skill={id} size="md" />}
                      <span className={s.copy}>
                        <span className={s.meta}>
                          {formatDate(day.dateKey)} · {skills[activity.skill]?.label || "Pratique"}
                        </span>
                        <strong>{activity.title}</strong>
                        <span className={s.meta}>
                          {activity.focusItems?.slice(0, 3).join(" · ") || day.themeLabel}
                        </span>
                      </span>
                      <span className={s.meta}>{formatMinutes(activity.minutes)}</span>
                      <DisclosureIcon
                        size={iconSize.md}
                        aria-hidden="true"
                        className={s.disclosure}
                      />
                    </SurfaceButton>
                    <ControlButton
                      variant="icon"
                      disabled={pending}
                      aria-label={`Valider : ${activity.title} du ${formatDate(day.dateKey)}`}
                      tooltip="Valider après votre pratique"
                      onClick={() => onComplete(day.dateKey, activity)}
                    >
                      <CorrectIcon size={iconSize.md} />
                    </ControlButton>
                  </div>
                  {open && (
                    <div id={`catchup-${key}`} className={`${s.detail} motion-unfold`}>
                      <ActivityCards
                        scheduleId={day.scheduleId}
                        activities={[activity]}
                        pending={pending}
                        onToggle={() => onComplete(day.dateKey, activity)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {!visible.length && (
            <span className={s.muted}>
              Aucune activité avec ces filtres. Essayez une autre compétence ou durée.
            </span>
          )}
          <span className={s.muted}>
            Validez après votre pratique : l’activité disparaît de cette liste et sa séance
            d’origine est mise à jour.
          </span>
        </>
      ) : (
        <div className={s.empty}>
          <CorrectIcon size={iconSize.xl} aria-hidden="true" />
          <h3 className={s.emptyTitle}>Vous êtes à jour.</h3>
          <span className={s.muted}>
            Aucune activité passée à rattraper. Les activités non validées apparaîtront ici dès
            le lendemain.
          </span>
        </div>
      )}
    </Surface>
  );
}
