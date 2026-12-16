// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useState } from "react";
import type { AssistContent } from "@/lib/writing/assistance";
import { exampleParagraphs } from "@/lib/writing/presentation";
import { wordCount } from "@/lib/schemas";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { AnalyseIcon, InfoIcon, TranslateIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import WritingTranslation from "./WritingTranslation";
import { AidFold } from "./AidParts";
import a from "./WritingAids.module.css";

/** « Exemple »: a model text to read, then to understand with its marked passages. */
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
    <div className={a.deck}>
      <div className={a.exampleHead}>
        <div className={a.exampleTitles}>
          <strong className={t.body}>
            <InteractiveText
              text={annotated ? "Comprendre le modèle" : "Lire le modèle"}
            />
          </strong>
          <span className={t.meta}>
            {wordCount(content.content)} mots · {paragraphs.length} passages
          </span>
        </div>
        <ControlGroup aria-label="Outils du modèle">
          <WritingTranslation inGroup>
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
          <ControlButton
            variant="icon"
            tooltip={label}
            aria-label={label}
            aria-pressed={annotated}
            onClick={() => {
              setAnnotated(!annotated);
              setSelected(null);
            }}
          >
            <AnalyseIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
      </div>
      <div className={a.model} data-annotated={annotated || undefined} lang="fr">
        {paragraphs.map((paragraph, index) => (
          <section key={index} className={a.passage}>
            {annotated && (
              <header className={`${a.passageHead} motion-fade-in`}>
                <span className={a.passageNumber}>{index + 1}</span>
                <span className={t.label}>
                  <InteractiveText
                    text={
                      paragraph.notes.map((note) => note.label).join(" · ") ||
                      "Passage à lire"
                    }
                  />
                </span>
                {paragraph.notes.length > 0 && (
                  <ControlButton
                    variant="icon"
                    size="row"
                    className={a.passageWhy}
                    tooltip="Pourquoi ce passage ?"
                    aria-label={`Expliquer le passage ${index + 1}`}
                    aria-expanded={selected === index}
                    onClick={() =>
                      setSelected(selected === index ? null : index)
                    }
                  >
                    <InfoIcon size={iconSize.md} />
                  </ControlButton>
                )}
              </header>
            )}
            <p className={t.body}>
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
              <div className={`${a.note} motion-unfold`}>
                {paragraph.notes.map((note, n) => (
                  <p key={n} className={t.body}>
                    <InteractiveText text={note.purpose} />
                  </p>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
      {annotated && (
        <p className={t.meta}>
          <InteractiveText text="Les repères expliquent les passages cités. Sélectionnez un mot pour comprendre son rôle ou ouvrir sa fiche." />
        </p>
      )}
      {annotated && content.analysis.languageChoices.length > 0 && (
        <AidFold
          label="Les choix de formulation"
          hint="Pourquoi ces mots et ces tournures"
          icon={<TranslateIcon size={iconSize.md} />}
          open={choices}
          onToggle={() => setChoices(!choices)}
        >
          <ul className={a.list}>
            {content.analysis.languageChoices.map((choice, index) => (
              <li key={index} className={t.body}>
                <InteractiveText text={choice} />
              </li>
            ))}
          </ul>
        </AidFold>
      )}
    </div>,
  );
}
