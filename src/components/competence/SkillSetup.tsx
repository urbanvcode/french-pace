// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, CancelIcon, CorrectIcon, LoadingIcon } from "@/components/ui/icons";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Surface from "@/components/ui/Surface";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./SkillSetup.module.css";

/**
 * The page where a learner asks for a new activity of one competence: a few choices, one main
 * action. Every field is a choice (pills, cards, a switch, a slider), never typed text, so a setup
 * takes seconds and nothing here looks like a typed answer.
 *
 * The main action wears `Sparkles` by default, since creating the activity is an AI action; pass
 * `submitIcon` for a setup that doesn't generate anything.
 */
export default function SkillSetup({
  skill,
  title,
  description,
  children,
  submitLabel = "Créer l’activité",
  submitIcon,
  onSubmit,
  submitDisabled = false,
  busy = false,
  onCancel,
  cancelLabel = "Annuler",
  summary,
}: {
  skill: SkillId;
  title: string;
  description?: string;
  /** SetupField blocks, or anything else the setup needs. */
  children: ReactNode;
  submitLabel?: string;
  submitIcon?: ReactNode;
  onSubmit: () => void;
  submitDisabled?: boolean;
  /** The request has been sent and is being taken in. */
  busy?: boolean;
  onCancel?: () => void;
  cancelLabel?: string;
  /** A line beside the buttons, for example « 12 questions · environ 10 min ». */
  summary?: ReactNode;
}) {
  return (
    <Surface
      as="form"
      padding="roomy"
      className={`${s.setup} motion-enter`}
      data-skill-setup={skill}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!submitDisabled && !busy) onSubmit();
      }}
    >
      <header className={s.head}>
        <SkillMark skill={skill} size="lg" />
        <div className={s.titles}>
          <h2 className={s.title}>{title}</h2>
          {description && <p className={s.description}>{description}</p>}
        </div>
      </header>
      <div className={s.fields}>{children}</div>
      <footer className={s.foot}>
        {summary && <span className={s.summary}>{summary}</span>}
        <div className={s.buttons}>
          {onCancel && (
            <ControlButton
              variant="quiet"
              size="comfortable"
              icon={<CancelIcon size={16} />}
              onClick={onCancel}
            >
              {cancelLabel}
            </ControlButton>
          )}
          <ControlButton
            type="submit"
            variant="primary"
            size="comfortable"
            icon={
              busy ? (
                <LoadingIcon size={16} className="motion-turn" />
              ) : (
                (submitIcon ?? <AiIcon size={16} />)
              )
            }
            disabled={submitDisabled}
            // Busy keeps the button readable (a disabled one fades); the form ignores a second send.
            aria-disabled={busy || undefined}
            aria-busy={busy}
          >
            {busy ? "Envoi en cours…" : submitLabel}
          </ControlButton>
        </div>
      </footer>
    </Surface>
  );
}

/** One question of the setup: a label, an optional hint, and the choices. */
export function SetupField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className={s.field} role="group" aria-labelledby={id}>
      <div className={s.fieldHead}>
        <span id={id} className={s.fieldLabel}>
          {label}
        </span>
        {hint && <span className={s.hint}>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export type SetupOption<T extends string> = {
  value: T;
  label: string;
  /** Under the label, for the card layout. */
  detail?: string;
  icon?: ReactNode;
};

/**
 * Choices for a setup field. `pills` (default) are short options in a row; `cards` are larger,
 * with an icon and a line of explanation. The whole surface of each option is the button, and
 * `aria-pressed` carries the selection (a check mark too, so colour never carries it alone).
 */
export function SetupChoices<T extends string>({
  label,
  value,
  options,
  onChange,
  layout = "pills",
}: {
  label: string;
  value: T;
  options: SetupOption<T>[];
  onChange: (value: T) => void;
  layout?: "pills" | "cards";
}) {
  if (layout === "pills")
    return (
      <ChipRow label={label}>
        {options.map((option) => (
          <Chip
            key={option.value}
            selected={value === option.value}
            icon={option.icon}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Chip>
        ))}
      </ChipRow>
    );
  return (
    <div role="group" aria-label={label} className={s.cards}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <SurfaceButton
            key={option.value}
            aria-pressed={selected}
            className={s.choice}
            onClick={() => onChange(option.value)}
          >
            {option.icon && (
              <span className={s.choiceIcon} aria-hidden="true">
                {option.icon}
              </span>
            )}
            <span className={s.choiceText}>
              <span className={s.choiceLabel}>{option.label}</span>
              {option.detail && (
                <span className={s.choiceDetail}>{option.detail}</span>
              )}
            </span>
            <span className={s.choiceCheck} aria-hidden="true">
              {selected && <CorrectIcon size={14} className="motion-mark" />}
            </span>
          </SurfaceButton>
        );
      })}
    </div>
  );
}
