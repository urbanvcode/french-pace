"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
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
import s from "./ReadingExamPlayer.module.css";
import t from "@/components/ui/Type.module.css";
import ExamResults from "@/components/exams/ExamResults";
import PracticeTimer, {
  legacyPracticeClock,
} from "@/components/exams/PracticeTimer";
import type { PauseReason } from "@/lib/exams/practice-timer";
import ChoiceCards from "@/components/ui/ChoiceCards";
import AttemptHistory from "@/components/exams/AttemptHistory";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import PageWash from "@/components/ui/PageWash";
import { ProgressBar } from "@/components/ui/Progress";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import {
  BackIcon,
  ClearChoiceIcon,
  ContinueIcon,
  CorrectIcon,
  DisclosureIcon,
  DurationIcon,
  EvidenceIcon,
  ExamIcon,
  FinishIcon,
  FlagIcon,
  GuideIcon,
  HintIcon,
  HistoryIcon,
  LoadingIcon,
  PlayIcon,
  QuestionsIcon,
  TableIcon,
  RestartIcon,
  TrainTaskIcon,
  UnansweredIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";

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
    <figure className={s.chart}>
      <figcaption>
        <span className={s.chartName}>Graphique {letter}</span> · <Words text={chart.title} />
      </figcaption>
      <span className={t.meta}>
        <Words text={chart.axisLabel} />
      </span>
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
      <details className={s.chartData}>
        <summary>
          <TableIcon size={iconSize.sm} aria-hidden="true" /> Données du graphique {letter}
        </summary>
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
          ? s.supportGrid
          : s.supports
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
            <mark key={j} className={s.blank}>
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
            className={`${s.document} ${s[doc.kind] || ""} motion-fade-in`}
          >
            <div className={s.documentMeta}>
              <span className={t.label}>
                {unit.type === "comparison"
                  ? `Texte ${letters[i]}`
                  : "Document"}
              </span>
              <span className={t.meta}>
                {i + 1}/{unit.documents.length}
              </span>
            </div>
            <h3 className={s.documentTitle}>
              <Words text={doc.title} targetWord={evidence} />
            </h3>
            {doc.heading && (
              <div className={s.heading}>
                <Words text={doc.heading} targetWord={evidence} />
              </div>
            )}
            <div className={s.body} lang="fr">
              {body}
            </div>
            {!!doc.rows.length && (
              <div className={s.tableScroll}>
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
  const snapshot = useRef({ answers, flags, index });
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const finishing = useRef(false);
  const offset = useRef(0);
  const { confirm, confirmDialog } = useConfirmDialog();
  // Counts hand-ins in this visit, so the bilan's « results » moment plays once after finishing and
  // never when a finished attempt is reopened. ExamResults takes it as `moment` (the quiz-results
  // session's change, joined at the merge).
  const [handIns, setHandIns] = useState(0);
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
      setHandIns((n) => n + 1);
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

  const flagged = flags.includes(current.question.id);
  const answered = exam.count - unanswered;
  const examName = `${exam.config.exam.toUpperCase()} Canada`;
  function choose(letter: Letter) {
    save({
      ...snapshot.current,
      answers: { ...snapshot.current.answers, [current.question.id]: letter },
    });
    setFeedback((value) => {
      const next = { ...value };
      delete next[current.question.id];
      return next;
    });
  }
  function clearChoice() {
    const next = { ...snapshot.current.answers };
    delete next[current.question.id];
    save({ ...snapshot.current, answers: next });
    setFeedback((value) => {
      const kept = { ...value };
      delete kept[current.question.id];
      return kept;
    });
  }
  async function askFinish() {
    setConfirmFinish(true);
    const yes = await confirm({
      title: "Terminer cette session ?",
      message: `${
        unanswered
          ? `${unanswered} question(s) sans réponse seront comptées comme incorrectes.`
          : "Toutes les questions ont une réponse."
      } Les corrections seront affichées.`,
      confirmLabel: "Valider mes réponses",
    });
    setConfirmFinish(false);
    if (yes) void finish();
  }

  const head = (
    <>
      <PageWash skill="reading" />
      <nav className={s.back} aria-label="Navigation de l’épreuve">
        <ControlLink href="/reading" icon={<BackIcon size={iconSize.md} />}>
          Lecture
        </ControlLink>
        {session && (
          <ControlLink
            href={`/study/${lessonId}?mode=reading&view=overview`}
            icon={<HistoryIcon size={iconSize.md} />}
          >
            Sessions et tentatives
          </ControlLink>
        )}
      </nav>
      <header className={s.pageHead}>
        <span className={s.kicker}>
          <SkillMark skill="reading" size="md" />
          <span className={t.label}>Compréhension écrite · format examen</span>
        </span>
        <h1 className={t.pageTitle}>{exam.title}</h1>
      </header>
    </>
  );
  if (!session)
    return (
      <div className={s.screen} data-reading-series>
        {head}
        <Surface
          as="section"
          material="panel"
          padding="none"
          tint="reading"
          className={`${s.start} motion-enter`}
          aria-labelledby="reading-start-title"
        >
          <div className={s.startHead}>
            <span className={t.label}>
              <ExamIcon size={iconSize.sm} aria-hidden="true" /> {examName} · Format examen
            </span>
            <h2 id="reading-start-title" className={t.panelTitle}>
              {exam.count} questions · {exam.units.length} supports et tâches
            </h2>
            <p className={t.body}>
              Documents indépendants et tâches variées. Le survol des mots et leur
              menu restent disponibles pendant toute la session.
            </p>
          </div>
          <ChoiceCards
            label="Votre session"
            value={mode}
            onChange={setMode}
            disabled={busy}
            options={[
              {
                value: "practice",
                label: "Pratique accompagnée",
                icon: <GuideIcon size={iconSize.md} />,
                detail:
                  "À votre rythme · sans limite de temps · correction question par question",
              },
              {
                value: "simulation",
                label: "Simulation chronométrée",
                icon: <DurationIcon size={iconSize.md} />,
                detail: `${Math.round(exam.durationSeconds / 60)} minutes · correction à la fin · les aides lexicales restent accessibles`,
              },
            ]}
          />
          <p className={t.meta}>
            En simulation, le temps continue lors d’un changement d’onglet ou
            d’un rechargement. Les aides lexicales restent accessibles. Il
            s’agit d’un entraînement, pas d’une certification officielle.
          </p>
          <ErrorMessage message={error} />
          <div className={s.startAction}>
            <ControlButton
              variant="primary"
              size="comfortable"
              className={s.tinted}
              icon={busy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <PlayIcon size={iconSize.md} />}
              disabled={busy}
              onClick={() => void start()}
            >
              {busy ? "Ouverture…" : "Commencer ou reprendre"}
            </ControlButton>
          </div>
        </Surface>
        <AttemptHistory
          reference={lessonId}
          family="reading"
          skill="reading"
          onCurrentDeleted={clearAttempt}
        />
      </div>
    );

  return (
    <div className={s.screen} data-reading-series>
      {head}
      <section className={`lesson-quiz ${s.player}`}>
        <Surface
          as="header"
          material="panel"
          padding="none"
          tint="reading"
          className={`${s.toolbar} motion-fade-in`}
        >
          <div className={s.toolbarMain}>
            <span className={t.label}>
              {examName} ·{" "}
              {session.meta.mode === "simulation"
                ? "Simulation"
                : "Pratique accompagnée"}
            </span>
            <h2 className={t.panelTitle}>
              {result
                ? "Votre épreuve est terminée"
                : taskLabels[current.unit.type]}
            </h2>
            <span className={t.meta}>
              Question {index + 1}/{exam.count} · {answered} réponses ·{" "}
              {flags.length} signalées
            </span>
            {!result && (
              <ProgressBar
                className={s.progress}
                value={answered}
                max={exam.count}
                colour="var(--skill-reading)"
                label={`${answered} réponses sur ${exam.count}`}
              />
            )}
          </div>
          <div className={s.toolbarActions}>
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
            {!result && session.meta.mode === "simulation" && (
              <PracticeTimer
                mode="simulation"
                deadlineAt={deadline}
                totalSeconds={exam.durationSeconds}
                serverOffset={offset.current}
              />
            )}
            {!result && session.meta.mode === "practice" && (
              <ControlButton
                size="row"
                aria-pressed={immediateCorrection}
                className={s.toggle}
                icon={<CorrectIcon size={iconSize.md} />}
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
                Correction immédiate
              </ControlButton>
            )}
            {result ? (
              <Badge size="large">
                {result.score}/{result.total}
              </Badge>
            ) : (
              <ControlButton
                size="row"
                icon={<FinishIcon size={iconSize.md} />}
                disabled={busy || confirmFinish}
                onClick={() => void askFinish()}
              >
                Terminer l’épreuve
              </ControlButton>
            )}
          </div>
        </Surface>
        <ErrorMessage message={error} />
        {result && (
          <div className={`${s.resultSection} motion-enter`}>
            <ExamResults
              {...{ moment: handIns }}
              elapsedSeconds={session.meta.completedDurationSeconds}
              exam={exam.config.exam}
              skill="reading"
              estimate={result.estimate}
              marks={`${result.score}/${result.total}`}
              unanswered={result.unanswered}
            />
            <div className={s.trainingGrid} data-reading-results>
              {Object.entries(result.breakdown).map(([type, value], i) => (
                <SurfaceButton
                  className={`${s.trainingCard} motion-enter`}
                  style={{ "--motion-order": i } as CSSProperties}
                  key={type}
                  onClick={() =>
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
                >
                  <SkillMark skill="reading" size="md" icon={TrainTaskIcon} />
                  <span className={s.trainingCopy}>
                    <span className={s.trainingName}>
                      {taskLabels[type as keyof typeof taskLabels]}
                    </span>
                    <span className={t.meta}>
                      {value.correct}/{value.total} bonnes réponses
                    </span>
                  </span>
                  <span className={s.go} aria-hidden="true">
                    <ContinueIcon size={iconSize.md} />
                  </span>
                </SurfaceButton>
              ))}
            </div>
            <Surface material="panel" padding="none" className={s.resultActions} data-reading-results>
              <ChoiceCards
                compact
                label="Mode de la prochaine tentative"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "practice", label: "Pratique accompagnée", icon: <GuideIcon size={iconSize.sm} /> },
                  { value: "simulation", label: "Simulation chronométrée", icon: <DurationIcon size={iconSize.sm} /> },
                ]}
              />
              <div className={s.resultButtons}>
                <ControlButton
                  size="row"
                  icon={<WrongIcon size={iconSize.md} />}
                  onClick={() => {
                    setFilter("errors");
                    const first = entries.findIndex(
                      (e) =>
                        result.corrections.find((c) => c.id === e.question.id)
                          ?.correctOption !== answers[e.question.id],
                    );
                    if (first >= 0) setIndex(first);
                  }}
                >
                  Revoir les erreurs
                </ControlButton>
                <ControlButton
                  variant="primary"
                  size="row"
                  className={s.tinted}
                  icon={<RestartIcon size={iconSize.md} />}
                  disabled={busy}
                  onClick={() => void start(true)}
                >
                  Refaire cette épreuve
                </ControlButton>
              </div>
            </Surface>
          </div>
        )}
        <div className={s.layout}>
          <Surface
            as="section"
            material="panel"
            padding="none"
            className={s.source}
            aria-label="Documents de la question"
          >
            <Source
              key={current.unit.id}
              unit={current.unit}
              corrections={corrections.filter((c) =>
                current.unit.questions.some((q) => q.id === c.id),
              )}
            />
          </Surface>
          <Surface
            as="section"
            material="panel"
            padding="none"
            className={`quiz-question-card ${s.question}`}
          >
            <div className={s.questionMeta}>
              <span className={t.label}>
                Question {index + 1}/{exam.count}
              </span>
              <ControlButton
                variant="icon"
                aria-pressed={flagged}
                className={s.flag}
                tooltip={flagged ? "Retirer le signalement" : "Signaler pour y revenir"}
                aria-label={flagged ? "Signalée" : "À revoir"}
                onClick={() =>
                  save({
                    ...snapshot.current,
                    flags: flagged
                      ? flags.filter((id) => id !== current.question.id)
                      : [...flags, current.question.id],
                  })
                }
                disabled={!!result}
              >
                <FlagIcon size={iconSize.md} />
              </ControlButton>
            </div>
            <h2 lang="fr" className={`${s.prompt} motion-step-forward`} key={current.question.id}>
              <Words text={current.question.questionFrench} />
            </h2>
            <div
              className={s.options}
              role="radiogroup"
              aria-label="Choisir une réponse"
            >
              {letters.map((letter, i) => {
                const selected = answers[current.question.id] === letter;
                const correct = correction?.correctOption === letter;
                const state = correct
                  ? "right"
                  : correction && selected
                    ? "wrong"
                    : selected
                      ? "picked"
                      : "idle";
                return (
                  <div
                    role="radio"
                    aria-checked={selected}
                    aria-disabled={!!result}
                    tabIndex={result ? -1 : 0}
                    key={`${current.question.id}-${letter}`}
                    data-state={state}
                    className={`${s.option} motion-enter ${state === "wrong" ? "motion-sway" : ""}`}
                    style={{ "--motion-order": i } as CSSProperties}
                    onClick={(e) => {
                      if (!result && !e.defaultPrevented) choose(letter);
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.target === e.currentTarget &&
                        !result &&
                        ["Enter", " "].includes(e.key)
                      ) {
                        e.preventDefault();
                        choose(letter);
                      }
                    }}
                  >
                    <span className={s.letter}>
                      {state === "right" ? (
                        <CorrectIcon size={iconSize.sm} className="motion-mark" />
                      ) : state === "wrong" ? (
                        <WrongIcon size={iconSize.sm} className="motion-mark" />
                      ) : (
                        letter
                      )}
                    </span>
                    <span lang="fr" className={s.optionText}>
                      <Words text={current.question.options[letter]} />
                    </span>
                  </div>
                );
              })}
            </div>
            {!result && answers[current.question.id] && (
              <div className={s.answerActions}>
                <ControlButton
                  size="row"
                  variant="quiet"
                  icon={<ClearChoiceIcon size={iconSize.md} />}
                  onClick={clearChoice}
                >
                  Effacer mon choix
                </ControlButton>
              </div>
            )}
            {correction && (
              <div
                className={`${s.feedback} motion-unfold`}
                data-verdict={
                  answers[current.question.id] === correction.correctOption
                    ? "right"
                    : "wrong"
                }
              >
                <div className={s.feedbackVerdict}>
                  {answers[current.question.id] === correction.correctOption ? (
                    <CorrectIcon size={iconSize.md} />
                  ) : (
                    <WrongIcon size={iconSize.md} />
                  )}
                  <span>
                    {answers[current.question.id] === correction.correctOption
                      ? "Bonne réponse"
                      : "À revoir"}
                  </span>
                </div>
                <div className={s.feedbackSection}>
                  <span className={t.label}>
                    Réponse attendue · {correction.correctOption}
                  </span>
                  <span className={t.body}>
                    <Words
                      text={current.question.options[correction.correctOption]}
                    />
                  </span>
                </div>
                <div className={s.feedbackSection}>
                  <span className={`${t.label} ${s.withIcon}`}>
                    <HintIcon size={iconSize.sm} aria-hidden="true" /> Pourquoi cette réponse
                  </span>
                  <span className={t.body}>
                    <Words text={correction.explanation} />
                  </span>
                </div>
                {correction.evidence.quote && (
                  <div className={s.feedbackSection}>
                    <span className={`${t.label} ${s.withIcon}`}>
                      <EvidenceIcon size={iconSize.sm} aria-hidden="true" /> Preuve dans le document
                    </span>
                    <blockquote className={s.quote}>
                      <Words text={correction.evidence.quote} />
                    </blockquote>
                    <span className={t.meta}>
                      <Words text={correction.evidence.reasoning} />
                    </span>
                  </div>
                )}
                <details className={s.choiceAnalysis}>
                  <summary>
                    <DisclosureIcon size={iconSize.sm} aria-hidden="true" className={s.chevron} />
                    Comprendre les quatre choix
                  </summary>
                  {letters.map((letter) => (
                    <div className={s.distractorRow} key={letter}>
                      <span
                        className={s.choiceLetter}
                        data-right={letter === correction.correctOption || undefined}
                      >
                        {letter}
                      </span>
                      <span className={t.body}>
                        <Words text={correction.distractorNotes[letter]} />
                      </span>
                    </div>
                  ))}
                </details>
              </div>
            )}
          </Surface>
        </div>
        <Surface
          as="nav"
          material="panel"
          padding="none"
          className={s.navigation}
          aria-label="Navigation des questions"
        >
          <div className={s.navigationHeader}>
            <div className={s.navigationTitle}>
              <span className={`${t.panelTitle} ${s.withIcon}`}>
                <QuestionsIcon size={iconSize.lg} aria-hidden="true" /> Parcourir les questions
              </span>
              <span className={t.meta}>
                Question {index + 1} sur {exam.count}
              </span>
            </div>
            <div className={s.navigationActions}>
              <ControlButton
                size="row"
                icon={<BackIcon size={iconSize.md} />}
                disabled={index === 0}
                onClick={() => jump(index - 1)}
              >
                Précédente
              </ControlButton>
              <ControlButton
                size="row"
                variant="primary"
                className={`${s.tinted} ${s.next}`}
                icon={<ContinueIcon size={iconSize.md} />}
                disabled={index === entries.length - 1}
                onClick={() => jump(index + 1)}
              >
                Suivante
              </ControlButton>
            </div>
          </div>
          <Tabs
            label="Filtrer les questions"
            value={filter}
            onChange={setFilter}
            size="row"
            items={[
              { id: "all", label: "Toutes", icon: <QuestionsIcon size={iconSize.sm} /> },
              {
                id: "blank",
                label: "Sans réponse",
                icon: <UnansweredIcon size={iconSize.sm} />,
              },
              {
                id: "flagged",
                label: "Signalées",
                icon: <FlagIcon size={iconSize.sm} />,
              },
              ...(result
                ? [
                    {
                      id: "errors",
                      label: "Erreurs",
                      icon: <WrongIcon size={iconSize.sm} />,
                    },
                  ]
                : []),
            ]}
          />
          <div className={s.map}>
            {reviewIndexes.map(({ question, i }) => {
              const judged =
                result?.corrections.find((c) => c.id === question.id) ??
                (immediateCorrection ? feedback[question.id] : undefined);
              const correct =
                !!judged &&
                !!answers[question.id] &&
                judged.correctOption === answers[question.id];
              const wrong = !!judged && !!answers[question.id] && !correct;
              const isFlagged = flags.includes(question.id);
              return (
                <SurfaceButton
                  key={question.id}
                  aria-label={`Question ${i + 1}${isFlagged ? ", signalée" : ""}${correct ? ", correcte" : wrong ? ", incorrecte" : answers[question.id] ? ", répondue" : ", sans réponse"}`}
                  aria-current={i === index ? "step" : undefined}
                  data-state={correct ? "right" : wrong ? "wrong" : answers[question.id] ? "answered" : "blank"}
                  className={s.mapButton}
                  onClick={() => jump(i)}
                >
                  {i + 1}
                  {correct ? (
                    <CorrectIcon size={iconSize.xs} className={s.mapMark} />
                  ) : wrong ? (
                    <WrongIcon size={iconSize.xs} className={s.mapMark} />
                  ) : (
                    isFlagged && <FlagIcon size={iconSize.xs} className={s.mapMark} />
                  )}
                </SurfaceButton>
              );
            })}
          </div>
          {!reviewIndexes.length && (
            <p className={t.meta}>Aucune question dans ce filtre.</p>
          )}
        </Surface>
        {result && (
          <AttemptHistory
            reference={lessonId}
            family="reading"
          skill="reading"
            currentId={session.sessionId}
            refreshKey={`${session.sessionId}:completed`}
            onCurrentDeleted={clearAttempt}
          />
        )}
      </section>
      {confirmDialog}
    </div>
  );
}
