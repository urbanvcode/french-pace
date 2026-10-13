"use client";

import { useState } from "react";
import TooltipButton from "@/components/ui/TooltipButton";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Eye,
  EyeOff,
  Route,
  Quote,
  Brain,
  Lightbulb,
  Info,
} from "lucide-react";
import type { AssistContent } from "@/lib/writing/assistance";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import s from "./WritingAssistance.module.css";

function FormulaText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[[^\]]+\])/g).map((part, index) =>
        part.startsWith("[") && part.endsWith("]") ? (
          <span key={index} className={s.formulaSlot}>
            <InteractiveText text={part} />
          </span>
        ) : (
          <InteractiveText key={index} text={part} />
        ),
      )}
    </>
  );
}

export default function WritingFormulas({
  content,
}: {
  content: AssistContent;
}) {
  const [active, setActive] = useState(0);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [structureOpen, setStructureOpen] = useState(false);
  const [recall, setRecall] = useState(false);
  const [revealed, setRevealed] = useState<number[]>([]);
  const card = content.formulas[active];
  const visible = !recall || revealed.includes(active);
  const move = (next: number) => {
    setActive(next);
    setExamplesOpen(false);
  };
  return (
    <div className={s.formulaGuide}>
      <div className={s.flashcardToolbar}>
        <button
          type="button"
          aria-label="Formule précédente"
          disabled={active === 0}
          onClick={() => move(active - 1)}
        >
          <ChevronLeft size={19} />
        </button>
        <span aria-live="polite">
          {active + 1} / {content.formulas.length}
        </span>
        <button
          type="button"
          aria-label="Formule suivante"
          disabled={active === content.formulas.length - 1}
          onClick={() => move(active + 1)}
        >
          <ChevronRight size={19} />
        </button>
        <TooltipButton
          type="button"

          tooltip={
            recall ? "Afficher toutes les formules" : "M’entraîner de mémoire"
          }
          aria-label={
            recall ? "Afficher toutes les formules" : "M’entraîner de mémoire"
          }
          aria-pressed={recall}
          onClick={() => {
            setRecall(!recall);
            setRevealed([]);
          }}
        >
          {recall ? <Eye size={18} /> : <EyeOff size={18} />}
        </TooltipButton>
      </div>
      <nav className={s.formulaIndex} aria-label="Choisir une formule">
        {content.formulas.map((item, index) => (
          <TooltipButton
            key={index}
            type="button"

            tooltip={item.label}
            aria-label={`Formule ${index + 1} : ${item.label}`}
            aria-current={active === index ? "step" : undefined}
            onClick={() => move(index)}
          >
            {index + 1}
          </TooltipButton>
        ))}
      </nav>
      {card && (
        <section
          key={active}
          className={s.formulaCard}
          aria-label={`Formule ${active + 1}`}
        >
          <header className={s.formulaTitleRow}>
            <span className={s.formulaSymbol}>
              <Quote size={20} aria-hidden="true" />
            </span>
            <div>
              <span className={s.formulaEyebrow}>
                <InteractiveText text="FORMULE À RETENIR" />
              </span>
              <h4>
                <InteractiveText text={card.label} />
              </h4>
            </div>
          </header>
          {visible ? (
            <>
              <blockquote lang="fr">
                <FormulaText text={card.template} />
              </blockquote>
              <div className={s.formulaDetailControl}>
                <h5>
                  <InteractiveText text="Utilisation et exemple" />
                </h5>
                <TooltipButton
                  className={s.aidTool}
                  tooltip="Quand l’utiliser · exemple"
                  aria-label="Quand l’utiliser · exemple"
                  aria-expanded={examplesOpen}
                  onClick={() => setExamplesOpen(!examplesOpen)}
                >
                  <Lightbulb size={18} />
                </TooltipButton>
              </div>
              {examplesOpen && (
                <div className={s.formulaDetails}>
                  <div className={s.formulaContext}>
                    <strong>
                      <InteractiveText text="Quand l’utiliser" />
                    </strong>
                    <p>
                      <InteractiveText text={card.usage} />
                    </p>
                  </div>
                  <div className={s.formulaExample} lang="fr">
                    <strong>
                      <InteractiveText text="Exemple concret" />
                    </strong>
                    <p>
                      <InteractiveText text={card.example} />
                    </p>
                  </div>
                  {card.caution && (
                    <div className={s.formulaCaution}>
                      <Info size={16} aria-hidden="true" />
                      <div>
                        <strong>
                          <InteractiveText text="À garder en tête" />
                        </strong>
                        <p>
                          <InteractiveText text={card.caution} />
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <p className={s.formulaUsage}>
                <InteractiveText text={card.usage} />
              </p>
              <TooltipButton
                type="button"
                tooltip={`Révéler la formule ${active + 1}`}
                aria-label={`Révéler la formule ${active + 1}`}
                className={s.aidTool}
                onClick={() => setRevealed([...revealed, active])}
              >
                <Eye size={18} />
              </TooltipButton>
            </>
          )}
        </section>
      )}
      <p className={s.memoryHint}>
        <InteractiveText
          text={
            recall
              ? "Retrouvez la formule, puis révélez-la pour vérifier."
              : "Remplacez les éléments entre crochets par vos propres mots."
          }
        />
      </p>
      <section className={s.structureFold}>
        <header className={s.structureHeader}>
          <div>
            <h3>
              <InteractiveText text="Structures à retenir" />
            </h3>
            <p>
              <InteractiveText text="Le chemin de votre texte" />
            </p>
          </div>
          <TooltipButton
            className={s.aidTool}
            tooltip="Structures à retenir"
            aria-label="Structures à retenir"
            aria-expanded={structureOpen}
            onClick={() => setStructureOpen(!structureOpen)}
          >
            <Route size={20} />
          </TooltipButton>
        </header>
        {structureOpen &&
          content.structures.map((recipe, index) => (
            <section className={s.structureRecipe} key={index}>
              <h4>
                <InteractiveText text={recipe.title} />
              </h4>
              <div className={s.memoryRecipe}>
                <Brain size={19} aria-hidden="true" />
                <div>
                  <span>
                    <InteractiveText text="REPÈRE MÉMOIRE" />
                  </span>
                  <p className={s.mnemonic}>
                    <InteractiveText text={recipe.mnemonic} />
                  </p>
                </div>
              </div>
              <ol>
                {recipe.steps.map((step, number) => (
                  <li key={number}>
                    <span className={s.structureStepNumber} aria-hidden="true">
                      {number + 1}
                    </span>
                    <div>
                      {step.includes(":") && step.indexOf(":") < 65 ? (
                        <>
                          <strong className={s.structureStepTitle}>
                            <InteractiveText
                              text={step.slice(0, step.indexOf(":"))}
                            />
                          </strong>
                          <p>
                            <InteractiveText
                              text={step.slice(step.indexOf(":") + 1).trim()}
                            />
                          </p>
                        </>
                      ) : (
                        <p>
                          <InteractiveText text={step} />
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
      </section>
      <details className={s.formulaAbout}>
        <summary>À propos de cette fiche</summary>
        <p>
          <InteractiveText text={content.title} />
        </p>
        <p>
          <InteractiveText text={content.content} />
        </p>
      </details>
    </div>
  );
}
