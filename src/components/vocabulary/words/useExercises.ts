// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { post } from "@/components/ui";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { Provider } from "@/lib/ai/client";
import { historyCounts, historyKey, libraryKey, type Correction, type Exercise, type ExerciseHistoryEntry } from "../exercise-quiz";

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const FAMILIES: [string, [string, string][]][] = [
  ["Reconnaître", [["blank", "Choisir le mot"], ["matching", "Associer les paires"], ["collocation", "Association naturelle"], ["connector", "Choisir le connecteur"], ["paraphrase", "Reformuler le sens"], ["register", "Choisir le registre"]]],
  ["Écrire", [["order", "Construire la phrase"]]],
  ["Écouter", [["listen_repeat", "Écouter et répéter"], ["listen_order", "Écouter et construire"]]],
  ["Dialoguer", [["conversation_gaps", "Construire la conversation"], ["dialogue_choice", "Choisir la réponse"]]],
];
type Start = { source?: string; setId?: string; expressionCategory?: string; target?: string };

/**
 * Word exercises made on demand: the choices, the exercise being done, and what this browser keeps
 * of them (the last thirty exercises, the last hundred answers). Several formats take turns.
 */
export function useExercises({ source: first = "saved", setId, expressionCategory, target = "" }: Start) {
  const { provider, ready } = useAIProvider();
  const [formats, setFormats] = useState(["blank"]);
  const [source, setSource] = useState(first);
  const [theme, setTheme] = useState("");
  const [focus, setFocus] = useState("");
  const [word, setWord] = useState(target);
  const [level, setLevel] = useState(() => getLearningPreferences().defaultLevel);
  const [item, setItem] = useState<Exercise | null>(null);
  // A new number mounts a fresh quiz, so a similar exercise never inherits the last one's answer.
  const [shown, setShown] = useState(0);
  const [previous, setPrevious] = useState<string[]>([]);
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<ExerciseHistoryEntry[]>([]);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [read, setRead] = useState(false);
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(historyKey) || "[]");
      if (Array.isArray(kept)) setHistory(kept.slice(-100));
      const made = JSON.parse(localStorage.getItem(libraryKey) || "[]");
      if (Array.isArray(made)) setLibrary(made.slice(-30));
    } catch { /* nothing kept yet */ }
    setRead(true);
  }, []);
  useEffect(() => { if (read) try { localStorage.setItem(historyKey, JSON.stringify(history.slice(-100))); } catch { /* it lasts until the page is left */ } }, [history, read]);
  useEffect(() => { if (read) try { localStorage.setItem(libraryKey, JSON.stringify(library.slice(-30))); } catch { /* it lasts until the page is left */ } }, [library, read]);

  const open = (exercise: Exercise | null) => { setItem(exercise); setShown((value) => value + 1); };
  async function create(similar = false) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const output = await post<{ exercise: Exercise }>("/api/vocabulary/exercise", {
        action: "generate", provider, type: similar && item ? item.type : formats[turn % formats.length], source, reference: setId, expressionCategory, theme, level, previous,
        targetWord: similar ? item?.targetWord : word || undefined, focus,
      });
      open(output.exercise);
      setTurn(turn + 1);
      setPrevious((old) => [...old.slice(-9), output.exercise.question]);
      setLibrary((old) => [...old.filter((entry) => entry.question !== output.exercise.question), output.exercise].slice(-30));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "L’exercice n’a pas pu être créé."); } finally { setBusy(false); }
  }
  return {
    ready, busy, error, item, shown, formats, source, theme, focus, word, level, setSource, setTheme, setFocus, setWord, setLevel, create,
    provider: provider as Provider,
    english: getLearningPreferences().translationHints,
    counts: historyCounts(history),
    last: library.at(-1),
    flip: (id: string) => setFormats((old) => (old.includes(id) ? (old.length > 1 ? old.filter((format) => format !== id) : old) : [...old, id])),
    resume: () => open(library.at(-1) ?? null),
    leave: () => setItem(null),
    corrected: (correction: Correction) => item && setHistory((old) => [...old, { targetWord: item.targetWord, question: item.question, type: item.type, verdict: correction.verdict }].slice(-100)),
  };
}
