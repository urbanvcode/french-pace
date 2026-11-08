"use client";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  CorrectIcon,
  RestDayIcon,
  RestartIcon,
  SaveIcon,
  ThreadIcon,
  iconSize,
} from "@/components/ui/icons";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import TextArea from "@/components/ui/TextArea";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  activitiesFor,
  dailyGoal,
  formatDate,
  formatMinutes,
  localDate,
  readJson,
  type Activity,
} from "@/lib/schedule/planner";
import { swellWash } from "@/lib/page-wash";
import DayPlan from "./DayPlan";
import { skillIdOf } from "@/lib/schedule/week-blocks";
import s from "./ScheduleDayDetail.module.css";
import type { ScheduleDayData } from "./ScheduleView";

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
  const [notes, setNotes] = useState(
    readJson<{ text?: string }>(day.notesJson, {}).text || "",
  );
  const [status, setStatus] = useState<
    "saved" | "unsaved" | "saving" | "error"
  >("saved");
  const activities = activitiesFor(day);
  const goal = dailyGoal(day);
  const nextSource = goal.next?.brief?.sourceActivityIds
    .map((id) => activities.find((a) => a.id === id))
    .find(Boolean);
  const checked = activities.filter((a) => a.checked).length;
  const sessionMinutes = activities.reduce(
    (sum, activity) => sum + activity.minutes,
    0,
  );
  const validatedActivityMinutes = activities
    .filter((activity) => activity.checked)
    .reduce((sum, activity) => sum + activity.minutes, 0);
  async function save() {
    setStatus("saving");
    try {
      await onNotes(notes);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }
  const percent = goal.required
    ? Math.min(100, Math.round((goal.done / goal.required) * 100))
    : 0;
  // A day just finished plays the « results » moment over its badge, as on home.
  const [finishes, setFinishes] = useState(0);
  const wasCompleted = useRef(day.completed);
  useEffect(() => {
    if (day.completed && !wasCompleted.current) {
      setFinishes((count) => count + 1);
      swellWash();
    }
    wasCompleted.current = day.completed;
  }, [day.completed]);
  const remaining = sessionMinutes - validatedActivityMinutes;
  return (
    <DayPlan
      label="Séance"
      kicker={day.dateKey === localDate() ? "Aujourd’hui" : "Votre séance"}
      heading={formatDate(day.dateKey)}
      theme={day.themeLabel ? <InteractiveText text={day.themeLabel} /> : undefined}
      aside={
        <Badge>
          {day.isRestDay ? (
            <>
              <RestDayIcon size={iconSize.sm} aria-hidden="true" /> Repos
            </>
          ) : day.completed ? (
            <>
              <CorrectIcon size={iconSize.sm} aria-hidden="true" /> Terminée
            </>
          ) : (
            formatMinutes(day.totalMinutes)
          )}
        </Badge>
      }
      className={s.panel}
      busy={pending}
      finishes={finishes}
      scheduleId={day.scheduleId}
      activities={activities}
      pending={pending}
      onToggle={onActivity}
      before={
        <div className={s.before}>
          {goal.mission && (
            <section className={s.thread} aria-label="Fil du jour">
              <div className={s.threadHead}>
                <ThreadIcon size={iconSize.md} aria-hidden="true" />
                <span className={s.kicker}>Fil du jour</span>
              </div>
              <strong className={s.threadTopic}>{goal.mission.topic}</strong>
              <span className={s.muted}>{goal.mission.situation}</span>
              {(goal.words.length > 0 || goal.structure) && (
                <dl className={s.threadParts}>
                  {goal.words.length > 0 && (
                    <div>
                      <dt>Mots du jour</dt>
                      <dd className={s.pills}>
                        {goal.words.map((word) => (
                          <Badge key={word}>
                            <InteractiveText text={word} />
                          </Badge>
                        ))}
                      </dd>
                    </div>
                  )}
                  {goal.structure && (
                    <div>
                      <dt>Structure</dt>
                      <dd className={s.pills}>
                        <Badge>
                          <InteractiveText text={goal.structure} />
                        </Badge>
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </section>
          )}
          <div className={s.goal} role="status">
            <span
              className={s.ring}
              style={{ "--ring": percent } as CSSProperties}
              aria-hidden="true"
            />
            {goal.met ? (
              <span>
                <strong>Objectif du jour atteint.</strong>{" "}
                {goal.next
                  ? "Les étapes restantes consolident ce que vous avez fait."
                  : "Toutes les étapes sont faites."}
              </span>
            ) : (
              <span>
                <strong>
                  Objectif du jour : {goal.done} / {goal.required}
                </strong>
                {goal.next && (
                  <>
                    {" "}
                    · Étape suivante : {goal.next.title}
                    {nextSource && <> · reprend <em>{nextSource.title}</em></>}
                  </>
                )}
              </span>
            )}
          </div>
          <div className={s.progress}>
            <span className={s.muted}>
              {checked} / {activities.length} activités validées · le temps de chaque activité
            </span>
            <div
              className={s.byActivity}
              data-part="activity-time"
              role="progressbar"
              aria-label="Activités validées"
              aria-valuemin={0}
              aria-valuemax={sessionMinutes}
              aria-valuenow={validatedActivityMinutes}
              aria-valuetext={`${validatedActivityMinutes} minutes validées sur ${sessionMinutes} minutes prévues`}
            >
              {activities.map((activity) => {
                const id = skillIdOf(activity.skill);
                return (
                  <span
                    key={activity.id}
                    data-checked={activity.checked || undefined}
                    style={
                      {
                        "--activity-colour": id ? `var(--skill-${id})` : "var(--action-tone)",
                        flexGrow: activity.minutes,
                      } as CSSProperties
                    }
                  />
                );
              })}
            </div>
          </div>
        </div>
      }
      empty={
        <div className={s.rest}>
          <RestDayIcon size={iconSize.xl} aria-hidden="true" />
          <h3 className={s.restTitle}>
            {day.isRestDay ? "Une pause fait partie du programme." : "Aucune activité ce jour-là."}
          </h3>
          <span className={s.muted}>
            {day.isRestDay
              ? "Profitez de votre journée. Aucune activité à valider."
              : "Adaptez votre programme pour organiser la suite."}
          </span>
          {nextDay && (
            <span className={s.muted}>
              Prochaine séance : <strong>{formatDate(nextDay.dateKey)}</strong> ·{" "}
              {formatMinutes(nextDay.totalMinutes)}
            </span>
          )}
        </div>
      }
      after={
        <TextArea
          className={s.notes}
          id={`notes-${day.id}`}
          label="Notes personnelles"
          rows={3}
          value={notes}
          disabled={status === "saving"}
          onChange={(e) => {
            setNotes(e.target.value);
            setStatus("unsaved");
          }}
          onBlur={() => {
            if (status === "unsaved") void save();
          }}
          placeholder="Une expression à retenir, un point à revoir…"
          status={
            <>
              {status === "saving"
                ? "Enregistrement…"
                : status === "unsaved"
                  ? "Modifications non enregistrées"
                  : status === "error"
                    ? "Échec de l’enregistrement. Votre texte est conservé."
                    : "Notes enregistrées"}
              {(status === "error" || status === "unsaved") && (
                <ControlButton
                  variant="quiet"
                  size="row"
                  icon={<SaveIcon size={iconSize.md} />}
                  onClick={() => void save()}
                >
                  Enregistrer à nouveau
                </ControlButton>
              )}
            </>
          }
        />
      }
      footText={
        day.isRestDay || activities.length === 0
          ? "Les pauses ne sont pas comptées comme du temps d’étude."
          : day.completed
            ? "Journée validée."
            : remaining > 0
              ? `Encore ${formatMinutes(remaining)}`
              : "Toutes les activités sont validées."
      }
      footAction={
        !day.isRestDay &&
        activities.length > 0 && (
          <ControlButton
            variant={day.completed ? "secondary" : "primary"}
            size="row"
            icon={
              day.completed ? (
                <RestartIcon size={iconSize.md} />
              ) : (
                <CorrectIcon size={iconSize.md} />
              )
            }
            disabled={pending}
            onClick={onDay}
          >
            {day.completed ? "Rouvrir la journée" : "Valider la journée"}
          </ControlButton>
        )
      }
    />
  );
}
