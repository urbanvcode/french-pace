"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Badge from "@/components/ui/Badge";
import TickBloom from "@/components/ui/TickBloom";
import Surface from "@/components/ui/Surface";
import TextArea from "@/components/ui/TextArea";
import {
  ContinueIcon,
  CorrectIcon,
  DurationIcon,
  RestDayIcon,
  RestartIcon,
  SaveIcon,
  ThreadIcon,
  TodayIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import SectionHeading from "@/components/ui/SectionHeading";
import { swellWash } from "@/lib/page-wash";
import {
  activitiesFor,
  dailyGoal,
  formatDate,
  formatMinutes,
  localDate,
  readJson,
  type Activity,
} from "@/lib/schedule/planner";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import { ActivityCards } from "./PlannerPrimitives";
import type { ScheduleDayData } from "./ScheduleView";
import t from "@/components/ui/Type.module.css";
import s from "./ScheduleDayDetail.module.css";

export const longDate = (key: string) =>
  new Date(`${key}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

/**
 * The Planifier's day (12.13c, the study app's layout in the new language). One glass panel, in the
 * old order: the date with its theme and time, « Fil du jour » (topic, situation, words, structure),
 * « Objectif du jour » with its ring, the validated count over a bar of the day's activities in their
 * competence colours, the numbered cards (12.15's card), the pause note with « Valider la journée »,
 * and « Notes personnelles », saved when the field is left.
 */
export default function ScheduleDayDetail({
  day,
  nextDay,
  pending,
  onActivity,
  onDay,
  onNotes,
}: {
  day: ScheduleDayData;
  nextDay?: ScheduleDayData;
  pending: boolean;
  onActivity: (activity: Activity) => void;
  onDay: () => void;
  onNotes: (text: string) => Promise<void>;
}) {
  const [notes, setNotes] = useState(readJson<{ text?: string }>(day.notesJson, {}).text || "");
  const [noteState, setNoteState] = useState<"saved" | "unsaved" | "saving" | "error">("saved");
  const activities = activitiesFor(day);
  const goal = dailyGoal(day);
  const checked = activities.filter((a) => a.checked).length;
  const minutes = activities.reduce((sum, a) => sum + a.minutes, 0);
  const done = activities.filter((a) => a.checked).reduce((sum, a) => sum + a.minutes, 0);
  const left = minutes - done;
  const isToday = day.dateKey === localDate();
  const ring = goal.required ? Math.min(100, Math.round((goal.done / goal.required) * 100)) : 0;
  // A day just validated blooms once on the count and swells the wash, as home does.
  const [finishes, setFinishes] = useState(0);
  const wasCompleted = useRef(day.completed);
  useEffect(() => {
    if (day.completed && !wasCompleted.current) {
      setFinishes((count) => count + 1);
      swellWash();
    }
    wasCompleted.current = day.completed;
  }, [day.completed]);

  async function save() {
    setNoteState("saving");
    try {
      await onNotes(notes);
      setNoteState("saved");
    } catch {
      setNoteState("error");
    }
  }

  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      className={s.panel}
      data-part="session"
      aria-label="Séance"
      aria-busy={pending}
    >
      <header className={s.head}>
        <div className={s.titles}>
          <SectionHeading as="span" icon={TodayIcon} tone="flag-1">
            {isToday ? "Aujourd’hui" : "Votre séance"}
          </SectionHeading>
          <h2 className={`${t.pageTitle} ${s.date}`} data-part="day-date">
            {formatDate(day.dateKey)}
          </h2>
          {day.themeLabel && (
            <p className={t.meta}>
              <InteractiveText text={day.themeLabel} />
            </p>
          )}
        </div>
        <Badge
          className={s.time}
          data-part="day-time-total"
          icon={
            day.isRestDay ? (
              <RestDayIcon size={iconSize.sm} aria-hidden="true" />
            ) : day.completed ? (
              <CorrectIcon size={iconSize.sm} aria-hidden="true" />
            ) : (
              <DurationIcon size={iconSize.sm} aria-hidden="true" />
            )
          }
        >
          {day.isRestDay ? "Repos" : day.completed ? "Terminée" : formatMinutes(day.totalMinutes)}
        </Badge>
      </header>

      {day.isRestDay ? (
        <div className={s.rest} data-part="rest">
          <RestDayIcon size={iconSize.xl} aria-hidden="true" className={s.restIcon} />
          <h3 className={t.panelTitle}>Une pause fait partie du programme.</h3>
          <p className={t.meta}>Profitez de votre journée. Aucune activité à valider.</p>
          {nextDay && (
            <p className={t.body}>
              Prochaine séance : <strong>{formatDate(nextDay.dateKey)}</strong> · {formatMinutes(nextDay.totalMinutes)}
            </p>
          )}
        </div>
      ) : (
        <>
          {goal.mission && (
            <section className={`${s.thread} motion-enter`} aria-label="Fil du jour" data-part="thread">
              <div className={s.threadHead}>
                <span className={s.threadMark} aria-hidden="true">
                  <ThreadIcon size={iconSize.lg} />
                </span>
                <div className={s.titles}>
                  <span className={t.label}>Fil du jour</span>
                  <h3 className={`${t.panelTitle} ${s.topic}`}>
                    <InteractiveText text={goal.mission.topic} />
                  </h3>
                </div>
              </div>
              {goal.mission.situation && (
                <p className={`${t.body} ${s.situation}`}>
                  <InteractiveText text={goal.mission.situation} />
                </p>
              )}
              {(goal.words.length > 0 || goal.structure) && (
                <dl className={s.targets}>
                  {goal.words.length > 0 && (
                    <div className={s.target} data-part="day-words">
                      <dt className={t.meta}>Mots du jour</dt>
                      <dd>
                        <ul className={s.chips}>
                          {goal.words.map((word) => (
                            <li key={word}>
                              <Badge tone="word" size="large" data-skill="vocabulary">
                                <span className={s.dot} aria-hidden="true" />
                                <InteractiveText text={word} contextText={goal.mission?.situation} />
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  )}
                  {goal.structure && (
                    <div className={s.target} data-part="day-structure">
                      <dt className={t.meta}>Structure</dt>
                      <dd>
                        <Badge tone="word" size="large" data-skill="grammar">
                          <span className={s.dot} aria-hidden="true" />
                          <InteractiveText text={goal.structure} />
                        </Badge>
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </section>
          )}

          {goal.required > 0 && (
            <div className={s.goal} role="status" data-part="goal">
              <svg className={s.ring} viewBox="0 0 36 36" aria-hidden="true">
                <circle className={s.ringTrack} cx="18" cy="18" r="15" pathLength={100} />
                <circle
                  className={`${s.ringFill} motion-draw`}
                  cx="18"
                  cy="18"
                  r="15"
                  pathLength={100}
                  style={{ strokeDasharray: `${ring} 100` }}
                />
              </svg>
              <span className={s.goalText}>
                {goal.met ? (
                  <>
                    <strong className={s.goalName}>Objectif du jour atteint.</strong>{" "}
                    <span className={t.meta}>
                      {goal.next ? "Les étapes restantes consolident ce que vous avez fait." : "Toutes les étapes sont faites."}
                    </span>
                  </>
                ) : (
                  <>
                    <strong className={s.goalName}>
                      Objectif du jour : {goal.done} / {goal.required}
                    </strong>
                    {goal.next && <span className={t.meta}> · Étape suivante :</span>}
                  </>
                )}
              </span>
              {!goal.met && goal.next && (
                <ControlButton
                  variant="quiet"
                  size="row"
                  className={s.next}
                  icon={<ContinueIcon size={iconSize.md} />}
                  onClick={() =>
                    // Opens that activity's popup, where « Commencer » starts it (12.13b).
                    document
                      .getElementById(`task-${goal.next!.id}`)
                      ?.querySelector<HTMLElement>('[aria-label^="Voir les consignes"]')
                      ?.click()
                  }
                >
                  {goal.next.title}
                </ControlButton>
              )}
            </div>
          )}

          {activities.length > 0 ? (
            <>
              <div className={s.progress}>
                <span className={t.meta}>
                  {checked} / {activities.length} activités validées
                </span>
                <div
                  className={`${s.segments} motion-grow`}
                  data-part="day-segments"
                  role="progressbar"
                  aria-label="Activités validées"
                  aria-valuemin={0}
                  aria-valuemax={minutes}
                  aria-valuenow={done}
                  aria-valuetext={`${done} minutes validées sur ${minutes} minutes prévues`}
                >
                  {activities.map((activity) => {
                    const id = skillIdOf(activity.skill);
                    return (
                      <span
                        key={activity.id}
                        className={s.segment}
                        data-checked={activity.checked || undefined}
                        data-skill={id || undefined}
                        style={
                          {
                            flexGrow: activity.minutes,
                            "--segment-colour": id ? `var(--skill-${id})` : "var(--action-tone)",
                          } as CSSProperties
                        }
                      />
                    );
                  })}
                </div>
              </div>
              <div className={s.overview} data-part="day-overview">
                <span className={t.meta}>
                  {checked} / {activities.length} validées
                </span>
                <span className={s.left}>
                  <DurationIcon size={iconSize.sm} aria-hidden="true" />
                  {left > 0 ? `${formatMinutes(left)} restantes` : "Tout est fait"}
                </span>
              </div>
              <ActivityCards
                scheduleId={day.scheduleId}
                cards={{ dateKey: day.dateKey }}
                showOverview={false}
                activities={activities}
                pending={pending}
                onToggle={onActivity}
              />
              <footer className={s.foot}>
                <p className={t.meta}>Les pauses ne sont pas comptées comme du temps d’étude.</p>
                <span className={s.validate}>
                  <span className={s.bloom}>
                    <TickBloom trigger={finishes} />
                  </span>
                  <ControlButton
                    variant={day.completed ? "secondary" : "primary"}
                    size="row"
                    icon={day.completed ? <RestartIcon size={iconSize.md} /> : <CorrectIcon size={iconSize.md} />}
                    aria-pressed={day.completed}
                    disabled={pending}
                    onClick={onDay}
                  >
                    {day.completed ? "Rouvrir la journée" : "Valider la journée"}
                  </ControlButton>
                </span>
              </footer>
            </>
          ) : (
            <p className={`${t.meta} ${s.empty}`}>Aucune activité ce jour-là.</p>
          )}
        </>
      )}

      <div className={s.notes} data-part="notes">
        <TextArea
          label="Notes personnelles"
          rows={3}
          value={notes}
          disabled={noteState === "saving"}
          placeholder="Une expression à retenir, un point à revoir…"
          onChange={(event) => {
            setNotes(event.target.value);
            setNoteState("unsaved");
          }}
          onBlur={() => {
            if (noteState === "unsaved") void save();
          }}
          status={
            <span className={s.noteStatus} data-state={noteState}>
              {noteState === "saving"
                ? "Enregistrement…"
                : noteState === "unsaved"
                  ? "Modifications non enregistrées"
                  : noteState === "error"
                    ? "Échec de l’enregistrement. Votre texte est conservé."
                    : "Notes enregistrées"}
              {(noteState === "error" || noteState === "unsaved") && (
                <ControlButton
                  variant="quiet"
                  size="row"
                  icon={<SaveIcon size={iconSize.md} />}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void save()}
                >
                  Enregistrer à nouveau
                </ControlButton>
              )}
            </span>
          }
        />
      </div>
    </Surface>
  );
}
