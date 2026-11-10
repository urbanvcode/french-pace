"use client";

import type { CSSProperties } from "react";
import QuotedText from "@/components/ui/QuotedText";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { TutorStarter } from "@/lib/tutor/starters";
import s from "./TutorPage.module.css";

/** A new conversation: a greeting and a few ways to start, from the plan and the open screen. No AI call. */
export function EmptyState({
  starters,
  disabled,
  onStarter,
}: {
  starters: readonly TutorStarter[];
  disabled: boolean;
  onStarter: (text: string) => void;
}) {
  return (
    <div className={`${s.first} motion-enter`} data-empty>
      <h2 className={s.firstTitle}>Bonjour{" "}! On travaille sur quoi{" "}?</h2>
      {!disabled && (
        <ul className={s.starters} data-starters>
          {starters.map((starter, index) => (
            <li key={starter.id} className="motion-enter" style={{ "--motion-order": index + 1 } as CSSProperties}>
              <SurfaceButton className={s.starter} onClick={() => onStarter(starter.text)}>
                <SkillMark skill={starter.skill} size="sm" />
                <span className={s.starterText}>
                  <span className={s.starterGroup}>{starter.group}</span>
                  <span>
                    <QuotedText text={starter.text} />
                  </span>
                </span>
              </SurfaceButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
