// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useSavedText } from "@/lib/use-saved-text";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Badge from "@/components/ui/Badge";
import TickBloom from "@/components/ui/TickBloom";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TextArea from "@/components/ui/TextArea";
import RingMeter from "@/components/ui/RingMeter";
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

/** How long a picked card keeps its ring. */
const HIGHLIGHT_MS = 1800;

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
  highlight,
  onHighlighted,
}: {
  day: ScheduleDayData;
  nextDay?: ScheduleDayData;
  pending: boolean;
  onActivity: (activity: Activity) => void;
  onDay: () => void;
  onNotes: (text: string) => Promise<void>;
  /** A competence picked in the week chart: its cards on this day are shown and ringed briefly. */
  highlight?: { skill: string; n: number } | null;
  onHighlighted?: () => void;
}) {
  const [savedNotes, setSavedNotes] = useState(readJson<{ text?: string }>(day.notesJson, {}).text || "");
  // On this device at each keystroke, in the programme a moment later: a reload loses nothing.
  const [notes, setNotes, forgetNotes] = useSavedText(`day-notes:${day.id}`, savedNotes);
  const [noteSave, setNoteSave] = useState<"idle" | "saving" | "error">("idle");
  const noteState = noteSave !== "idle" ? noteSave : notes === savedNotes ? "saved" : "unsaved";
  const noteLine = useRef<Promise<unknown>>(Promise.resolve());
  const activities = activitiesFor(day);
  const goal = dailyGoal(day);
  const checked = activities.filter((a) => a.checked).length;
  const minutes = activities.reduce((sum, a) => sum + a.minutes, 0);
  const done = activities.filter((a) => a.checked).reduce((sum, a) => sum + a.minutes, 0);
  const left = minutes - done;
  const isToday = day.dateKey === localDate();
  const ring = goal.required ? Math.min(100, Math.round((goal.done / goal.required) * 100)) : 0;
  // Bring cards into view and ring them for a moment (the week chart's blocks, the day bar's segments).
  const flashTimer = useRef<number | undefined>(undefined);
  const flash = (ids: string[]) => {
    const places = ids
      .map((id) => document.getElementById(`task-${id}`))
      .filter((place): place is HTMLElement => !!place);
    if (!places.length) return;
    document.querySelectorAll<HTMLElement>("[data-highlight]").forEach((place) => delete place.dataset.highlight);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    places[0].scrollIntoView({ behavior: still ? "auto" : "smooth", block: "nearest" });
    for (const place of places) place.dataset.highlight = "";
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(
      () => places.forEach((place) => delete place.dataset.highlight),
      HIGHLIGHT_MS,
    );
  };
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);
  useEffect(() => {
    if (!highlight) return;
    const frame = requestAnimationFrame(() => {
      flash(activities.filter((a) => a.skill === highlight.skill).map((a) => a.id));
      onHighlighted?.();
    });
    return () => cancelAnimationFrame(frame);
    // Only a new pick flashes; the list itself is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlight?.n]);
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

  // One save after the other, so the last text typed is the one that stays.
  function save() {
    const job = noteLine.current.then(async () => {
      setNoteSave("saving");
      try {
        await onNotes(notes);
        setSavedNotes(notes);
        forgetNotes(notes);
        setNoteSave("idle");
      } catch {
        setNoteSave("error");
      }
    });
    noteLine.current = job;
    return job;
  }
  useEffect(() => {
    if (notes === savedNotes) return;
    const timer = window.setTimeout(() => void save(), 900);
    return () => window.clearTimeout(timer);
    // A new text starts the wait; a failed save waits for the next word or the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes]);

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
              <RingMeter share={ring / 100} tone="flag-1" size="sm" />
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
                  role="group"
                  aria-label={`Activités du jour : ${done} minutes validées sur ${minutes} minutes prévues`}
                >
                  {activities.map((activity, index) => {
                    const id = skillIdOf(activity.skill);
                    return (
                      <SurfaceButton
                        key={activity.id}
                        className={s.segment}
                        aria-label={`${index + 1}. ${activity.title}, ${activity.checked ? "validée" : "à faire"}. Afficher l’activité.`}
                        onClick={() => flash([activity.id])}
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
          placeholder="Une expression à retenir, un point à revoir…"
          onChange={(event) => {
            setNotes(event.target.value);
            setNoteSave((state) => (state === "error" ? "idle" : state));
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
