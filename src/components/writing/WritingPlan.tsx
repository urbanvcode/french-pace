"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Quote } from "lucide-react";
import type { AssistContent } from "@/lib/writing/assistance";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./WritingAssistance.module.css";

export default function WritingPlan({ content }: { content: AssistContent }) {
  const [active, setActive] = useState(0),
    [details, setDetails] = useState(false);
  const step = content.plan[active];
  if (!step)
    return (
      <p>
        <InteractiveText text={content.content} />
      </p>
    );
  const title = step.title.replace(/^(?:étape\s*)?\d+\s*[:.)-]\s*/i, "");
  return (
    <div className={s.learningDeck}>
      <p className={s.learningHint}>
        <InteractiveText text="Construisez votre réponse étape par étape. Les formulations sont des exemples à adapter." />
      </p>
      <div className={s.flashcardToolbar}>
        <TooltipButton
          tooltip="Étape précédente"
          aria-label="Étape précédente"
          disabled={active === 0}
          onClick={() => {
            setActive(active - 1);
            setDetails(false);
          }}
        >
          <ChevronLeft size={18} />
        </TooltipButton>
        <span aria-live="polite">
          {active + 1} / {content.plan.length}
        </span>
        <TooltipButton
          tooltip="Étape suivante"
          aria-label="Étape suivante"
          disabled={active === content.plan.length - 1}
          onClick={() => {
            setActive(active + 1);
            setDetails(false);
          }}
        >
          <ChevronRight size={18} />
        </TooltipButton>
      </div>
      <nav className={s.formulaIndex} aria-label="Choisir une étape">
        {content.plan.map((item, index) => (
          <TooltipButton
            key={index}
            tooltip={item.title}
            aria-label={`Étape ${index + 1}`}
            aria-current={active === index ? "step" : undefined}
            onClick={() => {
              setActive(index);
              setDetails(false);
            }}
          >
            {index + 1}
          </TooltipButton>
        ))}
      </nav>
      <section className={s.planLearningCard}>
        <span className={s.formulaEyebrow}>
          <InteractiveText text="LE RÔLE DE CE PASSAGE" />
        </span>
        <h3>
          <InteractiveText text={title} />
        </h3>
        <div className={s.planPurpose}>
          <strong className={s.fieldLabel}>
            <InteractiveText text="Objectif" />
          </strong>
          <InteractiveText text={step.purpose} />
        </div>
        <div className={s.planWriting}>
          <strong className={s.fieldLabel}>
            <InteractiveText text="À écrire avec vos propres idées" />
          </strong>
          <p>
            <InteractiveText text={step.guidance} />
          </p>
        </div>
        {(step.example || step.connectors.length > 0) && (
          <>
            <div className={s.formulaDetailControl}>
              <h4>
                <InteractiveText text="Formulation et connecteurs" />
              </h4>
              <TooltipButton
                className={s.aidTool}
                tooltip="Formulation et connecteurs"
                aria-label="Formulation et connecteurs"
                aria-expanded={details}
                onClick={() => setDetails(!details)}
              >
                <Quote size={18} />
              </TooltipButton>
            </div>
            {details && (
              <div className={s.planResources}>
                {step.example && (
                  <blockquote className={s.learningExample}>
                    <InteractiveText text={step.example} />
                  </blockquote>
                )}
                {step.connectors.length > 0 && (
                  <>
                    <strong className={s.fieldLabel}>
                      <InteractiveText text="Expressions possibles" />
                    </strong>
                    <div className={s.connectorList}>
                      {step.connectors.map((item) => (
                        <span key={item}>
                          <InteractiveText text={item} />
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
