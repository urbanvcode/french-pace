// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
import GenerationSparkles from "@/components/GenerationSparkles";
import Brand from "./Brand";
import { ControlLink } from "./ControlButton";
import { CorrectIcon, HelpIcon, LoadingIcon, iconSize } from "./icons";
import s from "./Progress.module.css";

/**
 * The one spinner. For short waits with no AI involved: saving, loading, opening.
 * Without a label it only decorates; give it `label` when nothing else says what is happening.
 */
export function Spinner({
  size = 16,
  label,
  className = "",
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`${s.spinner} ${className}`}
    >
      <LoadingIcon size={size} className="motion-turn" />
    </span>
  );
}

/**
 * A plain wait with its reason, for a panel, a page or a row: the one loading component. It shows
 * the FrenchPace typing loader, which rests as the app mark under reduced motion. The words say
 * what is happening. Small waits inside a button keep Spinner, and an AI wait is GeneratingState.
 */
export function LoadingRow({ children }: { children: ReactNode }) {
  return (
    <div role="status" className={s.row} data-loading="">
      <Brand variant="loader" size="md" />
      <span>{children}</span>
    </div>
  );
}

/**
 * A measured amount of something finished, such as today's activities. A native <progress> carries
 * the meaning (role, value, max) for assistive technology, and a fill drawn over it grows when the
 * value changes, which a native bar can't do. For an AI wait use GeneratingLine.
 */
export function ProgressBar({
  value,
  max,
  label,
  colour,
  className = "",
  arrive = false,
}: {
  value: number;
  max: number;
  label: string;
  /** A colour token for the fill, such as a competence's (var(--skill-listening)). */
  colour?: string;
  className?: string;
  /** Grow from empty once when it first shows (12.13c), after `--motion-order` × the stagger. */
  arrive?: boolean;
}) {
  return (
    <span className={`${s.bar} ${arrive ? s.arrive : ""} ${className}`}>
      <span
        className={s.barFill}
        style={{
          transform: `scaleX(${max > 0 ? Math.min(1, value / max) : 0})`,
          ...(colour ? ({ "--bar-fill": colour } as React.CSSProperties) : {}),
        }}
      />
      <progress max={max} value={value} aria-label={label} />
    </span>
  );
}

/** Placeholder lines while a known layout loads, instead of a spinner on a blank area. */
export function Skeleton({
  lines = 3,
  label = "Chargement",
}: {
  lines?: number;
  label?: string;
}) {
  return (
    <div role="status" aria-label={label} className={s.skeleton} data-loading="">
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          className={`${s.bone} motion-breathe`}
          style={
            {
              "--bone-width": `${index === lines - 1 ? 62 : 100 - index * 6}%`,
              "--motion-order": index,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * The AI is answering, in one line, for a chat or a small panel: what it's doing, how long it has
 * been at it, a thin progress line and a way to stop. `progress` runs from 0 to 1; a wait with no
 * real measure should approach 1 without reaching it.
 */
export function GeneratingLine({
  label,
  elapsed,
  progress,
  action,
}: {
  label: string;
  /** Already formatted, for example "7 s". */
  elapsed: string;
  progress: number;
  action?: ReactNode;
}) {
  return (
    <div className={s.line} role="status" aria-label={label}>
      <span className={s.lineMark}>
        <GenerationSparkles />
      </span>
      <div className={s.lineBody}>
        <span className={s.lineText}>
          <span className={s.lineLabel}>{label}</span>
          <span className={s.lineTime} aria-hidden="true">
            {elapsed}
          </span>
        </span>
        <span className={s.track} aria-hidden="true">
          <span
            className={s.fill}
            style={{ transform: `scaleX(${progress})` }}
          />
        </span>
      </div>
      {action}
    </div>
  );
}

export type GenerationStep = { id: string; label: string };

/**
 * The AI is writing something: the only place the Lottie mark appears. Step names are in learner
 * language ("Écriture du texte"); this component never shows a provider, a model or an engine.
 */
export function GeneratingState({
  title,
  steps,
  current,
  done = false,
  note,
  actions,
  why = true,
}: {
  title: string;
  steps: GenerationStep[];
  /** Index of the step in progress. Below 0 nothing has started yet: no step spins. */
  current: number;
  done?: boolean;
  note?: ReactNode;
  actions?: ReactNode;
  /** While it runs: one line on why it takes minutes, and a way into Aide's guide. */
  why?: boolean;
}) {
  const waiting = !done && current < 0;
  const reached = done ? steps.length : Math.max(current, 0);
  return (
    <div className={s.generating} role="status" aria-live="polite">
      <div className={s.head}>
        <span className={s.mark}>
          {done ? (
            <span className={`${s.doneMark} motion-mark`}>
              <CorrectIcon size={20} />
            </span>
          ) : (
            <GenerationSparkles />
          )}
        </span>
        <div className={s.headText}>
          <span className={s.title}>{title}</span>
          {note && <span className={s.note}>{note}</span>}
        </div>
      </div>
      <span className={s.track} aria-hidden="true">
        <span
          className={s.fill}
          style={{
            transform: `scaleX(${(reached + (done || waiting ? 0 : 0.5)) / steps.length})`,
          }}
        />
      </span>
      <ol className={s.steps}>
        {steps.map((step, index) => {
          const state = waiting
            ? "waiting"
            : index < reached
              ? "done"
              : index === reached
                ? "active"
                : "waiting";
          return (
            <li
              key={step.id}
              data-state={state}
              aria-current={state === "active" ? "step" : undefined}
              className={s.step}
            >
              <span className={s.stepMark}>
                {state === "done" ? (
                  <CorrectIcon size={14} className="motion-mark" />
                ) : state === "active" ? (
                  <Spinner size={14} />
                ) : (
                  <span className={s.dot} />
                )}
              </span>
              {step.label}
            </li>
          );
        })}
      </ol>
      {why && !done ? (
        <div className={s.why} data-generation-why>
          <span>
            Rédigé puis relu question par question : cela prend souvent quelques minutes. Vous pouvez
            continuer ailleurs, la cloche vous préviendra.
          </span>
          <ControlLink
            href="/aide/pendant-une-preparation"
            variant="quiet"
            icon={<HelpIcon size={iconSize.sm} />}
          >
            Pourquoi ce temps ?
          </ControlLink>
        </div>
      ) : null}
      {actions && <div className={s.actions}>{actions}</div>}
    </div>
  );
}
