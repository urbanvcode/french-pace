// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { LucideIcon } from "lucide-react";
import type { RefObject } from "react";
import RingMeter from "@/components/ui/RingMeter";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { useTooltip } from "@/components/ui/Tooltip";
import { ConfirmIcon, iconSize } from "@/components/ui/icons";
import s from "./RoundPath.module.css";

export type PathStop = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Questions answered, out of how many. One of one for a stop that has none. */
  value: number;
  max: number;
  current: boolean;
  /** Why it can't be opened yet; empty when it can. */
  locked: string;
  onOpen: () => void;
};

/**
 * The way through an atelier (the user, 21 Dec 2026): round marks on a fine line, as wide as the
 * card below. Done is a check, the current stop is larger with its ring filling, the rest wait.
 */
export default function RoundPath({ stops, tone }: { stops: PathStop[]; tone: "grammar" | "vocabulary" }) {
  return (
    <ol className={s.path} aria-label="Les trois manches">
      {stops.map((stop) => (
        <Stop key={stop.id} stop={stop} tone={tone} />
      ))}
    </ol>
  );
}

function Stop({ stop, tone }: { stop: PathStop; tone: "grammar" | "vocabulary" }) {
  const { label, value, max, current, locked } = stop;
  const done = value >= max;
  const Icon = done && !current ? ConfirmIcon : stop.icon;
  const state = done ? "terminé" : max > 1 ? `${value} sur ${max}` : "à faire";
  const { trigger, describedBy, handlers, node } = useTooltip(locked || (max > 1 ? `${label} : ${state}` : label));
  return (
    // A locked stop is a disabled button, which hears no pointer: its place on the line does.
    <li
      ref={trigger as RefObject<HTMLLIElement | null>}
      className={s.stop}
      data-state={current ? "current" : done ? "done" : locked ? "locked" : "open"}
      aria-current={current ? "step" : undefined}
      onPointerEnter={handlers.onPointerEnter}
      onPointerLeave={handlers.onPointerLeave}
      onClick={handlers.onClick}
    >
      <SurfaceButton className={s.open} disabled={!!locked} aria-label={`${label} : ${state}`} aria-describedby={describedBy} onClick={stop.onOpen} onFocus={handlers.onFocus} onBlur={handlers.onBlur}>
        <span className={s.mark}>
          {current ? (
            <>
              <RingMeter share={value / max} tone={tone} className={s.ring} />
              <Icon size={iconSize.lg} aria-hidden="true" />
            </>
          ) : (
            <span className={s.disc}>
              <Icon size={iconSize.md} aria-hidden="true" />
            </span>
          )}
        </span>
        <span className={s.name}>{label}</span>
        <span className={s.count}>{current && max > 1 ? `${value}/${max}` : ""}</span>
      </SurfaceButton>
      {node}
    </li>
  );
}
