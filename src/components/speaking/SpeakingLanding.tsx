// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import {
  AiIcon,
  ContinueIcon,
  DialogueIcon,
  ExamIcon,
  SpeedIcon,
  StageIcon,
  iconSize,
} from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import SkillMark from "@/components/ui/SkillMark";
import { skillIcons } from "@/components/ui/skill-icons";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import { Library } from "@/components/landing/SkillLanding";
import type { LandingItem } from "@/lib/server/skill-landing";
import s from "./SpeakingLanding.module.css";

const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

const modes: Array<{
  href: string;
  icon: LucideIcon;
  tag: string;
  title: string;
  text: string;
  action: string;
}> = [
  {
    href: "/speaking?mode=script",
    icon: skillIcons.speaking,
    tag: "Sans enregistrement",
    title: "Préparer ce que je dis",
    text: "Apprenez quoi dire et ce que cela veut dire, répétez à voix haute, jouez la scène puis simulez l’épreuve.",
    action: "Choisir ma tâche",
  },
  {
    href: "/speaking?mode=conversation",
    icon: DialogueIcon,
    tag: "Libre",
    title: "Conversation libre",
    text: "Parlez de ce que vous voulez avec un interlocuteur naturel, avec un suivi de votre aisance et de vos connecteurs.",
    action: "Lancer la conversation",
  },
  {
    href: "/new?skill=speaking&exam=tcf&step=2",
    icon: ExamIcon,
    tag: "TCF · TEF",
    title: "Leçons et épreuves",
    text: "Mises en situation d’examen avec minuteur de préparation, consigne de l’examinateur et grille d’évaluation.",
    action: "S’entraîner aux épreuves",
  },
];

function create() {
  window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "speaking" } }));
}

/**
 * Expression orale's landing (12.6, the user's call: "Keep layout, restyle"). The same places and
 * order as before: the title with its line and « Créer une leçon » beside the oral activity, the
 * three ways to practise, then the library, now the shared one the other landings use.
 */
export default function SpeakingLanding({
  items,
  sessions,
  pace,
}: {
  items: LandingItem[];
  /** Saved speaking sessions, test rows left out. */
  sessions: number;
  /** Average words per minute over sessions that measured it; 0 when none did. */
  pace: number;
}) {
  return (
    <div className={s.page} data-page="speaking-landing" data-skill="speaking">
      <PageWash skill="speaking" />
      <Surface
        as="section"
        material="panel"
        padding="none"
        tint="speaking"
        className={`${s.hero} motion-enter`}
        style={order(0)}
        aria-label="Expression orale"
      >
        <div className={s.heroText}>
          <span className={s.titleRow}>
            <SkillMark skill="speaking" size="lg" />
            <span className={t.label}>Expression orale</span>
          </span>
          <h1 className={`${t.pageTitle} ${s.slogan}`}>Parler, dialoguer, progresser.</h1>
          <p className={`${t.body} ${s.lede}`}>
            Préparez ce que vous allez dire, conversez librement ou entraînez-vous aux épreuves TCF et TEF.
            Chaque séance garde ses expressions utiles à réemployer.
          </p>
          <span className={s.actions}>
            <ControlButton variant="primary" size="comfortable" icon={<AiIcon size={iconSize.md} />} onClick={create}>
              Créer une leçon
            </ControlButton>
            <span className={t.meta}>Préparation sans enregistrement · Conversation · Épreuves</span>
          </span>
        </div>
        <dl className={s.stats} aria-label="Votre activité orale">
          <span className={s.statsHead}>
            <span className={t.label}>Votre activité orale</span>
          </span>
          <div className={s.stat}>
            <dt className={`${t.meta} ${s.statName}`}>
              <StageIcon size={iconSize.sm} aria-hidden="true" /> Séances
            </dt>
            <dd className={s.value}>{sessions}</dd>
          </div>
          <div className={s.stat}>
            <dt className={`${t.meta} ${s.statName}`}>
              <SpeedIcon size={iconSize.sm} aria-hidden="true" /> Débit moyen
            </dt>
            <dd className={s.value}>
              {pace > 0 ? (
                <>
                  {pace} <span className={t.meta}>mots/min</span>
                </>
              ) : (
                <span className={t.meta}>Pas encore mesuré</span>
              )}
            </dd>
          </div>
        </dl>
      </Surface>

      <section className={s.modesSection} aria-label="Choisissez votre entraînement">
        <SectionHeading icon={skillIcons.speaking} tone="speaking" className={s.onWash}>
          Choisissez votre entraînement
        </SectionHeading>
        <div className={s.modes}>
          {modes.map((mode, index) => (
            <Surface
              key={mode.href}
              as={SurfaceButton}
              // Surface passes it on to SurfaceButton, which makes the card a link.
              {...({ href: mode.href } as Record<string, string>)}
              material="panel"
              padding="none"
              className={`${s.mode} motion-enter motion-lift`}
              style={order(index + 1)}
              data-whole-row
            >
              <span className={s.modeTop}>
                <RowMark icon={mode.icon} tone="speaking" size="lg" />
                <Badge>{mode.tag}</Badge>
              </span>
              <span className={s.modeText}>
                <span className={`${t.panelTitle} ${s.modeTitle}`}>{mode.title}</span>
                <span className={`${t.meta} ${s.modeLine}`}>{mode.text}</span>
              </span>
              <span className={s.modeFoot}>
                <span className={`${t.body} ${s.modeAction}`}>{mode.action}</span>
                {/* The card is the link; this is its round mark in the competence's colour (12.15's pick). */}
                <span className={s.round} aria-hidden="true">
                  <ContinueIcon size={iconSize.md} />
                </span>
              </span>
            </Surface>
          ))}
        </div>
      </section>

      <Library skill="speaking" items={items} />
    </div>
  );
}
