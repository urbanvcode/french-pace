"use client";
import { useEffect, useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import MomentMark from "@/components/ui/MomentMark";
import Surface from "@/components/ui/Surface";
import TextArea from "@/components/ui/TextArea";
import {
  CancelIcon,
  CorrectIcon,
  EditIcon,
  RestartIcon,
  SaveIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { swellWash } from "@/lib/page-wash";
import {
  activitiesFor,
  dailyGoal,
  formatMinutes,
  localDate,
  readJson,
  type Activity,
} from "@/lib/schedule/planner";
import { ActivityCards, DialogActions, PlanifierDialog, PlannerProblem } from "./PlannerPrimitives";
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
 * The Planifier's day (12.13): one glass panel in home's spirit. The date leads, one quiet line says
 * the theme, the time and the day's goal, then the day's rows (the shared row: round tick with
 * TickBloom, title that opens the activity's popup, competence mark and minutes), then the day's
 * thread and its note as rows with dividers. Validating the day is one round button by the count.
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
  const saved = readJson<{ text?: string }>(day.notesJson, {}).text || "";
  const [noteOpen, setNoteOpen] = useState(false);
  const [draft, setDraft] = useState(saved);
  const [noteState, setNoteState] = useState<"idle" | "saving" | "error">("idle");
  const activities = activitiesFor(day);
  const goal = dailyGoal(day);
  const checked = activities.filter((a) => a.checked).length;
  const minutes = activities.reduce((sum, a) => sum + a.minutes, 0);
  const left = activities.filter((a) => !a.checked).reduce((sum, a) => sum + a.minutes, 0);
  const isToday = day.dateKey === localDate();
  // A day just validated plays the « results » moment once, as home does.
  const [finishes, setFinishes] = useState(0);
  const wasCompleted = useRef(day.completed);
  useEffect(() => {
    if (day.completed && !wasCompleted.current) {
      setFinishes((count) => count + 1);
      swellWash();
    }
    wasCompleted.current = day.completed;
  }, [day.completed]);

  async function saveNote() {
    setNoteState("saving");
    try {
      await onNotes(draft);
      setNoteState("idle");
      setNoteOpen(false);
    } catch {
      setNoteState("error");
    }
  }

  const summary = day.isRestDay
    ? "Repos"
    : [
        day.completed
          ? "Journée validée"
          : left
            ? `${formatMinutes(left)} restantes`
            : "Toutes les activités sont faites",
        goal.required
          ? goal.met
            ? "objectif du jour atteint"
            : `objectif du jour ${goal.done}/${goal.required}`
          : "",
      ]
        .filter(Boolean)
        .join(" · ");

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
          <span className={t.label}>{isToday ? "Aujourd’hui" : "Votre séance"}</span>
          <h2 className={`${t.panelTitle} ${s.date}`}>{longDate(day.dateKey)}</h2>
          <p className={t.meta} role="status">
            {day.themeLabel && (
              <>
                <InteractiveText text={day.themeLabel} />
                {" · "}
              </>
            )}
            {!day.isRestDay && `${formatMinutes(minutes)} · `}
            {summary}
          </p>
        </div>
        {!day.isRestDay && activities.length > 0 && (
          <div className={s.tools}>
            <span className={`${t.label} ${s.count}`} aria-label={`${checked} activités validées sur ${activities.length}`}>
              {checked}/{activities.length}
              <MomentMark name="results" trigger={finishes} size="lg" />
            </span>
            <ControlButton
              variant="icon"
              tooltip={day.completed ? "Rouvrir la journée" : "Valider la journée"}
              aria-label={day.completed ? "Rouvrir la journée" : "Valider la journée"}
              aria-pressed={day.completed}
              disabled={pending}
              onClick={onDay}
            >
              {day.completed ? <RestartIcon size={iconSize.md} /> : <CorrectIcon size={iconSize.md} />}
            </ControlButton>
          </div>
        )}
      </header>

      {day.isRestDay || activities.length === 0 ? (
        <div className={s.row}>
          <p className={t.body}>
            {day.isRestDay
              ? "Une pause fait partie du programme. Rien à valider aujourd’hui."
              : "Aucune activité ce jour-là."}
          </p>
          {nextDay && (
            <p className={t.meta}>
              Prochaine séance : {longDate(nextDay.dateKey)} · {formatMinutes(nextDay.totalMinutes)}
            </p>
          )}
        </div>
      ) : (
        <div className={s.rows}>
          <ActivityCards
            scheduleId={day.scheduleId}
            compact
            dashboard
            showOverview={false}
            expandNext={false}
            activities={activities}
            pending={pending}
            onToggle={onActivity}
          />
        </div>
      )}

      {goal.mission && (
        <section className={s.row} aria-label="Fil du jour">
          <span className={t.label}>Fil du jour</span>
          <p className={t.body}>{goal.mission.topic}</p>
          {goal.mission.situation && <p className={t.meta}>{goal.mission.situation}</p>}
          {(goal.words.length > 0 || goal.structure) && (
            <p className={t.meta}>
              {goal.words.length > 0 && (
                <>
                  Mots : <InteractiveText text={goal.words.join(", ")} />
                </>
              )}
              {goal.words.length > 0 && goal.structure && " · "}
              {goal.structure && (
                <>
                  Structure : <InteractiveText text={goal.structure} />
                </>
              )}
            </p>
          )}
          {!goal.met && goal.next && (
            <p className={t.meta}>Étape suivante : {goal.next.title}</p>
          )}
        </section>
      )}

      <div className={`${s.row} ${s.noteRow}`}>
        <div className={s.titles}>
          <span className={t.label}>Note</span>
          <p className={saved ? t.body : t.meta}>{saved || "Aucune note pour ce jour."}</p>
        </div>
        <ControlButton
          variant="icon"
          tooltip={saved ? "Modifier la note" : "Ajouter une note"}
          aria-label={saved ? "Modifier la note" : "Ajouter une note"}
          onClick={() => {
            setDraft(saved);
            setNoteState("idle");
            setNoteOpen(true);
          }}
        >
          <EditIcon size={iconSize.md} />
        </ControlButton>
      </div>

      {noteOpen && (
        <PlanifierDialog
          title="Note du jour"
          onClose={() => {
            if (noteState !== "saving") setNoteOpen(false);
          }}
        >
          <TextArea
            label="Une expression à retenir, un point à revoir"
            rows={4}
            autoFocus
            value={draft}
            disabled={noteState === "saving"}
            onChange={(e) => setDraft(e.target.value)}
          />
          {noteState === "error" && (
            <PlannerProblem>
              <span>Échec de l’enregistrement. Votre texte est conservé.</span>
            </PlannerProblem>
          )}
          <DialogActions>
            <ControlButton
              variant="secondary"
              size="row"
              icon={<CancelIcon size={iconSize.md} />}
              disabled={noteState === "saving"}
              onClick={() => setNoteOpen(false)}
            >
              Annuler
            </ControlButton>
            <ControlButton
              variant="primary"
              size="row"
              icon={<SaveIcon size={iconSize.md} />}
              disabled={noteState === "saving"}
              onClick={() => void saveNote()}
            >
              {noteState === "saving" ? "Enregistrement…" : "Enregistrer"}
            </ControlButton>
          </DialogActions>
        </PlanifierDialog>
      )}
    </Surface>
  );
}
