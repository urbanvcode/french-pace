"use client";

import { type ReactNode } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import TooltipButton from "@/components/ui/TooltipButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  DisclosureIcon,
  NextIcon,
  PreviousIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import a from "./WritingAids.module.css";

/**
 * The steps of an aid (12.5): ideas, a plan's passages, set phrases. A row of numbered stops (the
 * one in view is filled in the competence's colour) and, at its end, previous and next in a capsule.
 */
export function AidSteps({
  count,
  active,
  onChange,
  name,
  stepName,
  stepTooltip,
  previousLabel,
  nextLabel,
  extra,
}: {
  count: number;
  active: number;
  onChange: (index: number) => void;
  /** The nav's accessible name, such as « Choisir une idée ». */
  name: string;
  /** A stop's accessible name, such as « Idée 2 ». */
  stepName: (index: number) => string;
  /** A stop's tooltip: what it holds. */
  stepTooltip: (index: number) => string;
  previousLabel: string;
  nextLabel: string;
  /** One more round control in the capsule, such as « M’entraîner de mémoire ». */
  extra?: ReactNode;
}) {
  return (
    <div className={a.steps}>
      <nav className={a.stops} aria-label={name}>
        {Array.from({ length: count }, (_, index) => (
          <TooltipButton
            key={index}
            type="button"
            className={a.stop}
            tooltip={stepTooltip(index)}
            aria-label={stepName(index)}
            aria-current={active === index ? "step" : undefined}
            onClick={() => onChange(index)}
          >
            {index + 1}
          </TooltipButton>
        ))}
      </nav>
      <ControlGroup aria-label="Parcourir">
        <ControlButton
          variant="icon"
          tooltip={previousLabel}
          aria-label={previousLabel}
          disabled={active === 0}
          onClick={() => onChange(active - 1)}
        >
          <PreviousIcon size={iconSize.md} />
        </ControlButton>
        <span className={`${t.meta} ${a.position}`} aria-live="polite">
          {active + 1} / {count}
        </span>
        <ControlButton
          variant="icon"
          tooltip={nextLabel}
          aria-label={nextLabel}
          disabled={active >= count - 1}
          onClick={() => onChange(active + 1)}
        >
          <NextIcon size={iconSize.md} />
        </ControlButton>
        {extra}
      </ControlGroup>
    </div>
  );
}

/**
 * A row that opens more below it, named by what it reveals (« Voir une formulation possible »). The
 * whole row is the button; its icon says what's inside, the arrow turns when open.
 */
export function AidFold({
  label,
  hint,
  icon,
  open,
  onToggle,
  children,
}: {
  label: string;
  hint?: string;
  icon: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className={a.fold} data-open={open || undefined}>
      <SurfaceButton
        className={a.foldRow}
        aria-expanded={open}
        aria-label={label}
        onClick={onToggle}
      >
        <span className={a.foldIcon} aria-hidden="true">
          {icon}
        </span>
        <span className={a.foldText}>
          <span className={t.body}>{label}</span>
          {hint && <span className={t.meta}>{hint}</span>}
        </span>
        <DisclosureIcon size={iconSize.md} className={a.foldArrow} aria-hidden="true" />
      </SurfaceButton>
      {open && <div className={`${a.foldBody} motion-unfold`}>{children}</div>}
    </div>
  );
}
