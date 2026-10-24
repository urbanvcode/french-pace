"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Lightbulb } from "lucide-react";
import type { AssistContent } from "@/lib/writing/assistance";
import { ideaCards } from "@/lib/writing/presentation";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./WritingAssistance.module.css";

export default function WritingIdeas({ content }: { content: AssistContent }) {
  const cards = ideaCards(content);
  const [active, setActive] = useState(0),
    [details, setDetails] = useState(false);
  const card = cards[active];
  return (
    <div className={s.learningDeck}>
      <p className={s.learningHint}>
        <InteractiveText text="Choisissez une piste utile, puis développez-la avec vos propres détails." />
      </p>
      <div className={s.flashcardToolbar}>
        <TooltipButton
          tooltip="Idée précédente"
          aria-label="Idée précédente"
          disabled={active === 0}
          onClick={() => {
            setActive(active - 1);
            setDetails(false);
          }}
        >
          <ChevronLeft size={18} />
        </TooltipButton>
        <span aria-live="polite">
          {active + 1} / {cards.length}
        </span>
        <TooltipButton
          tooltip="Idée suivante"
          aria-label="Idée suivante"
          disabled={active === cards.length - 1}
          onClick={() => {
            setActive(active + 1);
            setDetails(false);
          }}
        >
          <ChevronRight size={18} />
        </TooltipButton>
      </div>
      <nav className={s.formulaIndex} aria-label="Choisir une idée">
        {cards.map((idea, index) => (
          <TooltipButton
            key={index}
            tooltip={idea.title || `Piste ${index + 1}`}
            aria-label={`Idée ${index + 1}`}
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
      {card && (
        <section className={s.ideaLearningCard}>
          <span className={s.formulaEyebrow}>
            <InteractiveText text="UNE PISTE POSSIBLE" />
          </span>
          {card.title && (
            <>
              <h3>
                <InteractiveText text={card.title} />
              </h3>
              <div className={s.ideaDivider} aria-hidden="true" />
            </>
          )}
          <p>
            <InteractiveText text={card.proposal} />
          </p>
          {card.benefit && (
            <div className={s.ideaBenefit}>
              <strong>
                <InteractiveText text="Ce que cela apporte" />
              </strong>
              <p>
                <InteractiveText text={card.benefit} />
              </p>
            </div>
          )}
          {card.example && (
            <>
              <div className={s.formulaDetailControl}>
                <h4>
                  <InteractiveText text="Pour développer cette idée" />
                </h4>
                <TooltipButton
                  className={s.aidTool}
                  tooltip="Voir une formulation possible"
                  aria-label="Voir une formulation possible"
                  aria-expanded={details}
                  onClick={() => setDetails(!details)}
                >
                  <Lightbulb size={18} />
                </TooltipButton>
              </div>
              {details && (
                <blockquote className={s.learningExample}>
                  <InteractiveText text={card.example} />
                </blockquote>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
