"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import { useState, useEffect } from "react";
import {
  Clock,
  Mic,
  Sparkles,
  Volume2,
  CheckCircle2,
  AlertCircle,
  Play,
  RotateCcw,
  BookOpen,
  Award,
  ChevronRight,
  VolumeX,
} from "lucide-react";
import VoiceRecorder from "./VoiceRecorder";
import { playFrenchAudio, stopFrenchAudio } from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";
import { serviceError } from "@/lib/service-error";

export interface OralTaskItem {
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
}

const DEFAULT_TASKS: OralTaskItem[] = [
  {
    id: "tef-sectionB-covoiturage",
    type: "TEF Section B",
    level: "B2",
    title: "Convaincre un ami d'adopter le covoiturage",
    scenario:
      "Votre collègue prend sa voiture seul chaque jour. Vous souhaitez le convaincre d'organiser un covoiturage régulier avec vous et d'autres collègues. Répondez à ses doutes (horaires, flexibilité, confort) et mettez en avant les bénéfices économiques et écologiques.",
    prepMinutes: 0,
    speakMinutes: 10,
    tips: [
      "Utilisez des formules engageantes : 'Et si on essayait ?', 'Tu ne trouves pas que...'",
      "Anticipez ses objections avec des connecteurs de concession : 'Certes... néanmoins...'",
      "Proposez une période d'essai concrète : 'Testons pendant deux semaines pour voir.'",
    ],
  },
  {
    id: "tef-secA-logement",
    type: "TEF Section A",
    level: "B1",
    title: "Obtenir des informations sur une location",
    scenario:
      "Vous avez lu une petite annonce pour la location d'un studio à Montréal. Vous téléphonez au propriétaire pour poser des questions précises sur le loyer, les charges incluses, les transports à proximité, la disponibilité et les conditions du bail.",
    prepMinutes: 0,
    speakMinutes: 5,
    tips: [
      "Posez au moins 8 à 10 questions variées (inversion, 'est-ce que', intonation).",
      "Variez le lexique : 'charges comprises', 'bail renouvelable', 'proximité du métro'.",
      "Maintenez une formule de politesse formelle au début et à la fin de l'appel.",
    ],
  },
  {
    id: "tcf-task3-teletravail",
    type: "TCF Tâche 3",
    level: "B2",
    title: "Le télétravail intégral : progrès ou danger ?",
    scenario:
      "Certaines entreprises ont fait le choix du télétravail à 100%. Présentez le sujet, puis exprimez votre point de vue argumenté sur les conséquences pour la cohésion sociale et la santé des salariés.",
    prepMinutes: 0,
    speakMinutes: 4.5,
    tips: [
      "Structurez rigoureusement : Introduction -> Thèse -> Antithèse -> Synthèse personnelle.",
      "Mobilisez des connecteurs logiques de haut niveau : 'D'un côté... de l'autre', 'Force est de constater', 'En définitive'.",
      "Donnez des exemples vécus ou sociétaux concrets.",
    ],
    responseStructure: [
      {
        step: "Présenter votre position",
        purpose:
          "Répondez clairement à la question et annoncez votre avis en une phrase.",
      },
      {
        step: "Développer une raison",
        purpose:
          "Expliquez la cause ou le bénéfice principal qui soutient votre opinion.",
      },
      {
        step: "Donner un exemple précis",
        purpose:
          "Illustrez votre idée avec une expérience ou une situation concrète.",
      },
      {
        step: "Ajouter une nuance",
        purpose:
          "Reconnaissez une limite ou un autre point de vue avant d'expliquer votre préférence.",
      },
      {
        step: "Conclure votre réponse",
        purpose:
          "Résumez votre position et reliez-la à l'idée principale sans répéter tout le paragraphe.",
      },
    ],
  },
];

interface OralEvaluation {
  cefrEstimated: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  score: number;
  verdict: string;
  strengths: string[];
  weaknesses: string[];
  connectorsUsed: string[];
  suggestedConnectors: string[];
  errors: Array<{
    original: string;
    corrected: string;
    type: string;
    explanation: string;
    tip?: string;
  }>;
  nativeModelResponse: string;
  pedagogicalAdvice: string;
}

export default function GuidedSpeakingLesson({
  tasks = DEFAULT_TASKS,
  initialTaskId,
}: {
  tasks?: OralTaskItem[];
  initialTaskId?: string;
}) {
  const { provider } = useAIProvider();
  const [selectedTask, setSelectedTask] = useState<OralTaskItem>(() => {
    if (initialTaskId) {
      const match = tasks.find((t) => t.id === initialTaskId);
      if (match) return match;
    }
    return tasks[0] || DEFAULT_TASKS[0];
  });

  const [transcript, setTranscript] = useState("");
  const [durationSec, setDurationSec] = useState(0);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<OralEvaluation | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [isPlayingModel, setIsPlayingModel] = useState(false);

  // Preparation Timer
  const [prepSecondsLeft, setPrepSecondsLeft] = useState(
    selectedTask.prepMinutes * 60,
  );
  const [isPrepRunning, setIsPrepRunning] = useState(false);

  useEffect(() => {
    setPrepSecondsLeft(selectedTask.prepMinutes * 60);
    setIsPrepRunning(false);
    setTranscript("");
    setEvaluation(null);
    setEvalError(null);
  }, [selectedTask]);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isPrepRunning && prepSecondsLeft > 0) {
      interval = setInterval(() => {
        setPrepSecondsLeft((prev) => prev - 1);
      }, 1000);
    } else if (prepSecondsLeft === 0) {
      setIsPrepRunning(false);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isPrepRunning, prepSecondsLeft]);

  const handleTranscriptionComplete = (text: string, duration: number) => {
    setTranscript(text);
    setDurationSec(duration);
    setEvaluation(null);
    setEvalError(null);
  };

  const evaluateSpeaking = async () => {
    if (!transcript.trim()) return;
    setIsEvaluating(true);
    setEvalError(null);

    try {
      const res = await fetch("/api/speaking/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptId: selectedTask.id,
          taskTitle: selectedTask.title,
          taskPrompt: selectedTask.scenario,
          transcript,
          durationSec,
          targetLevel: selectedTask.level,
          provider: provider !== "manual" ? provider : "gemini",
        }),
      });

      if (!res.ok) {
        throw new Error(serviceError("", res.status));
      }

      const data = await res.json();
      if (data.evaluation) {
        setEvaluation(data.evaluation);
      } else {
        throw new Error("Réponse d'évaluation invalide");
      }
    } catch (err) {
      console.error("[Speaking Eval Error]", err);
      setEvalError(
        err instanceof Error ? err.message : "Échec de l'évaluation",
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const listenToModel = async () => {
    if (!evaluation?.nativeModelResponse) return;
    if (isPlayingModel) {
      stopFrenchAudio();
      setIsPlayingModel(false);
      return;
    }
    setIsPlayingModel(true);
    try {
      await playFrenchAudio(evaluation.nativeModelResponse, {
        source: { title: "Réponse modèle" },
        onEnded: () => setIsPlayingModel(false),
        onError: () => setIsPlayingModel(false),
      });
    } catch {
      setIsPlayingModel(false);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return formatQuotedNodes((
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1.35fr",
        gap: "1.5rem",
      }}
    >
      {/* Left Column: Task Selection & Guidelines */}
      <div className="stack" style={{ gap: "1rem" }}>
        <div className="panel stack" style={{ gap: "0.85rem" }}>
          <span className="eyebrow">1. CHOISIR LE SUJET D&apos;ÉPREUVE</span>
          <div className="stack" style={{ gap: "0.6rem" }}>
            {tasks.map((t) => {
              const isSelected = selectedTask.id === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedTask(t)}
                  style={{
                    padding: "0.85rem 1rem",
                    borderRadius: "8px",
                    border: `1.5px solid ${isSelected ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"}`,
                    background: isSelected
                      ? "var(--accent-soft, #f5f5ff)"
                      : "var(--surface, #fff)",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div
                    className="row between align-center"
                    style={{ marginBottom: "0.25rem" }}
                  >
                    <span className="badge small">{t.type}</span>
                    <span className="badge small accent">{t.level}</span>
                  </div>
                  <span
                    style={{
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      display: "block",
                    }}
                  >
                    {t.title}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scenario Details */}
        <div className="panel stack" style={{ gap: "0.85rem" }}>
          <div className="row between align-center">
            <span className="eyebrow">CONSIGNE & SITUATION</span>
            <div className="row gap-sm small muted">
              <span className="row align-center gap-xs">
                <Clock size={13} /> Prépa: {selectedTask.prepMinutes} min
              </span>
              <span className="row align-center gap-xs">
                <Mic size={13} /> Parole: {selectedTask.speakMinutes} min
              </span>
            </div>
          </div>

          <p style={{ lineHeight: 1.5, margin: 0, fontSize: "0.95rem" }}>
            {selectedTask.scenario}
          </p>

          {/* Prep Timer Widget */}
          <div
            style={{
              padding: "0.85rem 1rem",
              borderRadius: "8px",
              background: "var(--surface-sunken, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <span
                className="small muted"
                style={{ display: "block", fontSize: "0.75rem" }}
              >
                Minuteur de préparation officiel
              </span>
              <b
                style={{
                  fontSize: "1.2rem",
                  color: prepSecondsLeft === 0 ? "#dc2626" : "inherit",
                }}
              >
                {formatTime(prepSecondsLeft)}
              </b>
            </div>

            <div className="row gap-xs">
              <button
                type="button"
                className="button small"
                onClick={() => setIsPrepRunning((v) => !v)}
              >
                {isPrepRunning ? (
                  "Pause"
                ) : (
                  <>
                    <Play size={13} /> Lancer prépa
                  </>
                )}
              </button>
              <button
                type="button"
                className="button small ghost"
                onClick={() => {
                  setIsPrepRunning(false);
                  setPrepSecondsLeft(selectedTask.prepMinutes * 60);
                }}
                title="Réinitialiser"
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          <div
            style={{
              padding: "0.75rem",
              borderRadius: "6px",
              background: "var(--surface-sunken, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
            }}
          >
            <span
              style={{
                fontWeight: 600,
                fontSize: "0.85rem",
                display: "block",
                marginBottom: 4,
              }}
            >
              Conseils clés de l&apos;examinateur :
            </span>
            <ul
              style={{
                margin: 0,
                paddingLeft: "1.2rem",
                fontSize: "0.85rem",
                lineHeight: 1.4,
              }}
            >
              {selectedTask.tips.map((tip, idx) => (
                <li key={idx} style={{ marginBottom: 2 }}>
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Right Column: Voice Recording, Live Transcript & Evaluation */}
      <div className="stack" style={{ gap: "1rem" }}>
        {/* Voice Recorder Component */}
        <div className="panel stack" style={{ gap: "0.85rem" }}>
          <span className="eyebrow">2. ENREGISTREMENT & ANALYSE VOCALE</span>
          <VoiceRecorder
            onTranscriptionComplete={handleTranscriptionComplete}
            language="fr-FR"
            maxDurationSec={selectedTask.speakMinutes * 60}
          />
        </div>

        {/* Transcript Preview */}
        {transcript && (
          <div className="panel stack" style={{ gap: "0.85rem" }}>
            <div className="row between align-center">
              <span className="eyebrow">
                3. TRANSCRIPTION EXACTE (NEMOTRON 3.5)
              </span>
              <span className="small muted">
                {durationSec} secondes enregistrées
              </span>
            </div>

            <textarea
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              rows={4}
              style={{
                width: "100%",
                padding: "0.75rem",
                borderRadius: "6px",
                border: "1px solid var(--border, #e2e8f0)",
                fontFamily: "inherit",
                fontSize: "0.95rem",
                lineHeight: 1.5,
                resize: "vertical",
              }}
            />

            <button
              type="button"
              disabled={isEvaluating}
              onClick={evaluateSpeaking}
              className="button primary"
              style={{
                alignSelf: "flex-start",
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              <Sparkles size={16} />
              {isEvaluating
                ? "Évaluation TCF/TEF en cours..."
                : "Évaluer mon oral avec l'IA →"}
            </button>

            {evalError && <p className="small error">{evalError}</p>}
          </div>
        )}

        {/* Evaluation Results */}
        {evaluation && (
          <div
            className="panel stack"
            style={{
              gap: "1.25rem",
              border: "2px solid var(--accent, #6366f1)",
              background: "var(--surface, #fff)",
            }}
          >
            <div
              className="row between align-center"
              style={{ flexWrap: "wrap", gap: "0.5rem" }}
            >
              <div>
                <span className="eyebrow">
                  BILAN D&apos;ÉVALUATION OFFICIEL
                </span>
                <h3 style={{ margin: "2px 0 0 0" }}>
                  Résultats de la prestation orale
                </h3>
              </div>

              <div className="row gap-sm align-center">
                <div
                  style={{
                    padding: "0.4rem 0.8rem",
                    borderRadius: "6px",
                    background: "var(--accent-soft, #f5f5ff)",
                    border: "1px solid var(--accent, #6366f1)",
                    textAlign: "center",
                  }}
                >
                  <span
                    className="small muted"
                    style={{ display: "block", fontSize: "0.7rem" }}
                  >
                    Niveau Démontré
                  </span>
                  <b
                    style={{
                      fontSize: "1.25rem",
                      color: "var(--accent, #6366f1)",
                    }}
                  >
                    {evaluation.cefrEstimated} · contenu estimé
                  </b>
                </div>

                <div
                  style={{
                    padding: "0.4rem 0.8rem",
                    borderRadius: "6px",
                    background: "var(--soft)",
                    border: "1px solid var(--green)",
                    textAlign: "center",
                  }}
                >
                  <span
                    className="small muted"
                    style={{ display: "block", fontSize: "0.7rem" }}
                  >
                    Score
                  </span>
                  <b style={{ fontSize: "1.25rem", color: "var(--green)" }}>
                    {evaluation.score} / 10
                  </b>
                </div>
              </div>
            </div>

            <p style={{ fontStyle: "italic", margin: 0, lineHeight: 1.4 }}>
              {evaluation.verdict}
            </p>

            {/* Strengths & Weaknesses */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "0.85rem",
              }}
            >
              <div
                style={{
                  padding: "0.75rem",
                  borderRadius: "6px",
                  background: "var(--soft)",
                  border: "1px solid var(--green)",
                }}
              >
                <span
                  style={{
                    fontWeight: 600,
                    color: "var(--green)",
                    fontSize: "0.85rem",
                  }}
                >
                  ✓ Points forts :
                </span>
                <ul
                  style={{
                    margin: "4px 0 0 0",
                    paddingLeft: "1.1rem",
                    fontSize: "0.8rem",
                  }}
                >
                  {evaluation.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div
                style={{
                  padding: "0.75rem",
                  borderRadius: "6px",
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                }}
              >
                <span
                  style={{
                    fontWeight: 600,
                    color: "#dc2626",
                    fontSize: "0.85rem",
                  }}
                >
                  ⚠ Axes de progrès :
                </span>
                <ul
                  style={{
                    margin: "4px 0 0 0",
                    paddingLeft: "1.1rem",
                    fontSize: "0.8rem",
                  }}
                >
                  {evaluation.weaknesses.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Connectors */}
            <div>
              <span
                style={{
                  fontWeight: 600,
                  fontSize: "0.85rem",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Connecteurs logiques observés :
              </span>
              <div className="row gap-xs" style={{ flexWrap: "wrap" }}>
                {evaluation.connectorsUsed.length > 0 ? (
                  evaluation.connectorsUsed.map((c, i) => (
                    <span
                      key={i}
                      className="badge small"
                      style={{ background: "#e0e7ff", color: "#3730a3" }}
                    >
                      {c}
                    </span>
                  ))
                ) : (
                  <span className="small muted">
                    Aucun connecteur formel détecté.
                  </span>
                )}
              </div>
            </div>

            {/* Native Model Response */}
            <div
              style={{
                padding: "1rem",
                borderRadius: "8px",
                background: "var(--surface-sunken, #f8fafc)",
                border: "1px solid var(--border, #e2e8f0)",
              }}
            >
              <div
                className="row between align-center"
                style={{ marginBottom: "0.5rem" }}
              >
                <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                  Exemple de réponse modèle (Natif) :
                </span>
                <button
                  type="button"
                  onClick={listenToModel}
                  className="button small ghost"
                  style={{ display: "flex", alignItems: "center", gap: 4 }}
                >
                  {isPlayingModel ? (
                    <VolumeX size={14} className="accent" />
                  ) : (
                    <Volume2 size={14} className="accent" />
                  )}
                  {isPlayingModel
                    ? "Arrêter la lecture"
                    : "Écouter le modèle"}
                </button>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.9rem",
                  lineHeight: 1.5,
                  color: "var(--text-secondary, #334155)",
                }}
              >
                « {evaluation.nativeModelResponse} »
              </p>
            </div>

            {/* Pedagogical tip */}
            <div
              style={{
                padding: "0.75rem 1rem",
                borderRadius: "6px",
                background: "#fffbeb",
                border: "1px solid #fde68a",
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  color: "#b45309",
                  fontSize: "0.85rem",
                }}
              >
                💡 Conseil Stratégique :
              </span>
              <p
                style={{
                  margin: "2px 0 0 0",
                  fontSize: "0.85rem",
                  color: "#92400e",
                }}
              >
                {evaluation.pedagogicalAdvice}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  ));
}
