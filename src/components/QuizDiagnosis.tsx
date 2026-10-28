"use client";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Lightbulb,
  LoaderCircle,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { post } from "./ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { withSessionAI, sessionAIKey } from "@/lib/session-ai-cache";
import {
  QUIZ_DIAGNOSIS_VERSION,
  type QuizDiagnosis as Diagnosis,
} from "@/lib/quiz-diagnosis";
import GrammarUsageText from "./grammar/GrammarUsageText";
import s from "./PracticeRunner.module.css";

export default function QuizDiagnosis({
  sessionId,
  questionId,
  attemptId,
  questionRevision,
  choice,
  responseText,
  studio,
  labSession,
}: {
  sessionId: string;
  questionId: string;
  attemptId?: string;
  questionRevision?: string;
  choice: number | null;
  responseText: string;
  studio?: { studioLessonId: string; format: string };
  labSession?: boolean;
}) {
  const { provider, ready } = useAIProvider();
  const [result, setResult] = useState<Diagnosis | null>(null),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const sequence = useRef(0);
  const identity = JSON.stringify([
    sessionId,
    questionId,
    attemptId,
    questionRevision,
    choice,
    responseText,
  ]);
  useEffect(() => {
    sequence.current++;
    setResult(null);
    setOpen(false);
    setBusy(false);
    setError("");
  }, [identity]);
  async function explain() {
    if (!ready) return;
    if (result) {
      setOpen((v) => !v);
      return;
    }
    const version = ++sequence.current;
    setBusy(true);
    setError("");
    setOpen(true);
    try {
      const data = await withSessionAI<{ diagnosis: Diagnosis }>(
        sessionAIKey(QUIZ_DIAGNOSIS_VERSION, identity, provider),
        () =>
          post("/api/practice/diagnosis", {
            sessionId,
            questionId,
            attemptId,
            questionRevision,
            answer: choice !== null && choice >= 0 ? choice : undefined,
            responseText: responseText || undefined,
            provider,
            studio,
            labSession,
          }),
      );
      if (sequence.current === version) setResult(data.diagnosis);
    } catch (cause) {
      if (sequence.current === version)
        setError(
          cause instanceof Error
            ? /API_KEY|\.env|sign-in|connexion automatique/i.test(cause.message)
              ? "Connectez un compte IA dans Réglages pour obtenir une explication. La correction validée reste disponible."
              : /503|UNAVAILABLE|high demand|429|rate.limit/i.test(
                    cause.message,
                  )
                ? "Le service IA est momentanément occupé. Réessayez dans un instant ; la correction validée reste disponible."
                : cause.message
            : "Explication indisponible. La correction validée reste disponible.",
        );
    } finally {
      if (sequence.current === version) setBusy(false);
    }
  }
  return (
    <div className={s.aiDiagnosis}>
      <button
        type="button"
        className={s.diagnosisTrigger}
        disabled={busy || !ready}
        aria-expanded={open}
        onClick={() => void explain()}
      >
        {busy ? (
          <LoaderCircle size={16} className={s.spinning} />
        ) : (
          <Sparkles size={16} />
        )}
        <span>
          {busy
            ? "Explication en cours…"
            : error
              ? "Réessayer l’explication"
              : "Comprendre ma réponse"}
        </span>
        <small>IA</small>
        {result && <ChevronDown size={14} />}
      </button>
      {open && (
        <div className={s.diagnosisBody} aria-live="polite">
          {busy && (
            <p>
              Le tuteur examine votre réponse et la règle de cette question.
            </p>
          )}
          {error && (
            <div role="alert">
              <p>{error}</p>
              <small>
                Votre résultat n’a pas changé. Vous pouvez utiliser la
                correction ci-dessus.
              </small>
              <button type="button" onClick={() => void explain()}>
                <RefreshCw size={14} />
                Réessayer
              </button>
            </div>
          )}
          {result && (
            <>
              <span className={s.aiLabel}>
                <Sparkles size={13} />
                Explication personnalisée par IA
              </span>
              {result.status === "question_needs_review" && (
                <p className={s.reviewFlag}>
                  <Lightbulb size={16} />
                  Cette question mérite une vérification. Le score n’a pas été
                  modifié.
                </p>
              )}
              <p>
                <GrammarUsageText text={result.diagnosis} />
              </p>
              <div>
                <h4>La règle utile</h4>
                <p>
                  <GrammarUsageText text={result.rule} />
                </p>
              </div>
              <ul>
                {result.evidence.map((e) => (
                  <li key={e}>
                    <GrammarUsageText text={e} />
                  </li>
                ))}
              </ul>
              {result.minimalChange && (
                <div className={s.minimalChange}>
                  <span>{result.minimalChange.before}</span>
                  <span aria-hidden="true">→</span>
                  <strong>{result.minimalChange.after}</strong>
                  <p>{result.minimalChange.reason}</p>
                </div>
              )}
              <div>
                <h4>Pour le prochain essai</h4>
                <p>
                  <GrammarUsageText text={result.nextStep} />
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
