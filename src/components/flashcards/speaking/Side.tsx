// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
import ListeningAvatar from "../ListeningAvatar";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { DOORS } from "./Help";
import Mark from "./Mark";
import type { Speaker } from "./model";
import type { ShellProps } from "./Shell";
import s from "./Speaking.module.css";

/** « Deux côtés »: everything you read, in one card, the scene or the help you ask for in its place. */
export default function Side({ door, onDoor, help, role, asked, children }: ShellProps & { children: ReactNode; /** The line to answer, kept in sight while help is open. */ asked?: { who: string; text: string; by: Speaker } }) {
  const open = DOORS.find((one) => one.id === door)!;
  return (
    <section className={s.talk} style={{ "--tone": open.tone } as CSSProperties} aria-label={open.name}>
      <nav className={s.doors} aria-label="La scène et les aides">{DOORS.map(({ id, name, icon, tone }) => <Mark key={id} name={name} icon={icon} tone={tone} current={door === id} onClick={() => onDoor(id)} />)}{role}</nav>
      {door !== "scene" && asked && <SurfaceButton className={s.asked} aria-label="Revenir à la scène" onClick={() => onDoor("scene")}><span className={s.face}><ListeningAvatar small seed={asked.by.seed} gender={asked.by.gender} /></span><span><b>{asked.who}</b>{asked.text}</span></SurfaceButton>}
      {door === "scene" ? <div key="scene" className={`${s.inside} motion-fade-in`} data-door="scene">{children}</div> : help(door)}
    </section>
  );
}
