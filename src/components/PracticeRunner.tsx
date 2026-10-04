"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Languages,
  Lightbulb,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { post, ErrorMessage } from "./ui";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
type PublicQuestion = {
  id: string;
  questionType?: string;
  question: string;
  questionEnglish?: string;
  options: string[];
  optionsEnglish?: string[];
};
type Feedback = {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  explanationEnglish?: string;
  score: number;
  answered: number;
  total: number;
};
const questionTypeLabels: Record<string, string> = {
  phrase_completion: "Phrase à compléter",
  form_choice: "Choix de forme",
  sentence_correction: "Corriger la phrase",
  error_detection: "Repérer l’erreur",
  transformation: "Reformulation",
  dialogue_completion: "Dialogue",
  contrast_choice: "Choisir entre deux formes",
  agreement_check: "Accord",
  pronoun_choice: "Pronom",
  preposition_choice: "Préposition",
  contextual_use: "En contexte",
};
export default function PracticeRunner({
  kind,
  reference,
  exerciseSetId,
  label = "Commencer le quiz",
}: {
  kind: "vocabulary" | "grammar";
  reference?: string;
  exerciseSetId?: string;
  label?: string;
}) {
  const router = useRouter();
  const [session, setSession] = useState<{
      id: string;
      questions: PublicQuestion[];
    } | null>(null),
    [index, setIndex] = useState(0),
    [choice, setChoice] = useState<number | null>(null),
    [feedback, setFeedback] = useState<Feedback | null>(null),
    [recorded, setRecorded] = useState<
      Record<string, { choice: number; feedback: Feedback }>
    >({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [finished, setFinished] = useState(false),
    [showEnglish, setShowEnglish] = useState(false);
  async function start() {
    setBusy(true);
    setError("");
    try {
      setSession(
        await post("/api/practice", {
          action: "start",
          kind,
          reference,
          exerciseSetId,
        }),
      );
      setIndex(0);
      setChoice(null);
      setFeedback(null);
      setRecorded({});
      setFinished(false);
      setShowEnglish(false);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible de démarrer le quiz.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function check(answer = choice) {
    if (!session || answer === null || feedback || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await post<Feedback>("/api/practice", {
        action: "answer",
        sessionId: session.id,
        questionId: session.questions[index].id,
        answer,
      });
      const questionId = session.questions[index].id;
      setFeedback(result);
      setRecorded((current) => ({
        ...current,
        [questionId]: { choice: answer, feedback: result },
      }));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible de vérifier la réponse.",
      );
    } finally {
      setBusy(false);
    }
  }
  function chooseOption(optionIndex: number) {
    setChoice(optionIndex);
    if (kind === "grammar") void check(optionIndex);
  }
  function next() {
    if (!session) return;
    if (index === session.questions.length - 1) {
      const firstUnanswered = session.questions.findIndex(
        (item) => !recorded[item.id],
      );
      if (firstUnanswered >= 0) {
        goTo(firstUnanswered);
        return;
      }
      setFinished(true);
      router.refresh();
    } else {
      goTo(index + 1);
    }
  }
  function goTo(targetIndex: number) {
    if (!session || targetIndex < 0 || targetIndex >= session.questions.length)
      return;
    const saved = recorded[session.questions[targetIndex].id];
    setIndex(targetIndex);
    setChoice(saved?.choice ?? null);
    setFeedback(saved?.feedback ?? null);
    setShowEnglish(false);
    setError("");
  }
  function retryCurrentQuestion() {
    if (!session) return;
    const questionId = session.questions[index].id;
    setRecorded((current) => {
      const next = { ...current };
      delete next[questionId];
      return next;
    });
    setChoice(null);
    setFeedback(null);
  }
  function reviewAnswers() {
    if (!session) return;
    const firstIncorrect = session.questions.findIndex((item) => {
      const answer = recorded[item.id];
      return answer && !answer.feedback.correct;
    });
    setFinished(false);
    goTo(firstIncorrect >= 0 ? firstIncorrect : 0);
  }
  const question = session?.questions[index];
  const recordedScore = Object.values(recorded).filter(
    (response) => response.feedback.correct,
  ).length;
  return (
    <div className="practice-runner stack">
      <ErrorMessage message={error} />
      {!session ? (
        <button className="button primary" disabled={busy} onClick={start}>
          {busy ? "Préparation…" : label}
        </button>
      ) : finished ? (
        kind === "grammar" ? (
          <div
            className="practice-result grammar-practice-result"
            aria-live="polite"
          >
            <span className="eyebrow">QUIZ TERMINÉ · RÉSULTAT ENREGISTRÉ</span>
            <div className="grammar-result-score">
              <strong>{recordedScore}</strong>
              <span>/ {session.questions.length}</span>
            </div>
            <p className="muted small">
              {Math.round((recordedScore / session.questions.length) * 100)} %
              de bonnes réponses. Consultez les corrections ou relancez le quiz.
            </p>
            <div
              className="grammar-result-progress"
              role="progressbar"
              aria-label="Score du quiz"
              aria-valuemin={0}
              aria-valuemax={session.questions.length}
              aria-valuenow={recordedScore}
            >
              <span
                style={{
                  width: `${(recordedScore / session.questions.length) * 100}%`,
                }}
              />
            </div>
            <div className="grammar-result-stats">
              <div>
                <CheckCircle2 size={17} />
                <b>{recordedScore}</b>
                <span>correctes</span>
              </div>
              <div>
                <XCircle size={17} />
                <b>{session.questions.length - recordedScore}</b>
                <span>à revoir</span>
              </div>
            </div>
            <div className="grammar-result-actions">
              <button type="button" className="button" onClick={reviewAnswers}>
                <RotateCcw size={14} /> Revoir mes réponses
              </button>
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={start}
              >
                <RotateCcw size={14} /> Recommencer
              </button>
            </div>
          </div>
        ) : (
          <div className="practice-result">
            <span className="eyebrow">RÉSULTAT ENREGISTRÉ</span>
            <h3>
              {feedback?.score} / {session.questions.length}
            </h3>
            <p className="muted small">
              Vos réponses sont enregistrées. Relisez les explications avant un
              nouvel essai.
            </p>
            <button className="button" disabled={busy} onClick={start}>
              Nouvel essai
            </button>
          </div>
        )
      ) : (
        question && (
          <>
            {kind === "grammar" ? (
              <>
                <div className="revision-question-meta practice-question-meta">
                  <span className="revision-kind-pill grammar">
                    <Lightbulb size={14} /> Grammaire
                  </span>
                  {question.questionType && (
                    <span className="revision-level-pill">
                      {questionTypeLabels[question.questionType] || "Question"}
                    </span>
                  )}
                  <span>
                    Question {index + 1} / {session.questions.length}
                  </span>
                  {question.questionEnglish && (
                    <button
                      type="button"
                      className="practice-translation-icon"
                      aria-label={
                        showEnglish
                          ? "Masquer la traduction"
                          : "Afficher la traduction anglaise"
                      }
                      title={
                        showEnglish
                          ? "Masquer la traduction"
                          : "Afficher la traduction"
                      }
                      aria-pressed={showEnglish}
                      onClick={() => setShowEnglish(!showEnglish)}
                    >
                      <Languages size={16} />
                    </button>
                  )}
                </div>
                <div
                  className="revision-progress practice-question-progress"
                  aria-label={`Progression : question ${index + 1} sur ${session.questions.length}`}
                >
                  <span
                    style={{
                      width: `${((index + (feedback ? 1 : 0)) / session.questions.length) * 100}%`,
                    }}
                  />
                </div>
                <h2 className="practice-question-title" lang="fr">
                  <GrammarInteractiveText text={question.question} />
                </h2>
              </>
            ) : (
              <>
                <div className="row between">
                  <span className="eyebrow">
                    RÉFLÉCHIR, PUIS VÉRIFIER
                    {question.questionType
                      ? ` · ${questionTypeLabels[question.questionType] || "Question"}`
                      : ""}
                  </span>
                  <span className="small muted">
                    Question {index + 1} / {session.questions.length}
                  </span>
                </div>
                <h3 style={{ whiteSpace: "pre-wrap" }} lang="fr">
                  {question.question}
                </h3>
              </>
            )}
            {showEnglish && question.questionEnglish && (
              <p className="small muted" lang="en">
                {question.questionEnglish}
              </p>
            )}
            {kind === "grammar" ? (
              <div
                className="revision-answer-options practice-answer-options"
                role="radiogroup"
                aria-label="Choisir une réponse"
              >
                {question.options.map((option, optionIndex) => {
                  const isCorrect = feedback?.correctIndex === optionIndex;
                  const isWrong =
                    !!feedback && choice === optionIndex && !isCorrect;
                  return (
                    <button
                      key={optionIndex}
                      type="button"
                      className={`revision-answer-option ${choice === optionIndex ? "selected" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                      aria-pressed={choice === optionIndex}
                      disabled={busy || !!feedback}
                      onClick={() => chooseOption(optionIndex)}
                    >
                      <span>{String.fromCharCode(65 + optionIndex)}</span>
                      <b lang="fr">
                        <GrammarInteractiveText text={option} />
                        {showEnglish &&
                          question.optionsEnglish?.[optionIndex] && (
                            <small
                              className="practice-option-translation"
                              lang="en"
                            >
                              {question.optionsEnglish[optionIndex]}
                            </small>
                          )}
                      </b>
                      {isCorrect && (
                        <CheckCircle2 size={18} aria-label="Bonne réponse" />
                      )}
                      {isWrong && (
                        <XCircle size={18} aria-label="Mauvaise réponse" />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="options">
                {question.options.map((option, optionIndex) => (
                  <label
                    key={optionIndex}
                    className={`option ${choice === optionIndex ? "selected" : ""} ${feedback?.correctIndex === optionIndex ? "correct" : feedback && choice === optionIndex ? "wrong" : ""}`}
                  >
                    <input
                      type="radio"
                      name={`practice-${session.id}-${index}`}
                      checked={choice === optionIndex}
                      disabled={!!feedback}
                      onChange={() => chooseOption(optionIndex)}
                    />
                    <span>
                      {option}
                      {showEnglish &&
                        question.optionsEnglish?.[optionIndex] && (
                          <small
                            className="practice-option-translation"
                            lang="en"
                          >
                            {question.optionsEnglish[optionIndex]}
                          </small>
                        )}
                    </span>
                  </label>
                ))}
              </div>
            )}
            {feedback ? (
              <>
                <div
                  className={`revision-feedback ${feedback.correct ? "success" : "needs-work"}`}
                >
                  <div className="revision-feedback-verdict">
                    {feedback.correct ? (
                      <CheckCircle2 size={21} />
                    ) : (
                      <XCircle size={21} />
                    )}
                    <span>
                      <b>
                        {feedback.correct
                          ? "Bonne réponse"
                          : `Votre réponse : ${String.fromCharCode(65 + (choice || 0))} · Réponse : ${String.fromCharCode(65 + feedback.correctIndex)}`}
                      </b>
                      <small>
                        {feedback.correct
                          ? "Vous avez reconnu le sens dans son contexte."
                          : "Comparez précisément les deux options avant de continuer."}
                      </small>
                    </span>
                    {kind === "grammar" && (
                      <button
                        type="button"
                        className="practice-review-icon"
                        aria-label="Revoir la question"
                        title="Revoir la question"
                        onClick={retryCurrentQuestion}
                      >
                        <RotateCcw size={15} />
                      </button>
                    )}
                  </div>
                  <div className="revision-feedback-reason">
                    <Lightbulb size={17} />
                    <span>
                      <b>Pourquoi ?</b>
                      <p>
                        {kind === "grammar" ? (
                          <GrammarInteractiveText text={feedback.explanation} />
                        ) : (
                          feedback.explanation
                        )}
                      </p>
                    </span>
                  </div>
                  {feedback.explanationEnglish && (
                    <details>
                      <summary>English</summary>
                      <p lang="en">{feedback.explanationEnglish}</p>
                    </details>
                  )}
                </div>
                {kind !== "grammar" && (
                  <div className="row practice-next-row">
                    <button className="button" onClick={retryCurrentQuestion}>
                      <RotateCcw size={14} />
                      Revoir la question
                    </button>
                    <button className="button primary" onClick={next}>
                      {index === session.questions.length - 1
                        ? "Terminer"
                        : "Question suivante"}
                    </button>
                  </div>
                )}
              </>
            ) : (
              kind !== "grammar" && (
                <button
                  className="button primary"
                  disabled={busy || choice === null}
                  onClick={() => void check()}
                >
                  {busy ? "Vérification…" : "Vérifier"}
                </button>
              )
            )}
            {kind === "grammar" && (
              <div
                className="revision-question-navigation practice-question-navigation"
                aria-label="Navigation des questions"
              >
                <button
                  type="button"
                  className="button"
                  disabled={index === 0}
                  onClick={() => goTo(index - 1)}
                >
                  <ArrowLeft size={15} /> Précédente
                </button>
                <div className="revision-question-map">
                  {session.questions.map((item, questionIndex) => {
                    const response = recorded[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`${questionIndex === index ? "current" : ""} ${response ? (response.feedback.correct ? "correct" : "incorrect") : "unattempted"}`}
                        aria-label={`Question ${questionIndex + 1}${response ? (response.feedback.correct ? ", correcte" : ", à revoir") : ", sans réponse"}`}
                        aria-current={
                          questionIndex === index ? "step" : undefined
                        }
                        onClick={() => goTo(questionIndex)}
                      >
                        {questionIndex + 1}
                      </button>
                    );
                  })}
                </div>
                <button type="button" className="button" onClick={next}>
                  {index === session.questions.length - 1 &&
                  Object.keys(recorded).length === session.questions.length
                    ? "Terminer"
                    : "Suivante"}{" "}
                  <ArrowRight size={15} />
                </button>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
