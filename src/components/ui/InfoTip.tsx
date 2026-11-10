"use client";

// A client component of its own: Tooltip clones its child, which a server component can't hand over.
import Tooltip from "./Tooltip";
import { InfoIcon, iconSize } from "./icons";
import s from "./InfoTip.module.css";

/**
 * A small info mark whose tooltip holds a longer explanation (readability pass), so helper text on a
 * panel stays short. Reachable by keyboard; the explanation is also its accessible name.
 */
export default function InfoTip({ text, className = "" }: { text: string; className?: string }) {
  return (
    <Tooltip text={text}>
      <span className={`${s.tip} ${className}`} tabIndex={0} role="img" aria-label={text} data-info-tip>
        <InfoIcon size={iconSize.sm} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}
