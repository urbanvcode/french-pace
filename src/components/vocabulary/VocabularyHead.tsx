// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import SkillMark from "@/components/ui/SkillMark";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import {
  DictionaryIcon,
  EssentialsIcon,
  ExpressionIcon,
  GoIcon,
  RevisionIcon,
  SeriesIcon,
  iconSize,
} from "@/components/ui/icons";
import v from "@/app/vocabulary/Vocabulary.module.css";

const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

/**
 * Vocabulaire's head and its four spaces (12.9). A client component, so the links' children stay
 * on one side: passed from the server page they lost their keys on the way into the link.
 */
export default function VocabularyHead({ due, activeMode }: { due: number; activeMode: string }) {
  return (
    <>
      <header className={`${v.head} motion-enter`} style={order(0)}>
        <div className={v.headText}>
          <span className={v.headLabel}>
            <SkillMark skill="vocabulary" size="md" />
            <span className={t.label}>Les mots ouvrent des portes</span>
          </span>
          <h1 className={t.pageTitle}>Vocabulaire</h1>
          <p className={`${t.body} ${v.lede}`}>
            Découvrez, comprenez, utilisez et retenez les mots dans leur
            contexte authentique.
          </p>
        </div>
        <Surface
          as={SurfaceButton}
          {...({ href: "/flashcards" } as Record<string, string>)}
          material="panel"
          padding="none"
          className={`${v.review} motion-lift`}
          aria-label={`${due} mots à réviser`}
        >
          <RowMark icon={RevisionIcon} tone="vocabulary" size="lg" />
          <span className={v.reviewText}>
            <span className={v.reviewCount}>{due}</span>
            <span className={t.meta}>à réviser</span>
          </span>
          <span className={v.round} aria-hidden="true">
            <GoIcon size={iconSize.md} />
          </span>
        </Surface>
      </header>

      <nav
        className={v.destinations}
        aria-label="Espaces de vocabulaire"
      >
        {[
          {
            id: "dictionary",
            title: "Dictionnaire & Répertoire",
            text: "Vos mots, leurs nuances",
            Icon: DictionaryIcon,
          },
          {
            id: "daily",
            title: "Créer une série",
            text: "Un sujet, de nouvelles découvertes",
            Icon: SeriesIcon,
          },
          {
            id: "shortcuts",
            title: "Expressions",
            text: "Le français qui se parle",
            Icon: ExpressionIcon,
          },
          {
            id: "essentials",
            title: "Repères essentiels",
            text: "Les bases à portée de main",
            Icon: EssentialsIcon,
          },
        ].map(({ id, title, text, Icon }, index) => (
          <Surface
            key={id}
            as={SurfaceButton}
            {...({ href: `/vocabulary?mode=${id}` } as Record<string, string>)}
            material="panel"
            padding="none"
            tint={activeMode === id ? "vocabulary" : undefined}
            data-destination={id}
            aria-current={activeMode === id ? "page" : undefined}
            className={`${v.destination} motion-enter motion-lift`}
            style={order(index + 1)}
          >
            <RowMark icon={Icon} tone="vocabulary" size="lg" />
            <span className={v.destinationText}>
              <span className={v.destinationTitle}>{title}</span>
              <span className={t.meta}>{text}</span>
            </span>
          </Surface>
        ))}
      </nav>
    </>
  );
}
