// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties, ReactNode } from "react";
import {
  SkillGraphic,
  StateGraphic,
  type GraphicState,
} from "@/components/competence/skill-graphics";
import ControlButton from "@/components/ui/ControlButton";
import { ContinueIcon, OpenIcon, RestartIcon } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import type { SkillId } from "@/lib/skill-appearance";
import LandingToday from "../landing/LandingToday";
import s from "./graphics.module.css";

const competences: SkillId[] = [
  "listening",
  "speaking",
  "reading",
  "writing",
  "grammar",
  "vocabulary",
];
const skillVar = (skill: SkillId) =>
  ({ "--skill": `var(--skill-${skill})` }) as CSSProperties;

const states: {
  state: GraphicState;
  skill: SkillId;
  title: string;
  note: string;
  action: string;
  icon: ReactNode;
}[] = [
  {
    state: "empty",
    skill: "reading",
    title: "Rien à lire pour l’instant",
    note: "Les textes que vous lirez resteront ici, avec vos réponses. Choisissez-en un pour commencer.",
    action: "Choisir un texte",
    icon: <OpenIcon size={16} />,
  },
  {
    state: "success",
    skill: "grammar",
    title: "Série terminée",
    note: "Vous avez fait toutes les questions du jour. La prochaine révision vous attend demain.",
    action: "Continuer",
    icon: <ContinueIcon size={16} />,
  },
  {
    state: "error",
    skill: "listening",
    title: "Cet extrait n’a pas pu se charger",
    note: "Vos réponses sont gardées. Réessayez dans un instant.",
    action: "Réessayer",
    icon: <RestartIcon size={16} />,
  },
];

/** All of the Papier graphics, on landing A at real size, then the states and the smallest sizes. */
export default function GraphicsSample() {
  return (
    <div className={s.board}>
      <section className={s.group}>
        <h2 className={s.heading}>Compétences</h2>
        {competences.map((skill) => (
          <div key={skill} data-hero={skill}>
            <LandingToday skill={skill} />
          </div>
        ))}
      </section>
      <section className={s.group}>
        <h2 className={s.heading}>États</h2>
        {states.map(({ state, skill, title, note, action, icon }) => (
          <div key={state} style={skillVar(skill)} data-state={state}>
            <Surface padding="roomy" className={s.stateCard}>
              <div className={s.stateArt}>
                <StateGraphic state={state} />
              </div>
              <div className={s.stateText}>
                <h3 className={s.stateTitle}>{title}</h3>
                <p className={s.stateNote}>{note}</p>
                <ControlButton size="comfortable" variant="primary" icon={icon}>
                  {action}
                </ControlButton>
              </div>
            </Surface>
          </div>
        ))}
      </section>
      <section className={s.group} data-sizes>
        <h2 className={s.heading}>Petites tailles</h2>
        {[
          ["size96", true],
          ["size120", true],
          ["size160", false],
        ].map(([size, quiet]) => (
          <div key={size as string} className={s.sizes}>
            {competences.map((skill) => (
              <div key={skill} className={s[size as string]} style={skillVar(skill)}>
                <SkillGraphic skill={skill} quiet={quiet as boolean} />
              </div>
            ))}
            {states.map(({ state, skill }) => (
              <div key={state} className={s[size as string]} style={skillVar(skill)}>
                <StateGraphic state={state} quiet={quiet as boolean} />
              </div>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
