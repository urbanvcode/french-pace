// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type ReactNode } from "react";
import SkillDrawing from "@/components/ui/SkillDrawing";
import { ConfirmIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { skillColors, type SkillId } from "@/lib/skill-appearance";
import s from "./Making.module.css";

/**
 * Something being made for the learner (redrawn 23 Dec 2026): the skill's own drawing, drawing itself
 * again and again while it lasts, what is going on in one large line, and every step in sight.
 */
export default function Making({ name, skill = "reading", title, text, steps = [], at = -1, state = "working", startedAt, note, actions, controls, error, tone }: {
  /** What this is, for a screen reader. */
  name: string; skill?: SkillId; title: string; text: string; steps?: string[]; /** The step going on; all are done once ready. */ at?: number;
  state?: "waiting" | "working" | "ready" | "failed"; startedAt: number; note?: string; /** What the learner can do about it. */ actions?: ReactNode; /** Round buttons beside the clock: pause, stop. */ controls?: ReactNode; error?: string;
  /** The colour of the page it belongs to, when that is not its skill's: the news is in the flag's. */ tone?: string;
}) {
  const [elapsed, setElapsed] = useState(0), [turn, setTurn] = useState(0);
  const busy = state === "working" || state === "waiting";
  useEffect(() => {
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  // The drawing begins again every few seconds: something is being made. It holds still for those who ask for less motion.
  useEffect(() => {
    if (!busy || matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true") return;
    const timer = setInterval(() => setTurn((count) => count + 1), 3200);
    return () => clearInterval(timer);
  }, [busy]);
  return (
    <section className={s.making} data-state={state} style={{ ["--tone" as string]: tone ?? skillColors[skill] }} aria-label={name} aria-busy={busy}>
      <figure aria-hidden="true"><span key={turn} className="motion-fade-in"><SkillDrawing skill={skill} /></span></figure>
      <div>
       <div role="status" aria-live="polite">
        <h3>{title}</h3>
        <p>{text}</p>
        {(error || note) && <small>{error || note}</small>}
       </div>
       {actions && <footer>{actions}</footer>}
      </div>
      {steps.length > 0 && (
        <ol aria-label="Étapes">
          {steps.map((step, index) => {
            const done = state === "ready" || index < at, now = !done && index === at;
            return <li key={step} data-done={done || undefined} aria-current={now ? "step" : undefined}><i>{done ? <ConfirmIcon size={iconSize.md} aria-hidden="true" /> : now && state === "failed" ? <WarningIcon size={iconSize.md} aria-hidden="true" /> : index + 1}</i><b>{step}</b></li>;
          })}
        </ol>
      )}
      <section><time>{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</time>{controls}</section>
    </section>
  );
}
