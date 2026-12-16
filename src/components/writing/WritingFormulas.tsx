// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import {
  ConcealIcon,
  ExpressionIcon,
  HintIcon,
  InfoIcon,
  RevealIcon,
  SequenceIcon,
  iconSize,
} from "@/components/ui/icons";
import type { AssistContent } from "@/lib/writing/assistance";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import t from "@/components/ui/Type.module.css";
import { AidFold, AidSteps } from "./AidParts";
import a from "./WritingAids.module.css";

function FormulaText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[[^\]]+\])/g).map((part, index) =>
        part.startsWith("[") && part.endsWith("]") ? (
          <span key={index} className={a.slot}>
            <InteractiveText text={part} />
          </span>
        ) : (
          <InteractiveText key={index} text={part} />
        ),
      )}
    </>
  );
}

/** « Formules »: set phrases one at a time (with a recall mode), then the text's structures. */
export default function WritingFormulas({
  content,
}: {
  content: AssistContent;
}) {
  const [active, setActive] = useState(0);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [structureOpen, setStructureOpen] = useState(false);
  const [recall, setRecall] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [revealed, setRevealed] = useState<number[]>([]);
  const card = content.formulas[active];
  const visible = !recall || revealed.includes(active);
  const move = (next: number) => {
    setActive(next);
    setExamplesOpen(false);
  };
  const recallLabel = recall
    ? "Afficher toutes les formules"
    : "M’entraîner de mémoire";
  return (
    <div className={a.deck}>
      <AidSteps
        count={content.formulas.length}
        active={active}
        onChange={move}
        name="Choisir une formule"
        stepName={(index) => `Formule ${index + 1} : ${content.formulas[index]?.label}`}
        stepTooltip={(index) => content.formulas[index]?.label || `Formule ${index + 1}`}
        previousLabel="Formule précédente"
        nextLabel="Formule suivante"
        extra={
          <ControlButton
            variant="icon"
            tooltip={recallLabel}
            aria-label={recallLabel}
            aria-pressed={recall}
            onClick={() => {
              setRecall(!recall);
              setRevealed([]);
            }}
          >
            {recall ? <RevealIcon size={iconSize.md} /> : <ConcealIcon size={iconSize.md} />}
          </ControlButton>
        }
      />
      {card && (
        <section
          key={active}
          className={`${a.card} motion-step-forward`}
          aria-label={`Formule ${active + 1}`}
        >
          <header className={a.formulaHead}>
            <span className={a.formulaMark} aria-hidden="true">
              <ExpressionIcon size={iconSize.md} />
            </span>
            <h3 className={`${t.body} ${a.cardTitle}`}>
              <InteractiveText text={card.label} />
            </h3>
          </header>
          {visible ? (
            <>
              <blockquote className={`${t.body} ${a.formula} motion-fade-in`} lang="fr">
                <FormulaText text={card.template} />
              </blockquote>
              <AidFold
                label="Quand l’utiliser · exemple"
                hint="Utilisation et exemple"
                icon={<HintIcon size={iconSize.md} />}
                open={examplesOpen}
                onToggle={() => setExamplesOpen(!examplesOpen)}
              >
                <div className={a.note}>
                  <span className={t.label}>
                    <InteractiveText text="Quand l’utiliser" />
                  </span>
                  <p className={t.body}>
                    <InteractiveText text={card.usage} />
                  </p>
                </div>
                <div className={a.note} lang="fr">
                  <span className={t.label}>
                    <InteractiveText text="Exemple concret" />
                  </span>
                  <p className={t.body}>
                    <InteractiveText text={card.example} />
                  </p>
                </div>
                {card.caution && (
                  <div className={a.caution}>
                    <InfoIcon size={iconSize.md} aria-hidden="true" />
                    <div className={a.note}>
                      <span className={t.label}>
                        <InteractiveText text="À garder en tête" />
                      </span>
                      <p className={t.body}>
                        <InteractiveText text={card.caution} />
                      </p>
                    </div>
                  </div>
                )}
              </AidFold>
            </>
          ) : (
            <div className={a.recall}>
              <p className={t.body}>
                <InteractiveText text={card.usage} />
              </p>
              <ControlButton
                variant="icon"
                size="row"
                tooltip={`Révéler la formule ${active + 1}`}
                aria-label={`Révéler la formule ${active + 1}`}
                onClick={() => setRevealed([...revealed, active])}
              >
                <RevealIcon size={iconSize.md} />
              </ControlButton>
            </div>
          )}
        </section>
      )}
      <p className={t.meta}>
        <InteractiveText
          text={
            recall
              ? "Retrouvez la formule, puis révélez-la pour vérifier."
              : "Remplacez les éléments entre crochets par vos propres mots."
          }
        />
      </p>
      <AidFold
        label="Structures à retenir"
        hint="Le chemin de votre texte"
        icon={<SequenceIcon size={iconSize.md} />}
        open={structureOpen}
        onToggle={() => setStructureOpen(!structureOpen)}
      >
        {content.structures.map((recipe, index) => (
          <section className={a.structure} key={index}>
            <h4 className={`${t.body} ${a.cardTitle}`}>
              <InteractiveText text={recipe.title} />
            </h4>
            <div className={a.note}>
              <span className={t.label}>
                <InteractiveText text="Repère mémoire" />
              </span>
              <p className={`${t.body} ${a.mnemonic}`}>
                <InteractiveText text={recipe.mnemonic} />
              </p>
            </div>
            <ol className={a.structureSteps}>
              {recipe.steps.map((step, number) => (
                <li key={number}>
                  <span className={a.stepNumber} aria-hidden="true">
                    {number + 1}
                  </span>
                  <div className={a.note}>
                    {step.includes(":") && step.indexOf(":") < 65 ? (
                      <>
                        <strong className={t.body}>
                          <InteractiveText
                            text={step.slice(0, step.indexOf(":"))}
                          />
                        </strong>
                        <p className={t.meta}>
                          <InteractiveText
                            text={step.slice(step.indexOf(":") + 1).trim()}
                          />
                        </p>
                      </>
                    ) : (
                      <p className={t.body}>
                        <InteractiveText text={step} />
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </AidFold>
      <AidFold
        label="À propos de cette fiche"
        icon={<InfoIcon size={iconSize.md} />}
        open={aboutOpen}
        onToggle={() => setAboutOpen(!aboutOpen)}
      >
        <p className={t.body}>
          <InteractiveText text={content.title} />
        </p>
        <p className={t.meta}>
          <InteractiveText text={content.content} />
        </p>
      </AidFold>
    </div>
  );
}
