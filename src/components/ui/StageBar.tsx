"use client";

import type { SkillId } from "@/lib/skill-appearance";
import Surface from "./Surface";
import SurfaceButton from "./SurfaceButton";
import { CorrectIcon, iconSize } from "./icons";
import s from "./StageBar.module.css";

export type Stage = {
  id: string;
  label: string;
  done?: boolean;
  disabled?: boolean;
};

/**
 * Numbered stages as one glass bar across the page (12.8, from the speaking activity's bar of 12.6).
 * The current stage is marked in the competence's colour, never charcoal; a finished one shows a
 * filled tick. On a phone the others keep only their number, their names stay for screen readers.
 */
export default function StageBar({
  stages,
  current,
  onSelect,
  skill = "speaking",
  label,
  className = "",
}: {
  stages: Stage[];
  current: string;
  onSelect: (id: string) => void;
  skill?: SkillId;
  /** The bar's accessible name, such as « Étapes de la leçon ». */
  label: string;
  className?: string;
}) {
  return (
    <Surface
      as="ol"
      material="panel"
      padding="none"
      className={`${s.bar} ${className}`}
      data-skill={skill}
      aria-label={label}
    >
      {stages.map((stage, index) => (
        <li key={stage.id}>
          <SurfaceButton
            className={s.stage}
            aria-current={current === stage.id ? "step" : undefined}
            disabled={stage.disabled}
            onClick={() => onSelect(stage.id)}
          >
            <span className={`${s.number} ${stage.done && current !== stage.id ? s.done : ""}`}>
              {stage.done && current !== stage.id ? (
                <CorrectIcon size={iconSize.xs} aria-label="terminé" />
              ) : (
                index + 1
              )}
            </span>
            <span className={s.name}>{stage.label}</span>
          </SurfaceButton>
        </li>
      ))}
    </Surface>
  );
}
