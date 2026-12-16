// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import type { AssistContent } from "@/lib/writing/assistance";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { ConnectorIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { AidFold, AidSteps } from "./AidParts";
import a from "./WritingAids.module.css";

/** « Plan »: one passage at a time, its aim, what to write, then wording and connectors. */
export default function WritingPlan({ content }: { content: AssistContent }) {
  const [active, setActive] = useState(0),
    [details, setDetails] = useState(false);
  const step = content.plan[active];
  if (!step)
    return (
      <p className={t.body}>
        <InteractiveText text={content.content} />
      </p>
    );
  const title = step.title.replace(/^(?:étape\s*)?\d+\s*[:.)-]\s*/i, "");
  const move = (index: number) => {
    setActive(index);
    setDetails(false);
  };
  return (
    <div className={a.deck}>
      <p className={t.meta}>
        <InteractiveText text="Construisez votre réponse étape par étape. Les formulations sont des exemples à adapter." />
      </p>
      <AidSteps
        count={content.plan.length}
        active={active}
        onChange={move}
        name="Choisir une étape"
        stepName={(index) => `Étape ${index + 1}`}
        stepTooltip={(index) => content.plan[index]?.title || `Étape ${index + 1}`}
        previousLabel="Étape précédente"
        nextLabel="Étape suivante"
      />
      <section key={active} className={`${a.card} motion-step-forward`} aria-label={`Étape ${active + 1}`}>
        <h3 className={`${t.body} ${a.cardTitle}`}>
          <InteractiveText text={title} />
        </h3>
        <div className={a.note}>
          <span className={t.label}>
            <InteractiveText text="Objectif" />
          </span>
          <p className={t.body}>
            <InteractiveText text={step.purpose} />
          </p>
        </div>
        <div className={a.note}>
          <span className={t.label}>
            <InteractiveText text="À écrire avec vos propres idées" />
          </span>
          <p className={t.body}>
            <InteractiveText text={step.guidance} />
          </p>
        </div>
        {(step.example || step.connectors.length > 0) && (
          <AidFold
            label="Formulation et connecteurs"
            hint="Un exemple et des expressions à adapter"
            icon={<ConnectorIcon size={iconSize.md} />}
            open={details}
            onToggle={() => setDetails(!details)}
          >
            {step.example && (
              <blockquote className={`${t.body} ${a.quote}`} lang="fr">
                <InteractiveText text={step.example} />
              </blockquote>
            )}
            {step.connectors.length > 0 && (
              <>
                <span className={t.label}>
                  <InteractiveText text="Expressions possibles" />
                </span>
                <div className={a.phrases}>
                  {step.connectors.map((item) => (
                    <span key={item} className={t.meta}>
                      <InteractiveText text={item} />
                    </span>
                  ))}
                </div>
              </>
            )}
          </AidFold>
        )}
      </section>
    </div>
  );
}
