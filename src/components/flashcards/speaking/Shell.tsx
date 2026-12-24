// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
import TooltipButton from "@/components/ui/TooltipButton";
import { CloseIcon, iconSize } from "@/components/ui/icons";
import Mark from "./Mark";
import { DOORS, type Door } from "./Help";
import p from "./Prompter.module.css";
import s from "./Speaking.module.css";

export type ShellProps = { door: Door; onDoor: (door: Door) => void; /** What a mark opens. */ help: (door: Door) => ReactNode; /** Who you play, when places can be traded. */ role: ReactNode };

/** The wide screen of a step: the help marks on the left, the stage, and the player along the foot. */
export default function Shell({ label, alone, moments = false, styled = false, door, onDoor, help, role, children }: ShellProps & { label: string; alone: boolean; /** One moment fills the stage. */ moments?: boolean; /** This step has two looks. */ styled?: boolean; children: ReactNode }) {
  const open = door !== "scene" && (styled || door !== "look");
  return (
    <section className={p.prompter} data-learn={moments ? "" : undefined} data-alone={alone || undefined} data-open={open || undefined} aria-label={label}>
      <nav className={p.rail} aria-label="La scène et les aides">{DOORS.filter((one) => styled || one.id !== "look").map(({ id, name, icon, tone }) => <Mark key={id} name={name} icon={icon} tone={tone} current={door === id || (id === "scene" && !open)} onClick={() => onDoor(door === id ? "scene" : id)} />)}{role}</nav>
      {open && <aside className={p.help} style={{ "--tone": DOORS.find((one) => one.id === door)!.tone } as CSSProperties} aria-label="Aide"><TooltipButton className={`${s.quiet} ${p.shut}`} tooltip="Fermer l’aide" aria-label="Fermer l’aide" onClick={() => onDoor("scene")}><CloseIcon size={iconSize.md} aria-hidden="true" /></TooltipButton>{help(door)}</aside>}
      {children}
    </section>
  );
}
