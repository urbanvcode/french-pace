// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, ConfirmIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import { ErrorMessage } from "../ui";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";
import { loadLearningHelp } from "@/lib/learning-help-client";
import LearningHelpContent from "@/components/learning/LearningHelpContent";
import helpStyles from "@/components/learning/LearningHelp.module.css";

type Explanation = {
  simpleFrench: string;
  english: string;
  explanation?: string;
};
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
      const result = await loadLearningHelp({
        action: "simplify",
        text,
        context,
        provider,
      });
      if (result.kind === "simplify") setExplanation(result);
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
    <section className={helpStyles.inlineCard} aria-live="polite">
      <header className={helpStyles.header}>
        <h2>
          <AiIcon size={16} aria-hidden="true" />
          {label}
        </h2>
        {explanation && <ConfirmIcon size={14} aria-label="Enregistré" />}
      </header>
      {explanation ? (
        <LearningHelpContent
          help={{
            kind: "simplify",
            ...explanation,
            explanation: explanation.explanation || "",
          }}
          source={text}
          renderFrench={(value) => (
            <InteractiveText text={value} showVocabularyLink={false} />
          )}
        />
      ) : provider === "manual" ? (
        <div className={helpStyles.content}>
          <p>Connectez un fournisseur IA pour obtenir l’explication ici.</p>
          <Link href="/settings">Réglages IA</Link>
        </div>
      ) : (
        <div className={helpStyles.content}>
          <p className="small muted">
            L’explication sera enregistrée pour la retrouver sans nouvelle
            génération.
          </p>
          <ControlButton
            className="sentence-explain-action"
            type="button"
            icon={
              busy ? (
                <LoadingIcon size={iconSize.sm} className="spin" aria-hidden />
              ) : (
                <MessageCircle size={iconSize.sm} aria-hidden />
              )
            }
            disabled={!ready || busy || !cacheLoaded}
            onClick={() => void explain()}
          >
            {busy ? "Explication…" : "Expliquer simplement"}
          </ControlButton>
        </div>
      )}
      <ErrorMessage message={error} report="Sentence lookup" />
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
