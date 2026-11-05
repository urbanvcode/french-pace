"use client";
import TooltipButton from "@/components/ui/TooltipButton";
import dialogStyles from "./PlannerDialog.module.css";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useEffect, useRef } from "react";
import { Check, X, type LucideIcon } from "lucide-react";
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
    <div className="pl-weekdays" role="group" aria-label="Jours d’étude">
      {WEEKDAYS.map((label, i) => (
        <button
          key={label}
          type="button"
          aria-pressed={value.includes(i + 1)}
          onClick={() =>
            onChange(
              value.includes(i + 1)
                ? value.filter((d) => d !== i + 1)
                : [...value, i + 1].sort(),
            )
          }
        >
          {label}
          <span>{value.includes(i + 1) ? <Check size={13} /> : "—"}</span>
        </button>
      ))}
    </div>
  );
}
export { default as ActivityCards } from "./ActivityBoard";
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
        <TooltipButton
          className="pl-icon-button"
          tooltip="Fermer"
          aria-label="Fermer"
          onClick={onClose}
        >
          <X size={20} />
        </TooltipButton>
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
