"use client";
import PracticeQuestionPrompt from "./PracticeQuestionPrompt";
import TranslationPopover from "./grammar/TranslationPopover";
import GrammarUsageText from "./grammar/GrammarUsageText";
import PracticeAnswerDiff from "./PracticeAnswerDiff";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import InteractivePracticeAnswer from "@/components/InteractivePracticeAnswer";
import {
  interactiveResponseComplete,
  practiceFormats,
  practiceFormatLabels,
  parseConversationAnswer,
  type InteractiveQuestion,
} from "@/lib/interactive-practice";

import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import TooltipButton from "@/components/ui/TooltipButton";
import { useRouter } from "next/navigation";
import {
  Play,
  BookOpen,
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
import {
  englishPracticeMeaning,
  questionTaskInstruction,
  splitPracticePrompt,
} from "@/lib/practice-presentation";
type PublicQuestion = InteractiveQuestion & {
  id: string;
  questionType?: string;
  question: string;
  questionEnglish?: string;
  errorSpan?: string;
  options: string[];
  optionsEnglish?: string[];
};
type Feedback = {
  verdict?: "correct" | "partial" | "incorrect";
  correctionNote?: string;
  correctionWords?: string[];
  mistakeText?: string;
  expectedAnswer?: string;
  correctedSentence?: string;
  correctedQuestion?: PublicQuestion;
  correct: boolean;
  correctIndex: number;
  explanation: string;
  explanationEnglish?: string;
  score: number;
  answered: number;
  total: number;
};

function submittedPracticeSentence(
  question: PublicQuestion,
  responseText: string,
  choice: number | null,
) {
  if (question.responseType === "listening_gaps" && question.sentenceTemplate) {
    const answers = new Map(
      parseConversationAnswer(responseText).map(({ id, answer }) => [
        id,
        answer,
      ]),
    );
    return question.sentenceTemplate.replace(
      /\{\{([^}]+)\}\}/g,
      (_, id: string) => answers.get(id) || "…",
    );
  }
  if (question.responseType === "conversation" && question.turns) {
    const answers = new Map(
      parseConversationAnswer(responseText).map(({ id, answer }) => [
        id,
        answer,
      ]),
    );
    return question.turns
      .map(
        (turn) =>
          `${turn.speaker}: ${turn.french.replace(
            /\{\{([^}]+)\}\}/g,
            (_, id: string) => answers.get(id) || "…",
          )}`,
      )
      .join("\n");
  }
  if (question.responseType === "text" && /_{2,}/u.test(question.question)) {
    const sentence = splitPracticePrompt(question.question).sentence.replace(
      /(_{2,})\s+\([\p{L}’'-]+\)/u,
      "$1",
    );
    return sentence.replace(/_{2,}/g, responseText || "…");
  }
  if (question.responseType === "tiles") return responseText || undefined;
  if (
    question.responseType === "choice" ||
    (!question.responseType && choice !== null)
  )
    return choice === null ? undefined : question.options[choice];
  if (question.responseType === "text") return responseText || undefined;
  return undefined;
}

function RunnerAction({
  iconOnly,
  label,
  icon,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  iconOnly: boolean;
  label: string;
  icon: ReactNode;
}) {
  return iconOnly ? (
    <TooltipButton {...props} tooltip={label} aria-label={label}>
      {icon}
    </TooltipButton>
  ) : (
    <button {...props}>{label}</button>
  );
}

export default function PracticeRunner({
  kind,
  reference,
  exerciseSetId,
  label = "Commencer le quiz",
  autoStart = false,
}: {
  kind: "vocabulary" | "grammar";
  reference?: string;
  exerciseSetId?: string;
  label?: string;
  autoStart?: boolean;
}) {
  const router = useRouter();
  const [responseText, setResponseText] = useState("");
  const [session, setSession] = useState<{
      id: string;
      questions: PublicQuestion[];
    } | null>(null),
    [index, setIndex] = useState(0),
    [choice, setChoice] = useState<number | null>(null),
    [feedback, setFeedback] = useState<Feedback | null>(null),
    [recorded, setRecorded] = useState<
      Record<
        string,
        { choice: number; responseText?: string; feedback: Feedback }
      >
    >({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [finished, setFinished] = useState(false),
    [showEnglish, setShowEnglish] = useState(false);
  const storageKey = `frenchprep.quiz.v1:${kind}:${reference || ""}:${exerciseSetId || ""}`;
  const [loadedKey, setLoadedKey] = useState("");
  const startedAutomatically = useRef(false);
  useEffect(() => {
    if (
      autoStart &&
      loadedKey === storageKey &&
      !session &&
      !startedAutomatically.current
    ) {
      startedAutomatically.current = true;
      void start();
    }
  }, [autoStart, loadedKey, storageKey, session]);
  useEffect(() => {
    setSession(null);
    setIndex(0);
    setResponseText("");
    setChoice(null);
    setFeedback(null);
    setRecorded({});
    setFinished(false);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (
        saved?.session?.id &&
        Array.isArray(saved.session.questions) &&
        Number.isInteger(saved.index) &&
        saved.index >= 0 &&
        saved.index < saved.session.questions.length
      ) {
        setSession(saved.session);
        void fetch(
          `/api/practice?quizSessionId=${encodeURIComponent(saved.session.id)}`,
        )
          .then(async (response) => {
            if (!response.ok) return;
            const fresh = await response.json();
            if (fresh.id === saved.session.id && Array.isArray(fresh.questions))
              setSession((current) =>
                current && current.id === fresh.id
                  ? { ...current, questions: fresh.questions }
                  : current,
              );
          })
          .catch(() => {});
        setIndex(saved.index);
        setResponseText(saved.responseText || "");
        setChoice(saved.choice ?? null);
        setFeedback(saved.feedback || null);
        setRecorded(saved.recorded || {});
        setFinished(!!saved.finished);
      }
    } catch {
      /* Unavailable browser storage must not prevent practice. */
    }
    setLoadedKey(storageKey);
  }, [storageKey]);
  useEffect(() => {
    if (loadedKey !== storageKey || !session) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          session,
          index,
          responseText,
          choice,
          feedback,
          recorded,
          finished,
        }),
      );
    } catch {
      /* Practice still works without storage. */
    }
  }, [
    storageKey,
    loadedKey,
    session,
    index,
    responseText,
    choice,
    feedback,
    recorded,
    finished,
  ]);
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
      setResponseText("");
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
    if (
      !session ||
      (answer === null && !responseText.trim()) ||
      feedback ||
      busy
    )
      return;
    setBusy(true);
    setError("");
    try {
      const result = await post<Feedback>("/api/practice", {
        action: "answer",
        sessionId: session.id,
        questionId: session.questions[index].id,
        answer: answer ?? undefined,
        responseText: responseText || undefined,
      });
      const questionId = session.questions[index].id;
      setFeedback(result);
      setRecorded((current) => ({
        ...current,
        [questionId]: { choice: answer ?? -1, responseText, feedback: result },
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
    setResponseText(saved?.responseText || "");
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
    setResponseText("");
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
  const submittedSentence = question
    ? submittedPracticeSentence(question, responseText, choice)
    : undefined;
  const recordedScore = Object.values(recorded).filter(
    (response) => response.feedback.correct,
  ).length;
  return (
    <div
      className={`practice-runner stack ${["sentence_correction", "error_detection"].includes(question?.questionType || "") ? "practice-correction-layout" : ""}`}
    >
      <ErrorMessage message={error} />
      {session && (
        <span className="small muted">
          Progression enregistrée automatiquement · Vous pouvez fermer et
          reprendre ce quiz.
        </span>
      )}
      {!session ? (
        <RunnerAction
          iconOnly={kind === "grammar"}
          label={busy ? "Préparation…" : label}
          icon={<Play size={18} />}
          className="button primary"
          disabled={busy}
          onClick={start}
        />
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
              <RunnerAction
                iconOnly
                label="Revoir mes réponses"
                icon={<BookOpen size={18} />}
                type="button"
                className="button"
                onClick={reviewAnswers}
              />
              <RunnerAction
                iconOnly
                label="Recommencer"
                icon={<RotateCcw size={18} />}
                type="button"
                className="button primary"
                disabled={busy}
                onClick={start}
              />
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
                  <span>
                    Question {index + 1} / {session.questions.length}
                  </span>
                  {question.questionEnglish &&
                    !(
                      question.responseType === "tiles" && question.audioText
                    ) && (
                      <TranslationPopover>
                        {question.questionEnglish}
                      </TranslationPopover>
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
                <PracticeQuestionPrompt
                  text={question.question}
                  value={
                    question.responseType === "text"
                      ? responseText
                      : feedback
                        ? question.options[feedback.correctIndex] || ""
                        : choice !== null
                          ? question.options[choice]
                          : ""
                  }
                  reviewCorrectValue={feedback?.expectedAnswer}
                  onChange={setResponseText}
                  editable={question.responseType === "text"}
                  disabled={busy}
                  checked={!!feedback}
                  correct={!!feedback?.correct}
                  hideSentence={
                    question.responseType === "listening_gaps" ||
                    (question.responseType === "tiles" && !!question.audioText)
                  }
                  listenOnlyAudio={
                    question.responseType === "tiles" && !!question.audioText
                  }
                  errorSpan={question.errorSpan}
                  audioText={
                    question.responseType === "tiles" && question.audioText
                      ? question.audioText
                      : question.promptAudioText
                  }
                  hideSentenceAudio={question.questionLanguage === "en"}
                  compactAfter={question.responseType === "matching"}
                  taskInstruction={questionTaskInstruction(question)}
                  translationCue={
                    question.responseType === "tiles" && question.audioText
                      ? question.questionEnglish
                        ? englishPracticeMeaning(question.questionEnglish)
                        : undefined
                      : undefined
                  }
                />
              </>
            ) : (
              <>
                <div className="row between">
                  <span className="eyebrow">RÉFLÉCHIR, PUIS VÉRIFIER</span>
                  <span className="small muted">
                    Question {index + 1} / {session.questions.length}
                  </span>
                </div>
                <h3 style={{ whiteSpace: "pre-wrap" }} lang="fr">
                  {question.question}
                </h3>
              </>
            )}
            {kind !== "grammar" && (
              <PracticeAudioButton
                text={question.question}
                language={question.questionLanguage || "fr"}
                label="Écouter la question"
              />
            )}
            {question.responseType === "text" &&
            /_{2,}/.test(question.question) ? null : question.responseType &&
              question.responseType !== "choice" ? (
              <InteractivePracticeAnswer
                key={question.id}
                question={question}
                correction={feedback?.correctedQuestion}
                review={
                  feedback &&
                  question.responseType === "text" &&
                  (feedback.correctedSentence || feedback.expectedAnswer)
                    ? {
                        sentence:
                          feedback.correctedSentence ||
                          feedback.expectedAnswer ||
                          "",
                        forgiving: feedback.verdict === "partial",
                        reminderWords: feedback.correctionWords,
                      }
                    : undefined
                }
                value={responseText}
                onChange={setResponseText}
                disabled={busy || !!feedback}
                hideAudioPrompt={
                  question.responseType === "tiles" && !!question.audioText
                }
              />
            ) : kind === "grammar" ? (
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
                    <div key={optionIndex} className="practice-audio-option">
                      <button
                        type="button"
                        className={`revision-answer-option ${choice === optionIndex ? "selected" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                        aria-pressed={choice === optionIndex}
                        aria-disabled={busy || !!feedback}
                        onClick={() => {
                          if (busy || feedback) return;
                          chooseOption(optionIndex);
                        }}
                      >
                        <span>{String.fromCharCode(65 + optionIndex)}</span>
                        <b lang="fr">
                          <GrammarInteractiveText
                            text={option}
                            clickToOpen={false}
                          />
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
                      <PracticeAudioButton text={option} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="options">
                {question.options.map((option, optionIndex) => (
                  <div key={optionIndex} className="practice-audio-option">
                    <label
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
                    <PracticeAudioButton text={option} />
                  </div>
                ))}
              </div>
            )}
            {feedback ? (
              <>
                {kind !== "grammar" &&
                  feedback.expectedAnswer &&
                  !["matching", "conversation", "listening_gaps"].includes(
                    question.responseType || "",
                  ) && (
                    <PracticeAudioButton
                      text={feedback.expectedAnswer}
                      label="Écouter la correction"
                    />
                  )}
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
                        {feedback.verdict === "partial"
                          ? "Bonne réponse · Tous les points accordés"
                          : feedback.correct
                            ? question.responseType === "repeat"
                              ? "Phrase répétée"
                              : "Bonne réponse"
                            : question.responseType &&
                                question.responseType !== "choice"
                              ? "À revoir"
                              : `Votre réponse : ${String.fromCharCode(65 + (choice || 0))} · Réponse : ${String.fromCharCode(65 + feedback.correctIndex)}`}
                      </b>
                      {!feedback.correctedSentence && (
                        <small>
                          {question.responseType &&
                          question.responseType !== "choice"
                            ? `Réponse attendue : ${feedback.expectedAnswer || ""}`
                            : feedback.correct
                              ? "Vous avez reconnu le sens dans son contexte."
                              : "Comparez précisément les deux options avant de continuer."}
                        </small>
                      )}
                    </span>
                    <div className="practice-feedback-actions">
                      {feedback.explanationEnglish && (
                        <TranslationPopover>
                          {feedback.explanationEnglish}
                        </TranslationPopover>
                      )}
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
                  </div>
                  {question.responseType !== "text" &&
                    feedback.mistakeText &&
                    responseText.includes(feedback.mistakeText) && (
                      <div className="practice-corrected-sentence">
                        <span className="grammar-example-caption">
                          Votre réponse · Partie à corriger
                        </span>
                        <p>
                          <GrammarUsageText
                            text={responseText.slice(
                              0,
                              responseText.indexOf(feedback.mistakeText),
                            )}
                          />
                          <mark className="practice-grammar-error">
                            {feedback.mistakeText}
                          </mark>
                          <GrammarUsageText
                            text={responseText.slice(
                              responseText.indexOf(feedback.mistakeText) +
                                feedback.mistakeText.length,
                            )}
                          />
                        </p>
                      </div>
                    )}
                  {feedback.correctedSentence && (
                    <div className="practice-corrected-sentence">
                      <span className="grammar-example-caption">
                        Phrase correcte
                      </span>
                      {submittedSentence ? (
                        <PracticeAnswerDiff
                          submitted={submittedSentence}
                          corrected={feedback.correctedSentence}
                          side="corrected"
                          forgiving={feedback.verdict === "partial"}
                          reminderWords={feedback.correctionWords}
                        />
                      ) : (
                        <GrammarUsageText
                          text={feedback.correctedSentence}
                          corrections={feedback.correctionWords}
                        />
                      )}
                      <PracticeAudioButton
                        text={feedback.correctedSentence}
                        label="Écouter la phrase correcte"
                      />
                    </div>
                  )}
                  <div className="revision-feedback-reason">
                    <Lightbulb size={17} />
                    <span>
                      <b>Pourquoi ?</b>
                      <p>
                        {kind === "grammar" ? (
                          <GrammarUsageText text={feedback.explanation} />
                        ) : (
                          feedback.explanation
                        )}
                      </p>
                    </span>
                  </div>
                  {feedback.correctionNote && <p>{feedback.correctionNote}</p>}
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
              kind !== "grammar" &&
              (!question.responseType ||
                question.responseType === "choice") && (
                <button
                  className="button primary"
                  disabled={busy || choice === null}
                  onClick={() => void check()}
                >
                  {busy ? "Vérification…" : "Vérifier"}
                </button>
              )
            )}
            {question.responseType &&
              question.responseType !== "choice" &&
              !feedback && (
                <RunnerAction
                  iconOnly={kind === "grammar"}
                  label={
                    question.responseType === "repeat"
                      ? "Valider la pratique"
                      : "Vérifier ma réponse"
                  }
                  icon={<CheckCircle2 size={18} />}
                  className="button primary"
                  disabled={
                    busy || !interactiveResponseComplete(question, responseText)
                  }
                  onClick={() => void check()}
                />
              )}
            {kind === "grammar" && (
              <div
                className="revision-question-navigation practice-question-navigation"
                aria-label="Navigation des questions"
              >
                <RunnerAction
                  iconOnly
                  label="Précédente"
                  icon={<ArrowLeft size={18} />}
                  type="button"
                  className="button"
                  disabled={index === 0}
                  onClick={() => goTo(index - 1)}
                />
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
                <RunnerAction
                  iconOnly
                  label={
                    index === session.questions.length - 1 &&
                    Object.keys(recorded).length === session.questions.length
                      ? "Terminer"
                      : "Suivante"
                  }
                  icon={
                    index === session.questions.length - 1 &&
                    Object.keys(recorded).length ===
                      session.questions.length ? (
                      <CheckCircle2 size={18} />
                    ) : (
                      <ArrowRight size={18} />
                    )
                  }
                  type="button"
                  className="button"
                  onClick={next}
                />
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
