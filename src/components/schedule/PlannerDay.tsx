// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import ControlButton from "@/components/ui/ControlButton";
import MomentMark from "@/components/ui/MomentMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TickBloom from "@/components/ui/TickBloom";
import { ContinueIcon, CorrectIcon, DurationIcon, InfoIcon, NoteIcon, PlayIcon, RestDayIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { dailyGoal, formatMinutes, readJson, type Activity } from "@/lib/schedule/planner";
import { skillColors, skills } from "@/lib/skill-appearance";
import { motionMs } from "@/lib/motion";
import { swellWash } from "@/lib/page-wash";
import DayNotes from "./DayNotes";
import { heading, longDate, skillOf, upper, type Day, type Planner } from "./planner-parts";
import s from "./Planner.module.css";

export const goIcons = { Revoir: ContinueIcon, Reprendre: RestartIcon, Commencer: PlayIcon };

/** An activity as a tile, as wide as it is long. White until it is done, then in its colour. The whole tile opens it. */
function Tile({ planner, order, dateKey, activity, next }: { planner: Planner; order: number; dateKey: string; activity: Activity; next: boolean }) {
  const skill = skillOf(activity);
  const Icon = skillIcons[skill];
  const word = planner.wordFor(activity);
  const Go = goIcons[word];
  return (
    <article id={`task-${activity.id}`} className={s.tile} data-skill={skill} data-done={activity.checked || undefined} data-next={next || undefined} style={{ "--tone": skillColors[skill], "--long": activity.minutes, "--motion-order": order } as CSSProperties}>
      <SurfaceButton className={s.tileOpen} aria-label={`${planner.launchState(activity).label} : ${activity.title}`} onClick={() => planner.launch(activity)}>
        <span className={s.tileMark}>
          <Icon size={iconSize.lg} aria-hidden="true" />
        </span>
        <b>{heading(activity)}</b>
        <span className={s.tileFoot}>
          <small>
            {skills[skill].shortLabel} · {formatMinutes(activity.minutes)}
          </small>
          <span className={s.tileGo}>
            <Go size={iconSize.sm} aria-hidden="true" />
            {word}
          </span>
        </span>
      </SurfaceButton>
      <span className={s.tileTools}>
        <ControlButton variant="icon" size="inline" className={s.tileInfo} tooltip="Voir les consignes et la méthode" aria-label={`Voir les consignes : ${activity.title}`} onClick={() => planner.setMethod(activity.id)}>
          <InfoIcon size={iconSize.sm} aria-hidden="true" />
        </ControlButton>
        <span className={s.tick}>
          <ControlButton variant="icon" size="inline" tooltip={activity.checked ? "Annuler la validation" : "Valider après votre pratique"} aria-label={`${activity.checked ? "Décocher" : "Terminer"} : ${activity.title}`} aria-pressed={!!activity.checked} disabled={planner.pending} onClick={() => planner.toggle(dateKey, activity)}>
            <CorrectIcon size={iconSize.sm} aria-hidden="true" />
          </ControlButton>
          <TickBloom trigger={planner.ticked.id === activity.id ? planner.ticked.count : 0} />
        </span>
      </span>
    </article>
  );
}

/** The open day, under its own column: its story, its activities in a row, its goal and notes. */
export default function PlannerDay({ planner, day, edge, children, onNotes }: { planner: Planner; day: Day; edge?: "start" | "end"; /** The week's missed activities, on its catch-up day. */ children?: ReactNode; onNotes: (text: string) => Promise<void> }) {
  const { today } = planner;
  const [notes, setNotes] = useState(false);
  const goal = dailyGoal(day.data);
  const full = day.data.completed;
  // The day finished here plays its moment once.
  const [finishes, setFinishes] = useState(0);
  const [cheering, setCheering] = useState(false);
  useEffect(() => {
    if (!cheering) return;
    const timer = setTimeout(() => setCheering(false), motionMs("--motion-moment"));
    return () => clearTimeout(timer);
  }, [cheering]);
  const was = useRef({ key: day.key, full });
  useEffect(() => {
    if (was.current.key === day.key && full && !was.current.full) {
      setFinishes((count) => count + 1);
      setCheering(true);
      swellWash();
    }
    was.current = { key: day.key, full };
  }, [day.key, full]);
  const nextDay = planner.days.find((item) => item.key > day.key && !item.rest && !item.data.completed);
  const next = day.key >= today ? day.activities.find((activity) => !activity.checked)?.id : undefined;
  // Notes already written are shown; an empty page waits behind its button.
  const written = !!readJson<{ text?: string }>(day.data.notesJson, {}).text;
  const noteButton = !written && (
    <ControlButton size="row" variant="quiet" aria-expanded={notes} icon={<NoteIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setNotes(!notes)}>
      Notes
    </ControlButton>
  );
  return (
    <section className={s.panel} data-edge={edge} data-part="session" aria-label="Séance" aria-busy={planner.pending}>
      <div key={day.key} className={`${s.panelIn} motion-step-forward`} data-part="day-glide">
        <header className={s.story} data-part="thread" role="group" aria-label="Fil du jour">
          <div>
            <span className={s.when} data-part="day-date">
              {day.key === today ? "Aujourd’hui" : upper(longDate(day.key))}
              {!day.rest && (
                <>
                  <DurationIcon size={iconSize.sm} aria-hidden="true" /> {day.done && !full ? `${formatMinutes(day.total - day.done)} restantes` : formatMinutes(day.total)}
                </>
              )}
            </span>
            <h2>{day.rest ? "Une pause fait partie du programme." : goal.mission ? <InteractiveText text={goal.mission.topic} /> : day.data.themeLabel ? <InteractiveText text={day.data.themeLabel} /> : "Votre séance"}</h2>
            {goal.mission?.situation && (
              <p>
                <InteractiveText text={goal.mission.situation} />
              </p>
            )}
            {day.rest && nextDay && (
              <p>
                Prochaine séance : {longDate(nextDay.key)}, {formatMinutes(nextDay.total)}.
              </p>
            )}
          </div>
          {day.rest ? (
            <RestDayIcon size={iconSize.xl} aria-hidden="true" />
          ) : (
            (goal.words.length > 0 || goal.structure) && (
              <dl className={s.words}>
                {goal.words.length > 0 && (
                  <div data-part="day-words" style={{ "--tone": "var(--skill-vocabulary)" } as CSSProperties}>
                    <dt>Mots du jour</dt>
                    <dd>
                      {goal.words.map((word) => (
                        <span key={word}>
                          <InteractiveText text={word} contextText={goal.mission?.situation} />
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                {goal.structure && (
                  <div data-part="day-structure" style={{ "--tone": "var(--skill-grammar)" } as CSSProperties}>
                    <dt>Structure</dt>
                    <dd>
                      <span>
                        <InteractiveText text={goal.structure} />
                      </span>
                    </dd>
                  </div>
                )}
              </dl>
            )
          )}
        </header>
        {children}
        {!day.rest && (
          <>
            <div className={s.strip} role="group" aria-label="Activités de la séance" data-part="activity-cards" data-cheer={cheering || undefined}>
              {day.activities.map((activity, index) => (
                <Tile key={activity.id} order={index} planner={planner} dateKey={day.key} activity={activity} next={activity.id === next} />
              ))}
              {/* The finish plays over the work it celebrates: the tiles hop in turn under it. */}
              <MomentMark name="results" trigger={finishes} size="lg" />
            </div>
            {!day.activities.length && <p className={s.quiet}>Aucune activité ce jour-là.</p>}
            <footer className={s.panelFoot}>
              {goal.required > 0 && (
                <span className={s.aim} role="img" data-part="goal" aria-label={`Objectif du jour : ${goal.done} sur ${goal.required}`}>
                  {Array.from({ length: goal.required }, (_, index) => (
                    <i key={index} data-done={index < goal.done || undefined} />
                  ))}
                  <span>{goal.met ? "Objectif du jour atteint" : `Objectif du jour : encore ${goal.required - goal.done}`}</span>
                </span>
              )}
              {noteButton}
              {day.activities.length > 0 && (
                <span className={s.tick}>
                  <ControlButton size="row" aria-pressed={full} disabled={planner.pending} icon={full ? <RestartIcon size={iconSize.md} aria-hidden="true" /> : <CorrectIcon size={iconSize.md} aria-hidden="true" />} onClick={() => planner.finish(day.data)}>
                    {full ? "Rouvrir la journée" : "Valider la journée"}
                  </ControlButton>
                </span>
              )}
            </footer>
          </>
        )}
        {day.rest && <footer className={s.panelFoot}>{noteButton}</footer>}
        {(notes || written) && <DayNotes key={day.data.id} day={day.data} onNotes={onNotes} />}
      </div>
    </section>
  );
}
