// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, MouseEvent } from "react";
import { useRouter } from "next/navigation";
import ActivityTags, { hasActivityTags } from "./ActivityTags";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TickRing from "@/components/ui/TickRing";
import {
  CatchUpIcon,
  ContinueIcon,
  CorrectIcon,
  DeleteIcon,
  LoadingIcon,
  OpenIcon,
  PartialIcon,
  PlayIcon,
  ReportIcon,
  RestartIcon,
  RevealIcon as ReviewIcon,
  SaveActivityIcon,
  SavedActivityIcon,
  TodayIcon,
  UpcomingIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { scheduledActivityLink } from "@/lib/schedule/activity-launch";
import { stageLabels } from "@/lib/schedule/engine";
import { formatDate, formatMinutes, type Activity } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import s from "./ActivityCard.module.css";

export type ActivityTask = {
  custom?: boolean;
  scheduleId: string;
  scheduleTitle?: string;
  dateKey: string;
  activity: Activity;
  resumeAttemptId?: string | null;
  resumeStatus?: string | null;
  reportAttemptId?: string | null;
  lastAttemptedAt?: string | null;
  lastCorrectedAt?: string | null;
  checkedAt?: string | null;
  /** In « Activités enregistrées »: the saved version this card opens, when it was saved and made. */
  savedAttemptId?: string;
  savedAt?: string;
  versionCreatedAt?: string;
};

/** The card's bookmark: keep the version it opens, or let it go. */
export type CardSave = { saved: boolean; pending: boolean; onToggle: () => void };

/** What a card shows first, from the most pressing. */
export type CardState = "done" | "failed" | "generating" | "progress" | "answered" | "overdue" | "today" | "planned";

export function cardState(task: ActivityTask, today: string): CardState {
  if (task.activity.checked) return "done";
  if (task.resumeAttemptId && task.resumeStatus === "failed") return "failed";
  if (task.resumeAttemptId && ["generating", "pending"].includes(task.resumeStatus || "")) return "generating";
  if (task.resumeAttemptId) return "progress";
  if (task.reportAttemptId) return "answered";
  return task.dateKey < today ? "overdue" : task.dateKey === today ? "today" : "planned";
}

/** Each state's small mark, shared by the card and the list's rows. */
export const stateMarks = {
  done: { label: "Validée", icon: CorrectIcon, tone: "neutral" },
  failed: { label: "Préparation interrompue", icon: WarningIcon, tone: "warn" },
  generating: { label: "En préparation", icon: LoadingIcon, tone: "neutral" },
  progress: { label: "En cours", icon: PartialIcon, tone: "neutral" },
  answered: { label: "À valider", icon: CorrectIcon, tone: "neutral" },
  overdue: { label: "À rattraper", icon: CatchUpIcon, tone: "warn" },
  today: { label: "Aujourd’hui", icon: TodayIcon, tone: "neutral" },
  planned: { label: "Planifiée", icon: UpcomingIcon, tone: "neutral" },
} as const;

/** The one thing each state asks for. */
export const actions: Record<CardState, { label: string; icon: typeof PlayIcon }> = {
  done: { label: "Revoir", icon: ReviewIcon },
  answered: { label: "Valider", icon: CorrectIcon },
  failed: { label: "Réessayer", icon: RestartIcon },
  generating: { label: "Ouvrir", icon: OpenIcon },
  progress: { label: "Reprendre", icon: ContinueIcon },
  overdue: { label: "Commencer", icon: PlayIcon },
  today: { label: "Commencer", icon: PlayIcon },
  planned: { label: "Commencer", icon: PlayIcon },
};

/**
 * Colour is what the learner has done (22 Dec 2026, their rule): a white card is still to do, half of it
 * is coloured once begun, all of it when every answer is in; the tick is what says finished.
 */
export const FILL: Record<CardState, "none" | "half" | "full"> = { done: "full", answered: "full", progress: "half", generating: "none", failed: "none", overdue: "none", today: "none", planned: "none" };
export const WORDS: Partial<Record<CardState, string>> = { done: "Finie", answered: "À valider", progress: "Commencée", generating: "En préparation", failed: "À relancer" };

/** Keep this version, see its last report, delete one made on demand: on the card's back, at a row's end. */
export function ActivityTools({ task, pending, save, onDelete }: { task: ActivityTask; pending: boolean; save?: CardSave; onDelete?: () => void }) {
  const router = useRouter();
  const { heading } = studentActivityCopy(task.activity);
  if (!save && !task.reportAttemptId && !onDelete) return null;
  return (
    <ControlGroup aria-label={`Plus d’actions : ${heading}`}>
      {save && (
        <ControlButton
          variant="icon"
          tooltip={save.saved ? "Retirer des activités enregistrées" : "Enregistrer cette version"}
          aria-label={`${save.saved ? "Retirer des activités enregistrées" : "Enregistrer cette version"} : ${heading}`}
          aria-pressed={save.saved}
          disabled={save.pending}
          onClick={save.onToggle}
        >
          {save.saved ? <SavedActivityIcon size={iconSize.md} /> : <SaveActivityIcon size={iconSize.md} />}
        </ControlButton>
      )}
      {task.reportAttemptId && (
        <ControlButton
          variant="icon"
          tooltip="Voir le dernier bilan"
          aria-label={`Voir le dernier bilan : ${heading}`}
          onClick={() => router.push(`${scheduledActivityLink(task.activity, task.scheduleId)}&attempt=${encodeURIComponent(task.reportAttemptId!)}&report=1`)}
        >
          <ReportIcon size={iconSize.md} />
        </ControlButton>
      )}
      {onDelete && (
        <ControlButton variant="icon" danger tooltip="Supprimer l’activité personnalisée" aria-label={`Supprimer l’activité personnalisée : ${heading}`} disabled={pending} onClick={onDelete}>
          <DeleteIcon size={iconSize.md} />
        </ControlButton>
      )}
    </ControlGroup>
  );
}

const when = (value: string) =>
  new Date(value).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * One activity: a card that keeps its place and its size, and flips to say what you will do and all you
 * can do with it. The front has its competence, its drawing, its name, the tick and the way in.
 */
export default function ActivityCard({
  task,
  today,
  order,
  pending,
  turned,
  next = false,
  date,
  href,
  onTurn,
  onToggle,
  onDelete,
  save,
}: {
  task: ActivityTask;
  today: string;
  order: number;
  pending: boolean;
  /** The card shows its back. */
  turned: boolean;
  /** The one to do now: an outline, never a fill. */
  next?: boolean;
  /** Its day, beside its length, where the list doesn't already say it. */
  date?: string;
  /** Where it opens: the attempt under way, or the activity. */
  href: string;
  onTurn: () => void;
  onToggle: () => void;
  onDelete?: () => void;
  /** Absent when the activity has no version yet to keep. */
  save?: CardSave;
}) {
  const router = useRouter();
  const a = task.activity;
  const skill = (a.skill in skills ? a.skill : "reading") as SkillId;
  const copy = studentActivityCopy(a);
  const state = cardState(task, today);
  const action = actions[state];
  const run = state === "answered" ? onToggle : () => router.push(href);
  const recent = task.versionCreatedAt
    ? `version du ${when(task.versionCreatedAt)}`
    : task.lastAttemptedAt && (!task.checkedAt || task.lastAttemptedAt > task.checkedAt)
      ? `essayée le ${when(task.lastAttemptedAt)}`
      : task.checkedAt
        ? `validée le ${when(task.checkedAt)}`
        : "";
  const facts = [a.cefrLevel || "Français général", formatMinutes(a.minutes), (a.learningStage && stageLabels[a.learningStage]) || "Pratique", formatDate(task.dateKey), recent].filter(Boolean).join(" · ");
  const summary = copy.objective || (a.guidance !== copy.heading ? a.guidance : "");
  const steps = a.steps?.length ? a.steps : summary ? [summary] : [];
  const Icon = skillIcons[skill];
  const ActionIcon = action.icon;
  const toggleLabel = a.checked ? "Marquer comme non terminée" : "Marquer comme terminée";
  const word = WORDS[state] ?? (next ? "À suivre" : "");
  const flip = (event: MouseEvent) => {
    if ((event.target as Element).closest("button,a,.interactive-word,.global-word-menu") || window.getSelection()?.toString().trim()) return;
    onTurn();
  };
  return (
    // The arrival is on the wrapper: motion-enter's fill holds a transform that would cancel the lift.
    <div className={`${s.place} motion-enter`} style={{ "--motion-order": Math.min(order, 11), "--tone": skillColors[skill] } as CSSProperties}>
      <article
        id={`activity-card-${task.scheduleId}-${a.id}${task.savedAttemptId ? `-${task.savedAttemptId}` : ""}`}
        className={s.card}
        data-skill={skill}
        data-state={state}
        data-fill={FILL[state]}
        data-next={next || undefined}
        data-turned={turned || undefined}
        data-custom={task.custom || undefined}
        aria-label={copy.heading}
      >
        <div className={s.inner}>
          <div className={s.front} inert={turned} onClick={flip} data-card-face="front">
            <div className={s.sign}>
              <Icon size={iconSize.md} aria-hidden="true" />
              <span>{skills[skill].shortLabel}</span>
              <TickRing checked={!!a.checked} tooltip={toggleLabel} label={`${toggleLabel} : ${copy.heading}`} disabled={pending} onToggle={onToggle} />
            </div>
            <SurfaceButton className={s.picture} aria-label={`Voir le détail : ${copy.heading}`} onClick={onTurn}>
              <SkillDrawing skill={skill} />
            </SurfaceButton>
            {hasActivityTags(task) && (
              <div className={s.tags}>
                <ActivityTags task={task} />
              </div>
            )}
            <h3 className={s.name}>
              <InteractiveText text={copy.heading} />
            </h3>
            <footer className={s.foot}>
              <span>
                <span className={s.length}>{date ? `${date}, ` : ""}{formatMinutes(a.minutes)}</span>
                {word && <em>{word}</em>}
              </span>
              <ControlButton variant="icon" size="row" className={s.action} tooltip={action.label} aria-label={`${action.label} : ${copy.heading}`} disabled={state === "answered" && pending} onClick={run}>
                <ActionIcon size={iconSize.md} aria-hidden="true" className={state === "generating" ? s.turning : undefined} />
              </ControlButton>
            </footer>
          </div>
          <div className={s.back} inert={!turned} onClick={flip} data-card-face="back">
            <SurfaceButton className={s.turn} aria-label={`Retourner la carte : ${copy.heading}`} onClick={onTurn}>
              <Icon size={iconSize.md} aria-hidden="true" />
              <span>{skills[skill].shortLabel}</span>
              <RestartIcon size={iconSize.md} aria-hidden="true" />
            </SurfaceButton>
            <ul className={s.steps}>
              {steps.slice(0, 3).map((step) => (
                <li key={step}>
                  <InteractiveText text={step} />
                </li>
              ))}
            </ul>
            <p className={s.facts}>{facts}</p>
            <div className={s.tools}>
              <ActivityTools task={task} pending={pending} save={save} onDelete={onDelete} />
            </div>
            <ControlButton variant="primary" size="row" className={s.launch} disabled={state === "answered" && pending} icon={<ActionIcon size={iconSize.md} aria-hidden="true" />} onClick={run}>
              {action.label}
            </ControlButton>
          </div>
        </div>
      </article>
    </div>
  );
}
