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
  CircleHelp,
  Languages,
  Lightbulb,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { post, ErrorMessage } from "./ui";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import runnerStyles from "./PracticeRunner.module.css";
import QuizDiagnosis from "./QuizDiagnosis";
import {
  englishPracticeMeaning,
  practicePrompt,
  quizPresentation,
} from "@/lib/practice-presentation";
export type PublicQuestion = InteractiveQuestion & {
  id: string;
  questionType?: string;
  question: string;
  questionEnglish?: string;
  errorSpan?: string;
  options: string[];
  optionsEnglish?: string[];
};
export type Feedback = {
  attemptId?: string;
  questionRevision?: string;
  attemptNumber?: number;
  firstAttemptCorrect?: boolean;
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
export type PracticeRunnerAdapter = {
  serverOwned?: boolean;
  labSession?: boolean;
  saveProgress?: (
    sessionId: string,
    cursor: {
      index: number;
      responseText: string;
      choice: number | null;
      finished: boolean;
      draft: boolean;
      attemptCount?: number;
    },
  ) => Promise<unknown>;
  diagnosisContext?: { studioLessonId: string; format: string };
  storageKey: string;
  start: () => Promise<{
    id: string;
    questions: PublicQuestion[];
    restored?: {
      recorded: Record<
        string,
        { choice: number; responseText?: string; feedback: Feedback }
      >;
      attempts: Record<
        string,
        { choice: number; responseText?: string; feedback: Feedback }[]
      >;
      index: number;
      responseText: string;
      choice: number | null;
      feedback: Feedback | null;
      finished: boolean;
      updatedAt?: string;
    };
  }>;
  answer: (input: {
    sessionId: string;
    questionId: string;
    answer?: number;
    responseText?: string;
  }) => Promise<Feedback>;
};
export type PracticeWritingAssistance = {
  key: string;
  focusOnly?: boolean;
  context?: import("@/lib/writing/activity-context").WritingActivityContext;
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
    const sentence = practicePrompt(question).sentence.replace(
      /(_{2,})\s+\([\p{L}’'-]+\)/u,
      "$1",
    );
    return sentence.replace(/_{2,}/g, responseText || "…");
  }
  if (question.responseType === "tiles") return responseText || undefined;
  if (question.responseType === "matching") {
    try {
      const pairs = JSON.parse(responseText);
      return Array.isArray(pairs)
        ? pairs.map((pair) => `${pair.left} → ${pair.right}`).join(" · ")
        : undefined;
    } catch {
      return undefined;
    }
  }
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
  adapter,
  writingAssistance,
}: {
  kind: "vocabulary" | "grammar";
  reference?: string;
  exerciseSetId?: string;
  label?: string;
  autoStart?: boolean;
  adapter?: PracticeRunnerAdapter;
  writingAssistance?: PracticeWritingAssistance;
}) {
  const router = useRouter();
  const [responseText, setResponseText] = useState("");
  const [attempts, setAttempts] = useState<
    Record<
      string,
      { choice: number; responseText?: string; feedback: Feedback }[]
    >
  >({});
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
  const storageKey =
    adapter?.storageKey ||
    `frenchprep.quiz.v1:${kind}:${reference || ""}:${exerciseSetId || ""}`;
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
    setAttempts({});
    setFinished(false);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (
        !adapter?.serverOwned &&
        saved?.session?.id &&
        Array.isArray(saved.session.questions) &&
        Number.isInteger(saved.index) &&
        saved.index >= 0 &&
        saved.index < saved.session.questions.length
      ) {
        setSession(saved.session);
        if (!adapter)
          void fetch(
            `/api/practice?quizSessionId=${encodeURIComponent(saved.session.id)}`,
          )
            .then(async (response) => {
              if (!response.ok) return;
              const fresh = await response.json();
              if (
                fresh.id === saved.session.id &&
                Array.isArray(fresh.questions)
              )
                setSession((current) =>
                  current && current.id === fresh.id
                    ? { ...current, questions: fresh.questions }
                    : current,
                );
              if (fresh.id === saved.session.id && fresh.recorded) {
                setRecorded(fresh.recorded);
                if (saved.feedback) {
                  const restored =
                    fresh.recorded[saved.session.questions[saved.index]?.id];
                  if (restored) {
                    setFeedback(restored.feedback);
                    setResponseText(restored.responseText || "");
                    setChoice(restored.choice >= 0 ? restored.choice : null);
                  }
                }
              }
            })
            .catch(() => {});
        setIndex(saved.index);
        setResponseText(saved.responseText || "");
        setChoice(saved.choice ?? null);
        setFeedback(saved.feedback || null);
        setRecorded(saved.recorded || {});
        setAttempts(
          saved.attempts ||
            Object.fromEntries(
              Object.entries(saved.recorded || {}).map(([id, answer]) => [
                id,
                [answer],
              ]),
            ),
        );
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
          savedAt: Date.now(),
          session,
          index,
          responseText,
          choice,
          feedback,
          recorded,
          attempts,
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
    attempts,
    finished,
  ]);
  useEffect(() => {
    if (!session || !adapter?.saveProgress || busy) return;
    const cursor = {
      index,
      responseText,
      choice,
      finished,
      draft: !feedback,
      attemptCount: Object.values(recorded).reduce(
        (sum, r) => sum + (r.feedback.attemptNumber || 1),
        0,
      ),
    };
    const timer = setTimeout(
      () =>
        void adapter.saveProgress!(session.id, cursor).catch(() =>
          setError(
            "La synchronisation a échoué. Votre brouillon reste enregistré sur cet appareil.",
          ),
        ),
      400,
    );
    return () => clearTimeout(timer);
  }, [adapter, session, index, responseText, choice, finished, feedback, busy]);
  async function start() {
    setBusy(true);
    setError("");
    try {
      const data: Awaited<ReturnType<PracticeRunnerAdapter["start"]>> = adapter
        ? await adapter.start()
        : await post("/api/practice", {
            action: "start",
            kind,
            reference,
            exerciseSetId,
          });
      if (adapter?.serverOwned && data.restored) {
        try {
          const local = JSON.parse(localStorage.getItem(storageKey) || "null");
          const restored = data.restored;
          const sameAnswers =
            Object.keys(local?.recorded || {}).length ===
              Object.keys(restored.recorded).length &&
            Object.entries(restored.recorded).every(
              ([id, r]) =>
                r.feedback.attemptId ===
                local?.recorded?.[id]?.feedback?.attemptId,
            );
          if (
            local?.session?.id === data.id &&
            !local.feedback &&
            !local.finished &&
            sameAnswers &&
            local.savedAt > Date.parse(restored.updatedAt || "") &&
            Number.isInteger(local.index) &&
            local.index >= 0 &&
            local.index < data.questions.length
          ) {
            data.restored = {
              ...restored,
              index: local.index,
              responseText: local.responseText || "",
              choice: local.choice ?? null,
              feedback: null,
              finished: false,
            };
          }
        } catch {
          /* The server snapshot remains authoritative when local data is unavailable. */
        }
      }
      setSession(data);
      setIndex(data.restored?.index || 0);
      setChoice(data.restored?.choice ?? null);
      setResponseText(data.restored?.responseText || "");
      setFeedback(data.restored?.feedback || null);
      setRecorded(data.restored?.recorded || {});
      setAttempts(data.restored?.attempts || {});
      setFinished(data.restored?.finished || false);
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
      const input = {
        sessionId: session.id,
        questionId: session.questions[index].id,
        answer: answer ?? undefined,
        responseText: responseText || undefined,
      };
      const result = adapter
        ? await adapter.answer(input)
        : await post<Feedback>("/api/practice", {
            action: "answer",
            sessionId: session.id,
            questionId: session.questions[index].id,
            answer: answer ?? undefined,
            responseText: responseText || undefined,
          });
      const questionId = session.questions[index].id;
      const previous =
        attempts[questionId] ||
        (recorded[questionId] ? [recorded[questionId]] : []);
      result.attemptNumber = result.attemptNumber || previous.length + 1;
      result.firstAttemptCorrect =
        result.firstAttemptCorrect ??
        previous[0]?.feedback.firstAttemptCorrect ??
        previous[0]?.feedback.correct ??
        result.correct;
      setAttempts((all) => ({
        ...all,
        [questionId]: [
          ...previous,
          { choice: answer ?? -1, responseText, feedback: result },
        ],
      }));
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
      if (!adapter) router.refresh();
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
    // Keep earlier answers and first-attempt outcomes; a retry only opens a new input.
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
  const presentation = question ? quizPresentation(question) : undefined;
  const submittedSentence = question
    ? submittedPracticeSentence(question, responseText, choice)
    : undefined;
  const recordedScore = Object.values(recorded).filter(
    (response) => response.feedback.correct,
  ).length;
  const firstAttemptScore = Object.values(recorded).filter(
    (r) => r.feedback.firstAttemptCorrect ?? r.feedback.correct,
  ).length;
  return (
    <div
      className={`${runnerStyles.quiz} practice-runner stack ${["sentence_correction", "error_detection"].includes(question?.questionType || "") ? "practice-correction-layout" : ""}`}
      data-kind={kind}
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
              de réponses validées. Reprenez les points qui demandent encore de
              l’attention.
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
                <b>{firstAttemptScore}</b>
                <span>au premier essai</span>
              </div>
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
            <section
              className={runnerStyles.resultReview}
              aria-label="Comprendre vos résultats"
            >
              <h3>Ce que vos réponses montrent</h3>
              <p>
                Retrouvez l’explication de chaque réponse. Touchez une question
                pour revoir le détail et réessayer.
              </p>
              <div>
                {session.questions.map((item, questionIndex) => {
                  const saved = recorded[item.id];
                  const partial = saved?.feedback.verdict === "partial";
                  const status = !saved
                    ? "Non répondue"
                    : partial
                      ? "À relire · orthographe"
                      : saved.feedback.correct
                        ? `Réponse juste${(saved.feedback.attemptNumber || 1) > 1 ? ` · essai ${saved.feedback.attemptNumber}` : ""}`
                        : "À reprendre";
                  const actual = saved
                    ? submittedPracticeSentence(
                        item,
                        saved.responseText || "",
                        saved.choice < 0 ? null : saved.choice,
                      )
                    : undefined;
                  const model =
                    saved?.feedback.correctedSentence ||
                    saved?.feedback.expectedAnswer ||
                    (saved
                      ? item.options[saved.feedback.correctIndex]
                      : undefined);
                  const compare =
                    !!actual &&
                    !!model &&
                    !!saved &&
                    (!saved.feedback.correct || partial) &&
                    item.responseType !== "matching";
                  return (
                    <button
                      key={item.id}
                      className={
                        !saved || !saved.feedback.correct
                          ? runnerStyles.reviewWrong
                          : partial
                            ? runnerStyles.reviewPartial
                            : runnerStyles.reviewCorrect
                      }
                      onClick={() => {
                        setFinished(false);
                        goTo(questionIndex);
                      }}
                    >
                      <span className={runnerStyles.resultQuestion}>
                        {saved?.feedback.correct && !partial ? (
                          <CheckCircle2 size={17} />
                        ) : (
                          <CircleHelp size={17} />
                        )}
                        <span>
                          Question {questionIndex + 1} ·{" "}
                          {quizPresentation(item).formatLabel}
                        </span>
                        <b>{status}</b>
                        <ArrowRight size={15} />
                      </span>
                      {actual && (
                        <span className={runnerStyles.resultAnswer}>
                          <small>Votre réponse</small>
                          {compare ? (
                            <PracticeAnswerDiff
                              submitted={actual!}
                              corrected={model!}
                              side="submitted"
                              showInlineReplacement={false}
                              forgiving={partial}
                            />
                          ) : (
                            actual
                          )}
                        </span>
                      )}
                      {model &&
                        saved &&
                        (!saved.feedback.correct || partial) && (
                          <span className={runnerStyles.resultAnswer}>
                            <small>Forme attendue</small>
                            {compare ? (
                              <PracticeAnswerDiff
                                submitted={actual!}
                                corrected={model}
                                side="corrected"
                                forgiving={partial}
                              />
                            ) : (
                              model
                            )}
                          </span>
                        )}
                      {saved && (
                        <span className={runnerStyles.resultReason}>
                          {saved.feedback.explanation}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
            <div className="grammar-result-actions">
              <RunnerAction
                iconOnly={false}
                label="Revoir mes réponses"
                icon={<BookOpen size={18} />}
                type="button"
                className="button"
                onClick={reviewAnswers}
              />
              <RunnerAction
                iconOnly={false}
                label="Rejouer ce quiz"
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
                    <Lightbulb size={14} />{" "}
                    {presentation?.formatLabel || "Grammaire"}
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
                  instructionText={presentation?.instruction}
                  sourceText={presentation?.sourceText}
                  writingAssistance={writingAssistance}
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
                      : presentation?.answerMode === "word" && !feedback
                        ? undefined
                        : question.promptAudioText
                  }
                  hideSentenceAudio={question.questionLanguage === "en"}
                  compactAfter={question.responseType === "matching"}
                  translationCue={
                    question.responseType === "tiles" && question.audioText
                      ? question.questionEnglish
                        ? englishPracticeMeaning(question.questionEnglish)
                        : undefined
                      : undefined
                  }
                />
                <p className="practice-response-hint">{presentation?.hint}</p>
                {!feedback && recorded[question.id] && (
                  <p className="practice-response-hint">
                    Nouvel essai : votre réponse précédente est conservée.
                  </p>
                )}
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
                answerLabel={presentation?.answerLabel}
                writingAssistance={writingAssistance}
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
                  {kind === "grammar" && (
                    <QuizDiagnosis
                      sessionId={session.id}
                      questionId={question.id}
                      attemptId={feedback.attemptId}
                      questionRevision={feedback.questionRevision}
                      choice={choice}
                      responseText={responseText}
                      studio={adapter?.diagnosisContext}
                      labSession={adapter?.labSession}
                    />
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
                  iconOnly={false}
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
                      : index === session.questions.length - 1
                        ? "Questions restantes"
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
