// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties, ReactNode } from "react";
import s from "./IconMark.module.css";

/**
 * An icon in a soft circle of its own colour, as in the compact menu. `tint` is a token reference
 * (`var(--skill-listening)`, a flag colour, an action tone), never a literal. Decorative: the
 * control around it carries the name.
 */
export default function IconMark({
  tint,
  size = "default",
  className = "",
  children,
}: {
  tint?: string;
  /** "bare": the coloured icon alone, no circle, for a row whose whole surface takes the fill. */
  size?: "small" | "default" | "large" | "bare";
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={`${s.mark} ${size === "large" ? s.large : size === "small" ? s.small : size === "bare" ? s.bare : ""} ${className}`}
      style={tint ? ({ "--mark-tint": tint } as CSSProperties) : undefined}
      data-icon-mark
    >
      {children}
    </span>
  );
}
