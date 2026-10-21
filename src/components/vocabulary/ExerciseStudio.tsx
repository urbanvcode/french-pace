"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import s from "./ExerciseStudio.module.css";
import VisualOptions from "@/components/ui/VisualOptions";
import {
  selectedPracticeFormats,
  interactiveResponseComplete,
  parseConversationAnswer,
  type InteractiveQuestion,
} from "@/lib/interactive-practice";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import InteractivePracticeAnswer from "@/components/InteractivePracticeAnswer";
import { useEffect, useState } from "react";
import { Languages, Sparkles } from "lucide-react";
import InteractiveText from "./InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { playFrenchAudio } from "@/lib/audioSettings";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";

type Choice = { french: string; english: string };
type Exercise = {
  sentenceTemplate?: string;
  blanks?: InteractiveQuestion["blanks"];
  turns?: InteractiveQuestion["turns"];
  gaps?: InteractiveQuestion["gaps"];
  matchLeftLanguage?: "fr" | "en";
  matchRightLanguage?: "fr" | "en";
  type: string;
  title: string;
  question: string;
  questionEnglish: string;
  choices: Choice[];
  answer: string;
  answerEnglish: string;
  explanation: string;
  explanationEnglish: string;
  targetWord: string;
  hint: string;
  audioText: string;
  pairs?: { left: string; right: string }[];
};
type Correction = {
  verdict: "correct" | "partial" | "incorrect";
  corrected: string;
  correctedEnglish: string;
  explanation: string;
  explanationEnglish: string;
  mistakes: {
    original: string;
    corrected: string;
    reason: string;
    reasonEnglish: string;
  }[];
  naturalAlternative: string;
  naturalAlternativeEnglish: string;
};
const modes = [
  ["conversation_gaps", "Construire la conversation"],
  ["translation", "Traduire au clavier"],
  ["transform", "Transformer la phrase"],
  ["matching", "Associer les paires"],
  ["listening_gaps", "Écouter et compléter les lacunes"],
  ["listen_repeat", "Écouter et répéter"],
  ["listen_order", "Écouter et construire"],
  ["blank", "Choisir le mot"],
  ["typed", "Compléter la phrase"],
  ["order", "Construire la phrase"],
  ["collocation", "Association naturelle"],
  ["dialogue", "Répondre au dialogue"],
  ["repair", "Corriger l'erreur"],
  ["sentence", "Écrire une phrase"],
  ["listen", "Écouter et compléter"],
  ["connector", "Choisir le connecteur"],
  ["paraphrase", "Reformuler le sens"],
  ["register", "Choisir le registre"],
  ["dialogue_choice", "Choisir la réponse naturelle"],
] as const;

const formatGroups = [
  {
    label: "Reconnaître",
    icon: "choice",
    types: [
      "blank",
      "matching",
      "collocation",
      "connector",
      "paraphrase",
      "register",
    ],
  },
  {
    label: "Écrire",
    icon: "sentence",
    types: ["typed", "order", "translation", "transform", "repair", "sentence"],
  },
  {
    label: "Écouter",
    icon: "listen",
    types: ["listen_repeat", "listen_order", "listening_gaps", "listen"],
  },
  {
    label: "Dialoguer",
    icon: "dialogue",
    types: ["conversation_gaps", "dialogue", "dialogue_choice"],
  },
];

export default function ExerciseStudio({
  initialSource = "saved",
  setId,
  expressionCategory,
  targetWord,
}: {
  initialSource?: "saved" | "expression" | "set";
  setId?: string;
  expressionCategory?: string;
  targetWord?: string;
}) {
  const { provider, ready } = useAIProvider();
  const [type, setType] = useState<string>("blank");
  const [activeFamily, setActiveFamily] = useState("Reconnaître");
  const formatGroup = formatGroups.find(
    (group) => group.label === activeFamily,
  )!;
  const [source, setSource] = useState<string>(initialSource);
  const [theme, setTheme] = useState("");
  const [focus, setFocus] = useState("");
  const [wordTarget, setWordTarget] = useState(targetWord || "");
  const [interactiveAnswer, setInteractiveAnswer] = useState("");
  const [level, setLevel] = useState(
    () => getLearningPreferences().defaultLevel,
  );
  const [item, setItem] = useState<Exercise | null>(null);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<Correction | null>(null);
  const [showTranslation, setShowTranslation] = useState(
    () => getLearningPreferences().translationHints,
  );
  const [showFeedbackTranslation, setShowFeedbackTranslation] = useState(false);
  const [activeMistake, setActiveMistake] = useState<number | null>(null);
  const [previous, setPrevious] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [manualPrompt, setManualPrompt] = useState("");
  const [manualResponse, setManualResponse] = useState("");
  const [pendingType, setPendingType] = useState("blank");
  const [generationIndex, setGenerationIndex] = useState(0);
  const [pending, setPending] = useState<"generate" | "correct">("generate");
  const [history, setHistory] = useState<
    {
      targetWord: string;
      question: string;
      type?: string;
      verdict: Correction["verdict"];
    }[]
  >([]);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  useEffect(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem("frenchprep-exercise-history") || "[]",
      );
      if (Array.isArray(stored)) setHistory(stored.slice(-100));
      const cached = JSON.parse(
        localStorage.getItem("frenchprep-exercise-library") || "[]",
      );
      if (Array.isArray(cached)) setLibrary(cached.slice(-30));
    } catch {}
    setHistoryReady(true);
  }, []);
  useEffect(() => {
    if (historyReady)
      localStorage.setItem(
        "frenchprep-exercise-history",
        JSON.stringify(history.slice(-100)),
      );
  }, [history, historyReady]);
  useEffect(() => {
    if (historyReady)
      localStorage.setItem(
        "frenchprep-exercise-library",
        JSON.stringify(library.slice(-30)),
      );
  }, [library, historyReady]);
  async function run(
    action: "generate" | "correct",
    response?: string,
    similar = false,
  ) {
    setBusy(true);
    setError("");
    setPending(action);
    try {
      const requestedTypes = selectedPracticeFormats(type);
      const nextType = response
        ? pendingType
        : similar && item
          ? item.type
          : requestedTypes[generationIndex % requestedTypes.length];
      if (action === "generate" && !response) setPendingType(nextType);
      const data =
        action === "generate"
          ? {
              action,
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
              response,
            }
          : {
              action,
              provider,
              exercise: item,
              answer: [
                "order",
                "listen_order",
                "matching",
                "conversation_gaps",
                "listen_repeat",
                "listening_gaps",
              ].includes(item?.type || "")
                ? interactiveAnswer
                : answer,
              response,
            };
      const output = await post("/api/vocabulary/exercise", data);
      if (output.prompt) {
        setManualPrompt(output.prompt);
        return;
      }
      setManualPrompt("");
      setManualResponse("");
      if (action === "generate") {
        setItem(output.exercise);
        setGenerationIndex((index) => index + 1);
        setAnswer("");
        setInteractiveAnswer("");
        setResult(null);
        setShowTranslation(false);
        setShowFeedbackTranslation(false);
        setActiveMistake(null);
        setPrevious((v) => [...v.slice(-9), output.exercise.question]);
        setLibrary((old) =>
          [
            ...old.filter((i) => i.question !== output.exercise.question),
            output.exercise,
          ].slice(-30),
        );
      } else {
        setResult(output.correction);
        if (item)
          setHistory((old) =>
            [
              ...old,
              {
                targetWord: item.targetWord,
                question: item.question,
                type: item.type,
                verdict: output.correction.verdict,
              },
            ].slice(-100),
          );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "L'exercice a échoué.");
    } finally {
      setBusy(false);
    }
  }
  const chosen = item?.choices.find((c) => c.french === answer);
  function highlightedAnswer(value: string, feedback: Correction) {
    const matches = feedback.mistakes
      .map((m, index) => ({
        index,
        at: value
          .toLocaleLowerCase("fr")
          .indexOf(m.original.toLocaleLowerCase("fr")),
        length: m.original.length,
      }))
      .filter((m) => m.at >= 0)
      .sort((a, b) => a.at - b.at);
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    for (const match of matches) {
      if (match.at < cursor) continue;
      if (match.at > cursor)
        parts.push(
          <InteractiveText
            key={`text-${cursor}`}
            text={value.slice(cursor, match.at)}
          />,
        );
      parts.push(
        <span
          key={`mistake-${match.index}`}
          className={`exercise-inline-mistake ${activeMistake === match.index ? "active" : ""}`}
          role="button"
          tabIndex={0}
          onClick={() => setActiveMistake(match.index)}
          onKeyDown={(e) => {
            if (e.key === "Enter") setActiveMistake(match.index);
          }}
          title={feedback.mistakes[match.index].reason}
        >
          <InteractiveText
            text={value.slice(match.at, match.at + match.length)}
          />
        </span>,
      );
      cursor = match.at + match.length;
    }
    if (cursor < value.length)
      parts.push(<InteractiveText key="tail" text={value.slice(cursor)} />);
    return parts;
  }
  return formatQuotedNodes((
    <div className="exercise-studio stack">
      <div className="exercise-summary">
        <span>
          <b>{history.length}</b> réponses analysées
        </span>
        <span>
          <b>
            {
              history.filter(
                (h) =>
                  [
                    "blank",
                    "collocation",
                    "order",
                    "connector",
                    "paraphrase",
                    "register",
                    "dialogue_choice",
                    "matching",
                    "conversation_gaps",
                    "listen_repeat",
                    "listening_gaps",
                    "listen_order",
                  ].includes(h.type || "") && h.verdict !== "incorrect",
              ).length
            }
          </b>{" "}
          reconnaissances réussies
        </span>
        <span>
          <b>
            {
              history.filter(
                (h) =>
                  [
                    "typed",
                    "dialogue",
                    "repair",
                    "sentence",
                    "listen",
                    "translation",
                    "transform",
                  ].includes(h.type || "") && h.verdict !== "incorrect",
              ).length
            }
          </b>{" "}
          productions réussies
        </span>
        <span>
          <b>{history.filter((h) => h.verdict === "incorrect").length}</b> à
          retravailler
        </span>
      </div>
      <section className={s.setup} aria-label="Préparer votre exercice">
        <div className={s.formats}>
          <span className={s.label}>
            Type d’exercice · {selectedPracticeFormats(type).length}{" "}
            sélectionné(s)
          </span>
          <div
            className={s.categories}
            role="group"
            aria-label="Famille d’exercices"
          >
            {formatGroups.map((group) => (
              <button
                key={group.label}
                type="button"
                aria-pressed={formatGroup === group}
                onClick={() => setActiveFamily(group.label)}
              >
                <PracticeFormatIcon format={group.icon} />
                {group.label}{" "}
                {group.types.filter((value) =>
                  selectedPracticeFormats(type).includes(value),
                ).length > 0 && (
                  <small>
                    (
                    {
                      group.types.filter((value) =>
                        selectedPracticeFormats(type).includes(value),
                      ).length
                    }
                    )
                  </small>
                )}
              </button>
            ))}
          </div>
          <VisualOptions
            multiple
            allowSearch={false}
            label="Exercice"
            value={type}
            onChange={setType}
            options={modes
              .filter(([value]) => formatGroup.types.includes(value))
              .map(([value, label]) => ({
                value,
                label,
                icon: <PracticeFormatIcon format={value} />,
              }))}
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
              ].map((option) => ({
                ...option,
                icon: <PracticeFormatIcon format={option.value} />,
              }))}
            />
          </div>
          <div className={`${s.field} ${s.level}`}>
            <span className={s.label}>Niveau</span>
            <VisualOptions
              label="Niveau"
              value={level}
              onChange={setLevel}
              options={["A1", "A2", "B1", "B2", "C1", "C2"].map(
                (value, index) => ({
                  value,
                  label: value,
                  detail: [
                    "Découverte",
                    "Élémentaire",
                    "Intermédiaire",
                    "Avancé",
                    "Autonome",
                    "Maîtrise",
                  ][index],
                }),
              )}
            />
          </div>
        </div>
        {source === "theme" && (
          <label className={s.theme}>
            Thème
            <input
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              placeholder="Ex. logement, travail"
            />
          </label>
        )}
        <div className={s.targets}>
          <label>
            Mot ou expression ciblé
            <input
              value={wordTarget}
              onChange={(e) => setWordTarget(e.target.value)}
              maxLength={100}
              placeholder="Ex. puisque"
            />
          </label>
          <label>
            Point à travailler
            <input
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              maxLength={600}
              placeholder="Ex. négation, passé composé, registre formel"
            />
          </label>
        </div>
        <p className="small muted">
          Choisissez plusieurs formats, même dans différentes familles. Chaque
          nouvel exercice alterne entre vos formats sélectionnés.
        </p>
        <div className={s.actions}>
          <button
            className="button primary"
            disabled={busy || !ready}
            onClick={() => void run("generate")}
          >
            <Sparkles size={16} />
            {item ? "Nouvel exercice IA" : "Créer un exercice IA"}
          </button>
        </div>
      </section>
      {!!library.length && (
        <button
          className="button small ghost"
          onClick={() => {
            setItem(library[library.length - 1]);
            setAnswer("");
            setInteractiveAnswer("");
            setResult(null);
          }}
        >
          Reprendre le dernier exercice sauvegardé
        </button>
      )}
      {item && (
        <section className="panel exercise-card">
          <span className="eyebrow">
            {item.title} · {item.targetWord}
          </span>
          <div className="exercise-question">
            <InteractiveText text={item.question} />
          </div>
          <PracticeAudioButton
            text={item.question}
            language={item.type === "translation" ? "en" : "fr"}
            label="Écouter la question"
          />
          {item.type === "listen" && (
            <button
              className="button"
              onClick={() => void playFrenchAudio(item.audioText)}
            >
              🔊 Écouter la phrase
            </button>
          )}
          <button
            className="button ghost small"
            onClick={() => setShowTranslation((v) => !v)}
          >
            <Languages size={15} /> {showTranslation ? "Masquer" : "Traduire"}
          </button>
          {showTranslation && (
            <p className="exercise-translation">{item.questionEnglish}</p>
          )}
          {item.hint && <p className="small muted">Indice : {item.hint}</p>}
          {[
            "order",
            "listen_order",
            "matching",
            "conversation_gaps",
            "listen_repeat",
            "listening_gaps",
          ].includes(item.type) ? (
            <InteractivePracticeAnswer
              key={item.question}
              question={
                {
                  responseType:
                    item.type === "listen_repeat"
                      ? "repeat"
                      : item.type === "listening_gaps"
                        ? "listening_gaps"
                        : item.type === "conversation_gaps"
                          ? "conversation"
                          : item.type === "matching"
                            ? "matching"
                            : "tiles",
                  sentenceTemplate: item.sentenceTemplate,
                  blanks: item.blanks?.map(({ id }) => ({ id })),
                  turns: item.turns,
                  gaps: item.gaps?.map(({ id, options }) => ({ id, options })),
                  tokens: item.choices.map((c) => c.french),
                  options: [],
                  audioText: [
                    "listen_repeat",
                    "listen_order",
                    "listening_gaps",
                  ].includes(item.type)
                    ? item.audioText
                    : undefined,
                  questionEnglish: item.questionEnglish,
                  matchLeftLanguage: item.matchLeftLanguage,
                  matchRightLanguage: item.matchRightLanguage,
                  matchLeft: item.pairs?.map((p) => p.left),
                  matchRight: item.pairs
                    ? [...item.pairs.slice(1), item.pairs[0]].map(
                        (p) => p.right,
                      )
                    : undefined,
                } as import("@/lib/interactive-practice").InteractiveQuestion
              }
              value={interactiveAnswer}
              onChange={setInteractiveAnswer}
              disabled={!!result || busy}
            />
          ) : [
              "blank",
              "collocation",
              "connector",
              "paraphrase",
              "register",
              "dialogue_choice",
            ].includes(item.type) ? (
            <div className="exercise-options">
              {item.choices.map((c) => (
                <div className="exercise-option" key={c.french}>
                  <InteractiveText text={c.french} />
                  <PracticeAudioButton text={c.french} />
                  <button
                    className={`button small ${answer === c.french ? "primary" : "ghost"}`}
                    disabled={!!result}
                    onClick={() => setAnswer(c.french)}
                  >
                    {answer === c.french ? "Choisi" : "Choisir"}
                  </button>
                  {showTranslation && <small>{c.english}</small>}
                </div>
              ))}
            </div>
          ) : (
            <textarea
              className="exercise-answer"
              value={answer}
              disabled={!!result}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Écrivez votre réponse en français…"
            />
          )}
          {chosen && showTranslation && (
            <small className="muted">{chosen.english}</small>
          )}
          {!result && (
            <button
              className="button primary"
              disabled={
                busy ||
                !([
                  "order",
                  "listen_order",
                  "matching",
                  "conversation_gaps",
                  "listen_repeat",
                  "listening_gaps",
                ].includes(item.type)
                  ? interactiveResponseComplete(
                      {
                        responseType:
                          item.type === "listen_repeat"
                            ? "repeat"
                            : item.type === "listening_gaps"
                              ? "listening_gaps"
                              : item.type === "conversation_gaps"
                                ? "conversation"
                                : "tiles",
                        options: [],
                        gaps: item.gaps,
                        blanks: item.blanks,
                      },
                      interactiveAnswer,
                    )
                  : answer.trim())
              }
              onClick={() => void run("correct")}
            >
              {busy
                ? "Analyse de votre réponse…"
                : item.type === "listen_repeat"
                  ? "Valider la pratique"
                  : item.type === "listening_gaps"
                    ? "Vérifier les lacunes"
                    : "Corriger avec l'IA"}
            </button>
          )}
          {result && (
            <div className={`exercise-feedback ${result.verdict}`}>
              {item.type === "listen" && (
                <p>
                  <b>Phrase entendue :</b>{" "}
                  <InteractiveText text={item.audioText} />
                </p>
              )}
              <strong>
                {result.verdict === "correct"
                  ? item.type === "listen_repeat"
                    ? "✓ Phrase répétée"
                    : "✓ Correct"
                  : result.verdict === "partial"
                    ? "◐ Presque correct · Points accordés"
                    : "✕ À corriger"}
              </strong>
              <p>
                <b>Votre réponse :</b>{" "}
                {item.type === "listen_repeat"
                  ? "Phrase répétée"
                  : highlightedAnswer(
                      ["conversation_gaps", "listening_gaps"].includes(
                        item.type,
                      )
                        ? parseConversationAnswer(interactiveAnswer)
                            .map((r, i) => `${i + 1}. ${r.answer}`)
                            .join(" · ")
                        : item.type === "matching"
                          ? JSON.parse(interactiveAnswer || "[]")
                              .map(
                                (p: { left: string; right: string }) =>
                                  `${p.left} → ${p.right}`,
                              )
                              .join(" ; ")
                          : ["order", "listen_order"].includes(item.type)
                            ? interactiveAnswer
                            : answer,
                      result,
                    )}
              </p>
              {result.mistakes.map((m, i) => (
                <div
                  className={`exercise-mistake ${activeMistake === i ? "active" : ""}`}
                  key={i}
                  onClick={() => setActiveMistake(i)}
                >
                  <span>
                    <del>{m.original}</del> → <b>{m.corrected}</b>
                  </span>
                  <p>
                    <InteractiveText text={m.reason} />
                  </p>
                  {showFeedbackTranslation && <small>{m.reasonEnglish}</small>}
                </div>
              ))}
              <p>
                <b>Correction :</b> <InteractiveText text={result.corrected} />{" "}
                <PracticeAudioButton text={result.corrected} />
              </p>
              <p>
                <b>Pourquoi :</b> <InteractiveText text={result.explanation} />
              </p>
              {result.naturalAlternative && (
                <p>
                  <b>Autre formulation naturelle :</b>{" "}
                  <InteractiveText text={result.naturalAlternative} />
                </p>
              )}
              <button
                className="button small ghost"
                onClick={() => setShowFeedbackTranslation((v) => !v)}
              >
                <Languages size={15} />{" "}
                {showFeedbackTranslation
                  ? "Masquer les traductions"
                  : "Traduire la correction"}
              </button>
              {showFeedbackTranslation && (
                <div className="exercise-translation">
                  <p>{result.correctedEnglish}</p>
                  <p>{result.explanationEnglish}</p>
                  {result.naturalAlternativeEnglish && (
                    <p>{result.naturalAlternativeEnglish}</p>
                  )}
                </div>
              )}
              <div className="row gap-xs">
                <button
                  className="button small"
                  onClick={() => {
                    setResult(null);
                    setAnswer("");
                    setInteractiveAnswer("");
                  }}
                >
                  Réessayer
                </button>
                <button
                  className="button small primary"
                  onClick={() => void run("generate", undefined, true)}
                >
                  Exercice similaire sur « {item.targetWord} » →
                </button>
              </div>
            </div>
          )}
        </section>
      )}
      {manualPrompt && (
        <>
          <ManualExchange
            prompt={manualPrompt}
            response={manualResponse}
            setResponse={setManualResponse}
          />
          <button
            className="button primary"
            disabled={busy || !manualResponse.trim()}
            onClick={() => void run(pending, manualResponse)}
          >
            Valider la réponse IA
          </button>
        </>
      )}
      <ErrorMessage message={error} />
    </div>
  ));
}
