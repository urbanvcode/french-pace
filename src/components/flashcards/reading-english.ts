// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";

const asked = new Map<string, Promise<string>>();
/** A text's English: the one it came with, else asked for once, and only when it is wanted. */
export function useReadingEnglish(text: string, stored: string | undefined, wanted: boolean) {
  const { provider, ready } = useAIProvider(), [english, setEnglish] = useState(stored ?? ""), [error, setError] = useState(""), [again, setAgain] = useState(0);
  useEffect(() => {
    if (!wanted || english || !ready) return;
    let active = true;
    setError("");
    const key = `${provider}:${text}`;
    if (!asked.has(key)) asked.set(key, provider === "manual" ? Promise.reject(new Error("Choisissez une connexion à l’IA dans Réglages pour traduire ce texte.")) : post<{ translation: string }>("/api/vocabulary/translate", { text, provider }).then(({ translation }) => { if (!translation?.trim()) throw new Error("La traduction est vide. Réessayez."); return translation; }));
    asked.get(key)!.then((value) => { if (active) setEnglish(value); }).catch((cause) => { asked.delete(key); if (active) setError(cause instanceof Error ? cause.message : "Traduction indisponible."); });
    return () => { active = false; };
  }, [text, english, wanted, provider, ready, again]);
  return { english: wanted ? english : "", waiting: wanted && !english && !error, error: wanted ? error : "", retry: () => setAgain((value) => value + 1) };
}
