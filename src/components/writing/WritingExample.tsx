"use client";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useState } from "react";
import { BookOpen, Info, Languages } from "lucide-react";
import type { AssistContent } from "@/lib/writing/assistance";
import { exampleParagraphs } from "@/lib/writing/presentation";
import { wordCount } from "@/lib/schemas";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import TooltipButton from "@/components/ui/TooltipButton";
import WritingTranslation from "./WritingTranslation";
import s from "./WritingAssistance.module.css";

export default function WritingExample({
  content,
}: {
  content: AssistContent;
}) {
  const [annotated, setAnnotated] = useState(false),
    [selected, setSelected] = useState<number | null>(null),
    [choices, setChoices] = useState(false);
  const paragraphs = exampleParagraphs(content);
  const label = annotated
    ? "Masquer les repères linguistiques"
    : "Afficher les repères linguistiques";
  return formatQuotedNodes(
    <div className={s.learningDeck}>
      <div className={s.exampleControls}>
        <div>
          <strong>
            <InteractiveText
              text={annotated ? "Comprendre le modèle" : "Lire le modèle"}
            />
          </strong>
          <small>
            {wordCount(content.content)} mots · {paragraphs.length} passages
          </small>
        </div>
        <div className={s.exampleActions}>
          <WritingTranslation>
            {content.englishTranslation ? (
              content.englishTranslation
                .split(/\n\s*\n/)
                .filter(Boolean)
                .map((paragraph, index) => <p key={index}>{paragraph}</p>)
            ) : (
              <p>
                Cette version enregistrée ne contient pas de traduction.
                Utilisez « Créer ou affiner une version » pour générer un modèle
                avec sa traduction anglaise.
              </p>
            )}
          </WritingTranslation>
          <TooltipButton
            className={s.aidTool}
            tooltip={label}
            aria-label={label}
            aria-pressed={annotated}
            onClick={() => {
              setAnnotated(!annotated);
              setSelected(null);
            }}
          >
            <BookOpen size={19} />
          </TooltipButton>
        </div>
      </div>
      <div
        className={`${s.exampleDocument} ${annotated ? s.exampleGuided : ""}`}
        lang="fr"
      >
        {paragraphs.map((paragraph, index) => (
          <section key={index}>
            {annotated && (
              <header className={s.passageHeading}>
                <span className={s.passageNumber}>{index + 1}</span>
                <strong>
                  <InteractiveText
                    text={
                      paragraph.notes.map((note) => note.label).join(" · ") ||
                      "Passage à lire"
                    }
                  />
                </strong>
                {paragraph.notes.length > 0 && (
                  <TooltipButton
                    className={s.aidTool}
                    tooltip="Pourquoi ce passage ?"
                    aria-label={`Expliquer le passage ${index + 1}`}
                    aria-expanded={selected === index}
                    onClick={() =>
                      setSelected(selected === index ? null : index)
                    }
                  >
                    <Info size={17} />
                  </TooltipButton>
                )}
              </header>
            )}
            <p>
              <InteractiveText
                explanationCards
                text={paragraph.text}
                connectors={content.analysis.connectors.map((item) => ({
                  connector: item.term,
                  explanation: item.role,
                }))}
                highlightConnectors={annotated}
                keyWords={content.analysis.importantWords.map((item) => ({
                  french: item.term,
                  definitionFrench: item.reason,
                }))}
                highlightKeyWords={annotated}
                showKeywordLevelBadge={false}
              />
            </p>
            {annotated && selected === index && (
              <aside className={s.passageNote}>
                {paragraph.notes.map((note, n) => (
                  <p key={n}>
                    <InteractiveText text={note.purpose} />
                  </p>
                ))}
              </aside>
            )}
          </section>
        ))}
      </div>
      {annotated && (
        <p className={s.learningHint}>
          <InteractiveText text="Les repères expliquent les passages cités. Sélectionnez un mot pour comprendre son rôle ou ouvrir sa fiche." />
        </p>
      )}
      {annotated && content.analysis.languageChoices.length > 0 && (
        <>
          <div className={s.formulaDetailControl}>
            <h4>
              <InteractiveText text="Les choix de formulation" />
            </h4>
            <TooltipButton
              className={s.aidTool}
              tooltip="Les choix de formulation"
              aria-label="Les choix de formulation"
              aria-expanded={choices}
              onClick={() => setChoices(!choices)}
            >
              <Languages size={18} />
            </TooltipButton>
          </div>
          {choices && (
            <ul className={s.languageChoices}>
              {content.analysis.languageChoices.map((choice, index) => (
                <li key={index}>
                  <InteractiveText text={choice} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>,
  );
}
