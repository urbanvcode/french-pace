// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { ContinueIcon } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { skills, type SkillId } from "@/lib/skill-appearance";
import { SkillGraphic } from "./skill-graphics";
import s from "./SkillLanding.module.css";

export type LandingAction = {
  label: string;
  /** Required: no text-only buttons. Chosen by meaning from icons.ts. */
  icon: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
};

export type LandingMode = {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  /** A short label such as « 5 min » or « Épreuve type ». */
  tag?: string;
  /** The foot of the card, for example « Commencer ». */
  action?: string;
  /** Give `href` for a link, or `onSelect` for a button. */
  href?: string;
  onSelect?: () => void;
};

export type LandingStat = { id: string; label: string; value: string };

const skillVar = (skill: SkillId) =>
  ({ "--skill": `var(--skill-${skill})` }) as CSSProperties;
const order = (index: number) =>
  ({ "--motion-order": index }) as CSSProperties;

/**
 * The first screen of a competence, in the direction the user chose on 2026-11-05: one large panel
 * in the competence's colour, then the ways in. Colour, icon and name come from the single
 * competence source (skill-appearance.ts), so every competence wears the same layout.
 *
 * Built on the structure of the speaking home (hero, figures, ways in); callers add their own
 * content below through `children`, for example a HistoryList.
 */
export default function SkillLanding({
  skill,
  eyebrow,
  title,
  description,
  meta,
  primary,
  secondary,
  stats,
  modesTitle = "Choisir une activité",
  modes,
  children,
}: {
  skill: SkillId;
  /** Defaults to « Compétence · Aujourd’hui ». */
  eyebrow?: string;
  title: string;
  description: string;
  /** Small facts under the description: « 9 min », « Niveau B2 »… */
  meta?: string[];
  primary: LandingAction;
  secondary?: LandingAction;
  stats?: LandingStat[];
  modesTitle?: string;
  modes?: LandingMode[];
  children?: ReactNode;
}) {
  const Icon = skillIcons[skill];
  return (
    <div className={s.landing} style={skillVar(skill)} data-skill-landing={skill}>
      <section className={`${s.hero} motion-enter`}>
        <div className={s.heroText}>
          <span className={s.eyebrow}>
            <Icon size={18} strokeWidth={1.7} />
            {eyebrow ?? `${skills[skill].label} · Aujourd’hui`}
          </span>
          <h1 className={s.title}>{title}</h1>
          <p className={s.description}>{description}</p>
          {meta && meta.length > 0 && (
            <span className={s.meta}>{meta.join(" · ")}</span>
          )}
          <div className={s.heroActions}>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={primary.icon}
              disabled={primary.disabled}
              onClick={primary.onClick}
              className={s.heroPrimary}
            >
              {primary.label}
            </ControlButton>
            {secondary && (
              <ControlButton
                size="comfortable"
                icon={secondary.icon}
                disabled={secondary.disabled}
                onClick={secondary.onClick}
                className={s.heroSecondary}
              >
                {secondary.label}
              </ControlButton>
            )}
          </div>
        </div>
        <div className={s.art}>
          <SkillGraphic skill={skill} />
        </div>
      </section>

      {stats && stats.length > 0 && (
        <dl className={`${s.stats} motion-enter`} style={order(1)}>
          {stats.map((stat) => (
            <div key={stat.id} className={s.stat}>
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {modes && modes.length > 0 && (
        <section className={s.modesBlock} aria-labelledby={`modes-${skill}`}>
          <h2 id={`modes-${skill}`} className={s.modesTitle}>
            {modesTitle}
          </h2>
          <div className={s.modes}>
            {modes.map((mode, index) => {
              const inner = (
                <>
                  <span className={s.modeTop}>
                    <span className={s.modeIcon} aria-hidden="true">
                      {mode.icon}
                    </span>
                    {mode.tag && <span className={s.tag}>{mode.tag}</span>}
                  </span>
                  <span className={s.modeBody}>
                    <span className={s.modeName}>{mode.title}</span>
                    <span className={s.modeText}>{mode.description}</span>
                  </span>
                  <span className={s.modeFoot}>
                    {mode.action ?? "Commencer"}
                    <ContinueIcon size={16} aria-hidden="true" />
                  </span>
                </>
              );
              return (
                <SurfaceButton
                  key={mode.id}
                  href={mode.href}
                  onClick={mode.onSelect}
                  className={`${s.mode} motion-enter`}
                  style={order(index + 2)}
                  data-mode={mode.id}
                >
                  {inner}
                </SurfaceButton>
              );
            })}
          </div>
        </section>
      )}

      {children}
    </div>
  );
}
