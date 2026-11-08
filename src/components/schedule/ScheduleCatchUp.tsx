"use client";
import TooltipButton from "@/components/ui/TooltipButton";

import { useState, type CSSProperties } from "react";
import {
  BookOpen,
  ChevronDown,
  Leaf,
  LayoutGrid,
} from "lucide-react";
import { CorrectIcon, DurationIcon, RestartIcon } from "@/components/ui/icons";
import {
  formatDate,
  formatMinutes,
  type Activity,
} from "@/lib/schedule/planner";
import { ActivityCards, skills } from "./PlannerPrimitives";
import type { ScheduleDayData } from "./ScheduleView";
import styles from "./ScheduleCatchUp.module.css";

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
  const total = entries.reduce(
    (sum, { activity }) => sum + activity.minutes,
    0,
  );
  const availableSkills = [
    ...new Set(entries.map(({ activity }) => activity.skill)),
  ];
  return (
    <section className={`pl-panel material-panel ${styles.panel}`} aria-busy={pending}>
      <header className={styles.header}>
        <div>
          <span className="pl-kicker">À VOTRE RYTHME</span>
          <h2>
            <RestartIcon size={22} /> À rattraper
          </h2>
          <p>
            Les activités des jours passés, à reprendre quand vous avez un
            moment.
          </p>
        </div>
        <span className="pl-tag">{formatMinutes(total)}</span>
      </header>
      <div className={styles.overview}>
        <strong>
          {entries.length} activité{entries.length > 1 ? "s" : ""}
        </strong>
        <span>
          <Leaf size={15} /> Idéal pour une journée libre
        </span>
      </div>
      {entries.length > 0 ? (
        <>
          <div className={styles.filters}>
            <div
              className={styles.skillFilters}
              role="group"
              aria-label="Compétence"
            >
              <button
                className={styles.filterChip}
                aria-pressed={skillFilter === "all"}
                onClick={() => setSkillFilter("all")}
              >
                <LayoutGrid size={15} /> Toutes <span>{entries.length}</span>
              </button>
              {availableSkills.map((key) => {
                const Icon = skills[key]?.icon || BookOpen;
                return (
                  <button
                    key={key}
                    className={styles.filterChip}
                    style={
                      {
                        "--filter-color": skills[key]?.color || "var(--green)",
                      } as CSSProperties
                    }
                    aria-pressed={skillFilter === key}
                    onClick={() => setSkillFilter(key)}
                  >
                    <Icon size={15} /> {skills[key]?.label || key}
                    <span>
                      {
                        entries.filter(({ activity }) => activity.skill === key)
                          .length
                      }
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              className={styles.filterChip}
              aria-pressed={shortOnly}
              onClick={() => setShortOnly(!shortOnly)}
            >
              <DurationIcon size={15} /> 30 min ou moins
            </button>
          </div>
          <p className={styles.count} role="status">
            {visible.length} activité{visible.length > 1 ? "s" : ""} ·{" "}
            {formatMinutes(
              visible.reduce((sum, { activity }) => sum + activity.minutes, 0),
            )}
          </p>
          <div className={styles.list}>
            {visible.map(({ day, activity }) => {
              const key = `${day.dateKey}-${activity.id}`;
              const skill = skills[activity.skill];
              const Icon = skill?.icon || BookOpen;
              const open = expanded === key;
              return (
                <article
                  className={styles.item}
                  key={key}
                  style={
                    {
                      "--skill": skill?.color || "var(--green)",
                    } as CSSProperties
                  }
                >
                  <div className={styles.row}>
                    <button
                      className={styles.expand}
                      aria-expanded={open}
                      aria-controls={`catchup-${key}`}
                      onClick={() => setExpanded(open ? null : key)}
                    >
                      <span className={styles.icon}>
                        <Icon size={18} />
                      </span>
                      <span className={styles.copy}>
                        <small>
                          {formatDate(day.dateKey)} ·{" "}
                          {skill?.label || "Pratique"}
                        </small>
                        <strong>{activity.title}</strong>
                        <span className={styles.topics}>
                          {activity.focusItems?.slice(0, 3).join(" · ") ||
                            day.themeLabel}
                        </span>
                      </span>
                      <span className={styles.duration}>
                        {formatMinutes(activity.minutes)}
                      </span>
                      <ChevronDown
                        size={16}
                        className={open ? styles.rotated : ""}
                      />
                    </button>
                    <TooltipButton
                      className={styles.check}
                      disabled={pending}
                      aria-label={`Valider : ${activity.title} du ${formatDate(day.dateKey)}`}
                      tooltip="Valider après votre pratique"
                      onClick={() => onComplete(day.dateKey, activity)}
                    >
                      <CorrectIcon size={17} />
                    </TooltipButton>
                  </div>
                  {open && (
                    <div id={`catchup-${key}`} className={styles.detail}>
                      <ActivityCards
                        scheduleId={day.scheduleId}
                        activities={[activity]}
                        pending={pending}
                        onToggle={() => onComplete(day.dateKey, activity)}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          {!visible.length && (
            <p className={styles.empty}>
              Aucune activité avec ces filtres. Essayez une autre compétence ou
              durée.
            </p>
          )}
          <p className={styles.footnote}>
            Validez après votre pratique : l’activité disparaît de cette liste
            et sa séance d’origine est mise à jour.
          </p>
        </>
      ) : (
        <div className={styles.empty}>
          <CorrectIcon size={30} />
          <h3>Vous êtes à jour.</h3>
          <p>
            Aucune activité passée à rattraper. Les activités non validées
            apparaîtront ici dès le lendemain.
          </p>
        </div>
      )}
    </section>
  );
}
