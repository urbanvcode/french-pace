"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Lightbulb,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
} from "lucide-react";
import VoiceRecorder from "./VoiceRecorder";
import FreeFlowConversation from "./FreeFlowConversation";
import { playFrenchAudio } from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";

type SpeakingTask = {
  id: string;
  type: string;
  level: string;
  title: string;
  scenario: string;
  prepMinutes: number;
  speakMinutes: number;
  tips: string[];
  continuationTopics?: string[];
  coachActions?: Array<{ label: string; intent: string }>;
  responseStructure?: Array<{ step: string; purpose: string }>;
  openingLine?: string;
  openingSuggestions?: Array<{
    french: string;
    english?: string;
    tags: string[];
  }>;
};

type Evaluation = {
  cefrEstimated: string;
  score: number;
  verdict: string;
  strengths: string[];
  weaknesses: string[];
  connectorsUsed: string[];
  suggestedConnectors: string[];
  nativeModelResponse: string;
  pedagogicalAdvice: string;
};

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function formatMinutes(minutes: number) {
  const seconds = Math.round(minutes * 60);
  const wholeMinutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return remainingSeconds
    ? `${wholeMinutes} min ${remainingSeconds} s`
    : `${wholeMinutes} min`;
}

export default function SpeakingLessonSession({
  task,
}: {
  task: SpeakingTask;
}) {
  const { provider } = useAIProvider();
  const [transcript, setTranscript] = useState("");
  const [durationSec, setDurationSec] = useState(0);
  const [remaining, setRemaining] = useState(task.prepMinutes * 60);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [playingModel, setPlayingModel] = useState(false);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [timerStarted, setTimerStarted] = useState(false);
  const [timerActive, setTimerActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [conversationEnded, setConversationEnded] = useState(false);
  const isInteractive =
    !task.type.includes("Tâche 3") && !task.type.includes("opinion");
  const targetSeconds = Math.round(task.speakMinutes * 60);
  const overtimeSeconds = Math.max(0, elapsedSeconds - targetSeconds);

  useEffect(() => {
    if (!running || remaining <= 0) {
      if (remaining <= 0) setRunning(false);
      return;
    }
    const timer = window.setTimeout(
      () => setRemaining((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [running, remaining]);

  useEffect(() => {
    if (!timerEnabled || !timerActive) return;
    const timer = window.setInterval(
      () => setElapsedSeconds((value) => value + 1),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [timerEnabled, timerActive]);

  function startSoftTimer() {
    setTimerStarted(true);
    setTimerActive(true);
    setConversationEnded(false);
  }

  function finishSoftTimer(finalSeconds?: number) {
    if (typeof finalSeconds === "number") setElapsedSeconds(finalSeconds);
    setTimerActive(false);
    setConversationEnded(true);
  }

  async function evaluate() {
    if (transcript.trim().length < 5) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/speaking/evaluate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          promptId: task.id,
          taskTitle: task.title,
          taskPrompt: task.scenario,
          transcript,
          durationSec,
          targetLevel: task.level,
          provider,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "L’évaluation a échoué.");
      setEvaluation(result.evaluation);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "L’évaluation a échoué.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function listenToModel() {
    if (!evaluation || playingModel) return;
    setPlayingModel(true);
    await playFrenchAudio(evaluation.nativeModelResponse, {
      source: { title: "Réponse modèle" },
      onEnded: () => setPlayingModel(false),
      onError: () => setPlayingModel(false),
    });
  }

  return formatQuotedNodes((
    <main className="speaking-lesson-workspace">
      <header className="speaking-lesson-heading">
        <div>
          <Link href="/lessons" className="speaking-lesson-back">
            <ArrowLeft size={15} /> Votre bibliothèque
          </Link>
          <div className="speaking-lesson-kicker">
            <span>{task.type}</span>
            <span>{task.level}</span>
            <span>Leçon enregistrée</span>
          </div>
          <h1>{task.title}</h1>
          <p>
            Une mise en situation conçue pour vous faire pratiquer avec méthode,
            à votre niveau.
          </p>
        </div>
        <div className="speaking-lesson-duration">
          <Clock3 size={17} />
          <span>
            <b>{formatMinutes(task.prepMinutes)}</b>
            <small>préparation</small>
          </span>
          <i />
          <span>
            <b>{formatMinutes(task.speakMinutes)}</b>
            <small>expression</small>
          </span>
        </div>
      </header>

      <div className="speaking-lesson-grid">
        <section className="speaking-lesson-main">
          <article className="speaking-task-card">
            <div className="speaking-card-label">
              <span className="speaking-step-number">01</span>
              <div>
                <span className="eyebrow">VOTRE MISE EN SITUATION</span>
                <h2>Lisez la consigne, puis prenez la parole.</h2>
              </div>
            </div>
            <p>{task.scenario}</p>
          </article>

          {isInteractive ? (
            <article className="speaking-recorder-card speaking-roleplay-card">
              <div className="speaking-practice-heading">
                <div className="speaking-card-label">
                  <span className="speaking-step-number">02</span>
                  <div>
                    <span className="eyebrow">À VOUS DE JOUER</span>
                    <h2>Échangez avec votre interlocuteur</h2>
                  </div>
                </div>
                <div
                  className={`speaking-practice-timer ${overtimeSeconds > 0 && timerEnabled ? "overtime" : ""}`}
                >
                  <div className="speaking-practice-timer-readout">
                    <span>Temps de parole</span>
                    {timerEnabled ? (
                      <strong aria-live="polite">
                        {formatTime(elapsedSeconds)}
                      </strong>
                    ) : (
                      <strong className="timer-paused">Désactivé</strong>
                    )}
                    <small>
                      {timerEnabled
                        ? overtimeSeconds > 0
                          ? `+ ${formatTime(overtimeSeconds)} au-delà de l’objectif`
                          : `Objectif : ${formatMinutes(task.speakMinutes)} · vous pouvez continuer ensuite`
                        : "Votre pratique n’est pas chronométrée."}
                    </small>
                  </div>
                  <div className="speaking-practice-timer-actions">
                    <button
                      type="button"
                      className="speaking-timer-toggle"
                      aria-pressed={timerEnabled}
                      onClick={() => setTimerEnabled((enabled) => !enabled)}
                    >
                      <Timer size={15} />
                      {timerEnabled ? "Minuteur activé" : "Activer le minuteur"}
                    </button>
                    {timerStarted && !conversationEnded && (
                      <button
                        type="button"
                        className="button small"
                        onClick={() => finishSoftTimer()}
                      >
                        <CheckCircle2 size={14} /> Terminer
                      </button>
                    )}
                    {conversationEnded && (
                      <button
                        type="button"
                        className="button small"
                        onClick={() => {
                          setConversationEnded(false);
                          setTimerActive(timerEnabled);
                        }}
                      >
                        <RotateCcw size={14} /> Reprendre
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {conversationEnded ? (
                <div className="speaking-session-summary">
                  <CheckCircle2 size={19} />
                  <div>
                    <b>Séance terminée · {formatTime(elapsedSeconds)}</b>
                    <span>
                      {overtimeSeconds > 0 && timerEnabled
                        ? `Vous avez dépassé le temps conseillé de ${formatTime(overtimeSeconds)}.`
                        : timerEnabled
                          ? "Vous avez terminé dans le temps conseillé."
                          : "Votre échange est terminé."}
                    </span>
                  </div>
                </div>
              ) : (
                <FreeFlowConversation
                  key={task.id}
                  targetLevel={task.level}
                  guidedLesson={{
                    promptId: task.id,
                    title: task.title,
                    scenario: task.scenario,
                    taskType: task.type,
                    level: task.level,
                    tips: task.tips,
                    continuationTopics: task.continuationTopics,
                    coachActions: task.coachActions,
                    responseStructure: task.responseStructure,
                    openingLine: task.openingLine,
                    openingSuggestions: task.openingSuggestions,
                  }}
                  onConversationStarted={startSoftTimer}
                  onConversationEnded={finishSoftTimer}
                />
              )}
            </article>
          ) : (
            <article className="speaking-recorder-card">
              <div className="speaking-practice-heading">
                <div className="speaking-card-label">
                  <span className="speaking-step-number">02</span>
                  <div>
                    <span className="eyebrow">À VOUS DE JOUER</span>
                    <h2>Enregistrez ou écrivez votre réponse</h2>
                  </div>
                </div>
                <div
                  className={`speaking-practice-timer ${overtimeSeconds > 0 && timerEnabled ? "overtime" : ""}`}
                >
                  <div className="speaking-practice-timer-readout">
                    <span>Temps de parole</span>
                    {timerEnabled ? (
                      <strong aria-live="polite">
                        {formatTime(elapsedSeconds)}
                      </strong>
                    ) : (
                      <strong className="timer-paused">Désactivé</strong>
                    )}
                    <small>
                      {timerEnabled
                        ? overtimeSeconds > 0
                          ? `+ ${formatTime(overtimeSeconds)} au-delà de l’objectif`
                          : `Objectif : ${formatMinutes(task.speakMinutes)} · vous pouvez continuer ensuite`
                        : "Votre pratique n’est pas chronométrée."}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="speaking-timer-toggle"
                    aria-pressed={timerEnabled}
                    onClick={() => setTimerEnabled((enabled) => !enabled)}
                  >
                    <Timer size={15} />
                    {timerEnabled ? "Minuteur activé" : "Activer le minuteur"}
                  </button>
                </div>
              </div>
              <VoiceRecorder
                onRecordingStarted={startSoftTimer}
                onTranscriptionComplete={(text, duration) => {
                  setTranscript(text);
                  setDurationSec(duration);
                  setEvaluation(null);
                  finishSoftTimer(duration);
                }}
                language="fr-FR"
                maxDurationSec={3600}
              />
              <label className="speaking-transcript-field">
                <span>Transcription à évaluer</span>
                <textarea
                  value={transcript}
                  onChange={(event) => {
                    setTranscript(event.target.value);
                    setEvaluation(null);
                  }}
                  rows={5}
                  placeholder="Votre transcription apparaîtra ici. Vous pouvez aussi écrire votre réponse…"
                />
              </label>
              <div className="speaking-submit-row">
                <span>
                  {durationSec > 0
                    ? `${durationSec} secondes enregistrées`
                    : "Votre réponse est enregistrée dans cette leçon après l’évaluation."}
                </span>
                <button
                  type="button"
                  className="button primary"
                  disabled={busy || transcript.trim().length < 5}
                  onClick={() => void evaluate()}
                >
                  <Sparkles size={16} />
                  {busy ? "Analyse en cours…" : "Évaluer ma réponse"}
                </button>
              </div>
              {error && (
                <p role="alert" className="speaking-session-error">
                  {error}
                </p>
              )}
            </article>
          )}

          {evaluation && (
            <article className="speaking-evaluation-card">
              <div className="speaking-evaluation-heading">
                <div>
                  <span className="eyebrow">VOTRE RETOUR PERSONNALISÉ</span>
                  <h2>Une étape de plus vers l’aisance.</h2>
                </div>
                <div className="speaking-score">
                  <b>
                    {evaluation.score}
                    <small>/10</small>
                  </b>
                  <span>{evaluation.cefrEstimated} · contenu estimé</span>
                </div>
              </div>
              <p className="speaking-verdict">{evaluation.verdict}</p>
              <p className="small muted">Retour sur la transcription · score pédagogique /10. La prononciation et le niveau oral global ne sont pas évalués ici.</p>
              <div className="speaking-feedback-columns">
                <div>
                  <h3>
                    <CheckCircle2 size={16} /> Points forts
                  </h3>
                  {evaluation.strengths.map((item, index) => (
                    <p key={index}>{item}</p>
                  ))}
                </div>
                <div>
                  <h3>
                    <Lightbulb size={16} /> À travailler
                  </h3>
                  {evaluation.weaknesses.map((item, index) => (
                    <p key={index}>{item}</p>
                  ))}
                </div>
              </div>
              {evaluation.suggestedConnectors.length > 0 && (
                <div className="speaking-connector-line">
                  <b>À réutiliser :</b>
                  {evaluation.suggestedConnectors.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </div>
              )}
              <div className="speaking-model-answer">
                <div>
                  <span className="eyebrow">EXEMPLE NATUREL</span>
                  <button
                    className="button small"
                    type="button"
                    onClick={() => void listenToModel()}
                  >
                    <Volume2 size={14} />
                    {playingModel ? "Lecture…" : "Écouter"}
                  </button>
                </div>
                <p>« {evaluation.nativeModelResponse} »</p>
                <small>{evaluation.pedagogicalAdvice}</small>
              </div>
            </article>
          )}
        </section>

        <aside className="speaking-lesson-aside">
          {task.prepMinutes > 0 && (
            <section className="speaking-timer-card">
              <div className="speaking-aside-title">
                <span>
                  <Clock3 size={17} />
                </span>
                <div>
                  <span className="eyebrow">TEMPS DE PRÉPARATION</span>
                  <h2>Préparez vos idées</h2>
                </div>
              </div>
              <div className="speaking-timer-display" aria-live="polite">
                {formatTime(remaining)}
              </div>
              <p>Repérez votre objectif, deux idées et un exemple concret.</p>
              <div className="speaking-timer-actions">
                <button
                  type="button"
                  className="button primary"
                  onClick={() => setRunning((value) => !value)}
                >
                  {running ? <Pause size={14} /> : <Play size={14} />}
                  {running ? "Pause" : "Démarrer"}
                </button>
                <button
                  type="button"
                  className="button"
                  aria-label="Réinitialiser le minuteur"
                  onClick={() => {
                    setRunning(false);
                    setRemaining(task.prepMinutes * 60);
                  }}
                >
                  <RotateCcw size={15} />
                </button>
              </div>
            </section>
          )}
          <div className="speaking-lesson-next">
            <Mic size={17} />
            <p>
              Parlez naturellement. Le but est de progresser, pas d’être parfait
              dès le premier essai.
            </p>
          </div>
        </aside>
      </div>
    </main>
  ));
}
