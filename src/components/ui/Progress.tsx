"use client";

import type { CSSProperties, ReactNode } from "react";
import GenerationSparkles from "@/components/GenerationSparkles";
import Brand from "./Brand";
import { CorrectIcon, LoadingIcon } from "./icons";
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
 * the FrenchPrep typing loader, which rests as the app mark under reduced motion. The words say
 * what is happening. Small waits inside a button keep Spinner, and an AI wait is GeneratingState.
 */
export function LoadingRow({ children }: { children: ReactNode }) {
  return (
    <div role="status" className={s.row}>
      <Brand variant="loader" size="md" />
      <span>{children}</span>
    </div>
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
    <div role="status" aria-label={label} className={s.skeleton}>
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
}: {
  title: string;
  steps: GenerationStep[];
  /** Index of the step in progress. Below 0 nothing has started yet: no step spins. */
  current: number;
  done?: boolean;
  note?: ReactNode;
  actions?: ReactNode;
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
      {actions && <div className={s.actions}>{actions}</div>}
    </div>
  );
}
