"use client";
import TooltipButton from "@/components/ui/TooltipButton";
import dialogStyles from "./PlannerDialog.module.css";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useEffect, useRef } from "react";
import {
  Check,
  Headphones,
  Mic,
  BookOpen,
  PenLine,
  SpellCheck,
  Languages,
  X,
} from "lucide-react";
import { WEEKDAYS } from "@/lib/schedule/planner";
import { skillColors } from "@/lib/skill-appearance";

export const skills: Record<
  string,
  { label: string; icon: typeof Mic; color: string }
> = {
  listening: {
    label: "Écoute",
    icon: Headphones,
    color: skillColors.listening,
  },
  speaking: { label: "Oral", icon: Mic, color: skillColors.speaking },
  reading: { label: "Lecture", icon: BookOpen, color: skillColors.reading },
  writing: { label: "Écrit", icon: PenLine, color: skillColors.writing },
  grammar: { label: "Grammaire", icon: SpellCheck, color: skillColors.grammar },
  vocabulary: {
    label: "Vocabulaire",
    icon: Languages,
    color: skillColors.vocabulary,
  },
};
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
      className={`pl-dialog ${dialogStyles.frame} ${wide ? dialogStyles.wide : ""} ${className}`}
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
