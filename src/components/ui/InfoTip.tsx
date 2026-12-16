// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

// A client component of its own: Tooltip clones its child, which a server component can't hand over.
import Tooltip from "./Tooltip";
import { HelpIcon, InfoIcon, iconSize } from "./icons";
import s from "./InfoTip.module.css";

/**
 * A small info mark whose tooltip holds a longer explanation (readability pass), so helper text on a
 * panel stays short. Reachable by keyboard; the explanation is also its accessible name.
 */
export default function InfoTip({
  text,
  className = "",
  help = false,
}: {
  text: string;
  className?: string;
  /** A « ? » whose tooltip explains in English (see HelpTip). */
  help?: boolean;
}) {
  const Icon = help ? HelpIcon : InfoIcon;
  return (
    <Tooltip text={text}>
      <span
        className={`${s.tip} ${className}`}
        tabIndex={0}
        role="img"
        aria-label={text}
        lang={help ? "en" : undefined}
        data-info-tip
        data-help-tip={help || undefined}
      >
        <Icon size={iconSize.sm} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}

/**
 * A « ? » beside a French label: hover or focus shows what it means in plain English, for the
 * parts of a screen whose idea is harder than its words (first used across the Planifier).
 */
export function HelpTip({ text, className }: { text: string; className?: string }) {
  return <InfoTip help text={text} className={className} />;
}
