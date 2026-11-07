"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { contextTitle, openTutor } from "@/lib/tutor/open";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, iconSize } from "@/components/ui/icons";
import PracticeAudioButton from "@/components/PracticeAudioButton";

import { useEffect, useRef, useState } from "react";
import type { QuizQuestion, QuizAttempt } from "@prisma/client-frenchprep-v4";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BotMessageSquare,
  CheckCircle2,
  Clock3,
  Flag,
  Lightbulb,
  LoaderCircle,
  Pause,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from "lucide-react";
import { post, ErrorMessage } from "../ui";
import InteractiveText from "../vocabulary/InteractiveText";
import { playFrenchAudio } from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";

export type PublicQuestion = Pick<
  QuizQuestion,
  | "id"
  | "questionFrench"
  | "optionA"
  | "optionB"
  | "optionC"
  | "optionD"
  | "targetSkill"
  | "cefrLevel"
>;

type Mode = "focus" | "sheet" | "coach";

interface QuizPlayerProps {
  lessonId: string;
  questions: PublicQuestion[];
  initialAttempts?: QuizAttempt[];
}

const skillLabels: Record<string, string> = {
  main_idea: "Idée générale",
  detail: "Détail",
  inference: "Inférence",
  tone_opinion: "Ton et opinion",
  author_purpose: "Intention de l’auteur",
  paraphrase: "Reformulation",
  reference: "Référent",
  sequence: "Chronologie",
  claim_evidence: "Affirmation et preuve",
};

function formatElapsedTime(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours} h ${minutes} min ${seconds} s écoulées`
    : `${minutes} min ${seconds} s écoulées`;
}

export default function QuizPlayer({
  lessonId,
  questions,
  initialAttempts = [],
}: QuizPlayerProps) {
  const { provider } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  const storageKey = `frenchprep:quiz:${lessonId}`;
  const [activeQuestions, setActiveQuestions] =
    useState<PublicQuestion[]>(questions);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flags, setFlags] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [mode] = useState<Mode>("focus");
  const [editingAnswers, setEditingAnswers] = useState<Record<string, boolean>>(
    {},
  );
  const [result, setResult] = useState<{
    score: number;
    total: number;
    questions: QuizQuestion[];
  } | null>(null);
  const [coachFeedback, setCoachFeedback] = useState<
    Record<string, QuizQuestion>
  >({});
  const [analysisOption, setAnalysisOption] = useState<Record<string, string>>(
    {},
  );
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<QuizAttempt[]>(initialAttempts);
  const coachRequests = useRef(new Set<string>());

  // On-demand AI explanation state per question
  const [aiExplanations, setAiExplanations] = useState<
    Record<
      string,
      {
        distractorTrap: string;
        keySignal: string;
        examTip: string;
        detailedExplanation: string;
      }
    >
  >({});
  const [loadingAiExplain, setLoadingAiExplain] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (saved?.answers) setAnswers(saved.answers);
      if (saved?.flags) setFlags(saved.flags);
      if (Number.isInteger(saved?.elapsedSeconds) && saved.elapsedSeconds >= 0)
        setElapsedSeconds(saved.elapsedSeconds);
      if (typeof saved?.stopped === "boolean") setStopped(saved.stopped);
      if (saved?.result?.questions && Number.isFinite(saved.result.score))
        setResult(saved.result);
      if (
        typeof saved?.sessionId === "string" &&
        Array.isArray(saved?.questions) &&
        saved.questions.length
      ) {
        setSessionId(saved.sessionId);
        setActiveQuestions(saved.questions);
      }
      if (Number.isInteger(saved?.index)) {
        setIndex(
          Math.min(
            saved.index,
            (saved.questions?.length || questions.length) - 1,
          ),
        );
      }
    } catch {}
    setHydrated(true);
  }, [storageKey, questions]);

  useEffect(() => {
    if (hydrated) {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          answers,
          flags,
          index,
          sessionId,
          questions: sessionId ? activeQuestions : undefined,
          result: result || undefined,
          elapsedSeconds,
          stopped,
        }),
      );
    }
  }, [
    activeQuestions,
    answers,
    elapsedSeconds,
    flags,
    hydrated,
    index,
    result,
    sessionId,
    stopped,
    storageKey,
  ]);

  useEffect(() => {
    if (!hydrated || result || stopped) return;
    const timer = window.setInterval(
      () => setElapsedSeconds((seconds) => seconds + 1),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [hydrated, result, stopped]);

  const answered = Object.keys(answers).length;
  const current = activeQuestions[index];
  const correctCount = activeQuestions.filter((question) => {
    const correction =
      result?.questions.find((item) => item.id === question.id) ||
      coachFeedback[question.id];
    return Boolean(
      answers[question.id] &&
      correction?.correctOption === answers[question.id],
    );
  }).length;

  useEffect(() => {
    if (!hydrated || result) return;
    for (const question of activeQuestions) {
      const letter = answers[question.id];
      if (!letter || coachFeedback[question.id]) continue;

      const requestKey = `${question.id}:${letter}`;
      if (coachRequests.current.has(requestKey)) continue;
      coachRequests.current.add(requestKey);

      void post<{ question: QuizQuestion }>("/api/quiz", {
        lessonId,
        sessionId: sessionId || undefined,
        answers: { [question.id]: letter },
        questionId: question.id,
      })
        .then((response) => {
          setCoachFeedback((value) => ({
            ...value,
            [question.id]: response.question,
          }));
        })
        .catch((cause) => {
          setError(
            cause instanceof Error ? cause.message : "Correction impossible.",
          );
        })
        .finally(() => coachRequests.current.delete(requestKey));
    }
  }, [
    activeQuestions,
    answers,
    coachFeedback,
    hydrated,
    lessonId,
    result,
    sessionId,
  ]);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const response = await post<{
        score: number;
        total: number;
        questions: QuizQuestion[];
        attempt?: QuizAttempt;
      }>("/api/quiz", { lessonId, answers, sessionId: sessionId || undefined });
      setResult(response);
      if (response.attempt) {
        setHistory((prev) => [response.attempt!, ...prev]);
      }
      localStorage.removeItem(storageKey);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de corriger le quiz.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function generateNewQuestions() {
    if (generating) return;
    if (!result && answered > 0) {
      const shouldReplace = await confirm({
        title: "Créer une nouvelle série ?",
        message: `Votre test en cours (${answered} réponse${answered > 1 ? "s" : ""} sur ${activeQuestions.length}) sera enregistré dans l’historique avec ses réponses avant de passer aux nouvelles questions.`,
        confirmLabel: "Créer une nouvelle série",
        cancelLabel: "Continuer le test",
      });
      if (!shouldReplace) return;
    }
    if (provider === "manual") {
      setError(
        "Choisissez un fournisseur d’IA dans les réglages pour créer une nouvelle série.",
      );
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const response = await post<{
        sessionId: string;
        questions: PublicQuestion[];
      }>("/api/quiz/generate", {
        lessonId,
        provider,
        questionCount: activeQuestions.length,
      });
      if (!result) {
        const interrupted = await post<{ attempt: QuizAttempt }>("/api/quiz", {
          lessonId,
          answers,
          sessionId: sessionId || undefined,
          interrupted: true,
          elapsedSeconds,
        });
        setHistory((previous) => [interrupted.attempt, ...previous]);
      }
      setActiveQuestions(response.questions);
      setSessionId(response.sessionId);
      setAnswers({});
      setFlags([]);
      setIndex(0);
      setElapsedSeconds(0);
      setResult(null);
      setStopped(false);
      setCoachFeedback({});
      setEditingAnswers({});
      setAnalysisOption({});
      setAiExplanations({});
      localStorage.removeItem(storageKey);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de générer une nouvelle série.",
      );
    } finally {
      setGenerating(false);
    }
  }

  async function choose(questionId: string, letter: string) {
    if (result) return;
    if (coachFeedback[questionId] && !editingAnswers[questionId]) return;
    if (answers[questionId] === letter) {
      setEditingAnswers((value) => ({ ...value, [questionId]: false }));
      return;
    }
    const next = { ...answers, [questionId]: letter };
    setAnswers(next);
    setEditingAnswers((value) => ({ ...value, [questionId]: false }));
    setCoachFeedback((value) => {
      const updated = { ...value };
      delete updated[questionId];
      return updated;
    });
  }

  function toggleFlag(id: string) {
    setFlags((items) =>
      items.includes(id) ? items.filter((item) => item !== id) : [...items, id],
    );
  }

  function reset() {
    setAnswers({});
    setFlags([]);
    setIndex(0);
    setElapsedSeconds(0);
    setResult(null);
    setStopped(false);
    setCoachFeedback({});
    setEditingAnswers({});
    setAiExplanations({});
    localStorage.removeItem(storageKey);
  }

  async function fetchAiExplanation(
    question: PublicQuestion,
    correction: QuizQuestion,
    chosenOption: string,
  ) {
    if (loadingAiExplain[question.id]) return;
    setLoadingAiExplain((prev) => ({ ...prev, [question.id]: true }));
    try {
      const evidence =
        (correction as any).evidence ||
        correction.explanation.match(/[«“\"]([^»”\"]{8,})[»”\"]/)?.[1] ||
        "";
      const chosenText =
        question[`option${chosenOption as "A" | "B" | "C" | "D"}`] || "";
      const correctText =
        question[
          `option${correction.correctOption as "A" | "B" | "C" | "D"}`
        ] || "";
      const res = await post<{
        distractorTrap: string;
        keySignal: string;
        examTip: string;
        detailedExplanation: string;
      }>("/api/quiz/explain", {
        questionFrench: question.questionFrench,
        chosenOption,
        chosenText,
        correctOption: correction.correctOption,
        correctText,
        evidence,
        explanation: correction.explanation,
        provider,
      });
      setAiExplanations((prev) => ({ ...prev, [question.id]: res }));
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAiExplain((prev) => ({ ...prev, [question.id]: false }));
    }
  }

  function askTutorAboutQuestion(
    question: PublicQuestion,
    correction: QuizQuestion,
    userChoice: string,
  ) {
    const option = (letter: string) => question[`option${letter as "A" | "B" | "C" | "D"}`];
    openTutor({
      context: {
        kind: "quiz-question",
        title: contextTitle("Question", question.questionFrench),
        text: question.questionFrench,
        learnerAnswer: `${userChoice} : ${option(userChoice)}`,
        rightAnswer: `${correction.correctOption} : ${option(correction.correctOption)}`,
      },
      draft: "Pouvez-vous m’expliquer la nuance dans le passage ?",
    });
  }

  function questionCard(question: PublicQuestion, number: number) {
    const correction =
      result?.questions.find((item) => item.id === question.id) ||
      coachFeedback[question.id];
    const canChoose = !result && (!correction || editingAnswers[question.id]);

    return (
      <div
        className="quiz-question-card revision-question-main"
        id={`quiz-card-${question.id}`}
        key={question.id}
      >
        <div className="revision-question-meta">
          <span className="revision-kind-pill">
            <BookOpen size={14} /> Compréhension écrite
          </span>
          {question.cefrLevel && (
            <span className="revision-level-pill">{question.cefrLevel}</span>
          )}
          <span className="revision-level-pill">
            {skillLabels[question.targetSkill] ||
              question.targetSkill.replaceAll("_", " ")}
          </span>
          <span>
            Question {number + 1} sur {activeQuestions.length}
          </span>
          <button
            type="button"
            className={`flag-button ${flags.includes(question.id) ? "active" : ""}`}
            onClick={() => toggleFlag(question.id)}
          >
            <Flag
              size={15}
              fill={flags.includes(question.id) ? "currentColor" : "none"}
            />{" "}
            {flags.includes(question.id) ? "Signalée" : "À revoir"}
          </button>
        </div>

        <h2 lang="fr">
          <InteractiveText
            text={question.questionFrench}
            onWordClick={() => {}}
          />
        </h2>

        <PracticeAudioButton
          text={question.questionFrench}
          label="Écouter la question"
        />
        <div
          className="revision-answer-options"
          role="radiogroup"
          aria-label="Choisir une réponse"
        >
          {(["A", "B", "C", "D"] as const).map((letter) => {
            const selected = answers[question.id] === letter;
            const correct = correction?.correctOption === letter;
            const wrong = !!correction && selected && !correct;
            return (
              <div key={letter} className="practice-audio-option">
                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={!canChoose}
                  onClick={() => canChoose && void choose(question.id, letter)}
                  className={`revision-answer-option ${selected ? "selected" : ""} ${correct ? "correct" : ""} ${wrong ? "wrong" : ""}`}
                >
                  <span>{letter}</span>
                  <b lang="fr">
                    <InteractiveText
                      text={question[`option${letter}`]}
                      onWordClick={() => {}}
                    />
                  </b>
                  {correct && <CheckCircle2 size={18} />}
                  {wrong && <XCircle size={18} />}
                </button>
                <PracticeAudioButton text={question[`option${letter}`]} />
              </div>
            );
          })}
        </div>

        {correction && !editingAnswers[question.id] && (
          <div
            className={`revision-feedback ${answers[question.id] === correction.correctOption ? "success" : "needs-work"}`}
            aria-live="polite"
          >
            <div className="revision-feedback-verdict">
              {answers[question.id] === correction.correctOption ? (
                <CheckCircle2 size={18} />
              ) : (
                <XCircle size={18} />
              )}
              <b>
                {answers[question.id] === correction.correctOption
                  ? "Bonne réponse"
                  : "À revoir"}
              </b>
            </div>
            <p>
              Réponse attendue :{" "}
              <b>
                {correction.correctOption} ·{" "}
                {
                  question[
                    `option${correction.correctOption as "A" | "B" | "C" | "D"}`
                  ]
                }
              </b>
            </p>
            <div className="revision-feedback-reason">
              <Lightbulb size={16} />
              <span>
                <b>Pourquoi ?</b>
                <p>
                  <InteractiveText
                    text={correction.explanation}
                    onWordClick={() => {}}
                  />
                </p>
              </span>
            </div>
            <button
              type="button"
              className="revision-text-button"
              onClick={() =>
                setEditingAnswers((value) => ({
                  ...value,
                  [question.id]: true,
                }))
              }
            >
              Modifier ma réponse
            </button>
            {answers[question.id] !== correction.correctOption && (
              <ControlButton
                size="comfortable"
                icon={<AiIcon size={iconSize.md} />}
                onClick={() => askTutorAboutQuestion(question, correction, answers[question.id])}
              >
                Demander au tuteur
              </ControlButton>
            )}
          </div>
        )}

        {correction &&
          mode === "coach" &&
          !editingAnswers[question.id] &&
          (() => {
            let notes: Record<string, string> = {};
            try {
              notes = JSON.parse(correction.distractorNotes) as Record<
                string,
                string
              >;
            } catch {
              notes = {};
            }
            const selectedAnalysis =
              analysisOption[question.id] || correction.correctOption;
            const quote =
              (correction as any).evidence ||
              correction.explanation.match(/[«“\"]([^»”\"]{8,})[»”\"]/)?.[1] ||
              "";
            const isCorrect = answers[question.id] === correction.correctOption;

            return (
              <div className="answer-analysis">
                <div
                  className={`analysis-result ${isCorrect ? "success" : "needs-work"}`}
                >
                  <div className="analysis-result-info">
                    {isCorrect ? (
                      <CheckCircle2 size={24} color="#16a34a" />
                    ) : (
                      <XCircle size={24} color="#dc2626" />
                    )}
                    <div className="analysis-result-text">
                      <h4>
                        {isCorrect ? "Bonne réponse !" : "Réponse à revoir"}
                      </h4>
                      <p>
                        Votre choix :{" "}
                        <b>{answers[question.id] || "Non répondu"}</b> · Bonne
                        réponse : <b>{correction.correctOption}</b>
                      </p>
                    </div>
                  </div>
                  {quote && (
                    <button
                      type="button"
                      className="button small analysis-listen-btn"
                      onClick={() => playFrenchAudio(quote)}
                      title="Écouter la citation lue en français"
                    >
                      <Volume2 size={14} />
                      <span>Écouter la citation</span>
                    </button>
                  )}
                </div>

                <div className="analysis-columns">
                  <div className="analysis-main">
                    <div className="analysis-section-title">
                      <Lightbulb size={16} />
                      <span>
                        Pourquoi l'option {correction.correctOption} est juste
                      </span>
                    </div>
                    <p className="analysis-paragraph">
                      <InteractiveText
                        text={correction.explanation}
                        onWordClick={() => {}}
                      />
                    </p>
                    {quote && (
                      <div className="analysis-quote-box">
                        <span className="quote-box-label">
                          Preuve textuelle
                        </span>
                        <blockquote lang="fr">
                          «{" "}
                          <InteractiveText
                            text={quote}
                            onWordClick={() => {}}
                          />{" "}
                          »
                        </blockquote>
                      </div>
                    )}
                  </div>

                  <div className="option-analysis">
                    <div className="analysis-section-title">
                      <span>Analyse des options</span>
                    </div>
                    <div className="analysis-tabs">
                      {(["A", "B", "C", "D"] as const).map((letter) => (
                        <button
                          key={letter}
                          type="button"
                          className={`analysis-tab-btn ${selectedAnalysis === letter ? "active" : ""} ${letter === correction.correctOption ? "is-correct" : ""} ${letter === answers[question.id] ? "is-chosen" : ""}`}
                          onClick={() =>
                            setAnalysisOption((value) => ({
                              ...value,
                              [question.id]: letter,
                            }))
                          }
                        >
                          <b>{letter}</b>
                          {letter === answers[question.id] && (
                            <span className="tab-chosen-badge">
                              votre choix
                            </span>
                          )}
                        </button>
                      ))}
                    </div>

                    <div
                      className={`analysis-note ${selectedAnalysis === correction.correctOption ? "correct" : "trap"}`}
                    >
                      <div className="analysis-note-header">
                        <b>
                          {selectedAnalysis === correction.correctOption
                            ? `Option ${selectedAnalysis} : Validée par le texte`
                            : `Option ${selectedAnalysis} : Pourquoi c'est un piège`}
                        </b>
                      </div>
                      <p>
                        <InteractiveText
                          text={
                            selectedAnalysis === correction.correctOption
                              ? `L'option ${selectedAnalysis} est directement corroborée par les faits et les connecteurs du passage, sans interprétation abusive.`
                              : notes[selectedAnalysis] ||
                                "Cette option ne correspond pas précisément au passage ou repose sur une extrapolation non vérifiée."
                          }
                          onWordClick={() => {}}
                        />
                      </p>
                    </div>
                  </div>
                </div>

                {/* On-demand AI Explanation section */}
                {!isCorrect && (
                  <div className="quiz-ai-section">
                    {!aiExplanations[question.id] ? (
                      <div className="quiz-ai-prompt-bar">
                        <button
                          type="button"
                          className="button small"
                          disabled={loadingAiExplain[question.id]}
                          onClick={() =>
                            fetchAiExplanation(
                              question,
                              correction,
                              answers[question.id],
                            )
                          }
                        >
                          {loadingAiExplain[question.id] ? (
                            <>
                              <LoaderCircle size={14} className="spin" />
                              <span>Analyse IA de votre erreur en cours…</span>
                            </>
                          ) : (
                            <>
                              <span className="tutor-chip-ai-tag">
                                <Sparkles size={11} /> IA Automatique
                              </span>
                              <span>
                                Pourquoi mon choix ({answers[question.id]})
                                était un piège ?
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="quiz-ai-details-panel">
                        <div className="quiz-ai-details-header">
                          <span className="tutor-chip-ai-tag">
                            <Sparkles size={11} /> Analyse IA approfondie
                          </span>
                          <button
                            type="button"
                            className="button small"
                            onClick={() =>
                              askTutorAboutQuestion(
                                question,
                                correction,
                                answers[question.id],
                              )
                            }
                          >
                            <BotMessageSquare size={14} />
                            <span>Poser une question au Tuteur IA</span>
                          </button>
                        </div>
                        <div className="quiz-ai-grid">
                          <div className="quiz-ai-block">
                            <span className="quiz-ai-block-title">
                              Le piège de votre choix ({answers[question.id]})
                            </span>
                            <p>
                              <InteractiveText
                                text={
                                  aiExplanations[question.id].distractorTrap
                                }
                                onWordClick={() => {}}
                              />
                            </p>
                          </div>
                          <div className="quiz-ai-block">
                            <span className="quiz-ai-block-title">
                              L'indice textuel décisif
                            </span>
                            <p>
                              <InteractiveText
                                text={aiExplanations[question.id].keySignal}
                                onWordClick={() => {}}
                              />
                            </p>
                          </div>
                          <div className="quiz-ai-block exam-tip">
                            <span className="quiz-ai-block-title">
                              Conseil réflexe TCF / TEF
                            </span>
                            <p>{aiExplanations[question.id].examTip}</p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {mode === "coach" && (
                  <div className="analysis-footer-actions">
                    <button
                      type="button"
                      className="button small"
                      onClick={() =>
                        setEditingAnswers((value) => ({
                          ...value,
                          [question.id]: true,
                        }))
                      }
                    >
                      <RotateCcw size={14} />
                      <span>Modifier ma réponse</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
      </div>
    );
  }

  if (!activeQuestions.length) {
    return formatQuotedNodes((
      <section className="panel empty">
        <h3>Aucune question pour cette leçon.</h3>
      </section>
    ));
  }

  return formatQuotedNodes((
    <>
      <section className="quiz-shell revision-quiz panel lesson-quiz">
        <div className="quiz-head lesson-quiz-header">
          <div className="lesson-quiz-heading">
            <div>
              <span className="revision-eyebrow">COMPRÉHENSION TCF / TEF</span>
              <h2>
                {result
                  ? `${result.score} / ${result.total}`
                  : "Testez votre compréhension"}
              </h2>
              <p>
                Choisissez une réponse pour la vérifier immédiatement. Vous
                pouvez encore la modifier avant de terminer.
              </p>
            </div>
            <div className="lesson-quiz-header-stats">
              <span>
                <Clock3 size={15} /> {formatElapsedTime(elapsedSeconds)}
              </span>
              <span>
                {answered} réponses · {activeQuestions.length} questions
              </span>
              {!result && !stopped && answered > 0 && (
                <button
                  type="button"
                  className="lesson-quiz-generate-icon"
                  onClick={() => void generateNewQuestions()}
                  disabled={generating || provider === "manual"}
                  title={
                    provider === "manual"
                      ? "Configurez un fournisseur d’IA pour créer une nouvelle série"
                      : "Générer de nouvelles questions"
                  }
                  aria-label="Générer de nouvelles questions"
                >
                  {generating ? (
                    <LoaderCircle size={15} className="spin" />
                  ) : (
                    <Sparkles size={15} />
                  )}
                </button>
              )}
              {!result && !stopped && (
                <button
                  type="button"
                  className="lesson-quiz-stop"
                  onClick={() => setStopped(true)}
                  title="Arrêter le test"
                  aria-label="Arrêter le test"
                >
                  <Pause size={15} />
                </button>
              )}
            </div>
          </div>
          <div
            className="lesson-quiz-progress"
            role="progressbar"
            aria-label="Progression dans le quiz"
            aria-valuemin={0}
            aria-valuemax={activeQuestions.length}
            aria-valuenow={result ? activeQuestions.length : index + 1}
          >
            <span
              style={{
                width: `${result ? 100 : ((index + 1) / activeQuestions.length) * 100}%`,
              }}
            />
          </div>
        </div>

        {stopped ? (
          <div className="lesson-quiz-paused">
            <span className="revision-eyebrow">TEST ARRÊTÉ</span>
            <h3>Votre progression est enregistrée.</h3>
            <p>
              Vos réponses et le temps écoulé sont conservés sur cet appareil.
              Vous pouvez reprendre là où vous vous êtes arrêté ou recommencer.
            </p>
            <div>
              <button
                type="button"
                className="button primary"
                onClick={() => setStopped(false)}
              >
                Reprendre le test
              </button>
              <button type="button" className="button" onClick={reset}>
                <RotateCcw size={14} /> Recommencer
              </button>
            </div>
          </div>
        ) : mode === "sheet" ? (
          <>
            <div className="question-map">
              {activeQuestions.map((question, questionIndex) => (
                <button
                  type="button"
                  key={question.id}
                  onClick={() => {
                    setIndex(questionIndex);
                    const el = document.getElementById(
                      `quiz-card-${question.id}`,
                    );
                    if (el)
                      el.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                  }}
                  className={`${questionIndex === index ? "current" : ""} ${answers[question.id] ? "answered" : ""} ${flags.includes(question.id) ? "flagged" : ""}`}
                >
                  {questionIndex + 1}
                </button>
              ))}
            </div>
            <div className="quiz-sheet">
              {activeQuestions.map(questionCard)}
            </div>
          </>
        ) : (
          <div className="revision-quiz-layout">
            <div>
              {questionCard(current, index)}
              <div className="revision-question-navigation">
                <button
                  type="button"
                  className="button"
                  disabled={index === 0}
                  onClick={() => setIndex((value) => value - 1)}
                >
                  <ArrowLeft size={15} /> Précédente
                </button>
                <div
                  className="revision-question-map"
                  aria-label="Navigation des questions"
                >
                  {activeQuestions.map((question, questionIndex) => {
                    const correction =
                      result?.questions.find(
                        (item) => item.id === question.id,
                      ) || coachFeedback[question.id];
                    const hasAnswer = Boolean(answers[question.id]);
                    const status = hasAnswer
                      ? correction
                        ? correction.correctOption === answers[question.id]
                          ? "correct"
                          : "incorrect"
                        : "attempted"
                      : "unattempted";
                    const flagged = flags.includes(question.id);
                    const statusLabel =
                      status === "correct"
                        ? "correcte"
                        : status === "incorrect"
                          ? "incorrecte"
                          : status === "attempted"
                            ? "répondue, correction en cours"
                            : "sans réponse";
                    return (
                      <button
                        type="button"
                        key={question.id}
                        className={`${questionIndex === index ? "current" : ""} ${status} ${flagged ? "flagged" : ""}`}
                        aria-label={`Question ${questionIndex + 1}, ${statusLabel}${flagged ? ", signalée à revoir" : ""}`}
                        onClick={() => setIndex(questionIndex)}
                      >
                        {questionIndex + 1}
                      </button>
                    );
                  })}
                </div>
                {index < activeQuestions.length - 1 ? (
                  <button
                    type="button"
                    className="button"
                    onClick={() => setIndex((value) => value + 1)}
                  >
                    Suivante <ArrowRight size={15} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="button primary"
                    disabled={busy || answered !== activeQuestions.length}
                    onClick={submit}
                  >
                    {busy ? "Correction…" : "Terminer et corriger"}
                  </button>
                )}
              </div>
            </div>
            <aside className="revision-quiz-aside">
              <span className="revision-eyebrow">VOTRE AVANCEMENT</span>
              <strong>
                {correctCount}
                <small> / {activeQuestions.length}</small>
              </strong>
              <p>réponses correctes</p>
              <div className="revision-mini-stats">
                <span>
                  Traitées <b>{answered}</b>
                </span>
                <span>
                  Restantes <b>{activeQuestions.length - answered}</b>
                </span>
              </div>
              <div className="revision-aside-note">
                <Clock3 size={16} />
                <span>
                  Vous pouvez revenir sur vos choix avant de terminer le quiz.
                </span>
              </div>
            </aside>
          </div>
        )}

        <ErrorMessage message={error} />

        {!stopped && (result || answered === 0) && (
          <div className="quiz-footer">
            {mode === "sheet" && (
              <div className="row">
                <button
                  className="button"
                  disabled={index === 0 || mode === "sheet"}
                  onClick={() => setIndex((value) => value - 1)}
                >
                  <ArrowLeft size={15} /> Précédente
                </button>
                <button
                  className="button"
                  disabled={
                    index === activeQuestions.length - 1 || mode === "sheet"
                  }
                  onClick={() => setIndex((value) => value + 1)}
                >
                  Suivante <ArrowRight size={15} />
                </button>
              </div>
            )}
            <div className="lesson-quiz-footer-actions">
              {result && (
                <button type="button" className="button" onClick={reset}>
                  <RotateCcw size={14} /> Recommencer le test
                </button>
              )}
              <button
                className="button primary"
                onClick={() => void generateNewQuestions()}
                disabled={generating || provider === "manual"}
              >
                {generating ? (
                  <>
                    <LoaderCircle size={15} className="spin" /> Génération en
                    cours…
                  </>
                ) : (
                  <>
                    <Sparkles size={15} /> Générer de nouvelles questions
                  </>
                )}
              </button>
            </div>
            {provider === "manual" && (
              <span className="small muted">
                Configurez un fournisseur d’IA dans les réglages pour créer une
                nouvelle série.
              </span>
            )}
          </div>
        )}
      </section>

      {confirmDialog}

      {/* Quiz Attempt History matching Expression Écrite */}
      <section className="panel exercise-history">
        <div className="row between">
          <div>
            <span className="eyebrow">HISTORIQUE DES ESSAIS</span>
            <h2>Vos tentatives de quiz</h2>
          </div>
          <span className="badge">
            {history.length} essai{history.length !== 1 ? "s" : ""}
          </span>
        </div>

        {!history.length ? (
          <div className="exercise-history-empty">
            <Clock3 size={20} />
            <span>
              <b>Aucun essai enregistré</b>
              <small>
                Vos résultats corrigés et les anciennes séries remplacées
                apparaîtront ici.
              </small>
            </span>
          </div>
        ) : (
          <div className="exercise-attempts">
            {history.map((attempt, attemptIndex) => {
              let parsedAnswers: Record<string, string> = {};
              let attemptQuestions: PublicQuestion[] = questions;
              let wasInterrupted = false;
              let attemptElapsedSeconds: number | null = null;
              try {
                const parsed = JSON.parse(attempt.answersJson);
                if (parsed?.answers && Array.isArray(parsed?.questions)) {
                  parsedAnswers = parsed.answers;
                  attemptQuestions = parsed.questions;
                  wasInterrupted = Boolean(parsed.interrupted);
                  attemptElapsedSeconds = Number.isInteger(
                    parsed.elapsedSeconds,
                  )
                    ? parsed.elapsedSeconds
                    : null;
                } else {
                  parsedAnswers = parsed;
                }
              } catch {}
              const answeredCount = Object.keys(parsedAnswers).length;
              const percent = Math.round(
                (attempt.score /
                  ((wasInterrupted ? answeredCount : attempt.total) || 1)) *
                  100,
              );
              const dateStr = new Date(attempt.createdAt).toLocaleDateString(
                "fr-FR",
                {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                },
              );

              return (
                <details key={attempt.id} className="exercise-attempt">
                  <summary>
                    <span className="attempt-number">
                      {history.length - attemptIndex}
                    </span>
                    <span>
                      <b>{dateStr}</b>
                      <small>
                        {wasInterrupted
                          ? `Remplacé · ${answeredCount}/${attempt.total} réponses · ${attempt.score} correcte${attempt.score === 1 ? "" : "s"}`
                          : `${attempt.score} / ${attempt.total} questions correctes (${percent} %)`}
                      </small>
                    </span>
                    <span
                      className={`attempt-score ${percent >= 70 ? "score-high" : percent >= 50 ? "score-medium" : "score-low"}`}
                    >
                      {attempt.score}
                      <small>/{attempt.total}</small>
                    </span>
                  </summary>

                  <div className="attempt-body">
                    <div
                      className={`attempt-scores ${wasInterrupted ? "interrupted" : ""}`}
                    >
                      <span>
                        <b>{attempt.score}</b>Réussite
                      </span>
                      <span>
                        <b>
                          {wasInterrupted
                            ? answeredCount - attempt.score
                            : attempt.total - attempt.score}
                        </b>
                        {wasInterrupted
                          ? "Incorrectes"
                          : `Erreur${attempt.total - attempt.score > 1 ? "s" : ""}`}
                      </span>
                      <span>
                        <b>{percent}%</b>
                        {wasInterrupted
                          ? "Sur les réponses données"
                          : "Score global"}
                      </span>
                      {wasInterrupted && (
                        <span>
                          <b>{attempt.total - answeredCount}</b>Sans réponse
                        </span>
                      )}
                    </div>

                    {wasInterrupted && attemptElapsedSeconds !== null && (
                      <p className="small muted">
                        Durée avant l’interruption :{" "}
                        {formatElapsedTime(attemptElapsedSeconds)}
                      </p>
                    )}

                    <div className="attempt-quiz-summary">
                      {attemptQuestions.map((q, qIdx) => {
                        const userAns = parsedAnswers[q.id];
                        return (
                          <div key={q.id} className="attempt-quiz-row">
                            <span className="attempt-q-num">Q{qIdx + 1}</span>
                            <span className="attempt-q-text">
                              {q.questionFrench}
                            </span>
                            <span className="attempt-q-ans">
                              Votre réponse : <b>{userAns || "Non répondu"}</b>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </section>
    </>
  ));
}
