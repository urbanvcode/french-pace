// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motionMs } from "@/lib/motion";
import s from "./StepStage.module.css";

type Scene = { key: string; node: ReactNode; leaving?: "forward" | "back" };

/**
 * One step of a guided flow at a time (12.1): when `stepKey` changes, the old step slides out while
 * the new one slides in, in the same place, so there is never a blank frame. `direction` says which
 * way the learner travels. Reduced motion keeps a short crossfade. Height follows the tallest of
 * the two while they overlap, so nothing below jumps mid-change.
 */
export default function StepStage({
  stepKey,
  direction = "forward",
  children,
  className = "",
}: {
  stepKey: string;
  direction?: "forward" | "back";
  children: ReactNode;
  className?: string;
}) {
  const [leaving, setLeaving] = useState<Scene | null>(null);
  const [current, setCurrent] = useState(stepKey);
  const [entering, setEntering] = useState<"forward" | "back" | null>(null);
  // What the previous step last showed, kept so it can stay on stage while it leaves.
  const lastNode = useRef<ReactNode>(children);

  if (current !== stepKey) {
    setCurrent(stepKey);
    setLeaving({ key: current, node: lastNode.current, leaving: direction });
    setEntering(direction);
  }

  useEffect(() => {
    lastNode.current = children;
  });

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), motionMs("--motion-emphasis"));
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <div className={`${s.stage} ${className}`}>
      {leaving && (
        <div key={leaving.key} className={`${s.scene} ${leaving.leaving === "back" ? s.leaveBack : s.leaveForward}`} aria-hidden="true" inert>
          {leaving.node}
        </div>
      )}
      <div key={stepKey} className={`${s.scene} ${entering === "back" ? s.enterBack : entering === "forward" ? s.enterForward : ""}`}>
        {children}
      </div>
    </div>
  );
}
