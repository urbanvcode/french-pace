"use client";

import { MoreIcon, iconSize } from "@/components/ui/icons";
import QuotedText from "@/components/ui/QuotedText";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./TutorPage.module.css";

export type Starter = { id: string; skill: SkillId; group: string; text: string };

/** The fallback list the user chose. T.3e adds starters from the plan and open screen, in front of it. */
export const fixedStarters: Starter[] = [
  { id: "grammaire", skill: "grammar", group: "Grammaire", text: "Expliquez-moi la différence entre « bien que » et « même si »." },
  { id: "mots", skill: "vocabulary", group: "Vocabulaire", text: "Donnez-moi cinq connecteurs utiles pour un texte argumenté." },
  { id: "ecrit", skill: "writing", group: "Écrit", text: "Aidez-moi à préparer une lettre de réclamation." },
  { id: "oral", skill: "speaking", group: "Oral", text: "Faisons une courte conversation sur mon travail." },
];

export function EmptyState({
  starters,
  disabled,
  onStarter,
}: {
  starters: readonly Starter[];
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
