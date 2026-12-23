// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import QuotedText from "@/components/ui/QuotedText";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { skillIcons } from "@/components/ui/skill-icons";
import { iconSize } from "@/components/ui/icons";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import { SKILL_STARTERS, type TutorStarter } from "@/lib/tutor/starters";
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

const SIX: SkillId[] = ["speaking", "grammar", "vocabulary", "writing", "listening", "reading"];
/**
 * The window's start: the tutor speaks first, and you answer with a press, in your own words, or by
 * picking a skill, whose questions then take the place of the first ones. No AI call.
 */
export function MiniStart({ starters, onStarter }: { starters: readonly TutorStarter[]; onStarter: (text: string) => void }) {
  const [skill, setSkill] = useState<SkillId | null>(null);
  const answers = skill && starters.length ? SKILL_STARTERS[skill].map((text) => ({ id: text, text })) : starters;
  return (
    <div className={s.miniStart} data-empty>
      <div className={s.bubble} key={skill ?? "hello"}>
        {skill ? (
          <QuotedText text={`${skills[skill].shortLabel} : qu’est-ce que vous aimeriez savoir ?`} />
        ) : (
          <>
            <b>Bonjour !</b> On travaille sur quoi ?
          </>
        )}
      </div>
      {answers.length > 0 && (
        <>
          <ul className={s.replies} data-starters key={`${skill}-replies`} style={skill ? ({ "--tone": skillColors[skill] } as CSSProperties) : undefined}>
            {answers.map((answer) => (
              <li key={answer.id}>
                <SurfaceButton onClick={() => onStarter(answer.text)}>
                  <QuotedText text={answer.text} />
                </SurfaceButton>
              </li>
            ))}
          </ul>
          <ul className={s.subjects} aria-label="Parler d’une compétence">
            {SIX.map((id) => {
              const Icon = skillIcons[id];
              return (
                <li key={id} style={{ "--tone": skillColors[id] } as CSSProperties}>
                  <SurfaceButton aria-pressed={skill === id} onClick={() => setSkill(skill === id ? null : id)}>
                    <Icon size={iconSize.md} aria-hidden="true" />
                    {skills[id].shortLabel}
                  </SurfaceButton>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
