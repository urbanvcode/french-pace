"use client";

import type { ReactNode } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import { AiIcon, BackIcon, CorrectIcon, DisclosureIcon, PlayIcon, RepeatExerciseIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { stageIcons } from "@/components/schedule/StageLabel";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { stageLabels } from "@/lib/schedule/engine";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { skills, type SkillId } from "@/lib/skill-appearance";
import type { ReviewLook } from "@/lib/review-look";
import s from "./ActivityShellHead.module.css";

/**
 * The open activity's head (12.15): the way back, then one glass panel in the competence's tint
 * with the competence, level and time, the title, the stage, and the actions in one capsule. While
 * the brief can fold, the whole panel opens and closes it.
 */
export default function ActivityShellHead({
  activity,
  title,
  briefId,
  briefOpen,
  foldable,
  onBrief,
  onBack,
  timer,
  history,
  canPractise,
  practiceLabel,
  onPractise,
  onRepeat,
  checked,
  onValidate,
  busy,
  ready,
  saveStatus,
  look = "a",
  brief,
  detail,
}: {
  activity: Activity;
  title: string;
  briefId: string;
  briefOpen: boolean;
  foldable: boolean;
  onBrief: () => void;
  onBack: () => void;
  timer: ReactNode;
  history: ReactNode;
  canPractise: boolean;
  practiceLabel: string;
  onPractise: () => void;
  onRepeat?: () => void;
  checked?: boolean;
  onValidate?: () => void;
  busy: boolean;
  ready: boolean;
  saveStatus: string;
  /** TEMPORARY (12.6 review): a restyle, b rethink, c redesign. */
  look?: ReviewLook;
  /** In b and c the brief unfolds inside this panel, below a line; in a the shell shows it beneath. */
  brief?: ReactNode;
  /** A competence's own line under the title (speaking: its task, level, speaking time, mission). */
  detail?: ReactNode;
}) {
  const skill = (activity.skill in skills ? activity.skill : "reading") as SkillId;
  const Stage = activity.learningStage ? stageIcons[activity.learningStage] : PlayIcon;
  const stage = activity.learningStage ? stageLabels[activity.learningStage] : "Pratique";
  // In c the brief opens from a labelled pill, so the panel itself doesn't fold.
  const folds = foldable && look !== "c";
  const inside = look !== "a" && foldable && brief;
  return (
    <>
      <div className={s.back}>
        <ControlButton variant="icon" tooltip="Toutes les activités" aria-label="Toutes les activités" onClick={onBack}>
          <BackIcon size={iconSize.md} />
        </ControlButton>
        <span className={`${t.label} ${s.onWash}`}>Votre atelier de pratique</span>
      </div>
      <Surface
        as="header"
        material="panel"
        padding="none"
        tint={skill}
        className={`${s.head} motion-fade-in`}
        data-look={look}
        data-foldable={folds || undefined}
        onClick={(event) => {
          if (!folds) return;
          if ((event.target as Element).closest(`.${s.brief}`)) return;
          if ((event.target as Element).closest("button, a, input, select, textarea, [role=button], [data-header-actions], .interactive-word")) return;
          onBrief();
        }}
      >
        {folds && (
          <SurfaceButton
            className={s.fold}
            aria-label="Consigne et objectifs"
            aria-expanded={briefOpen}
            aria-controls={briefId}
            onClick={onBrief}
          />
        )}
        <div className={s.main}>
          {look === "c" ? (
            <div className={s.compact}>
              <SkillMark skill={skill} size="lg" />
              <span className={s.compactText}>
                <h2 className={`${t.panelTitle} ${s.title}`}>
                  <InteractiveText text={title} />
                </h2>
                <span className={`${t.meta} ${s.compactMeta}`}>
                  {skills[skill].label}
                  {activity.cefrLevel ? ` · ${activity.cefrLevel}` : ""} · {formatMinutes(activity.minutes)}
                  <span className={s.stageInline}>
                    <Stage size={iconSize.sm} aria-hidden="true" /> {stage}
                  </span>
                </span>
              </span>
            </div>
          ) : (
          <>
          <div className={s.meta}>
            <SkillMark skill={skill} size="md" />
            <span className={t.label}>
              {skills[skill].label}
              {activity.cefrLevel ? ` · ${activity.cefrLevel}` : ""} · {formatMinutes(activity.minutes)}
            </span>
            {foldable && <DisclosureIcon size={iconSize.md} aria-hidden="true" className={s.chevron} data-open={briefOpen || undefined} />}
          </div>
          <h2 className={`${t.pageTitle} ${s.title}`}>
            <InteractiveText text={title} />
          </h2>
          <Badge icon={<Stage size={iconSize.sm} aria-hidden="true" />}>{stage}</Badge>
          {look === "b" && detail && <div className={s.detail}>{detail}</div>}
          </>
          )}
        </div>
        <div className={s.actions} data-header-actions>
          {look === "c" && foldable && brief && (
            <ControlButton
              variant="secondary"
              size="row"
              icon={<DisclosureIcon size={iconSize.md} className={s.chevron} data-open={briefOpen || undefined} />}
              aria-expanded={briefOpen}
              aria-controls={briefId}
              onClick={onBrief}
            >
              Consigne
            </ControlButton>
          )}
          {timer}
          <ControlGroup aria-label="Actions de l’activité">
            {history}
            {onRepeat && (
              <ControlButton
                variant="icon"
                tooltip="Refaire ce même exercice en gardant ma réponse"
                aria-label="Refaire ce même exercice en gardant ma réponse"
                disabled={busy || !ready}
                onClick={onRepeat}
              >
                <RepeatExerciseIcon size={iconSize.md} />
              </ControlButton>
            )}
            {canPractise && (
              <ControlButton variant="icon" tooltip={practiceLabel} aria-label={practiceLabel} disabled={busy || !ready} onClick={onPractise}>
                <AiIcon size={iconSize.md} />
              </ControlButton>
            )}
            {onValidate && (
              <ControlButton
                variant="icon"
                tooltip={checked ? "Annuler la validation" : "Valider l’activité"}
                aria-label={checked ? "Annuler la validation" : "Valider l’activité"}
                aria-pressed={!!checked}
                disabled={busy}
                onClick={onValidate}
              >
                {checked ? <RestartIcon size={iconSize.md} /> : <CorrectIcon size={iconSize.md} />}
              </ControlButton>
            )}
          </ControlGroup>
          {saveStatus && (
            <span role="status" className={t.meta}>
              {saveStatus}
            </span>
          )}
        </div>
        {inside && (
          <div id={briefId} className={`${s.brief} ${briefOpen ? "motion-unfold" : ""}`} hidden={!briefOpen}>
            {brief}
          </div>
        )}
      </Surface>
    </>
  );
}
