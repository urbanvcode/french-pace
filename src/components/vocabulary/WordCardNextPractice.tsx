// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useSavedText } from "@/lib/use-saved-text";
import { useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Chip, { ChipRow } from "@/components/ui/Chip";
import Badge from "@/components/ui/Badge";
import TextArea from "@/components/ui/TextArea";
import {
  ActivityIcon,
  AiIcon,
  AskPracticeIcon,
  AskQuizIcon,
  CopyIcon,
  CorrectIcon,
  EditIcon,
  HintIcon,
  LoadingIcon,
  RestartIcon,
  TrapIcon,
  iconSize,
} from "@/components/ui/icons";
import { useAIProvider } from "@/lib/use-ai-provider";
import { post } from "../ui";
import { getErrorTypeMeta, renderAnnotatedSentence, type SentenceEvalState } from "./WordCard";
import WordQuiz from "./WordQuiz";
import type { WordQuizData } from "./word-quiz";
import ExerciseStudio from "./ExerciseStudio";
import type { WordCardNextContext } from "./WordCardNext";
import s from "./WordCardNext.module.css";

type Mode = "quiz" | "sentence" | "interactive";
const modes: [Mode, string, typeof AskQuizIcon][] = [
  ["quiz", "Quiz", AskQuizIcon],
  ["sentence", "Atelier de phrase", AskPracticeIcon],
  ["interactive", "Formats interactifs", ActivityIcon],
];

/**
 * Pratiquer, as on the current card: the word's question (and a new one from the AI), the sentence
 * workshop the AI corrects, and the interactive formats. Same routes and the same shared quiz.
 */
export default function WordCardNextPractice({ context }: { context: WordCardNextContext }) {
  const { word, details, setError } = context;
  const { provider } = useAIProvider();
  const ai = provider === "manual" ? "gemini" : provider;
  const [mode, setMode] = useState<Mode>("quiz");

  const [quiz, setQuiz] = useState<WordQuizData | null>(details?.exercise ? { ...details.exercise } : null);
  // A new question starts a new quiz screen, even when the model repeats the old one.
  const [serial, setSerial] = useState(0);
  const [generating, setGenerating] = useState(false);
  async function newQuiz() {
    setGenerating(true);
    setError("");
    try {
      const result = await post("/api/vocabulary/quiz", { word: word.french, level: word.cefrLevel || "B1", provider: ai, previousQuestion: quiz?.question });
      if (result.quiz) {
        setQuiz({
          questionType: result.quiz.questionType,
          question: result.quiz.question,
          options: result.quiz.options,
          correctIndex: result.quiz.correctIndex,
          explanation: result.quiz.explanation,
        });
        setSerial((value) => value + 1);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de générer un quiz dynamique.");
    } finally {
      setGenerating(false);
    }
  }

  const field = useRef<HTMLDivElement>(null);
  const [input, setInput, forgetInput] = useSavedText(`sentence:${word.french}`);
  const [submitted, setSubmitted] = useState("");
  const [result, setResult] = useState<SentenceEvalState | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [activeError, setActiveError] = useState<number | null>(null);
  const [copied, setCopied] = useState("");
  async function evaluate() {
    const sentence = input.trim();
    if (!sentence) return;
    setEvaluating(true);
    setError("");
    try {
      setResult(await post("/api/vocabulary/evaluate-sentence", { word: word.french, sentence, level: word.cefrLevel || "B1", provider: ai }));
      setSubmitted(sentence);
      forgetInput();
      setActiveError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d'évaluer la phrase.");
    } finally {
      setEvaluating(false);
    }
  }
  async function copy(text: string, kind: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(""), 2000);
    } catch {}
  }
  const native = result?.nativeAlternative || (result as { improvedSentence?: string } | null)?.improvedSentence;
  const tip = result?.grammarRuleTip || (result as { tip?: string } | null)?.tip;

  return (
    <div className={s.stack}>
      <ChipRow label="Façons de pratiquer">
        {modes.map(([id, label, Icon]) => (
          <Chip key={id} className={s.pill} selected={mode === id} icon={<Icon size={iconSize.md} />} onClick={() => setMode(id)}>
            {label}
          </Chip>
        ))}
      </ChipRow>

      {mode === "quiz" && (
        <div className={s.stack}>
          {quiz ? <WordQuiz key={serial} quiz={quiz} /> : <p className={s.empty}>Aucun quiz pré-enregistré pour ce mot.</p>}
          <div>
            <ControlButton
              variant={quiz ? "secondary" : "primary"}
              size="comfortable"
              disabled={generating}
              icon={generating ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />}
              onClick={() => void newQuiz()}
            >
              {generating ? "Création du quiz…" : quiz ? "Générer un nouveau quiz IA" : "Générer un quiz contextuel IA"}
            </ControlButton>
          </div>
        </div>
      )}

      {mode === "interactive" && <ExerciseStudio key={word.id} targetWord={word.french} inCard />}

      {mode === "sentence" && (
        <div className={s.stack}>
          <div ref={field}>
            <TextArea
              label={`Écrivez une phrase originale avec « ${word.french} »`}
              status={`${input.length} / 400`}
              rows={4}
              maxLength={400}
              value={input}
              placeholder={`Ex. Pendant notre voyage, nous avons fait ${word.french} à…`}
              onChange={(event) => setInput(event.target.value)}
            />
          </div>
          <div>
            <ControlButton
              variant="primary"
              size="comfortable"
              disabled={evaluating || input.trim().length < 4}
              icon={evaluating ? <LoadingIcon size={iconSize.md} className="spin" /> : <AiIcon size={iconSize.md} />}
              onClick={() => void evaluate()}
            >
              {evaluating ? "Évaluation en cours…" : "Évaluer ma phrase avec l’IA"}
            </ControlButton>
          </div>

          {result && (
            <div className={`${s.stack} motion-fade-in`}>
              <div className={s.verdict}>
                <span className={s.score}>
                  {result.score}
                  <small> / 5</small>
                </span>
                <div className={s.verdictCopy}>
                  <span className={s.moreTitle}>{result.verdict}</span>
                  <span className={s.badges}>
                    {result.cefrEstimated && <Badge>Niveau {result.cefrEstimated}</Badge>}
                    <Badge
                      title={result.wordUsageFeedback}
                      tone={result.wordUsageStatus === "incorrect" ? "incorrect" : result.wordUsageStatus === "acceptable" ? "partial" : "correct"}
                      icon={result.wordUsageStatus === "incorrect" ? <TrapIcon size={iconSize.xs} /> : <CorrectIcon size={iconSize.xs} />}
                    >
                      Mot cible : {result.wordUsageStatus === "incorrect" ? "contexte à revoir" : result.wordUsageStatus === "acceptable" ? "acceptable" : "emploi parfait"}
                    </Badge>
                  </span>
                </div>
              </div>
              {result.breakdown && (
                <dl className={s.facts}>
                  <div>
                    <dt>Grammaire</dt>
                    <dd>{result.breakdown.grammarScore} / 5</dd>
                  </div>
                  <div>
                    <dt>Vocabulaire</dt>
                    <dd>{result.breakdown.vocabularyScore} / 5</dd>
                  </div>
                  <div>
                    <dt>Naturel</dt>
                    <dd>{result.breakdown.naturalnessScore} / 5</dd>
                  </div>
                </dl>
              )}
              <p className={s.body}>{result.summaryFeedback || (result as { feedback?: string }).feedback}</p>
              {result.wordUsageFeedback && (
                <p className={s.body}>
                  Emploi de « {word.french} » : {result.wordUsageFeedback}
                </p>
              )}

              <div className={s.block}>
                <span className={s.moodLabel}>Votre phrase analysée · cliquez sur une faute pour afficher la règle</span>
                <div className="eval-sentence-display">{renderAnnotatedSentence(submitted || input, word.french, result.errors, activeError, setActiveError)}</div>
              </div>

              {result.errors?.length ? (
                <ul className={s.errors}>
                  {result.errors.map((item, index) => (
                    <li key={index} className={s.errorRow} data-active={activeError === index || undefined}>
                      <ControlButton variant="icon" size="inline" tooltip="Montrer dans la phrase" aria-pressed={activeError === index} onClick={() => setActiveError(activeError === index ? null : index)}>
                        <HintIcon size={iconSize.sm} />
                      </ControlButton>
                      <div className={s.errorCopy}>
                        <span className={s.diff}>
                          <del>{item.original}</del> → <ins>{item.corrected}</ins>
                          <Badge>{getErrorTypeMeta(item.type).label}</Badge>
                        </span>
                        <p className={s.body}>{item.explanation}</p>
                        {item.rule && <p className={s.source}>Règle à mémoriser : {item.rule}</p>}
                        {item.example && <p className={s.source}>Exemple : {item.example}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Badge tone="correct" icon={<CorrectIcon size={iconSize.xs} />}>
                  Aucune faute détectée
                </Badge>
              )}

              <div className={s.versions}>
                {result.correctedSentence && (
                  <div className={s.block}>
                    <span className={s.moodLabel}>Correction fidèle · respecte votre structure</span>
                    <p className={s.sentence} lang="fr">
                      {result.correctedSentence}
                    </p>
                    <div>
                      <ControlButton
                        variant="secondary"
                        size="comfortable"
                        icon={copied === "corrected" ? <CorrectIcon size={iconSize.md} /> : <CopyIcon size={iconSize.md} />}
                        onClick={() => {
                          setInput(result.correctedSentence);
                          void copy(result.correctedSentence, "corrected");
                        }}
                      >
                        {copied === "corrected" ? "Inséré" : "Insérer"}
                      </ControlButton>
                    </div>
                  </div>
                )}
                {native && (
                  <div className={s.block}>
                    <span className={s.moodLabel}>Variante native conseillée · plus naturelle</span>
                    <p className={s.sentence} lang="fr">
                      {native}
                    </p>
                    {result.nativeAlternativeWhy && <p className={s.source}>Pourquoi cette tournure ? {result.nativeAlternativeWhy}</p>}
                    <div>
                      <ControlButton variant="secondary" size="comfortable" icon={copied === "native" ? <CorrectIcon size={iconSize.md} /> : <CopyIcon size={iconSize.md} />} onClick={() => void copy(native, "native")}>
                        {copied === "native" ? "Copié" : "Copier"}
                      </ControlButton>
                    </div>
                  </div>
                )}
              </div>
              {tip && <p className={s.body}>Règle clé à retenir : {tip}</p>}

              <div className={s.actions}>
                <ControlButton
                  variant="secondary"
                  size="comfortable"
                  icon={<RestartIcon size={iconSize.md} />}
                  onClick={() => {
                    setInput("");
                    setSubmitted("");
                    setResult(null);
                    setActiveError(null);
                  }}
                >
                  Nouvelle phrase
                </ControlButton>
                <ControlButton
                  variant="secondary"
                  size="comfortable"
                  icon={<EditIcon size={iconSize.md} />}
                  onClick={() => {
                    const area = field.current?.querySelector("textarea");
                    area?.focus();
                    area?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                >
                  Modifier ma phrase
                </ControlButton>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
