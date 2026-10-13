"use client";
import { useState } from "react";
import { Check, Leaf } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  activitiesFor,
  formatDate,
  formatMinutes,
  localDate,
  readJson,
  type Activity,
} from "@/lib/schedule/planner";
import { ActivityCards, skills } from "./PlannerPrimitives";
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
  return (
    <section className="pl-panel pl-session" aria-busy={pending}>
      <div className="pl-session-header">
        <div>
          <span className="pl-kicker">
            {day.dateKey === localDate() ? "AUJOURD’HUI" : "VOTRE SÉANCE"}
          </span>
          <h2>{formatDate(day.dateKey)}</h2>
          <p>
            <InteractiveText text={day.themeLabel || ""} />
          </p>
        </div>
        <span className="pl-tag">
          {day.isRestDay ? (
            <>
              <Leaf size={15} />
              Repos
            </>
          ) : day.completed ? (
            <>
              <Check size={15} />
              Terminée
            </>
          ) : (
            formatMinutes(day.totalMinutes)
          )}
        </span>
      </div>
      {day.isRestDay ? (
        <div className="pl-rest">
          <Leaf size={30} />
          <h3>Une pause fait partie du programme.</h3>
          <p>Profitez de votre journée. Aucune activité à valider.</p>
          {nextDay && (
            <p>
              Prochaine séance : <strong>{formatDate(nextDay.dateKey)}</strong>{" "}
              · {formatMinutes(nextDay.totalMinutes)}
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="pl-session-progress">
            <span>
              {checked} / {activities.length} activités validées
            </span>
            <div
              className="pl-progress-by-activity"
              role="progressbar"
              aria-label="Activités validées"
              aria-valuemin={0}
              aria-valuemax={sessionMinutes}
              aria-valuenow={validatedActivityMinutes}
              aria-valuetext={`${validatedActivityMinutes} minutes validées sur ${sessionMinutes} minutes prévues`}
            >
              {activities.map((activity) => (
                <span
                  key={activity.id}
                  className={activity.checked ? "is-checked" : ""}
                  style={
                    {
                      "--activity-color":
                        skills[activity.skill]?.color || "#398676",
                      flex: `0 0 ${(activity.minutes / Math.max(1, sessionMinutes)) * 100}%`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          </div>
          <ActivityCards
            scheduleId={day.scheduleId}
            activities={activities}
            pending={pending}
            onToggle={onActivity}
          />
          <footer className="pl-session-footer">
            <small>
              Les pauses ne sont pas comptées comme du temps d’étude.
            </small>
            <TooltipButton
              className="pl-icon-button"
              tooltip={
                day.completed ? "Rouvrir la journée" : "Valider la journée"
              }
              aria-label={
                day.completed ? "Rouvrir la journée" : "Valider la journée"
              }
              disabled={pending}
              onClick={onDay}
            >
              <Check size={18} />
            </TooltipButton>
          </footer>
        </>
      )}
      <div className="pl-notes">
        <label htmlFor={`notes-${day.id}`}>Notes personnelles</label>
        <textarea
          id={`notes-${day.id}`}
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
        />
        <div aria-live="polite">
          {status === "saving"
            ? "Enregistrement…"
            : status === "unsaved"
              ? "Modifications non enregistrées"
              : status === "error"
                ? "Échec de l’enregistrement. Votre texte est conservé."
                : "Notes enregistrées"}
          {(status === "error" || status === "unsaved") && (
            <button className="pl-text-button" onClick={() => void save()}>
              Enregistrer à nouveau
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
