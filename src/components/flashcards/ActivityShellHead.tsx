// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import SkillDrawing from "@/components/ui/SkillDrawing";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  BackIcon,
  CorrectIcon,
  DisclosureIcon,
  PlannerIcon,
  RepeatExerciseIcon,
  SaveActivityIcon,
  SavedActivityIcon,
  iconSize,
} from "@/components/ui/icons";
import type { CardSave } from "./ActivityCard";
import ActivityTags from "./ActivityTags";
import { skillIcons } from "@/components/ui/skill-icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { stageLabels } from "@/lib/schedule/engine";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import s from "./ActivityShellHead.module.css";

/**
 * The open activity's head (22 Dec 2026), a white card like the page's first one: the way back and the
 * clock, its name large with what it is, then its controls, named. Its drawing sits in a panel of its
 * colour, which fills once every answer is in. « Consigne » unfolds the brief under it, in the same card.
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
  answered = false,
  onValidate,
  busy,
  ready,
  saveStatus,
  brief,
  save,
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
  /** Every answer is in: the head takes its colour, as the card does. */
  answered?: boolean;
  onValidate?: () => void;
  busy: boolean;
  ready: boolean;
  saveStatus: string;
  /** The brief: « Consigne » unfolds it inside this panel, below a line. */
  brief?: ReactNode;
  /** Keep this version in « Activités enregistrées »; absent until a version exists. */
  save?: CardSave;
}) {
  const skill = (activity.skill in skills ? activity.skill : "reading") as SkillId;
  const Icon = skillIcons[skill];
  const stage = activity.learningStage ? stageLabels[activity.learningStage] : "Pratique";
  return (
      <header className={`${s.head} motion-fade-in`} style={{ "--tone": skillColors[skill] } as CSSProperties}>
        <div className={s.top}>
          <ControlButton variant="icon" size="row" tooltip="Toutes les activités" aria-label="Toutes les activités" onClick={onBack}>
            <BackIcon size={iconSize.md} />
          </ControlButton>
          <ControlLink href="/schedule" variant="icon" size="row" tooltip="Planifier" aria-label="Planifier">
            <PlannerIcon size={iconSize.md} aria-hidden="true" />
          </ControlLink>
          <span className={s.sign}>
            <Icon size={iconSize.md} aria-hidden="true" /> {skills[skill].label}
          </span>
        </div>
        <div className={s.words}>
          <h2 className={s.title}>
            <InteractiveText text={title} />
          </h2>
          <p className={s.metaLine}>
            {[activity.cefrLevel, formatMinutes(activity.minutes), stage].filter(Boolean).join(" · ")}
            {(activity.demo || activity.premiumVoice) && <ActivityTags task={{ activity }} />}
          </p>
        </div>
        <span className={s.scene} data-fill={checked || answered ? "full" : undefined} aria-hidden="true">
          <SkillDrawing skill={skill} />
        </span>
        <div className={s.actions} data-header-actions>
          {onValidate && (
            <ControlButton
              variant="primary"
              size="row"
              aria-label={checked ? "Annuler la validation" : "Valider l’activité"}
              aria-pressed={!!checked}
              title={checked ? "Annuler la validation" : undefined}
              disabled={busy}
              icon={<CorrectIcon size={iconSize.md} aria-hidden="true" />}
              onClick={onValidate}
            >
              {checked ? "Finie" : "Valider"}
            </ControlButton>
          )}
          {foldable && brief && (
            <ControlButton
              size="row"
              aria-label="Consigne et objectifs"
              icon={<DisclosureIcon size={iconSize.md} className={s.chevron} data-open={briefOpen || undefined} />}
              aria-expanded={briefOpen}
              aria-controls={briefId}
              onClick={onBrief}
            >
              Consigne
            </ControlButton>
          )}
          {timer && <span className={s.clock}>{timer}</span>}
          <ControlGroup aria-label="Actions de l’activité">
            {history}
            {save && (
              <ControlButton
                variant="icon"
                tooltip={save.saved ? "Retirer des activités enregistrées" : "Enregistrer cette version"}
                aria-label={save.saved ? "Retirer des activités enregistrées" : "Enregistrer cette version"}
                aria-pressed={save.saved}
                disabled={save.pending}
                onClick={save.onToggle}
              >
                {save.saved ? <SavedActivityIcon size={iconSize.md} /> : <SaveActivityIcon size={iconSize.md} />}
              </ControlButton>
            )}
            {onRepeat && (
              <ControlButton variant="icon" tooltip="Refaire ce même exercice en gardant ma réponse" aria-label="Refaire ce même exercice en gardant ma réponse" disabled={busy || !ready} onClick={onRepeat}>
                <RepeatExerciseIcon size={iconSize.md} />
              </ControlButton>
            )}
            {canPractise && (
              <ControlButton variant="icon" tooltip={practiceLabel} aria-label={practiceLabel} disabled={busy || !ready} onClick={onPractise}>
                <AiIcon size={iconSize.md} />
              </ControlButton>
            )}
          </ControlGroup>
          {saveStatus && (
            <span role="status" className={t.meta}>
              {saveStatus}
            </span>
          )}
        </div>
        {foldable && brief && (
          <div id={briefId} className={`${s.brief} ${briefOpen ? "motion-unfold" : ""}`} hidden={!briefOpen}>
            {brief}
          </div>
        )}
      </header>
  );
}
