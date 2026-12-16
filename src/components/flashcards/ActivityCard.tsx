// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import TickRing from "@/components/ui/TickRing";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  CatchUpIcon,
  ContinueIcon,
  CorrectIcon,
  DeleteIcon,
  DurationIcon,
  LoadingIcon,
  OpenIcon,
  PartialIcon,
  PlayIcon,
  InfoIcon,
  ReportIcon,
  SaveActivityIcon,
  SavedActivityIcon,
  RevealIcon as ReviewIcon,
  RestartIcon,
  TodayIcon,
  UpcomingIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { stageIcons } from "@/components/schedule/StageLabel";
import { stageLabels } from "@/lib/schedule/engine";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { scheduledActivityLink } from "@/lib/schedule/activity-launch";
import { formatDate, formatMinutes, type Activity } from "@/lib/schedule/planner";
import { studentActivityCopy } from "@/lib/schedule/student-copy";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./ActivityCard.module.css";

/** The grid of cards, so its spacing lives with the card. */
export const activityCardGrid = s.grid;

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
export type CardState = "done" | "failed" | "generating" | "progress" | "overdue" | "today" | "planned";

export function cardState(task: ActivityTask, today: string): CardState {
  if (task.activity.checked) return "done";
  if (task.resumeAttemptId && task.resumeStatus === "failed") return "failed";
  if (task.resumeAttemptId && ["generating", "pending"].includes(task.resumeStatus || "")) return "generating";
  if (task.resumeAttemptId) return "progress";
  return task.dateKey < today ? "overdue" : task.dateKey === today ? "today" : "planned";
}

/** Each state's small mark, shared by the card and the list's rows. */
export const stateMarks = {
  done: { label: "Validée", icon: CorrectIcon, tone: "neutral" },
  failed: { label: "Préparation interrompue", icon: WarningIcon, tone: "warn" },
  generating: { label: "En préparation", icon: LoadingIcon, tone: "neutral" },
  progress: { label: "En cours", icon: PartialIcon, tone: "neutral" },
  overdue: { label: "À rattraper", icon: CatchUpIcon, tone: "warn" },
  today: { label: "Aujourd’hui", icon: TodayIcon, tone: "neutral" },
  planned: { label: "Planifiée", icon: UpcomingIcon, tone: "neutral" },
} as const;

/**
 * The Planifier's card (12.13c): the same card, with what its day grid always had. Its number in the
 * day, the info button (the popup with the mission and the method), its own launch (a lesson draft,
 * the last place, a prepared attempt) and its old control names. A click on the card opens the popup.
 */
export type PlanifierCardParts = {
  number: number;
  onInfo: () => void;
  launch: { label: string; resumed: boolean };
  onLaunch: () => void;
  /** The tick's name, which names the work. */
  toggleLabel: string;
};

const when = (value: string) =>
  new Date(value).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * One activity in the Activités grid (12.15). Its competence gives it its identity: a faint tint,
 * the SkillMark, and the competence's icon drawn large and faint in a corner. The name leads, its
 * situation and mission sit quieter beneath, the date, time and stage are small marks at the foot.
 * Its state is drawn: an empty ring to validate (a tick that blooms once done), a ring round the
 * card while it is in progress, a mark while it is being prepared or when that failed. One main
 * action; the last report and delete wait in a capsule that shows on hover and focus.
 */
export default function ActivityCard({
  task,
  today,
  order,
  pending,
  onToggle,
  onDelete,
  planifier,
  save,
}: {
  task: ActivityTask;
  today: string;
  order: number;
  pending: boolean;
  onToggle: () => void;
  onDelete?: () => void;
  planifier?: PlanifierCardParts;
  /** Absent when the activity has no version yet to keep. */
  save?: CardSave;
}) {
  const router = useRouter();
  const a = task.activity;
  const skill = (a.skill in skills ? a.skill : "reading") as SkillId;
  const copy = studentActivityCopy(a);
  const state: CardState =
    planifier?.launch.resumed && !a.checked ? "progress" : cardState(task, today);
  const badge = stateMarks[state];
  const href = scheduledActivityLink(a, task.scheduleId) || "/flashcards?tab=activities";
  const open =
    (task.resumeAttemptId ? `${href}&attempt=${encodeURIComponent(task.resumeAttemptId)}` : href) +
    (task.savedAttemptId ? "&from=saved" : "");
  const summary = copy.objective || (a.guidance !== copy.heading && a.guidance !== copy.context ? a.guidance : "");
  const action = planifier
    ? { label: state === "done" ? "Revoir" : planifier.launch.resumed ? "Reprendre" : "Commencer", icon: state === "done" ? ReviewIcon : planifier.launch.resumed ? ContinueIcon : PlayIcon }
    : state === "failed"
      ? { label: "Réessayer", icon: RestartIcon }
      : state === "generating"
        ? { label: "Ouvrir", icon: OpenIcon }
        : state === "progress"
          ? { label: "Reprendre", icon: ContinueIcon }
          : state === "done"
            ? { label: "Revoir", icon: ReviewIcon }
            : { label: "Commencer", icon: PlayIcon };
  const recent = task.versionCreatedAt
    ? `Version du ${when(task.versionCreatedAt)}`
    : task.lastAttemptedAt && (!task.checkedAt || task.lastAttemptedAt > task.checkedAt)
      ? `Essayée le ${when(task.lastAttemptedAt)}`
      : task.checkedAt
        ? `Validée le ${when(task.checkedAt)}`
        : "";
  const Motif = skillIcons[skill];
  // An unknown or missing stage (old data) falls back to the plain practice mark.
  const Stage = (a.learningStage && stageIcons[a.learningStage]) || PlayIcon;
  const Icon = badge.icon;
  const ActionIcon = action.icon;
  const toggleLabel = a.checked ? "Marquer comme non terminée" : "Marquer comme terminée";
  // In the Planifier the day is known: its own state marks stay quiet unless they say something.
  const showBadge = state !== "done" && (!planifier || !["today", "planned", "overdue"].includes(state));
  const go = planifier ? planifier.onLaunch : () => router.push(open);
  return (
    // The arrival is on the wrapper: motion-enter's fill holds a transform that would cancel the lift.
    <div className={`${s.place} motion-enter`} style={{ "--motion-order": Math.min(order, 11) } as CSSProperties}>
    <Surface
      as="article"
      // In the Planifier the cards sit inside the day's glass panel: a card surface, not glass in glass.
      material={planifier ? "surface" : "panel"}
      padding="none"
      tint={skill}
      id={`activity-card-${task.scheduleId}-${a.id}${task.savedAttemptId ? `-${task.savedAttemptId}` : ""}`}
      className={`${s.card} motion-lift`}
      data-skill={skill}
      data-state={state}
      data-custom={task.custom || undefined}
      data-variant={planifier ? "planifier" : undefined}
      aria-label={copy.heading}
      onClick={(event: MouseEvent) => {
        const target = event.target as Element;
        if (target.closest("button,a,.interactive-word,.global-word-menu") || window.getSelection()?.toString().trim()) return;
        if (planifier) planifier.onInfo();
        else router.push(open);
      }}
    >
      <Motif className={s.motif} aria-hidden="true" />
      <div className={s.top}>
        <SkillMark skill={skill} size="md" quiet={state === "done"} />
        <span className={s.kind}>
          <span className={t.label}>{skills[skill].shortLabel}</span>
          <span className={t.meta}>{a.cefrLevel || "Français général"}</span>
        </span>
        <span className={s.tickPlace}>
          <TickRing
            checked={!!a.checked}
            tooltip={planifier ? (a.checked ? "Annuler la validation" : "Valider après votre pratique") : toggleLabel}
            label={planifier ? planifier.toggleLabel : `${toggleLabel} : ${copy.heading}`}
            disabled={pending}
            onToggle={onToggle}
          />
        </span>
      </div>
      <h3 className={`${t.panelTitle} ${s.name}`}>
        {planifier ? (
          <span className={s.numbered}>
            <span className={`${t.meta} ${s.number}`} aria-hidden="true">
              {String(planifier.number).padStart(2, "0")}
            </span>
            <span className={s.nameText}>
              <InteractiveText text={copy.heading} />
            </span>
          </span>
        ) : (
        <Link
          href={open}
          className={s.nameLink}
          onClick={(event) => {
            if ((event.target as Element).closest(".interactive-word,.global-word-menu")) event.preventDefault();
          }}
        >
          <InteractiveText text={copy.heading} />
        </Link>
        )}
      </h3>
      {copy.context && <p className={`${t.meta} ${s.context}`}>{copy.context}</p>}
      {summary && <p className={`${t.body} ${s.summary}`}>{summary}</p>}
      {(showBadge || task.custom || recent || (save?.saved && !task.savedAttemptId)) && (
      <div className={s.state}>
        {/* Done: the filled tick and the quieter card say it; no « Validée » pill as well (12.15). */}
        {showBadge && (
          <Badge tone={badge.tone} icon={<Icon size={iconSize.sm} className={state === "generating" ? s.turning : undefined} aria-hidden="true" />}>
            {badge.label}
          </Badge>
        )}
        {task.custom && (
          <Badge icon={<AddIcon size={iconSize.sm} aria-hidden="true" />}>À la demande</Badge>
        )}
        {save?.saved && !task.savedAttemptId && (
          <Badge icon={<SavedActivityIcon size={iconSize.sm} aria-hidden="true" />}>Enregistrée</Badge>
        )}
        {recent && <span className={t.meta}>{recent}</span>}
      </div>
      )}
      <footer className={s.foot}>
        <span className={`${t.meta} ${s.marks}`}>
          {!planifier && <span className={s.markItem}>{formatDate(task.dateKey)}</span>}
          <span className={s.markItem}>
            <DurationIcon size={iconSize.sm} aria-hidden="true" />
            {formatMinutes(a.minutes)}
          </span>
          <span className={s.markItem}>
            <Stage size={iconSize.sm} aria-hidden="true" />
            {(a.learningStage && stageLabels[a.learningStage]) || "Pratique"}
          </span>
        </span>
        <span className={s.actions}>
          {(task.reportAttemptId || onDelete || planifier || save) && (
            <ControlGroup className={s.more}>
              {save && (
                <ControlButton
                  variant="icon"
                  tooltip={save.saved ? "Retirer des activités enregistrées" : "Enregistrer cette version"}
                  aria-label={`${save.saved ? "Retirer des activités enregistrées" : "Enregistrer cette version"} : ${copy.heading}`}
                  aria-pressed={save.saved}
                  disabled={save.pending}
                  onClick={save.onToggle}
                >
                  {save.saved ? <SavedActivityIcon size={iconSize.md} /> : <SaveActivityIcon size={iconSize.md} />}
                </ControlButton>
              )}
              {planifier && (
                <ControlButton
                  variant="icon"
                  tooltip="Voir les consignes et la méthode"
                  aria-label={`Voir les consignes : ${a.title}`}
                  onClick={planifier.onInfo}
                >
                  <InfoIcon size={iconSize.md} />
                </ControlButton>
              )}
              {task.reportAttemptId && (
                <ControlButton
                  variant="icon"
                  tooltip="Voir le dernier bilan"
                  aria-label={`Voir le dernier bilan : ${copy.heading}`}
                  onClick={() => router.push(`${href}&attempt=${encodeURIComponent(task.reportAttemptId!)}&report=1`)}
                >
                  <ReportIcon size={iconSize.md} />
                </ControlButton>
              )}
              {onDelete && (
                <ControlButton
                  variant="icon"
                  danger
                  tooltip="Supprimer l’activité personnalisée"
                  aria-label={`Supprimer l’activité personnalisée : ${copy.heading}`}
                  disabled={pending}
                  onClick={onDelete}
                >
                  <DeleteIcon size={iconSize.md} />
                </ControlButton>
              )}
            </ControlGroup>
          )}
          {/* The user's pick (12.15): a round button in the competence's colour; the quiet one when done. */}
          <ControlButton
            variant="icon"
            size="row"
            className={state === "done" ? s.actionQuiet : s.actionRound}
            tooltip={action.label}
            aria-label={planifier ? planifier.launch.label : `${action.label} : ${copy.heading}`}
            onClick={go}
          >
            <ActionIcon size={iconSize.md} />
          </ControlButton>
        </span>
      </footer>
    </Surface>
    </div>
  );
}
