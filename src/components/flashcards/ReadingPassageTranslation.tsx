// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import WritingTranslation from "@/components/writing/WritingTranslation";
import { ErrorMessage, post } from "@/components/ui";
import ControlButton from "@/components/ui/ControlButton";
import { RefreshIcon, iconSize } from "@/components/ui/icons";
import { useAIProvider } from "@/lib/use-ai-provider";

const translations = new Map<string, Promise<string>>();
function TranslationBody({
  text,
  english,
}: {
  text: string;
  english?: string;
}) {
  const { provider, ready } = useAIProvider();
  const [translation, setTranslation] = useState(english || "");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (english || !ready) return;
    let active = true;
    setError("");
    const key = `${provider}:${text}`;
    if (!translations.has(key)) {
      const request =
        provider === "manual"
          ? Promise.reject(
              new Error(
                "Choisissez un fournisseur IA dans les réglages pour traduire ce texte.",
              ),
            )
          : post<{ translation: string }>("/api/vocabulary/translate", {
              text,
              provider,
            }).then((result) => {
              if (!result.translation?.trim())
                throw new Error("La traduction est vide. Réessayez.");
              return result.translation;
            });
      translations.set(key, request);
    }
    translations
      .get(key)!
      .then((value) => {
        if (active) setTranslation(value);
      })
      .catch((cause) => {
        translations.delete(key);
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Traduction indisponible.",
          );
      });
    return () => {
      active = false;
    };
  }, [text, english, provider, ready, retry]);
  if (error)
    return (
      <>
        <ErrorMessage message={error} report="Reading: translation" />
        <ControlButton
          type="button"
          icon={<RefreshIcon size={iconSize.md} aria-hidden />}
          onClick={() => setRetry((value) => value + 1)}
        >
          Réessayer
        </ControlButton>
      </>
    );
  if (!translation) return <p role="status">Préparation de la traduction…</p>;
  return <div style={{ whiteSpace: "pre-wrap" }}>{translation}</div>;
}

export default function ReadingPassageTranslation({
  text,
  english,
}: {
  text: string;
  english?: string;
}) {
  return (
    <WritingTranslation>
      <TranslationBody text={text} english={english} />
    </WritingTranslation>
  );
}
