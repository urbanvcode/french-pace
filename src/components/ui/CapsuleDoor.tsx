// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { LucideIcon } from "lucide-react";
import TooltipButton from "./TooltipButton";
import { iconSize } from "./icons";
import s from "./CapsuleDoor.module.css";

export type Door = {
  /** What it opens, said on hover and focus and to assistive tech: « Ouvrir le Planificateur ». */
  label: string;
  /** The destination's icon, as the menu draws it. */
  icon: LucideIcon;
  /** The destination's flag colour, for the mark's tint on hover. */
  tone?: "flag-1" | "flag-3";
  /** The door's screen is the one showing (« Activités enregistrées »): its mark stays tinted. */
  active?: boolean;
  onOpen: () => void;
};

/**
 * A door to a sister screen at the end of a switch's capsule (Activités ↔ Planifier): a thin
 * divider, then a round mark like the switch's own marks, that opens the other screen. It sits
 * inside the capsule's material, outside its tablist, so the tabs stay a clean set of choices.
 * The capsule sets its size with `--door-size`.
 */
export default function CapsuleDoor({
  label,
  icon: Icon,
  tone = "flag-1",
  active,
  onOpen,
  divider = true,
}: Door & { /** Only the first of several doors draws the divider. */ divider?: boolean }) {
  return (
    <>
      {divider && <span className={s.divider} aria-hidden="true" />}
      <TooltipButton
        tooltip={label}
        aria-label={label}
        className={s.door}
        data-tone={tone}
        data-active={active || undefined}
        aria-pressed={active === undefined ? undefined : active}
        data-part="capsule-door"
        onClick={onOpen}
      >
        <span className={s.mark} aria-hidden="true">
          <Icon size={iconSize.md} />
        </span>
      </TooltipButton>
    </>
  );
}
