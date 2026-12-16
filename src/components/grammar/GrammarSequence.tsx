// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Circle, CircleDot } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./GrammarSequence.module.css";

export default function GrammarSequence({
  items,
  label,
}: {
  items: { label: string; content: ReactNode }[];
  label: string;
}) {
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const id = useId();
  if (!items.length) return null;
  const current = Math.min(index, items.length - 1);
  return (
    <div className={s.sequence}>
      {items.length > 1 && (
        <div className={s.navigation}>
          <TooltipButton
            tooltip="Précédent"
            aria-label={`${label} précédente`}
            aria-controls={id}
            disabled={!ready || current === 0}
            onClick={() => setIndex(current - 1)}
          >
            <ArrowLeft size={18} />
          </TooltipButton>
          <div className={s.center}>
            <div
              className={s.dots}
              role="group"
              aria-label={`Choisir : ${label.toLowerCase()}`}
            >
              {items.map((item, n) => (
                <TooltipButton
                  key={n}
                  tooltip={item.label}
                  aria-label={`${label} ${n + 1} : ${item.label}`}
                  aria-pressed={current === n}
                  aria-controls={id}
                  disabled={!ready}
                  onClick={() => setIndex(n)}
                >
                  {n === current ? (
                    <CircleDot size={17} />
                  ) : (
                    <Circle size={11} />
                  )}
                </TooltipButton>
              ))}
            </div>
            <span className={s.count} aria-live="polite">
              {label} {current + 1} / {items.length}
            </span>
          </div>
          <TooltipButton
            tooltip="Suivant"
            aria-label={`${label} suivante`}
            aria-controls={id}
            disabled={!ready || current === items.length - 1}
            onClick={() => setIndex(current + 1)}
          >
            <ArrowRight size={18} />
          </TooltipButton>
        </div>
      )}
      <div id={id} key={current} className={s.panel}>
        {items[current].content}
      </div>
    </div>
  );
}
