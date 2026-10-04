"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, LoaderCircle, MessageCircle } from "lucide-react";
import { ErrorMessage, post } from "../ui";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";

type Explanation = { simpleFrench: string; english: string };
type SelectionKind = "expression" | "sentence" | "passage";

export default function SentenceLookup({
  lessonId,
  text,
  context,
  kind,
}: {
  lessonId: string;
  text: string;
  context: string;
  kind: SelectionKind;
}) {
  const { provider, ready } = useAIProvider();
  const cacheKey = `frenchprep:selection-explanation:${lessonId}:${hash(`${kind}\u0000${text}\u0000${context}`)}`;
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [cacheLoaded, setCacheLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setExplanation(readCache(cacheKey));
    setCacheLoaded(true);
  }, [cacheKey]);
  useEffect(() => {
    if (!cacheLoaded) return;
    try {
      if (explanation)
        localStorage.setItem(cacheKey, JSON.stringify(explanation));
    } catch {}
  }, [cacheKey, cacheLoaded, explanation]);

  async function explain() {
    if (explanation || provider === "manual") return;
    setBusy(true);
    setError("");
    try {
      const result = await post<{ explanation?: Explanation }>(
        "/api/sentence-explanation",
        { lessonId, text, context, provider },
      );
      if (result.explanation) setExplanation(result.explanation);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Impossible d’expliquer ce passage.",
      );
    } finally {
      setBusy(false);
    }
  }

  const label =
    kind === "expression"
      ? "Sens du groupe dans son contexte"
      : kind === "passage"
        ? "Idée du passage en mots simples"
        : "Phrase en mots simples";
  return (
    <section className="sentence-explanation" aria-live="polite">
      <div className="sentence-explanation-heading">
        {explanation ? (
          <Check size={16} aria-hidden="true" />
        ) : (
          <MessageCircle size={16} aria-hidden="true" />
        )}
        <span>{explanation ? "Explication enregistrée" : label}</span>
      </div>
      {explanation ? (
        <>
          <p className="sentence-explanation-copy">
            <InteractiveText
              text={explanation.simpleFrench}
              showVocabularyLink={false}
            />
          </p>
          <details className="sentence-explanation-translation">
            <summary>Afficher en anglais</summary>
            <p lang="en">{explanation.english}</p>
          </details>
        </>
      ) : provider === "manual" ? (
        <div className="sentence-explanation-manual">
          <p>Connectez un fournisseur IA pour obtenir l’explication ici.</p>
          <Link href="/settings">Réglages IA</Link>
        </div>
      ) : (
        <>
          <p className="small muted">
            L’explication sera enregistrée pour la retrouver sans nouvelle
            génération.
          </p>
          <button
            className="button small sentence-explain-action"
            type="button"
            disabled={!ready || busy || !cacheLoaded}
            onClick={() => void explain()}
          >
            {busy ? (
              <LoaderCircle size={14} className="spin" />
            ) : (
              <MessageCircle size={14} />
            )}
            {busy ? "Explication…" : "Expliquer simplement"}
          </button>
        </>
      )}
      <ErrorMessage message={error} />
    </section>
  );
}

function readCache(key: string): Explanation | null {
  if (typeof window === "undefined") return null;
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value &&
      typeof value.simpleFrench === "string" &&
      typeof value.english === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}

function hash(value: string): string {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++)
    result = Math.imul(result ^ value.charCodeAt(i), 16777619);
  return (result >>> 0).toString(36);
}
