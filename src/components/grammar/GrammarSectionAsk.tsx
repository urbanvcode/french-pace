// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useSavedText } from "@/lib/use-saved-text";
import { formatQuotedNodes } from "@/components/ui/QuotedText";

import TooltipButton from "@/components/ui/TooltipButton";
import { useState } from "react";
import {
  MessageCircleQuestion,
  Send,
} from "lucide-react";
import { AiIcon, CloseIcon } from "@/components/ui/icons";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";

type Exchange = { question: string; answer: string };

export default function GrammarSectionAsk({
  lessonId,
  level,
  sectionTitle,
  sectionContext,
}: {
  lessonId: string;
  level: string;
  sectionTitle: string;
  sectionContext: string;
}) {
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useSavedText(`grammar-ask:${lessonId}:${sectionTitle}`);
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [error, setError] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);

  async function ask(value = question, aiResponse?: string) {
    const text = value.trim();
    if (!text) return;
    setBusy(true);
    setError("");
    try {
      const result = await post<{ prompt?: string; answerFrench?: string }>(
        `/api/grammar/${encodeURIComponent(lessonId)}/ask`,
        {
          sectionTitle,
          sectionContext,
          question: text,
          level,
          provider,
          response: aiResponse || undefined,
        },
      );
      if (result.prompt) {
        setPendingQuestion(text);
        setPrompt(result.prompt);
      } else if (result.answerFrench) {
        setExchanges((current) => [
          ...current,
          { question: text, answer: result.answerFrench! },
        ]);
        setQuestion("");
        setResponse("");
        setPrompt("");
        setPendingQuestion("");
      } else throw new Error("La réponse du tuteur est vide. Réessayez.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’obtenir une réponse.",
      );
    } finally {
      setBusy(false);
    }
  }

  return formatQuotedNodes((
    <div className="grammar-v3-section-ask">
      <TooltipButton
        type="button"
        className="grammar-v3-ask-toggle grammar-v3-ask-toggle-icon"
        aria-label={open ? "Fermer l’assistant IA" : "Demander à l’IA"}
        tooltip={open ? "Fermer l’assistant IA" : "Demander à l’IA"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? <CloseIcon size={15} /> : <MessageCircleQuestion size={15} />}
      </TooltipButton>
      {open && (
        <div className="grammar-v3-ask-panel">
          <div className="grammar-v3-ask-panel-title">
            <span className="grammar-ai-icon">
              <AiIcon size={13} />
            </span>
            <div>
              <b>Une question sur « {sectionTitle} » ?</b>
              <small>Réponse courte, basée sur cette section.</small>
            </div>
          </div>
          {exchanges.map((exchange, index) => (
            <div
              className="grammar-v3-ask-exchange"
              key={`${index}-${exchange.question}`}
            >
              <p>
                <b>Vous</b>
                {exchange.question}
              </p>
              <p>
                <b>Tuteur IA</b>
                {exchange.answer}
              </p>
            </div>
          ))}
          {prompt ? (
            <div className="grammar-v3-ask-manual">
              <ManualExchange
                prompt={prompt}
                response={response}
                setResponse={setResponse}
                placeholder={'{"answerFrench":"…"}'}
              />
              <TooltipButton
                type="button"
                className="grammar-v3-ask-submit"
                tooltip={busy ? "Analyse en cours" : "Analyser la réponse"}
                aria-label="Analyser la réponse"
                disabled={busy || !response.trim()}
                onClick={() => void ask(pendingQuestion, response)}
              >
                <Send size={16} />
              </TooltipButton>
            </div>
          ) : (
            <form
              className="grammar-v3-ask-form"
              onSubmit={(event) => {
                event.preventDefault();
                void ask();
              }}
            >
              <label
                className="sr-only"
                htmlFor={`grammar-ask-${lessonId}-${sectionTitle}`}
              >
                Votre question
              </label>
              <input
                id={`grammar-ask-${lessonId}-${sectionTitle}`}
                value={question}
                maxLength={600}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ex. Pourquoi utilise-t-on cette forme ?"
              />
              <TooltipButton
                type="submit"
                disabled={!ready || busy || question.trim().length < 2}
                aria-label="Envoyer la question"
                tooltip="Envoyer la question"
              >
                {busy ? "…" : <Send size={14} />}
              </TooltipButton>
            </form>
          )}
          <ErrorMessage message={error} report="Grammar: question" />
        </div>
      )}
    </div>
  ));
}
