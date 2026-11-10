"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Flag,
  Lightbulb,
  XCircle,
  Eraser,
  ArrowRight,
  ArrowLeft,
  ClipboardCheck,
  LayoutGrid,
  CircleHelp,
  Check,
  X,
  History,
} from "lucide-react";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { ErrorMessage, post } from "@/components/ui";
import {
  taskLabels,
  type Letter,
  type PublicExam,
  type PublicUnit,
} from "@/lib/reading-exam";
import type {
  AttemptMeta,
  ExamAnswers,
  ExamResult,
} from "@/lib/reading-exam-session";
import styles from "./ReadingExamPlayer.module.css";
import ExamResults from "@/components/exams/ExamResults";
import PracticeTimer, {
  legacyPracticeClock,
} from "@/components/exams/PracticeTimer";
import type { PauseReason } from "@/lib/exams/practice-timer";
import ChoiceCards from "@/components/ui/ChoiceCards";
import AttemptHistory from "@/components/exams/AttemptHistory";
import ControlButton from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import {
  DurationIcon,
  HintIcon,
  OpenIcon,
  RestartIcon,
  iconSize,
} from "@/components/ui/icons";
import TaskBreakdown from "./TaskBreakdown";

type Correction = ExamResult["corrections"][number];
type Reply = {
  sessionId: string;
  meta: AttemptMeta;
  answers: ExamAnswers;
  serverNow: number;
  result: ExamResult | null;
  correction?: Correction;
};
const letters = ["A", "B", "C", "D"] as const;
const Words = ({ text, targetWord }: { text: string; targetWord?: string }) => (
  <InteractiveText text={text} targetWord={targetWord} />
);

function Chart({
  chart,
  charts,
  letter,
}: {
  chart: PublicUnit["charts"][number];
  charts: PublicUnit["charts"];
  letter: string;
}) {
  const values = charts.flatMap((c) => c.values);
  const min = Math.min(...values),
    max = Math.max(...values);
  const pad = Math.max((max - min) * 0.15, 1),
    low = min - pad,
    high = max + pad;
  const x = (i: number) => 45 + (i / (chart.values.length - 1)) * 275;
  const y = (v: number) => 165 - ((v - low) / (high - low)) * 130;
  return (
    <figure className={styles.chart}>
      <figcaption>
        <b>Graphique {letter}</b> · <Words text={chart.title} />
      </figcaption>
      <p className="small muted">
        <Words text={chart.axisLabel} />
      </p>
      <svg
        viewBox="0 0 350 220"
        role="img"
        aria-label={`${chart.title}. ${chart.labels.map((label, i) => `${label}: ${chart.values[i]}`).join(", ")}`}
      >
        {[0, 1, 2, 3].map((i) => {
          const v = low + ((high - low) * i) / 3;
          return (
            <g key={i}>
              <line
                x1="45"
                x2="320"
                y1={y(v)}
                y2={y(v)}
                stroke="currentColor"
                opacity=".15"
              />
              <text
                x="38"
                y={y(v) + 4}
                textAnchor="end"
                fontSize="10"
                fill="currentColor"
              >
                {v.toFixed(1)}
              </text>
            </g>
          );
        })}
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          points={chart.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
        />
        {chart.values.map((v, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(v)} r="3" fill="currentColor" />
            <text
              x={x(i)}
              y={y(v) - 9}
              textAnchor="middle"
              fontSize="10"
              fill="currentColor"
            >
              {v.toLocaleString("fr")}
            </text>
            <text
              x={x(i)}
              y="185"
              transform={`rotate(-35 ${x(i)} 185)`}
              textAnchor="end"
              fontSize="10"
              fill="currentColor"
            >
              {chart.labels[i]}
            </text>
          </g>
        ))}
      </svg>
      <details>
        <summary>Données du graphique {letter}</summary>
        <table>
          <tbody>
            {chart.labels.map((label, i) => (
              <tr key={i}>
                <th>
                  <Words text={label} />
                </th>
                <td>{chart.values[i].toLocaleString("fr")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function Source({
  unit,
  corrections,
}: {
  unit: PublicUnit;
  corrections: Correction[];
}) {
  return (
    <div
      className={
        unit.type === "comparison" || unit.type === "graph"
          ? styles.supportGrid
          : styles.supports
      }
    >
      {unit.documents.map((doc, i) => {
        const evidence = corrections.find((c) => c.evidence.sourceId === doc.id)
          ?.evidence.quote;
        const body = doc.body.split(/(\[[12]\])/).map((part, j) => {
          const blank = /^\[(\d)\]$/.exec(part);
          if (!blank)
            return <Words key={j} text={part} targetWord={evidence} />;
          const question = unit.questions.find(
            (q) => q.blank === Number(blank[1]),
          );
          const corrected = corrections.find((c) => c.id === question?.id);
          return (
            <mark key={j} className={styles.blank}>
              {corrected && question ? (
                <Words text={question.options[corrected.correctOption]} />
              ) : (
                `(${blank[1]}) …`
              )}
            </mark>
          );
        });
        return (
          <article
            key={doc.id}
            className={`${styles.document} ${styles[doc.kind] || ""}`}
          >
            <div className="row between">
              <span className="eyebrow">
                {unit.type === "comparison"
                  ? `Texte ${letters[i]}`
                  : "Document"}
              </span>
              <span className="small muted">
                {i + 1}/{unit.documents.length}
              </span>
            </div>
            <h3>
              <Words text={doc.title} targetWord={evidence} />
            </h3>
            {doc.heading && (
              <div className={styles.heading}>
                <Words text={doc.heading} targetWord={evidence} />
              </div>
            )}
            <div className={styles.body} lang="fr">
              {body}
            </div>
            {!!doc.rows.length && (
              <div className={styles.tableScroll}>
                <table>
                  <tbody>
                    {doc.rows.map((row, r) => (
                      <tr key={r}>
                        {row.map((cell, c) => (
                          <td key={c}>
                            <Words text={cell} targetWord={evidence} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        );
      })}
      {unit.charts.map((chart, i) => (
        <Chart
          key={chart.id}
          chart={chart}
          charts={unit.charts}
          letter={letters[i]}
        />
      ))}
    </div>
  );
}

export default function ReadingExamPlayer({
  lessonId,
  exam,
  initialAttemptId,
  forceOverview = false,
}: {
  lessonId: string;
  exam: PublicExam;
  initialAttemptId?: string;
  forceOverview?: boolean;
}) {
  const entries = exam.units.flatMap((unit) =>
    unit.questions.map((question) => ({ unit, question })),
  );
  const [session, setSession] = useState<Reply | null>(null);
  const [answers, setAnswers] = useState<ExamAnswers>({});
  const [flags, setFlags] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<"practice" | "simulation">("practice");
  const [feedback, setFeedback] = useState<Record<string, Correction>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [filter, setFilter] = useState("all");
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [immediateCorrection, setImmediateCorrection] = useState(false);
  // Counts hand-ins in this visit, so the bilan's « results » mark plays only for a fresh one.
  const [moment, setMoment] = useState(0);
  const snapshot = useRef({ answers, flags, index });
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const finishing = useRef(false);
  const offset = useRef(0);
  const storageKey = `reading-exam-attempt:${lessonId}`;
  useEffect(() => {
    try {
      setImmediateCorrection(
        localStorage.getItem(`${storageKey}:immediate`) === "true",
      );
    } catch {}
  }, [storageKey]);
  const result = session?.result;
  function clearAttempt() {
    localStorage.removeItem(storageKey);
    setSession(null);
    setAnswers({});
    setFlags([]);
    setFeedback({});
    setIndex(0);
    setFilter("all");
  }
  const deadline = session?.meta.deadlineAt;
  const seconds = deadline
    ? Math.max(0, Math.ceil((deadline - now - offset.current) / 1000))
    : null;
  const current = entries[index];
  const correction =
    result?.corrections.find((c) => c.id === current.question.id) ??
    (immediateCorrection ? feedback[current.question.id] : undefined);
  const corrections =
    result?.corrections ?? (immediateCorrection ? Object.values(feedback) : []);

  function adopt(reply: Reply) {
    offset.current = reply.serverNow - Date.now();
    setNow(Date.now());
    setMode(reply.meta.mode);
    setSession(reply);
    setAnswers(reply.answers);
    setFlags(reply.meta.flags);
    setIndex(reply.meta.index);
    snapshot.current = {
      answers: reply.answers,
      flags: reply.meta.flags,
      index: reply.meta.index,
    };
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ sessionId: reply.sessionId, ...snapshot.current }),
      );
    } catch {}
  }
  useEffect(() => {
    let active = true;
    if (forceOverview) return;
    let cached: {
      sessionId: string;
      answers: ExamAnswers;
      flags: string[];
      index: number;
    } | null = null;
    try {
      cached = JSON.parse(localStorage.getItem(storageKey) || "null");
    } catch {}
    if (initialAttemptId)
      cached = {
        sessionId: initialAttemptId,
        answers: {},
        flags: [],
        index: 0,
      };
    if (cached?.sessionId) {
      setBusy(true);
      post<Reply>("/api/reading/exam/session", {
        lessonId,
        action: "start",
        sessionId: cached.sessionId,
        legacyClock: legacyPracticeClock(cached.sessionId),
      })
        .then(async (reply) => {
          if (!active) return;
          if (!reply.result && cached && !initialAttemptId)
            reply = await post<Reply>("/api/reading/exam/session", {
              lessonId,
              action: "save",
              sessionId: reply.sessionId,
              answers: cached.answers,
              flags: cached.flags,
              index: cached.index,
            });
          if (active && (!reply.result || initialAttemptId)) adopt(reply);
        })
        .catch((e) => {
          if (active) {
            setError(e.message);
            localStorage.removeItem(storageKey);
          }
        })
        .finally(() => {
          if (active) setBusy(false);
        });
    }
    return () => {
      active = false;
    };
    // Only restore when this saved set changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, initialAttemptId, forceOverview]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  async function start(fresh = false) {
    setBusy(true);
    setError("");
    try {
      await queue.current;
      const reply = await post<Reply>("/api/reading/exam/session", {
        lessonId,
        action: "start",
        mode,
        fresh,
      });
      adopt(reply);
      setFeedback({});
      setConfirmFinish(false);
      setFilter("all");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de démarrer.");
    } finally {
      setBusy(false);
    }
  }
  function save(next: typeof snapshot.current) {
    if (!session || result) return;
    snapshot.current = next;
    setAnswers(next.answers);
    setFlags(next.flags);
    setIndex(next.index);
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ sessionId: session.sessionId, ...next }),
      );
    } catch {}
    const sessionId = session.sessionId;
    // Serialize saves so rapid choices cannot overwrite a more recent answer.
    queue.current = queue.current
      .catch(() => {})
      .then(async () => {
        const reply = await post<Reply>("/api/reading/exam/session", {
          lessonId,
          sessionId,
          action: "save",
          ...next,
          legacyClock: legacyPracticeClock(sessionId),
        });
        if (reply.result) adopt(reply);
      })
      .catch((e) => {
        setError(
          `Enregistrement interrompu : ${e.message}. Vos réponses sont conservées dans ce navigateur.`,
        );
      });
  }
  /** Pause or resume, in turn with the saves; only the clock is taken from the reply. */
  function clockAction(action: "pause" | "resume", reason: PauseReason) {
    if (!session || result) return Promise.resolve();
    const sessionId = session.sessionId;
    const work = queue.current
      .catch(() => {})
      .then(async () => {
        const reply = await post<Reply>(
          "/api/reading/exam/session",
          {
            lessonId,
            sessionId,
            action,
            pauseReason: reason,
            legacyClock: legacyPracticeClock(sessionId),
          },
          { keepalive: action === "pause" && reason === "hidden" },
        );
        offset.current = reply.serverNow - Date.now();
        setSession((current) =>
          current?.sessionId === reply.sessionId
            ? { ...current, meta: reply.meta, serverNow: reply.serverNow }
            : current,
        );
      });
    queue.current = work.catch(() => {});
    return work;
  }
  async function finish() {
    if (!session || finishing.current || result) return;
    finishing.current = true;
    setBusy(true);
    setError("");
    try {
      await queue.current;
      adopt(
        await post<Reply>("/api/reading/exam/session", {
          lessonId,
          sessionId: session.sessionId,
          action: "finish",
          ...snapshot.current,
          legacyClock: legacyPracticeClock(session.sessionId),
        }),
      );
      setConfirmFinish(false);
      setMoment((value) => value + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de terminer.");
    } finally {
      finishing.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (session && !result && seconds === 0) void finish();
    // Retry an expired session on the next clock tick if the connection failed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, seconds, result]);
  async function check() {
    if (!session) return;
    const questionId = current.question.id;
    const selectedAnswer = snapshot.current.answers[questionId];
    const submitted = { ...snapshot.current };
    setBusy(true);
    setError("");
    try {
      await queue.current;
      const reply = await post<Reply>("/api/reading/exam/session", {
        lessonId,
        sessionId: session.sessionId,
        action: "correct",
        questionId,
        ...submitted,
      });
      if (reply.result) adopt(reply);
      else if (
        reply.correction &&
        snapshot.current.answers[questionId] === selectedAnswer
      )
        setFeedback((value) => ({
          ...value,
          [questionId]: reply.correction!,
        }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Correction indisponible.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (
      !immediateCorrection ||
      !session ||
      result ||
      session.meta.mode !== "practice" ||
      !answers[current.question.id] ||
      feedback[current.question.id]
    )
      return;
    const timeout = window.setTimeout(() => void check(), 300);
    return () => window.clearTimeout(timeout);
    // Check when the selected answer or question changes, including enabling the toggle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [immediateCorrection, session?.sessionId, index, answers, result]);
  function jump(next: number) {
    if (result) setIndex(next);
    else save({ ...snapshot.current, index: next });
  }
  const unanswered = entries.filter((e) => !answers[e.question.id]).length;
  const reviewIndexes = entries
    .map((e, i) => ({ ...e, i }))
    .filter(
      (e) =>
        filter === "all" ||
        (filter === "flagged"
          ? flags.includes(e.question.id)
          : filter === "blank"
            ? !answers[e.question.id]
            : result?.corrections.find((c) => c.id === e.question.id)
                ?.correctOption !== answers[e.question.id]),
    );

  const navigation = (
    <>
      <nav
        className="row"
        aria-label="Navigation de l’épreuve"
        style={{ gap: 12 }}
      >
        <Link
          href="/reading"
          className="button small"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            whiteSpace: "nowrap",
          }}
        >
          <ArrowLeft size={16} /> Lecture
        </Link>
        {session && (
          <Link
            href={`/study/${lessonId}?mode=reading&view=overview`}
            className="button small"
          >
            <History size={15} /> Sessions et tentatives
          </Link>
        )}
      </nav>
      <div className="page-heading" style={{ marginTop: 18 }}>
        <span className="eyebrow">COMPRÉHENSION ÉCRITE · FORMAT EXAMEN</span>
        <h1>{exam.title}</h1>
      </div>
    </>
  );
  if (!session)
    return (
      <>
        {navigation}
        <section className="panel stack">
          <span className="eyebrow">
            {exam.config.exam.toUpperCase()} Canada · Format examen
          </span>
          <h2>
            {exam.count} questions · {exam.units.length} supports et tâches
          </h2>
          <p>
            Documents indépendants et tâches variées. Le survol des mots et leur
            menu restent disponibles pendant toute la session.
          </p>
          <ChoiceCards
            label="Votre session"
            value={mode}
            onChange={setMode}
            disabled={busy}
            options={[
              {
                value: "practice",
                label: "Pratique accompagnée",
                detail:
                  "À votre rythme · sans limite de temps · correction question par question",
              },
              {
                value: "simulation",
                label: "Simulation chronométrée",
                detail: `${Math.round(exam.durationSeconds / 60)} minutes · correction à la fin · les aides lexicales restent accessibles`,
              },
            ]}
          />
          <p className="small muted">
            En simulation, le temps continue lors d’un changement d’onglet ou
            d’un rechargement. Les aides lexicales restent accessibles. Il
            s’agit d’un entraînement, pas d’une certification officielle.
          </p>
          <ErrorMessage message={error} />
          <button
            className="button primary"
            disabled={busy}
            onClick={() => void start()}
          >
            {busy ? "Ouverture…" : "Commencer ou reprendre"}
          </button>
        </section>
        <AttemptHistory
          reference={lessonId}
          family="reading"
          onCurrentDeleted={clearAttempt}
        />
      </>
    );

  return (
    <>
      <PageWash skill="reading" />
      {navigation}
      <section className={`lesson-quiz ${styles.player}`}>
        <header className={`panel ${styles.toolbar}`}>
          <div>
            <span className="eyebrow">
              {exam.config.exam.toUpperCase()} Canada ·{" "}
              {session.meta.mode === "simulation"
                ? "Simulation"
                : "Pratique accompagnée"}
            </span>
            <h2>
              {result
                ? "Votre épreuve est terminée"
                : taskLabels[current.unit.type]}
            </h2>
            <p className="small muted">
              Question {index + 1}/{exam.count} · {exam.count - unanswered}{" "}
              réponses · {flags.length} signalées
            </p>
            {!result && (
              <div
                className={styles.progressTrack}
                aria-label={`${exam.count - unanswered} réponses sur ${exam.count}`}
              >
                <span
                  style={{
                    width: `${(100 * (exam.count - unanswered)) / exam.count}%`,
                  }}
                />
              </div>
            )}
          </div>
          <div className={styles.toolbarActions}>
            {!result && session.meta.mode === "practice" && (
              <PracticeTimer
                key={session.sessionId}
                mode="practice"
                attemptId={session.sessionId}
                timer={session.meta.timer}
                serverOffset={offset.current}
                recommendedSeconds={exam.durationSeconds}
                onPause={(reason) => clockAction("pause", reason)}
                onResume={(reason) => clockAction("resume", reason)}
              />
            )}
            {!result && session.meta.mode === "practice" && (
              <button
                type="button"
                aria-pressed={immediateCorrection}
                className={`button ${styles.correctionToggle}`}
                onClick={() => {
                  const enabled = !immediateCorrection;
                  setImmediateCorrection(enabled);
                  try {
                    localStorage.setItem(
                      `${storageKey}:immediate`,
                      String(enabled),
                    );
                  } catch {}
                }}
              >
                <CheckCircle2 size={16} /> Correction immédiate
              </button>
            )}
            {!result && session.meta.mode === "simulation" && (
              <PracticeTimer
                mode="simulation"
                deadlineAt={deadline}
                totalSeconds={exam.durationSeconds}
                serverOffset={offset.current}
              />
            )}
            {result ? (
              <span className="badge">
                {result.score}/{result.total}
              </span>
            ) : (
              <button
                className={`button ${styles.finishButton}`}
                disabled={busy}
                onClick={() => setConfirmFinish(true)}
              >
                <ClipboardCheck size={16} /> Terminer l’épreuve
              </button>
            )}
          </div>
        </header>
        <ErrorMessage message={error} />
        {confirmFinish && !result && (
          <div className="panel stack" role="alert">
            <b>Terminer cette session ?</b>
            <p>
              {unanswered
                ? `${unanswered} question(s) sans réponse seront comptées comme incorrectes.`
                : "Toutes les questions ont une réponse."}{" "}
              Les corrections seront affichées.
            </p>
            <div className="row">
              <button
                className="button"
                onClick={() => setConfirmFinish(false)}
              >
                Continuer
              </button>
              <button
                className="button primary"
                disabled={busy}
                onClick={() => void finish()}
              >
                Valider mes réponses
              </button>
            </div>
          </div>
        )}
        {result && (
          <div className={styles.resultSection}>
            <ExamResults
              moment={moment}
              elapsedSeconds={session.meta.completedDurationSeconds}
              exam={exam.config.exam}
              skill="reading"
              estimate={result.estimate}
              marks={`${result.score}/${result.total}`}
              unanswered={result.unanswered}
            />
            <TaskBreakdown
              breakdown={result.breakdown}
              onTrain={(type) =>
                window.dispatchEvent(
                  new CustomEvent("frenchprep:create-lesson", {
                    detail: {
                      skill: "reading",
                      exam: exam.config.exam,
                      level: exam.config.level,
                      theme: exam.config.theme,
                      readingFormat: "exam",
                      readingScope: "targeted",
                      readingFocus: type,
                    },
                  }),
                )
              }
            />
            <Surface
              material="panel"
              padding="regular"
              className={`${styles.nextStep} motion-enter`}
              data-results-next
            >
              <div className={styles.nextActions}>
                <ControlButton
                  size="row"
                  icon={<OpenIcon size={iconSize.md} aria-hidden="true" />}
                  disabled={!entries.some(
                    (e) =>
                      result.corrections.find((c) => c.id === e.question.id)
                        ?.correctOption !== answers[e.question.id],
                  )}
                  onClick={() => {
                    setFilter("errors");
                    const first = entries.findIndex(
                      (e) =>
                        result.corrections.find((c) => c.id === e.question.id)
                          ?.correctOption !== answers[e.question.id],
                    );
                    if (first >= 0) setIndex(first);
                    document
                      .querySelector("[data-exam-question]")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                >
                  Revoir les erreurs
                </ControlButton>
                <ControlButton
                  variant="primary"
                  size="row"
                  icon={<RestartIcon size={iconSize.md} aria-hidden="true" />}
                  disabled={busy}
                  onClick={() => void start(true)}
                >
                  Refaire cette épreuve
                </ControlButton>
              </div>
              <div className={styles.nextMode}>
                <span className={styles.nextModeLabel} id="next-attempt-mode">
                  Prochaine tentative
                </span>
                <Tabs
                  size="row"
                  label="Mode de la prochaine tentative"
                  value={mode}
                  onChange={setMode}
                  items={[
                    {
                      id: "practice",
                      label: "Pratique accompagnée",
                      icon: <HintIcon size={iconSize.sm} aria-hidden="true" />,
                    },
                    {
                      id: "simulation",
                      label: "Simulation chronométrée",
                      icon: <DurationIcon size={iconSize.sm} aria-hidden="true" />,
                    },
                  ]}
                />
              </div>
            </Surface>
          </div>
        )}
        <div className={styles.layout} data-exam-question>
          <section
            className={`panel ${styles.source}`}
            aria-label="Documents de la question"
          >
            <Source
              unit={current.unit}
              corrections={corrections.filter((c) =>
                current.unit.questions.some((q) => q.id === c.id),
              )}
            />
          </section>
          <section
            className={`quiz-question-card revision-question-main ${styles.question}`}
          >
            <div className="revision-question-meta">
              <span className="revision-kind-pill">
                <BookOpen size={14} /> Compréhension écrite
              </span>
              <span>
                Question {index + 1}/{exam.count}
              </span>
              <button
                className={`flag-button ${flags.includes(current.question.id) ? "active" : ""}`}
                onClick={() =>
                  save({
                    ...snapshot.current,
                    flags: flags.includes(current.question.id)
                      ? flags.filter((id) => id !== current.question.id)
                      : [...flags, current.question.id],
                  })
                }
                disabled={!!result}
              >
                <Flag size={15} />{" "}
                {flags.includes(current.question.id) ? "Signalée" : "À revoir"}
              </button>
            </div>
            <h2 lang="fr">
              <Words text={current.question.questionFrench} />
            </h2>
            <div
              className="revision-answer-options"
              role="radiogroup"
              aria-label="Choisir une réponse"
            >
              {letters.map((letter) => {
                const selected = answers[current.question.id] === letter;
                const correct = correction?.correctOption === letter;
                return (
                  <div
                    role="radio"
                    aria-checked={selected}
                    aria-disabled={!!result}
                    tabIndex={result ? -1 : 0}
                    key={letter}
                    className={`revision-answer-option ${selected ? "selected" : ""} ${correct ? "correct" : ""} ${correction && selected && !correct ? "wrong" : ""}`}
                    onClick={(e) => {
                      if (!result && !e.defaultPrevented) {
                        save({
                          ...snapshot.current,
                          answers: {
                            ...snapshot.current.answers,
                            [current.question.id]: letter,
                          },
                        });
                        setFeedback((value) => {
                          const next = { ...value };
                          delete next[current.question.id];
                          return next;
                        });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.target === e.currentTarget &&
                        !result &&
                        ["Enter", " "].includes(e.key)
                      ) {
                        e.preventDefault();
                        save({
                          ...snapshot.current,
                          answers: {
                            ...snapshot.current.answers,
                            [current.question.id]: letter,
                          },
                        });
                        setFeedback((value) => {
                          const next = { ...value };
                          delete next[current.question.id];
                          return next;
                        });
                      }
                    }}
                  >
                    <span>{letter}</span>
                    <b lang="fr">
                      <Words text={current.question.options[letter]} />
                    </b>
                    {correct && <CheckCircle2 size={18} />}
                  </div>
                );
              })}
            </div>
            {!result && (
              <div className={styles.answerActions}>
                {answers[current.question.id] && (
                  <button
                    className="button"
                    onClick={() => {
                      const next = { ...snapshot.current.answers };
                      delete next[current.question.id];
                      save({ ...snapshot.current, answers: next });
                      setFeedback((value) => {
                        const next = { ...value };
                        delete next[current.question.id];
                        return next;
                      });
                    }}
                  >
                    <Eraser size={15} /> Effacer mon choix
                  </button>
                )}
              </div>
            )}
            {correction && (
              <div
                className={`${styles.feedback} ${answers[current.question.id] === correction.correctOption ? styles.feedbackSuccess : styles.feedbackError}`}
              >
                <div className={styles.feedbackVerdict}>
                  {answers[current.question.id] === correction.correctOption ? (
                    <CheckCircle2 size={18} />
                  ) : (
                    <XCircle size={18} />
                  )}
                  <b>
                    {answers[current.question.id] === correction.correctOption
                      ? "Bonne réponse"
                      : "À revoir"}
                  </b>
                </div>
                <div className={styles.expectedAnswer}>
                  <span className={styles.feedbackLabel}>
                    Réponse attendue · {correction.correctOption}
                  </span>
                  <p>
                    <Words
                      text={current.question.options[correction.correctOption]}
                    />
                  </p>
                </div>
                <div className={styles.feedbackSection}>
                  <span className={styles.feedbackLabel}>
                    <Lightbulb size={14} /> Pourquoi cette réponse
                  </span>
                  <p>
                    <Words text={correction.explanation} />
                  </p>
                </div>
                {correction.evidence.quote && (
                  <div className={styles.feedbackSection}>
                    <span className={styles.feedbackLabel}>
                      <BookOpen size={14} /> Preuve dans le document
                    </span>
                    <blockquote>
                      <Words text={correction.evidence.quote} />
                    </blockquote>
                    <p className={styles.evidenceNote}>
                      <Words text={correction.evidence.reasoning} />
                    </p>
                  </div>
                )}
                <details className={styles.choiceAnalysis}>
                  <summary>Comprendre les quatre choix</summary>
                  {letters.map((letter) => (
                    <div className={styles.distractorRow} key={letter}>
                      <span
                        className={
                          letter === correction.correctOption
                            ? styles.correctLetter
                            : styles.choiceLetter
                        }
                      >
                        {letter}
                      </span>
                      <p>
                        <Words text={correction.distractorNotes[letter]} />
                      </p>
                    </div>
                  ))}
                </details>
              </div>
            )}
          </section>
        </div>
        <nav
          className={`panel ${styles.navigation}`}
          aria-label="Navigation des questions"
        >
          <div className={styles.navigationHeader}>
            <div>
              <span className={styles.navigationTitle}>
                <LayoutGrid size={18} /> Parcourir les questions
              </span>
              <small>
                Question {index + 1} sur {exam.count}
              </small>
            </div>
            <div className={styles.navigationActions}>
              <button
                className="button"
                disabled={index === 0}
                onClick={() => jump(index - 1)}
              >
                <ArrowLeft size={16} /> Précédente
              </button>
              <button
                className="button primary"
                disabled={index === entries.length - 1}
                onClick={() => jump(index + 1)}
              >
                Suivante <ArrowRight size={16} />
              </button>
            </div>
          </div>
          <ChoiceCards
            compact
            label="Filtrer les questions"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Toutes", icon: <LayoutGrid size={14} /> },
              {
                value: "blank",
                label: "Sans réponse",
                icon: <CircleHelp size={14} />,
              },
              {
                value: "flagged",
                label: "Signalées",
                icon: <Flag size={14} />,
              },
              ...(result
                ? [
                    {
                      value: "errors",
                      label: "Erreurs",
                      icon: <XCircle size={14} />,
                    },
                  ]
                : []),
            ]}
          />
          <div className={styles.map}>
            {reviewIndexes.map(({ question, i }) => {
              const judged =
                result?.corrections.find((c) => c.id === question.id) ??
                (immediateCorrection ? feedback[question.id] : undefined);
              const correct =
                !!judged &&
                !!answers[question.id] &&
                judged.correctOption === answers[question.id];
              const wrong = !!judged && !!answers[question.id] && !correct;
              return (
                <button
                  key={question.id}
                  aria-label={`Question ${i + 1}${flags.includes(question.id) ? ", signalée" : ""}${correct ? ", correcte" : wrong ? ", incorrecte" : answers[question.id] ? ", répondue" : ", sans réponse"}`}
                  aria-current={i === index ? "step" : undefined}
                  className={`${styles.mapButton} ${correct ? styles.mapCorrect : wrong ? styles.mapError : answers[question.id] ? styles.answered : styles.mapBlank} ${i === index ? styles.current : ""}`}
                  onClick={() => jump(i)}
                >
                  {i + 1}
                  {correct ? (
                    <Check size={10} />
                  ) : wrong ? (
                    <X size={10} />
                  ) : (
                    flags.includes(question.id) && <Flag size={10} />
                  )}
                </button>
              );
            })}
          </div>
          {!reviewIndexes.length && (
            <p className="small muted">Aucune question dans ce filtre.</p>
          )}
        </nav>
        {result && (
          <AttemptHistory
            reference={lessonId}
            family="reading"
            currentId={session.sessionId}
            refreshKey={`${session.sessionId}:completed`}
            onCurrentDeleted={clearAttempt}
          />
        )}
      </section>
    </>
  );
}
