// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { cleanPronunciation, simplifyIpa } from "@/lib/simple-pronunciation";

type PronunciationMode = "ipa" | "simple";
const PronunciationModeContext = createContext<{
  mode: PronunciationMode;
  setMode: (mode: PronunciationMode) => void;
}>({ mode: "simple", setMode: () => {} });

export function PronunciationModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<PronunciationMode>("simple");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const saved = window.localStorage.getItem("vocabulary-pronunciation-mode");
    if (saved === "ipa" || saved === "simple") setMode(saved);
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) window.localStorage.setItem("vocabulary-pronunciation-mode", mode);
  }, [mode, ready]);
  return <PronunciationModeContext.Provider value={{ mode, setMode }}>{children}</PronunciationModeContext.Provider>;
}

export function usePronunciationMode() {
  return useContext(PronunciationModeContext);
}

export function PronunciationModeControl() {
  const { mode, setMode } = usePronunciationMode();
  return (
    <div className="pronunciation-mode-control" role="group" aria-label="Affichage de la prononciation">
      <span>Prononciation</span>
      <div className="pronunciation-toggle-control">
        <SurfaceButton aria-pressed={mode === "ipa"} onClick={() => setMode("ipa")}>IPA</SurfaceButton>
        <SurfaceButton aria-pressed={mode === "simple"} onClick={() => setMode("simple")}>Simplifiée</SurfaceButton>
      </div>
    </div>
  );
}

export function PronunciationText({ word, ipa, simplified }: { word: string; ipa?: string | null; simplified?: string | null }) {
  const { mode } = usePronunciationMode();
  const cleanIpa = cleanPronunciation(ipa);
  const simpleValue = cleanPronunciation(simplified) || simplifyIpa(cleanIpa) || word;
  const shownValue = mode === "ipa" ? cleanIpa || "—" : simpleValue;
  return <span className="pronunciation-value" lang="fr">{shownValue}</span>;
}
