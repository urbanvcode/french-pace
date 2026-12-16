// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import TranslationPopover from "./TranslationPopover";
import GrammarInteractiveText from "./GrammarInteractiveText";

import { useState } from "react";
import { useRouter } from "next/navigation";
import TooltipButton from "@/components/ui/TooltipButton";
import { BookOpen } from "lucide-react";
import { CorrectIcon, ListenIcon, RefreshIcon } from "@/components/ui/icons";
import GrammarUsageText from "./GrammarUsageText";
import { playFrenchAudio } from "@/lib/audioSettings";
import GrammarSectionAsk from "@/components/grammar/GrammarSectionAsk";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { GeneratedGrammar } from "@/lib/generated-content";
import { lessonExampleHighlights } from "@/lib/grammar-highlights";
import s from "./GrammarExamplesSection.module.css";

type Example = GeneratedGrammar["examples"][number];

export default function GrammarExamplesSection({
  lessonId,
  level,
  examples,
  fallbackHighlights = [],
  lessonTitle = "",
}: {
  lessonId: string;
  level: string;
  examples: Example[];
  fallbackHighlights?: string[];
  lessonTitle?: string;
}) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [currentExamples, setCurrentExamples] = useState(examples);
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");

  async function regenerate(aiResponse?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ prompt?: string; examples?: Example[] }>(
        `/api/grammar/${encodeURIComponent(lessonId)}/examples`,
        { provider, response: aiResponse || undefined },
      );
      if (result.prompt) setPrompt(result.prompt);
      else if (result.examples?.length) {
        setCurrentExamples(result.examples);
        setPrompt("");
        setResponse("");
        router.refresh();
      } else
        throw new Error(
          "L’IA n’a pas renvoyé de nouveaux exemples. Réessayez.",
        );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de renouveler les exemples.",
      );
    } finally {
      setBusy(false);
    }
  }

  const sectionContext = JSON.stringify(
    currentExamples.map((example) => ({
      phrase: example.french,
      catégorie: example.category,
      contexte: example.contextFrench,
    })),
  );
  return (
    <section className={`grammar-v3-card ${s.section}`} id="exemples">
      <header className="grammar-v3-section-heading">
        <span className="grammar-v3-section-icon">
          <BookOpen size={18} />
        </span>
        <div className="grammar-v3-section-heading-copy">
          <span className="grammar-v3-eyebrow">VOIR LA RÈGLE EN ACTION</span>
          <h2>
            <GrammarInteractiveText
              text="Exemples en contexte"
              className="grammar-heading-text"
            />
          </h2>
        </div>
        <div className="grammar-v3-heading-actions">
          <GrammarSectionAsk
            lessonId={lessonId}
            level={level}
            sectionTitle="Exemples en contexte"
            sectionContext={sectionContext}
          />
          <TooltipButton
            type="button"
            className="grammar-v3-example-refresh grammar-v3-example-refresh-icon"
            aria-label={
              busy
                ? "Génération des exemples en cours"
                : "Générer de nouveaux exemples"
            }
            tooltip={
              busy ? "Génération des exemples en cours" : "Nouveaux exemples"
            }
            aria-busy={busy}
            disabled={!ready || busy}
            onClick={() => void regenerate()}
          >
            <RefreshIcon
              size={16}
              className={busy ? "grammar-v3-spinning" : ""}
            />
          </TooltipButton>
        </div>
      </header>
      {prompt && (
        <div className="grammar-v3-example-manual">
          <ManualExchange
            prompt={prompt}
            response={response}
            setResponse={setResponse}
            placeholder={'{"examples":[…]}'}
          />
          <TooltipButton
            type="button"
            className="grammar-v3-generate"
            tooltip="Valider les nouveaux exemples"
            aria-label="Valider les nouveaux exemples"
            disabled={busy || !response.trim()}
            onClick={() => void regenerate(response)}
          >
            <CorrectIcon size={17} />
          </TooltipButton>
        </div>
      )}
      <ErrorMessage message={error} report="Grammar: examples" />
      <div className={s.list}>
        {currentExamples.map((example, index) => (
          <article
            className={s.card}
            key={`${index}-${example.french.slice(0, 20)}`}
          >
            <div className={s.heading}>
              <span className={s.number}>
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3>
                <GrammarInteractiveText
                  text={example.category || "Exemple en contexte"}
                  className="grammar-heading-text"
                />
              </h3>
            </div>
            {example.contextFrench && (
              <p className={s.context}>
                <GrammarInteractiveText text={example.contextFrench} />
              </p>
            )}
            <div className={s.sentenceRow}>
              <p className={s.sentence}>
                <GrammarUsageText
                  text={example.french}
                  highlights={lessonExampleHighlights(
                    {
                      titleFrench: lessonTitle,
                      lessonType: "other",
                      conjugation: [],
                      conjugationTables: [],
                    },
                    example.french,
                    example.highlights?.length
                      ? example.highlights
                      : fallbackHighlights,
                  ).map(({ text }) => ({
                    text,
                    tone: /^(?:grâce à)$/i.test(text)
                      ? ("positive" as const)
                      : /^à cause d/i.test(text)
                        ? ("negative" as const)
                        : ("neutral" as const),
                  }))}
                />
              </p>
              <div className={s.actions}>
                <TranslationPopover>
                  <p lang="en">
                    {example.english}
                    {example.contextEnglish
                      ? ` — ${example.contextEnglish}`
                      : ""}
                  </p>
                </TranslationPopover>
                <TooltipButton
                  type="button"
                  className="grammar-example-audio"
                  aria-label={`Écouter l’exemple ${index + 1}`}
                  tooltip="Écouter l’exemple"
                  onClick={() =>
                    void playFrenchAudio(example.french, { source: { title: "Exemple de grammaire" } }).catch((cause) =>
                      setError(
                        cause instanceof Error
                          ? cause.message
                          : "Lecture audio indisponible.",
                      ),
                    )
                  }
                >
                  <ListenIcon size={16} />
                </TooltipButton>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
