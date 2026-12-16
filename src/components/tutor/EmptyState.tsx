// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import QuotedText from "@/components/ui/QuotedText";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { TutorStarter } from "@/lib/tutor/starters";
import s from "./TutorPage.module.css";

/** A new conversation's greeting, above the writing box, which sits in the middle until the first message. */
export function Greeting() {
  return (
    <div className={`${s.first} motion-enter`} data-empty>
      <h2 className={s.firstTitle}>Bonjour{" "}! On travaille sur quoi{" "}?</h2>
    </div>
  );
}

/** Ways to start, under the writing box: from the open screen, the plan and the learner's work. No AI call. */
export function Starters({
  starters,
  onStarter,
}: {
  starters: readonly TutorStarter[];
  onStarter: (text: string) => void;
}) {
  return (
    <ul className={s.starters} data-starters>
      {starters.map((starter, index) => (
        <li key={starter.id} className="motion-enter" style={{ "--motion-order": index + 1 } as CSSProperties}>
          <SurfaceButton className={s.starter} onClick={() => onStarter(starter.text)}>
            <SkillMark skill={starter.skill} size="sm" />
            <span className={s.starterText}>
              <QuotedText text={starter.text} />
            </span>
            <span className={s.starterGroup}>{starter.group}</span>
          </SurfaceButton>
        </li>
      ))}
    </ul>
  );
}
