// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CorrectIcon, iconSize } from "@/components/ui/icons";
import s from "./Plan.module.css";

export type Part = { intent: string; done: boolean; /** The steps of the way you chose: idea, reason, example. */ steps?: string[]; dead?: boolean };

/** Speaking alone, your plan stands where the other person would: what is ready, where you are, what comes. */
export default function Plan({ parts, at, onGo, hint }: { parts: Part[]; at: number; onGo?: (index: number) => void; hint?: string }) {
  return (
    <div className={s.plan}>
      <header><b>Votre plan</b>{hint && <small>{hint}</small>}</header>
      <ol>{parts.map(({ intent, done, steps, dead }, index) => {
        const here = index === at, inside = <><i>{done && !here ? <CorrectIcon size={iconSize.sm} aria-hidden="true" /> : null}</i><span><QuotedText text={intent} />{here && steps && steps.length > 1 && <small>{steps.join(" · ")}</small>}</span></>;
        return <li key={intent} data-here={here || undefined} data-done={done || undefined}>{onGo && !dead && !here ? <SurfaceButton onClick={() => onGo(index)}>{inside}</SurfaceButton> : <div aria-current={here ? "step" : undefined}>{inside}</div>}</li>;
      })}</ol>
    </div>
  );
}
