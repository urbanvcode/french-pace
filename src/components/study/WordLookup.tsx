// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { VocabularyItem } from "@prisma/client-frenchprep-v4";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import { ErrorMessage, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";

export default function WordLookup({
  lessonId,
  french,
  context,
  onResult,
}: {
  lessonId: string;
  french: string;
  context: string;
  onResult: (word: VocabularyItem) => void;
}) {
  const { provider, ready } = useAIProvider();
  const cacheKey = `frenchprep:lookup:${lessonId}:${hash(`${french}\u0000${context}`)}`;
  const [prompt, setPrompt] = useState("");
  const [complete, setComplete] = useState(false);
  const [cacheLoaded, setCacheLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const cached = readCache(cacheKey);
    setPrompt(cached.prompt);
    setComplete(cached.complete);
    setCacheLoaded(true);
  }, [cacheKey]);
  useEffect(() => {
    if (cacheLoaded)
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ prompt, complete }));
      } catch {}
  }, [cacheKey, cacheLoaded, prompt, complete]);
  function markComplete() {
    setPrompt("");
    setComplete(true);
    try {
      localStorage.setItem(
        cacheKey,
        JSON.stringify({ prompt: "", complete: true }),
      );
    } catch {}
  }

  const restoredResult = useRef(false);
  useEffect(() => {
    if (!cacheLoaded || (prompt && !complete) || restoredResult.current) return;
    restoredResult.current = true;
    setBusy(true);
    void post("/api/lookup", { lessonId, french, context, cacheOnly: true })
      .then((result) => {
        if (result.word) {
          markComplete();
          onResult(result.word);
        }
      })
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "Impossible de retrouver l’explication enregistrée.",
        ),
      )
      .finally(() => setBusy(false));
  }, [cacheLoaded, complete, lessonId, french, context, prompt, onResult]);

  async function run() {
    if (provider === "manual") return;
    setBusy(true);
    setError("");
    try {
      const result = await post("/api/lookup", {
        lessonId,
        french,
        context,
        provider,
      });
      if (result.word) {
        markComplete();
        onResult(result.word);
      } else if (result.prompt) {
        setPrompt(result.prompt);
        setError(
          "Connectez un fournisseur IA dans Réglages pour obtenir l’explication ici.",
        );
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Impossible d’expliquer ce mot.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="word-lookup-compact">
      <p>Ce mot n’a pas encore de fiche dans cette leçon.</p>
      {provider === "manual" ? (
        <Link className="word-lookup-settings" href="/settings">
          Connecter une IA dans Réglages
        </Link>
      ) : (
        <ControlButton
          className="sentence-explain-action"
          icon={
            busy ? (
              <LoadingIcon size={iconSize.sm} className="spin" aria-hidden />
            ) : (
              <AiIcon size={iconSize.sm} aria-hidden />
            )
          }
          disabled={!ready || busy || !cacheLoaded}
          onClick={() => void run()}
        >
          {busy ? "Explication…" : "Expliquer dans le contexte"}
        </ControlButton>
      )}
      <ErrorMessage message={error} report="Word lookup" />
    </div>
  );
}

function readCache(key: string): { prompt: string; complete: boolean } {
  if (typeof window === "undefined") return { prompt: "", complete: false };
  try {
    const value = JSON.parse(localStorage.getItem(key) || "{}");
    return {
      prompt: typeof value.prompt === "string" ? value.prompt : "",
      complete: value.complete === true,
    };
  } catch {
    return { prompt: "", complete: false };
  }
}

function hash(value: string): string {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++)
    result = Math.imul(result ^ value.charCodeAt(i), 16777619);
  return (result >>> 0).toString(36);
}
