// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  BackIcon,
  CorrectIcon,
  DisclosureIcon,
  PlayIcon,
  RepeatExerciseIcon,
  RestartIcon,
  SaveActivityIcon,
  SavedActivityIcon,
  iconSize,
} from "@/components/ui/icons";
import type { CardSave } from "./ActivityCard";
import ActivityTags from "./ActivityTags";
import { stageIcons } from "@/components/schedule/StageLabel";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { stageLabels } from "@/lib/schedule/engine";
import { formatMinutes, type Activity } from "@/lib/schedule/planner";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./ActivityShellHead.module.css";

/**
 * The open activity's head (12.15, redesigned in 12.6: the user's pick, « C »). One compact tinted
 * glass row: the competence's mark leading the title, a quiet line with the competence, level, time
 * and stage, then « Consigne », the clock and the actions. The brief unfolds inside the same panel.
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
  const Stage = activity.learningStage ? stageIcons[activity.learningStage] : PlayIcon;
  const stage = activity.learningStage ? stageLabels[activity.learningStage] : "Pratique";
  return (
    <>
      <div className={s.back}>
        <ControlButton variant="icon" tooltip="Toutes les activités" aria-label="Toutes les activités" onClick={onBack}>
          <BackIcon size={iconSize.md} />
        </ControlButton>
        <span className={`${t.label} ${s.onWash}`}>Votre atelier de pratique</span>
      </div>
      <Surface as="header" material="panel" padding="none" tint={skill} className={`${s.head} motion-fade-in`}>
        <div className={s.main}>
          <SkillMark skill={skill} size="lg" />
          <span className={s.titles}>
            <h2 className={`${t.panelTitle} ${s.title}`}>
              <InteractiveText text={title} />
            </h2>
            <span className={`${t.meta} ${s.metaLine}`}>
              {skills[skill].label}
              {activity.cefrLevel ? ` · ${activity.cefrLevel}` : ""} · {formatMinutes(activity.minutes)}
              <span className={s.stage}>
                <Stage size={iconSize.sm} aria-hidden="true" /> {stage}
              </span>
              {(activity.demo || activity.premiumVoice) && <ActivityTags task={{ activity }} />}
            </span>
          </span>
        </div>
        <div className={s.actions} data-header-actions>
          {foldable && brief && (
            <ControlButton
              variant="secondary"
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
        {foldable && brief && (
          <div id={briefId} className={`${s.brief} ${briefOpen ? "motion-unfold" : ""}`} hidden={!briefOpen}>
            {brief}
          </div>
        )}
      </Surface>
    </>
  );
}
