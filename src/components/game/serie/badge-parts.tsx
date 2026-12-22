// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import { ALL_BADGES, BADGE_FAMILIES, badgePicture, type BadgeDef } from "@/lib/badges/catalogue";
import type { GameOverview } from "@/lib/server/game-progress";
import { say } from "./dates";
import s from "./MaSerie.module.css";

export type Won = BadgeDef & {
  family: string;
  /** Stages won, 0 to 5. */
  tier: number;
  dates: string[];
  /** The count the next stage asks for; null at the top. */
  next: number | null;
  left: number;
  /** How much of the next stage is done. */
  share: number;
};

export function wonBadges(data: GameOverview): Won[] {
  const states = new Map(data.badges.map((badge) => [badge.id, badge]));
  const family = new Map(BADGE_FAMILIES.flatMap((item) => item.badges.map((badge) => [badge.id, item.id] as const)));
  return ALL_BADGES.map((badge) => {
    const state = states.get(badge.id);
    const tier = state?.tier ?? 0;
    // A streak is counted from today's: the best one is over, and a new stage has to be won in one go.
    const value = badge.metric === "streak" ? data.streak.currentStreak : (state?.value ?? 0);
    const next = tier < 5 ? badge.steps.at(tier)! : null;
    return { ...badge, family: family.get(badge.id)!, tier, next, left: next === null ? 0 : Math.max(1, next - value), share: next === null ? 1 : Math.max(0, Math.min(1, value / next)), dates: state?.dates ?? [] };
  });
}

/** A count with its unit, singular when it is one. */
export const amount = (count: number, unit: string) =>
  `${count.toLocaleString("fr-FR")} ${unit === "niveau" || unit === "niveaux" ? (count > 1 ? "niveaux" : "niveau") : count > 1 || unit === "fois" || unit === "mois" ? unit : unit.replace(/s$/, "").replace(/s-/, "-")}`;

/** What is left, in words: « Encore 6 jours pour l’étape 2 ». */
export const leftFor = ({ next, left, unit, tier }: Won) => (next === null ? "Toutes les étapes sont gagnées" : `Encore ${amount(left, unit)} pour l’étape ${tier + 1}`);

/** What a stage's own line says: when it was won, or what it asks. */
export const lineFor = (badge: Won, stage: number) => {
  if (stage <= badge.tier) return badge.dates[stage - 1] ? `Étape ${stage} gagnée le ${say(badge.dates[stage - 1], { day: "numeric", month: "long" })}.` : `Étape ${stage} gagnée.`;
  return stage === badge.tier + 1 ? `${leftFor(badge)}.` : `Étape ${stage} à ${amount(badge.steps[stage - 1], badge.unit)}.`;
};

/** With at least one stage won. */
export const earned = (badges: Won[]) => badges.filter((badge) => badge.tier > 0);

/** Closest first: what a little more would win. */
export const nearest = (badges: Won[]) => badges.filter((badge) => badge.next !== null && badge.share > 0).sort((a, b) => b.share - a.share);

/** A drawing in its own colours, with a quiet shadow. Its own ring or border is its frame. */
export function Drawing({ src, size, className = "" }: { src: string; size: string; className?: string }) {
  return (
    <span className={`${s.drawing} ${className}`} style={{ "--size": size } as CSSProperties} aria-hidden="true">
      <img src={src} alt="" draggable={false} loading="lazy" />
    </span>
  );
}

/** The face-down side of what is still to be won: its collection's own back. As you come closer the real picture (`src`) rises over it, until it is the whole badge. */
export const Back = ({ size, of, src, share = 0 }: { size: string; of: string; src?: string; share?: number }) => (
  <span className={`${s.drawing} ${s.back}`} style={{ "--size": size, "--share": share } as CSSProperties} aria-hidden="true">
    <img src={`/badges/back-${of}.avif`} alt="" draggable={false} loading="lazy" />
    {src && share > 0 && <img src={src} alt="" draggable={false} loading="lazy" />}
  </span>
);

/** One stage: its drawing once won, face down until then. */
export function Stage({ badge, stage, size, large }: { badge: Won; stage: number; size: string; large?: boolean }) {
  if (stage <= badge.tier || (badge.single && badge.tier > 0)) return <Drawing src={badgePicture(badge, stage, large)} size={size} />;
  const next = stage === badge.tier + 1;
  return <Back size={size} of={badge.family} src={next ? badgePicture(badge, stage, large) : undefined} share={next ? badge.share : 0} />;
}

/** The badge as it stands today: its last drawing won, or its back. */
export const Picture = ({ badge, size }: { badge: Won; size: string }) => <Stage badge={badge} stage={Math.max(1, badge.tier)} size={size} />;

/** Five short strokes, one for each stage: full when won, the next one filled as far as you have come. */
export function Stages({ badge }: { badge: Won }) {
  return (
    <span className={s.stages} role="img" aria-label={`Étape ${badge.tier} sur 5${badge.next === null ? "" : `, ${Math.round(badge.share * 100)} % de la suivante`}`}>
      {badge.steps.map((step, index) => (
        <i key={step} style={{ "--share": index < badge.tier ? 1 : index === badge.tier ? badge.share : 0 } as CSSProperties} />
      ))}
    </span>
  );
}
