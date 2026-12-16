// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import s from "./ExerciseStudio.module.css";
import VisualOptions from "@/components/ui/VisualOptions";
import { selectedPracticeFormats } from "@/lib/interactive-practice";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import { useEffect, useRef, useState } from "react";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import TextField from "@/components/ui/TextField";
import { AiIcon, HistoryIcon, iconSize } from "@/components/ui/icons";
import { useAIProvider } from "@/lib/use-ai-provider";
import { ErrorMessage, post } from "@/components/ui";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import type { Provider } from "@/lib/ai/client";
import ExerciseQuiz from "./ExerciseQuiz";
import {
  historyCounts,
  historyKey,
  libraryKey,
  type Correction,
  type Exercise,
  type ExerciseHistoryEntry,
} from "./exercise-quiz";

const modes = [
  ["conversation_gaps", "Construire la conversation"],
  ["matching", "Associer les paires"],
  ["listen_repeat", "Écouter et répéter"],
  ["listen_order", "Écouter et construire"],
  ["blank", "Choisir le mot"],
  ["order", "Construire la phrase"],
  ["collocation", "Association naturelle"],
  ["connector", "Choisir le connecteur"],
  ["paraphrase", "Reformuler le sens"],
  ["register", "Choisir le registre"],
  ["dialogue_choice", "Choisir la réponse naturelle"],
] as const;

const formatGroups = [
  {
    label: "Reconnaître",
    icon: "choice",
    types: ["blank", "matching", "collocation", "connector", "paraphrase", "register"],
  },
  {
    label: "Écrire",
    icon: "sentence",
    types: ["order"],
  },
  {
    label: "Écouter",
    icon: "listen",
    types: ["listen_repeat", "listen_order"],
  },
  {
    label: "Dialoguer",
    icon: "dialogue",
    types: ["conversation_gaps", "dialogue_choice"],
  },
];

export default function ExerciseStudio({
  initialSource = "saved",
  setId,
  expressionCategory,
  targetWord,
  inCard = false,
}: {
  initialSource?: "saved" | "expression" | "set";
  setId?: string;
  expressionCategory?: string;
  targetWord?: string;
  /** Inside a word card (12.19): the main action is the card's own tinted one, never charcoal. */
  inCard?: boolean;
}) {
  const { provider, ready } = useAIProvider();
  const [type, setType] = useState<string>("blank");
  const [activeFamily, setActiveFamily] = useState("Reconnaître");
  const formatGroup = formatGroups.find((group) => group.label === activeFamily)!;
  const [source, setSource] = useState<string>(initialSource);
  const [theme, setTheme] = useState("");
  const [focus, setFocus] = useState("");
  const [wordTarget, setWordTarget] = useState(targetWord || "");
  const [level, setLevel] = useState(() => getLearningPreferences().defaultLevel);
  const [item, setItem] = useState<Exercise | null>(null);
  // A new number mounts a fresh quiz, so a similar exercise never inherits the last one's answer.
  const [shown, setShown] = useState(0);
  const [previous, setPrevious] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [generationIndex, setGenerationIndex] = useState(0);
  const [history, setHistory] = useState<ExerciseHistoryEntry[]>([]);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(historyKey) || "[]");
      if (Array.isArray(stored)) setHistory(stored.slice(-100));
      const cached = JSON.parse(localStorage.getItem(libraryKey) || "[]");
      if (Array.isArray(cached)) setLibrary(cached.slice(-30));
    } catch {}
    setHistoryReady(true);
  }, []);
  useEffect(() => {
    if (historyReady) localStorage.setItem(historyKey, JSON.stringify(history.slice(-100)));
  }, [history, historyReady]);
  useEffect(() => {
    if (historyReady) localStorage.setItem(libraryKey, JSON.stringify(library.slice(-30)));
  }, [library, historyReady]);

  async function generate(similar = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const requestedTypes = selectedPracticeFormats(type);
      const nextType = similar && item ? item.type : requestedTypes[generationIndex % requestedTypes.length];
      const output = await post<{ exercise: Exercise }>("/api/vocabulary/exercise", {
        action: "generate",
        provider,
        type: nextType,
        source,
        reference: setId,
        expressionCategory,
        theme,
        level,
        previous,
        targetWord: similar ? item?.targetWord : wordTarget || undefined,
        focus,
      });
      setItem(output.exercise);
      setShown((value) => value + 1);
      setGenerationIndex((index) => index + 1);
      setPrevious((list) => [...list.slice(-9), output.exercise.question]);
      setLibrary((old) => [...old.filter((entry) => entry.question !== output.exercise.question), output.exercise].slice(-30));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "L'exercice a échoué.");
    } finally {
      setBusy(false);
    }
  }

  // The correction is read by the quiz; the screen keeps the tally, as before.
  const current = useRef(item);
  useEffect(() => {
    current.current = item;
  });
  function corrected(correction: Correction) {
    const exercise = current.current;
    if (!exercise) return;
    setHistory((old) =>
      [...old, { targetWord: exercise.targetWord, question: exercise.question, type: exercise.type, verdict: correction.verdict }].slice(-100),
    );
  }

  const counts = historyCounts(history);
  const picked = selectedPracticeFormats(type);
  return formatQuotedNodes(
    <div className="exercise-studio stack">
      <div className={s.summary}>
        <span>
          <b>{counts.analysed}</b> réponses analysées
        </span>
        <span>
          <b>{counts.recognised}</b> reconnaissances réussies
        </span>
        <span>
          <b>{counts.produced}</b> productions réussies
        </span>
        <span>
          <b>{counts.toWork}</b> à retravailler
        </span>
      </div>
      <section className={s.setup} aria-label="Préparer votre exercice">
        <div className={s.formats}>
          <span className={s.label}>Type d’exercice · {picked.length} sélectionné(s)</span>
          <ChipRow label="Famille d’exercices" className={s.categories}>
            {formatGroups.map((group) => {
              const count = group.types.filter((value) => picked.includes(value)).length;
              return (
                <Chip
                  key={group.label}
                  selected={formatGroup === group}
                  icon={<PracticeFormatIcon format={group.icon} />}
                  count={count > 0 ? count : undefined}
                  onClick={() => setActiveFamily(group.label)}
                >
                  {group.label}
                </Chip>
              );
            })}
          </ChipRow>
          <VisualOptions
            multiple
            allowSearch={false}
            label="Exercice"
            value={type}
            onChange={setType}
            options={modes
              .filter(([value]) => formatGroup.types.includes(value))
              .map(([value, label]) => ({ value, label, icon: <PracticeFormatIcon format={value} /> }))}
          />
        </div>
        <div className={s.preferences}>
          <div className={s.field}>
            <span className={s.label}>Source</span>
            <VisualOptions
              label="Source"
              value={source}
              onChange={setSource}
              options={[
                { value: "saved", label: "Mes mots" },
                { value: "due", label: "À réviser" },
                ...(setId ? [{ value: "set", label: "Cette série" }] : []),
                { value: "theme", label: "Un thème" },
                { value: "expression", label: "Expressions" },
              ].map((option) => ({ ...option, icon: <PracticeFormatIcon format={option.value} /> }))}
            />
          </div>
          <div className={`${s.field} ${s.level}`}>
            <span className={s.label}>Niveau</span>
            <VisualOptions
              label="Niveau"
              value={level}
              onChange={setLevel}
              options={["A1", "A2", "B1", "B2", "C1", "C2"].map((value, index) => ({
                value,
                label: value,
                detail: ["Découverte", "Élémentaire", "Intermédiaire", "Avancé", "Autonome", "Maîtrise"][index],
              }))}
            />
          </div>
        </div>
        {source === "theme" && (
          <TextField className={s.theme} label="Thème" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Ex. logement, travail" />
        )}
        <div className={s.targets}>
          <TextField label="Mot ou expression ciblé" value={wordTarget} onChange={(e) => setWordTarget(e.target.value)} maxLength={100} placeholder="Ex. puisque" />
          <TextField
            label="Point à travailler"
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            maxLength={600}
            placeholder="Ex. négation, passé composé, registre formel"
          />
        </div>
        <p className={s.hint}>
          Choisissez plusieurs formats, même dans différentes familles. Chaque nouvel exercice alterne entre vos formats
          sélectionnés.
        </p>
        <div className={s.actions}>
          <ControlButton
            variant={inCard ? "secondary" : "primary"}
            tinted={inCard}
            size="comfortable"
            icon={<AiIcon size={iconSize.md} />}
            disabled={busy || !ready}
            aria-busy={busy || undefined}
            onClick={() => void generate()}
          >
            {item ? "Nouvel exercice IA" : "Créer un exercice IA"}
          </ControlButton>
        </div>
      </section>
      {!!library.length && (
        <div className={s.resume}>
          <ControlButton
            size="comfortable"
            icon={<HistoryIcon size={iconSize.md} />}
            onClick={() => {
              setItem(library[library.length - 1]);
              setShown((value) => value + 1);
            }}
          >
            Reprendre le dernier exercice sauvegardé
          </ControlButton>
        </div>
      )}
      {item && (
        <ExerciseQuiz
          key={shown}
          exercise={item}
          provider={provider as Provider}
          englishAtStart={getLearningPreferences().translationHints}
          busy={busy}
          onCorrected={corrected}
          onSimilar={() => void generate(true)}
          onNew={() => void generate()}
        />
      )}
      <ErrorMessage message={error} report="Vocabulary: exercises" />
    </div>,
  );
}
