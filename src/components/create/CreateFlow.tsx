// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

/*
 * What « Créer » is made of (22 Dec 2026): one large question at a time, answers you see, and three
 * steps at most. The activity's and the lesson's windows are both built from these parts.
 */
import type { CSSProperties, ReactNode, Ref } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import { ActivityListIcon, BackIcon, CorrectIcon, LessonIcon, iconSize } from "@/components/ui/icons";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import type { What } from "./events";
import s from "./CreateFlow.module.css";

export const createWindow = s.window;

/** The whole window's content: the path, then the question in front. */
export function Flow({ skill, steps, step, onStep, busy = false, children }: { skill: SkillId; steps: string[]; step: number; onStep: (index: number) => void; busy?: boolean; children: ReactNode }) {
  return (
    <div className={s.flow} style={{ "--tone": skillColors[skill] } as CSSProperties} data-create-skill={skill}>
      <ol className={s.path} aria-label="Étapes">
        {steps.map((name, index) => (
          <li key={name} data-on={index === step || undefined} data-done={index < step || undefined}>
            <SurfaceButton disabled={busy || index > step} aria-label={name} aria-current={index === step ? "step" : undefined} onClick={() => onStep(index)}>
              {index < step && <CorrectIcon size={iconSize.sm} aria-hidden="true" />}
            </SurfaceButton>
          </li>
        ))}
      </ol>
      {children}
    </div>
  );
}

/** The question, large, then its answers. Its title takes the focus when the step changes. */
export function Ask({ id, title, titleRef, children }: { id: string; title: string; titleRef?: Ref<HTMLHeadingElement>; children: ReactNode }) {
  return (
    <section className={s.ask} data-question={id} aria-labelledby={`create-${id}`}>
      <h3 id={`create-${id}`} ref={titleRef} tabIndex={-1}>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** An activity or a lesson: the first question's own switch. */
export function WhatTabs({ value, onChange }: { value: What; onChange: (what: What) => void }) {
  return (
    <Tabs<What>
      label="Que créer"
      value={value}
      onChange={onChange}
      items={[
        { id: "activity", label: "Une activité", icon: <ActivityListIcon size={iconSize.md} aria-hidden="true" /> },
        { id: "lesson", label: "Une leçon", icon: <LessonIcon size={iconSize.md} aria-hidden="true" /> },
      ]}
    />
  );
}

export function SkillPictures({ ids, value, onPick }: { ids: readonly SkillId[]; value?: SkillId; onPick: (id: SkillId) => void }) {
  return (
    <div className={s.pictures} role="group" aria-label="Compétence">
      {ids.map((id) => (
        <SurfaceButton key={id} aria-pressed={value === id} style={{ "--tone": skillColors[id] } as CSSProperties} onClick={() => onPick(id)}>
          <SkillDrawing skill={id} />
          <b>{skills[id].shortLabel}</b>
        </SurfaceButton>
      ))}
    </div>
  );
}

export type Tile = { id: string; name: string; hint?: string; disabled?: boolean };
/** Answers with what they mean. The chosen one has an outline. */
export function Tiles({ label, items, chosen, onPick }: { label: string; items: Tile[]; chosen: (id: string) => boolean; onPick: (id: string) => void }) {
  return (
    <div className={s.tiles} role="group" aria-label={label}>
      {items.map((item) => (
        <SurfaceButton key={item.id} aria-pressed={chosen(item.id)} disabled={item.disabled} onClick={() => onPick(item.id)}>
          <b>{item.name}</b>
          {item.hint && <small>{item.hint}</small>}
        </SurfaceButton>
      ))}
    </div>
  );
}

/** « Retour » at the left, the step's own button at the right. */
export function Foot({ onBack, busy = false, children }: { onBack?: () => void; busy?: boolean; children?: ReactNode }) {
  return (
    <div className={s.foot}>
      {onBack && (
        <ControlButton size="row" icon={<BackIcon size={iconSize.md} aria-hidden="true" />} disabled={busy} onClick={onBack}>
          Retour
        </ControlButton>
      )}
      <span className={s.grow} />
      {children}
    </div>
  );
}

export const flowStyles = s;
