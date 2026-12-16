// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import type { AssistContent } from "@/lib/writing/assistance";
import { ideaCards } from "@/lib/writing/presentation";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { ExpressionIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { AidFold, AidSteps } from "./AidParts";
import a from "./WritingAids.module.css";

/** « Idées »: one idea at a time, what it brings, and a possible wording behind a fold. */
export default function WritingIdeas({ content }: { content: AssistContent }) {
  const cards = ideaCards(content);
  const [active, setActive] = useState(0),
    [details, setDetails] = useState(false);
  const card = cards[active];
  const move = (index: number) => {
    setActive(index);
    setDetails(false);
  };
  return (
    <div className={a.deck}>
      <p className={t.meta}>
        <InteractiveText text="Choisissez une piste utile, puis développez-la avec vos propres détails." />
      </p>
      <AidSteps
        count={cards.length}
        active={active}
        onChange={move}
        name="Choisir une idée"
        stepName={(index) => `Idée ${index + 1}`}
        stepTooltip={(index) => cards[index]?.title || `Piste ${index + 1}`}
        previousLabel="Idée précédente"
        nextLabel="Idée suivante"
      />
      {card && (
        <section key={active} className={`${a.card} motion-step-forward`} aria-label={`Idée ${active + 1}`}>
          {card.title && (
            <h3 className={`${t.body} ${a.cardTitle}`}>
              <InteractiveText text={card.title} />
            </h3>
          )}
          <p className={t.body}>
            <InteractiveText text={card.proposal} />
          </p>
          {card.benefit && (
            <div className={a.note}>
              <span className={t.label}>
                <InteractiveText text="Ce que cela apporte" />
              </span>
              <p className={t.body}>
                <InteractiveText text={card.benefit} />
              </p>
            </div>
          )}
          {card.example && (
            <AidFold
              label="Voir une formulation possible"
              hint="Pour développer cette idée"
              icon={<ExpressionIcon size={iconSize.md} />}
              open={details}
              onToggle={() => setDetails(!details)}
            >
              <blockquote className={`${t.body} ${a.quote}`} lang="fr">
                <InteractiveText text={card.example} />
              </blockquote>
            </AidFold>
          )}
        </section>
      )}
    </div>
  );
}
