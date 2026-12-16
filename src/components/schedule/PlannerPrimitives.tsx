// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import Chip from "@/components/ui/Chip";
import Dialog from "@/components/ui/Dialog";
import { CloseIcon, CorrectIcon, iconSize } from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import s from "./PlannerPrimitives.module.css";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import TooltipButton from "@/components/ui/TooltipButton";
import dialogStyles from "./PlannerDialog.module.css";
import { WEEKDAYS } from "@/lib/schedule/planner";
import {
  skillColors,
  skills as skillAppearance,
  type SkillId,
} from "@/lib/skill-appearance";
import { skillIcons } from "@/components/ui/skill-icons";

/**
 * Planifier's view of the competences: the short labels, icons and colours all come from the
 * shared set (skill-appearance.ts, skill-icons.ts), so a change there reaches the bars, chips and
 * filters here. Short labels, because these spaces are tight; never "Oral" or "Écrit".
 */
export const skills: Record<
  string,
  { label: string; icon: LucideIcon; color: string }
> = Object.fromEntries(
  (Object.keys(skillAppearance) as SkillId[]).map((id) => [
    id,
    {
      label: skillAppearance[id].shortLabel,
      icon: skillIcons[id],
      color: skillColors[id],
    },
  ]),
);
export function WeekdayPicker({
  value,
  onChange,
}: {
  value: number[];
  onChange: (days: number[]) => void;
}) {
  return (
    <div className={s.weekdays} role="group" aria-label="Jours d’étude">
      {WEEKDAYS.map((label, i) => (
        <Chip
          key={label}
          selected={value.includes(i + 1)}
          icon={value.includes(i + 1) ? <CorrectIcon size={iconSize.sm} /> : undefined}
          onClick={() =>
            onChange(
              value.includes(i + 1)
                ? value.filter((d) => d !== i + 1)
                : [...value, i + 1].sort(),
            )
          }
        >
          {label}
        </Chip>
      ))}
    </div>
  );
}
export { default as ActivityCards } from "./ActivityBoard";
/**
 * The Planifier's dialogs (12.13), on the shared Dialog: frost,
 * a round « Fermer », Escape and a click outside. The title keeps word hover.
 */
export function PlanifierDialog({
  title,
  titleIcon,
  wide = false,
  className = "",
  children,
  onClose,
}: {
  title: string;
  titleIcon?: React.ReactNode;
  wide?: boolean;
  className?: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      closeButton
      scrollBody
      size="wide"
      onClose={onClose}
      icon={titleIcon}
      title={<InteractiveText text={title} />}
      className={`${s.dialog} ${wide ? s.wide : ""} ${className}`}
    >
      <div className={s.dialogBody} data-part="dialog-body">
        {children}
      </div>
    </Dialog>
  );
}

/**
 * The old dialog frame, kept only for screens outside the Planifier that still lay their content out
 * with its legacy rules (on-demand and scheduled activities, the listening player, card updates).
 * 14.0 moves them to PlanifierDialog's shared Dialog.
 */
export function PlannerDialog({
  title,
  titleIcon,
  wide = false,
  className = "",
  children,
  onClose,
}: {
  title: string;
  titleIcon?: React.ReactNode;
  wide?: boolean;
  className?: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => previous?.focus();
  }, []);
  return (
    <dialog
      className={`pl-dialog material-dialog ${dialogStyles.frame} ${wide ? dialogStyles.wide : ""} ${className}`}
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-label={title}
    >
      <header>
        <h2
          style={
            titleIcon
              ? { display: "flex", alignItems: "center", gap: 16 }
              : undefined
          }
        >
          {titleIcon}
          <span>
            <InteractiveText text={title} />
          </span>
        </h2>
        <ControlButton variant="icon" tooltip="Fermer" aria-label="Fermer" onClick={onClose}>
          <CloseIcon size={iconSize.md} />
        </ControlButton>
      </header>
      <div
        className={`pl-dialog-body ${dialogStyles.body}`}
        tabIndex={0}
        role="region"
        aria-label="Contenu de la fenêtre"
      >
        {children}
      </div>
    </dialog>
  );
}

/** The row of actions at the foot of a Planifier dialog. */
export function DialogActions({ children }: { children: React.ReactNode }) {
  return <footer className={s.actions}>{children}</footer>;
}

/** A problem inside the Planifier, with its retry beside it. */
export function PlannerProblem({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className={s.problem} data-part="problem">
      {children}
    </div>
  );
}
