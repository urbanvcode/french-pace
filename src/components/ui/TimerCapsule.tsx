// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { ControlGroup } from "./ControlButton";
import { DurationIcon, iconSize } from "./icons";
import s from "./TimerCapsule.module.css";

/**
 * A clock as a capsule (12.4, from the exam timer of 13.3): the time, a quiet line under it, and an
 * optional round action such as pause, all in one ControlGroup capsule. It is the row's height
 * (--control-row-h), so it sits beside pills, tabs and other capsules, and its action is the same
 * round button as theirs, inset by the capsule's own padding. Its tone changes once at a warning,
 * with no flashing; reduced motion makes that a cut.
 *
 * It only shows time. Whoever owns the time (the exam timer, an activity's clock) works it out and
 * passes the words in; `timerLabel` names the role="timer" figures for assistive technology.
 */
export default function TimerCapsule({
  figures,
  detail,
  timerLabel,
  tone = "calm",
  paused = false,
  icon,
  action,
  className = "",
  children,
  ...props
}: Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  figures: ReactNode;
  detail?: ReactNode;
  timerLabel: string;
  /** "soon" after a warning mark, "over" once the time is up or passed. */
  tone?: "calm" | "soon" | "over";
  /** Dims the figures while the clock is stopped. */
  paused?: boolean;
  /** The leading mark; the clock by default. */
  icon?: ReactNode;
  /** One round ControlButton variant="icon" (default size), such as pause or resume. */
  action?: ReactNode;
  /** Things that aren't seen, such as a polite live region. */
  children?: ReactNode;
}) {
  return (
    <ControlGroup
      {...props}
      aria-label={props["aria-label"] ?? timerLabel}
      className={`${s.capsule} ${className}`}
      data-tone={tone}
      data-paused={paused || undefined}
      data-action={action ? true : undefined}
    >
      <span className={s.mark} aria-hidden="true">
        {icon ?? <DurationIcon size={iconSize.md} />}
      </span>
      <span className={s.reading}>
        <span role="timer" aria-label={timerLabel} className={s.figures}>
          {figures}
        </span>
        {detail && <span className={s.detail}>{detail}</span>}
      </span>
      {action}
      {children}
    </ControlGroup>
  );
}
