"use client";

import type { CSSProperties } from "react";
import { MoreIcon, iconSize } from "@/components/ui/icons";
import QuotedText from "@/components/ui/QuotedText";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { TutorLook } from "@/lib/tutor/look";
import type { TutorStarter } from "@/lib/tutor/starters";
import s from "./TutorPage.module.css";

export function EmptyState({
  look = "restyle",
  starters,
  disabled,
  onStarter,
}: {
  look?: TutorLook;
  starters: readonly TutorStarter[];
  disabled: boolean;
  onStarter: (text: string) => void;
}) {
  return (
    <div className={`${s.first} motion-enter`} data-empty>
      <h2 className={s.firstTitle}>Bonjour{" "}! On travaille sur quoi{" "}?</h2>
      {!disabled && (
        <ul className={s.starters} data-starters>
          {starters.map((starter) => (
            <li key={starter.id}>
              <SurfaceButton className={s.starter} onClick={() => onStarter(starter.text)}>
                <SkillMark skill={starter.skill} size="sm" />
                <span className={s.starterText}>
                  <span className={s.starterGroup}>{starter.group}</span>
                  <span>
                    <QuotedText text={starter.text} />
                  </span>
                </span>
                <MoreIcon size={iconSize.md} className={s.mutedIcon} />
              </SurfaceButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
