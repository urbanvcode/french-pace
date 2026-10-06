"use client";
import TranslationPopover from "./TranslationPopover";
import GrammarInteractiveText from "./GrammarInteractiveText";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, BookOpen, Volume2 } from "lucide-react";
import GrammarUsageText from "./GrammarUsageText";
import { playFrenchAudio } from "@/lib/audioSettings";
import GrammarSectionAsk from "@/components/grammar/GrammarSectionAsk";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { GeneratedGrammar } from "@/lib/generated-content";

type Example = GeneratedGrammar["examples"][number];

export default function GrammarExamplesSection({
  lessonId,
  level,
  examples,
  fallbackHighlights = [],
}: {
  lessonId: string;
  level: string;
  examples: Example[];
  fallbackHighlights?: string[];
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
    <section className="grammar-v3-card" id="exemples">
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
          <button
            type="button"
            className="grammar-v3-example-refresh grammar-v3-example-refresh-icon app-tooltip-trigger"
            aria-label={
              busy
                ? "Génération des exemples en cours"
                : "Générer de nouveaux exemples"
            }
            data-tooltip={
              busy ? "Génération des exemples en cours" : "Nouveaux exemples"
            }
            aria-busy={busy}
            disabled={!ready || busy}
            onClick={() => void regenerate()}
          >
            <RefreshCw
              size={16}
              className={busy ? "grammar-v3-spinning" : ""}
            />
          </button>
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
          <button
            type="button"
            className="grammar-v3-generate"
            disabled={busy || !response.trim()}
            onClick={() => void regenerate(response)}
          >
            {busy ? "Génération…" : "Valider les nouveaux exemples"}
          </button>
        </div>
      )}
      <ErrorMessage message={error} />
      <div className="grammar-v3-example-list">
        {currentExamples.map((example, index) => (
          <article key={`${index}-${example.french.slice(0, 20)}`}>
            <span className="grammar-v3-example-number">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="grammar-v3-example-body">
              {example.category && (
                <span className="grammar-v3-example-category">
                  <GrammarInteractiveText
                    text={example.category}
                    className="grammar-heading-text"
                  />
                </span>
              )}
              <div className="grammar-v3-example-fr">
                <GrammarUsageText
                  text={example.french}
                  highlights={(example.highlights?.length
                    ? example.highlights
                    : fallbackHighlights
                  ).map((text) => ({
                    text,
                    tone: /^(?:grâce à)$/i.test(text)
                      ? ("positive" as const)
                      : /^à cause d/i.test(text)
                        ? ("negative" as const)
                        : ("neutral" as const),
                  }))}
                />
              </div>
              {example.contextFrench && (
                <p className="grammar-v3-example-context">
                  <span className="grammar-example-caption">Situation</span>
                  <GrammarInteractiveText
                    text={example.contextFrench}
                    className="grammar-heading-text"
                  />
                </p>
              )}
            </div>
            <div className="grammar-example-actions">
              {" "}
              <TranslationPopover>
                <p lang="en">
                  {example.english}
                  {example.contextEnglish ? ` — ${example.contextEnglish}` : ""}
                </p>
              </TranslationPopover>
              <button
                type="button"
                className="grammar-example-audio"
                aria-label={`Écouter l’exemple ${index + 1}`}
                onClick={() =>
                  void playFrenchAudio(example.french).catch((cause) =>
                    setError(
                      cause instanceof Error
                        ? cause.message
                        : "Lecture audio indisponible.",
                    ),
                  )
                }
              >
                <Volume2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
