"use client";
import PracticeTimer, { legacyPracticeClock } from "./PracticeTimer";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Headphones,
  Mic,
  Flag,
  Check,
  Volume2,
  Square,
  RotateCcw,
  Target,
  ArrowLeft,
  ArrowRight,
  History,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  LayoutGrid,
  CircleHelp,
  X,
  Lightbulb,
} from "lucide-react";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  holdWordAudio,
  playFrenchAudio,
  stopFrenchAudio,
} from "@/lib/audioSettings";
import { competencyLabels } from "@/lib/exam-scoring";
import { duration, type Config, type PublicUnit } from "@/lib/competency-exam";
import type { AttemptState } from "@/lib/exam-attempt";
import ExamResults from "./ExamResults";
import AttemptHistory from "./AttemptHistory";
import ChoiceCards from "@/components/ui/ChoiceCards";
import s from "./ExamWorkspace.module.css";
type Reply = {
  sessionId: string;
  state: AttemptState;
  serverNow: number;
  review?: PublicUnit[];
  practiceCorrections?: NonNullable<AttemptState["result"]>["corrections"];
};
/** An examiner's words: heard as in the exam, so the popup neither shows them nor replays them. */
const EXAM_SOUND = {
  title: "Examen en cours",
  hideText: true,
  seekBlocked: "Pendant l’examen, on ne revient pas en arrière dans ce que dit l’examinateur.",
  speedBlocked: "Pendant l’examen, l’examinateur parle à sa vitesse.",
};
const Words = ({ text }: { text: string }) => <InteractiveText text={text} />;
function CorrectionDetails({
  correction,
  selected,
  options,
}: {
  correction: NonNullable<AttemptState["result"]>["corrections"][number];
  selected?: number;
  options: string[];
}) {
  const correct = selected === correction.answer;
  return (
    <div className={s.correction}>
      <div className={`${s.verdict} ${correct ? s.correctText : s.wrongText}`}>
        {correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
        <b>{correct ? "Bonne réponse" : "À revoir"}</b>
      </div>
      <div className={s.expected}>
        <small>
          Réponse attendue · {String.fromCharCode(65 + correction.answer)}
        </small>
        <p>
          <Words text={options[correction.answer] ?? "Réponse orale"} />
        </p>
      </div>
      <section>
        <small>
          <Lightbulb size={14} /> Pourquoi cette réponse
        </small>
        <p>
          <Words text={correction.explanation} />
        </p>
      </section>
      <section>
        <small>
          <Headphones size={14} /> Preuve dans l’audio
        </small>
        <blockquote>
          <Words text={correction.evidence} />
        </blockquote>
      </section>
      <details>
        <summary>Comprendre les quatre choix</summary>
        {correction.distractors.map((note, i) => (
          <div className={s.choiceNote} key={i}>
            <b>{String.fromCharCode(65 + i)}</b>
            <p>
              <Words text={note} />
            </p>
          </div>
        ))}
      </details>
    </div>
  );
}
const clock = (n: number) =>
  `${Math.floor(Math.max(0, n) / 60)}:${String(Math.max(0, n) % 60).padStart(2, "0")}`;
export default function CompetencyExamPlayer({
  setId,
  config,
  units,
  title,
  initial,
  forceOverview = false,
}: {
  setId: string;
  config: Config;
  units: PublicUnit[];
  title: string;
  initial?: Reply;
  forceOverview?: boolean;
}) {
  const { provider } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [immediateCorrection, setImmediateCorrection] = useState(false);
  const [questionFilter, setQuestionFilter] = useState("all");
  const [openReview, setOpenReview] = useState<string | null>(null);
  useEffect(() => {
    try {
      setImmediateCorrection(
        localStorage.getItem(`exam-correction:${setId}`) === "true",
      );
    } catch {}
  }, [setId]);
  const [session, setSession] = useState<Reply | null>(initial ?? null),
    [mode, setMode] = useState<"practice" | "simulation">("practice"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [now, setNow] = useState(Date.now()),
    [draft, setDraft] = useState(""),
    [recording, setRecording] = useState(false),
    [uploading, setUploading] = useState(false),
    [manualPrompt, setManualPrompt] = useState(""),
    [manualResponse, setManualResponse] = useState(""),
    [manualAction, setManualAction] = useState<"turn" | "evaluate">("evaluate");
  const latest = useRef(session),
    queue = useRef<Promise<unknown>>(Promise.resolve()),
    offset = useRef(0),
    audio = useRef<HTMLAudioElement>(null),
    played = useRef(""),
    recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    recordUnit = useRef(""),
    recordRelease = useRef<(() => void) | null>(null),
    textArea = useRef<HTMLTextAreaElement>(null),
    draftRef = useRef(draft),
    mounted = useRef(true),
    saveCounter = useRef(0);
  latest.current = session;
  draftRef.current = draft;
  const state = session?.state,
    u = units[state?.index ?? 0],
    finished = state?.phase === "finished";
  const [audioReady, setAudioReady] = useState(config.skill !== "listening"),
    [audioLoading, setAudioLoading] = useState(0);
  const syncing = useRef(false);
  function accept(reply: Reply) {
    if (!mounted.current) return;
    offset.current = reply.serverNow - Date.now();
    setSession(reply);
    latest.current = reply;
  }
  function request(
    action: string,
    extra: Record<string, unknown> = {},
    silent = false,
    overviewRestore = false,
    keepalive = false,
  ) {
    const work = async () => {
      const cur = latest.current;
      if (!silent) setBusy(true);
      try {
        const reply = await post<Reply>(
          "/api/exams/session",
          {
            setId,
            sessionId: cur?.sessionId,
            action,
            mode,
            index: cur?.state.index,
            legacyClock: legacyPracticeClock(
              (extra.sessionId as string | undefined) ?? cur?.sessionId,
            ),
            ...extra,
          },
          { keepalive },
        );
        if (!overviewRestore || reply.state.phase !== "finished") accept(reply);
        return reply;
      } catch (e) {
        if (mounted.current)
          setError(e instanceof Error ? e.message : String(e));
        throw e;
      } finally {
        if (!silent && mounted.current) setBusy(false);
      }
    };
    const promise = queue.current.catch(() => {}).then(work);
    queue.current = promise;
    return promise;
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      recorder.current?.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
      recordRelease.current?.();
      audio.current?.pause();
    };
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offset.current), 500);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (config.skill !== "listening") return;
    let active = true;
    void (async () => {
      try {
        for (let i = 0; i < units.length; i++) {
          const url = units[i].audio?.url;
          if (!url) throw new Error("Audio manquant.");
          const response = await fetch(url, { cache: "force-cache" });
          if (!response.ok)
            throw new Error(
              "Un audio n'est plus disponible. Recréez la série.",
            );
          await response.arrayBuffer();
          if (active) setAudioLoading(i + 1);
        }
        if (active) setAudioReady(true);
      } catch (e) {
        if (active) setError(String(e));
      }
    })();
    return () => {
      active = false;
    };
  }, [setId]);
  useEffect(() => {
    if (forceOverview) return;
    if (initial) {
      if (initial.state.phase === "audio") {
        played.current = units[initial.state.index].id;
        void request("interrupt", {}, true).catch(() => {});
      }
      return;
    }
    void (async () => {
      try {
        const id = localStorage.getItem(`exam-attempt:${setId}`);
        if (id) {
          const reply = await request("start", { sessionId: id }, true, true);
          if (reply.state.phase === "audio") {
            played.current = units[reply.state.index].id;
            await request("interrupt", {}, true);
          }
        }
      } catch {}
    })();
  }, [setId, forceOverview]);
  useEffect(() => {
    if (session)
      try {
        localStorage.setItem(`exam-attempt:${setId}`, session.sessionId);
      } catch {}
  }, [session?.sessionId, setId]);
  useEffect(() => {
    const savedDraft = state?.drafts[u.id] ?? "";
    let recovered = savedDraft;
    if (session) try {
      const local = JSON.parse(localStorage.getItem(`frenchprep:exam-draft:${session.sessionId}:${u.id}`) || "null");
      if (local && local.baseText === savedDraft && typeof local.text === "string") recovered = local.text;
    } catch {}
    setDraft(recovered);
  }, [u.id, session?.sessionId]);
  function rememberDraft(value: string) {
    setDraft(value);
    if (session) try {
      localStorage.setItem(`frenchprep:exam-draft:${session.sessionId}:${u.id}`, JSON.stringify({
        text: value, baseText: latest.current?.state.drafts[u.id] ?? "",
      }));
    } catch {}
  }
  useEffect(() => {
    if (config.skill !== "writing" || !session || finished) return;
    const sequence = ++saveCounter.current;
    const timeout = setTimeout(() => {
      if (sequence === saveCounter.current)
        void request("save", { draft }, true).catch(() => {});
    }, 700);
    return () => clearTimeout(timeout);
  }, [draft, u.id, session?.sessionId, finished]);
  useEffect(() => {
    if (!session || finished) return;
    const end = state?.phaseDeadline;
    const overall = state?.deadlineAt;
    if (
      (end && now >= end && state?.phase !== "audio") ||
      (overall && now >= overall)
    ) {
      if (recording) {
        recorder.current?.stop();
        return;
      }
      if (!uploading && !syncing.current) {
        syncing.current = true;
        void request("sync", {}, true)
          .catch(() => {})
          .finally(() => {
            syncing.current = false;
          });
      }
    }
  }, [Math.floor(now / 1000), state?.phase, finished, uploading, recording]);
  useEffect(() => {
    if (state?.phase !== "audio" || !u.audio || !audio.current) return;
    if (played.current === u.id) return;
    played.current = u.id;
    stopFrenchAudio();
    const release = holdWordAudio(`exam:${setId}`);
    void audio.current.play().catch(() => {
      setError(
        "La lecture audio a été bloquée. Recommencez une tentative après avoir autorisé le son.",
      );
      void request("interrupt", {}, true).catch(() => {});
    });
    return () => {
      release();
      audio.current?.pause();
    };
  }, [state?.phase, u.id]);
  async function begin(fresh = false) {
    if (!audioReady) return;
    setError("");
    played.current = "";
    await request("start", {
      fresh,
      sessionId: fresh ? undefined : latest.current?.sessionId,
    }).catch(() => {});
  }
  async function startRecording() {
    try {
      setError("");
      stopFrenchAudio();
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      stream.current = media;
      if (!MediaRecorder.isTypeSupported("audio/webm")) {
        media.getTracks().forEach((t) => t.stop());
        throw new Error(
          "Votre navigateur doit prendre en charge l'enregistrement WebM.",
        );
      }
      const capturedUnit = u.id,
        sessionId = session!.sessionId;
      recordUnit.current = capturedUnit;
      const rec = new MediaRecorder(media, { mimeType: "audio/webm" }),
        chunks: Blob[] = [];
      recorder.current = rec;
      recordRelease.current = holdWordAudio(`record:${setId}`);
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        media.getTracks().forEach((t) => t.stop());
        recordRelease.current?.();
        recordRelease.current = null;
        if (!mounted.current) return;
        setRecording(false);
        setUploading(true);
        const form = new FormData();
        form.set("sessionId", sessionId);
        form.set("unitId", capturedUnit);
        form.set(
          "file",
          new File(chunks, "response.webm", { type: "audio/webm" }),
        );
        queue.current = queue.current
          .catch(() => {})
          .then(async () => {
            try {
              const response = await fetch("/api/exams/record", {
                  method: "POST",
                  body: form,
                }),
                out = await response.json();
              if (!response.ok) throw new Error(out.error);
              if (out.error) setError(`Audio conservé. ${out.error}`);
              const refreshed = await post<Reply>("/api/exams/session", {
                setId,
                sessionId,
                action: "sync",
              });
              accept(refreshed);
            } catch (e) {
              setError(String(e));
            } finally {
              if (mounted.current) setUploading(false);
            }
          });
      };
      rec.start(1000);
      setRecording(true);
    } catch (e) {
      setError(String(e));
    }
  }
  async function aiAction(action: "turn" | "evaluate", response?: string) {
    setBusy(true);
    setError("");
    try {
      await queue.current.catch(() => {});
      const out = await post<{ prompt?: string; reply?: string }>(
        `/api/exams/${action}`,
        { sessionId: latest.current!.sessionId, provider, response },
      );
      if (out.prompt) {
        setManualPrompt(out.prompt);
        setManualAction(action);
        return;
      }
      setManualPrompt("");
      setManualResponse("");
      await request("sync", {}, true);
      if (out.reply)
        void playFrenchAudio(out.reply, { source: EXAM_SOUND }).catch((e) => setError(String(e)));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const questions = u.questions;
  const review = session?.review ?? units;
  const allQuestions = units.flatMap((unit) =>
    unit.questions.map((question) => ({ unitId: unit.id, question })),
  );
  function progressStatus(unit: PublicUnit) {
    if (config.skill === "listening") {
      const answered = unit.questions.filter(
        (question) => state?.answers[question.id] !== undefined,
      );
      if (!answered.length) return "unanswered";
      const corrections = finished
        ? state?.result?.corrections
        : immediateCorrection
          ? session?.practiceCorrections
          : undefined;
      const judged = corrections?.filter((correction) =>
        unit.questions.some((question) => question.id === correction.id),
      );
      if (judged?.length)
        return judged.every(
          (correction) => state?.answers[correction.id] === correction.answer,
        ) && answered.length === unit.questions.length
          ? "correctNumber"
          : "wrongNumber";
      return "answeredNumber";
    }
    return state?.drafts[unit.id]?.trim() ||
      state?.recordings[unit.id]?.some((record) => record.status === "ready")
      ? "answeredNumber"
      : "unanswered";
  }
  function clearAttempt() {
    localStorage.removeItem(`exam-attempt:${setId}`);
    latest.current = null;
    setSession(null);
    setDraft("");
    setManualPrompt("");
    played.current = "";
  }
  const recommendedSeconds =
    config.scope === "source"
      ? units.reduce(
          (sum, unit) =>
            sum +
            (unit.audio?.duration ?? 0) +
            unit.plan.preview +
            unit.plan.response,
          0,
        )
      : duration(config);
  const navigationButtons = (
    <nav
      className="row"
      aria-label="Navigation de l’épreuve"
      style={{ gap: 12 }}
    >
      <Link href={`/${config.skill}`} className="button small">
        <ArrowLeft size={16} />{" "}
        {config.skill === "listening"
          ? "Écoute"
          : config.skill === "writing"
            ? "Écriture"
            : "Oral"}
      </Link>
      {session && (
        <Link href={`/exams/${setId}?view=overview`} className="button small">
          <History size={15} /> Sessions et tentatives
        </Link>
      )}
    </nav>
  );
  const navigation = (
    <>
      {navigationButtons}
      <div className="page-heading" style={{ marginTop: 18 }}>
        <span className="eyebrow">
          {competencyLabels[config.skill].toUpperCase()} · FORMAT EXAMEN
        </span>
        <h1>{title}</h1>
      </div>
    </>
  );
  async function finishAttempt() {
    if (
      !(await confirm({
        title: "Terminer cette épreuve ?",
        message:
          "Vos réponses seront enregistrées. Les questions ou tâches manquantes resteront sans réponse.",
        confirmLabel: "Terminer l’épreuve",
      }))
    )
      return;
    await request(
      "finish",
      config.skill === "writing" ? { draft: draftRef.current } : {},
    ).catch(() => {});
  }
  if (!session)
    return (
      <>
        {navigation}
        <section className={`${s.workspace} panel`}>
          <span className="eyebrow">
            FORMAT EXAMEN · {config.exam.toUpperCase()} CANADA
          </span>
          <h2>Préparer votre session</h2>
          <p>
            {config.skill === "listening"
              ? `${units.reduce((sum, u) => sum + u.questions.length, 0)} questions · ${units.length} audios`
              : `${units.length} tâches`}{" "}
            ·{" "}
            {Math.ceil(
              (config.scope === "source"
                ? units.reduce(
                    (sum, unit) =>
                      sum +
                      (unit.audio?.duration ?? 0) +
                      unit.plan.preview +
                      unit.plan.response,
                    0,
                  )
                : duration(config)) / 60,
            )}{" "}
            minutes maximum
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
                  "À votre rythme · chronomètre avec pause · correction après remise",
              },
              {
                value: "simulation",
                label: "Simulation chronométrée",
                detail: `${Math.ceil(recommendedSeconds / 60)} minutes · temps continu · correction à la fin`,
              },
            ]}
          />
          <p className={s.notice}>
            Le survol des mots et leur menu restent disponibles. Les
            prononciations demandées pendant un audio ou un enregistrement
            attendent sa fin. Les niveaux CECR et NCLC sont des estimations
            provisoires.
          </p>
          {config.skill !== "writing" && (
            <button
              className="button"
              onClick={() =>
                void playFrenchAudio(
                  "Bonjour. Le son fonctionne. Vous pouvez commencer votre entraînement.",
                  { source: { title: "Vérification du son" } },
                ).catch((e) => setError(String(e)))
              }
            >
              <Volume2 size={16} />
              Vérifier le son
            </button>
          )}
          <ErrorMessage message={error} />
          <button
            className="button primary"
            disabled={busy || !audioReady}
            onClick={() => void begin()}
          >
            {audioReady
              ? "Commencer ou reprendre"
              : `Préparation des audios · ${audioLoading}/${units.length}`}
          </button>
        </section>
        <AttemptHistory
          reference={setId}
          family="competency"
          onCurrentDeleted={clearAttempt}
        />
      </>
    );
  return (
    <>
      {navigation}
      <section className={s.workspace}>
        <header className={s.toolbar}>
          <div>
            <span className="eyebrow">
              {config.exam.toUpperCase()} CANADA ·{" "}
              {competencyLabels[config.skill]}
            </span>
            <h2>{finished ? "Votre bilan" : u.title}</h2>
            <small>
              {state!.mode === "simulation"
                ? "Simulation avec aides lexicales"
                : "Pratique accompagnée"}{" "}
              ·{" "}
              {finished
                ? "Épreuve terminée"
                : `Tâche ${state!.index + 1}/${units.length}`}
            </small>
          </div>
          <div className={s.toolbarActions}>
            {!finished &&
              config.skill === "listening" &&
              state!.mode === "practice" && (
                <button
                  className={`button ${s.correctionToggle}`}
                  aria-pressed={immediateCorrection}
                  onClick={() => {
                    const value = !immediateCorrection;
                    setImmediateCorrection(value);
                    try {
                      localStorage.setItem(
                        `exam-correction:${setId}`,
                        String(value),
                      );
                    } catch {}
                  }}
                >
                  <CheckCircle2 size={16} /> Correction immédiate
                </button>
              )}
            {!finished && state!.mode === "practice" ? (
              <PracticeTimer
                key={session.sessionId}
                mode="practice"
                attemptId={session.sessionId}
                timer={state!.timer}
                serverOffset={offset.current}
                recommendedSeconds={recommendedSeconds}
                onPause={(reason) =>
                  request("pause", { pauseReason: reason }, true, false, reason === "hidden")
                }
                onResume={(reason) =>
                  request("resume", { pauseReason: reason }, true)
                }
              />
            ) : !finished ? (
              <PracticeTimer
                mode="simulation"
                deadlineAt={state!.phaseDeadline ?? state!.deadlineAt}
                totalSeconds={
                  state!.phaseDeadline === null && state!.deadlineAt
                    ? Math.round((state!.deadlineAt - state!.startedAt) / 1000)
                    : undefined
                }
                serverOffset={offset.current}
                label={
                  state!.phase === "prep"
                    ? "Préparation"
                    : state!.phase === "preview"
                      ? "Lecture des choix"
                      : state!.phase === "audio"
                        ? "Écoute"
                        : state!.phaseDeadline !== null
                          ? "Temps de la tâche"
                          : "Temps total"
                }
              />
            ) : (
              <div className={s.timer} role="timer">
                Terminé
              </div>
            )}
            {!finished && (
              <button
                className={`button ${s.finishButton}`}
                disabled={busy || recording || uploading}
                onClick={() => void finishAttempt()}
              >
                <ClipboardCheck size={16} /> Terminer l’épreuve
              </button>
            )}
          </div>
        </header>
        <div className={s.progress}>
          {units.map((unit, i) =>
            config.skill === "writing" && config.exam === "tcf" && !finished ? (
              <button
                key={unit.id}
                className={`${s[progressStatus(unit)]} ${i === state!.index ? s.currentNumber : ""}`}
                disabled={busy}
                aria-label={`Ouvrir la tâche ${i + 1}`}
                onClick={() =>
                  void request("navigate", {
                    target: i,
                    draft: draftRef.current,
                  }).catch(() => {})
                }
              >
                {i + 1}{" "}
                {state!.drafts[unit.id]?.trim() ? <Check size={12} /> : ""}
              </button>
            ) : (
              <span
                key={unit.id}
                className={`${s[progressStatus(unit)]} ${i === state!.index ? s.currentNumber : ""}`}
              >
                {i + 1}{" "}
                {progressStatus(unit) === "correctNumber" ? (
                  <Check size={10} />
                ) : progressStatus(unit) === "wrongNumber" ? (
                  <X size={10} />
                ) : progressStatus(unit) === "answeredNumber" ? (
                  <Check size={10} />
                ) : (
                  ""
                )}
              </span>
            ),
          )}
        </div>
        <ErrorMessage message={error} />
        {finished ? (
          <>
            {state!.interrupted && (
              <p className={s.notice}>
                Tentative interrompue. Les réponses sont conservées; aucun
                niveau complet n'est attribué.
              </p>
            )}
            {state!.result && (
              <ExamResults
                elapsedSeconds={state!.completedDurationSeconds}
                exam={config.exam}
                skill={config.skill}
                estimate={state!.result.estimate}
                marks={
                  config.skill === "listening"
                    ? `${state!.result.score}/${state!.result.total}`
                    : `${units.length - state!.result.unanswered}/${units.length} tâches remises`
                }
                unanswered={state!.result.unanswered}
              />
            )}
            {config.skill !== "listening" && !state!.evaluation && (
              <button
                className="button primary"
                disabled={busy || uploading}
                onClick={() => void aiAction("evaluate")}
              >
                {busy ? "Évaluation…" : "Évaluer l'épreuve complète"}
              </button>
            )}
            {state!.result &&
              Object.entries(state!.result.breakdown).length > 0 && (
                <div className={s.choiceGrid}>
                  {Object.entries(state!.result.breakdown).map(
                    ([type, row]) => (
                      <div className="panel" key={type}>
                        <b>{type.replaceAll("_", " ")}</b>
                        <p>
                          {row.correct}/{row.total}
                        </p>
                      </div>
                    ),
                  )}
                </div>
              )}
            {review.map((unit) => (
              <details
                key={unit.id}
                id={`review-${unit.id}`}
                className={s.support}
                open={openReview === unit.id ? true : undefined}
                onToggle={(event) => {
                  if (!event.currentTarget.open && openReview === unit.id)
                    setOpenReview(null);
                }}
              >
                <summary>
                  <b>{unit.title}</b> · Revoir la tâche
                </summary>
                <p>
                  <Words text={unit.instructions} />
                </p>
                {unit.documents.map((d, i) => (
                  <article key={i}>
                    <b>
                      <Words text={d.title} />
                    </b>
                    <p>
                      <Words text={d.body} />
                    </p>
                  </article>
                ))}
                {config.skill === "writing" ? (
                  <article>
                    <Words text={state!.drafts[unit.id] || "Aucune réponse."} />
                  </article>
                ) : config.skill === "speaking" ? (
                  <>
                    {(state!.turns[unit.id] ?? []).map((t, i) => (
                      <div className={s.turn} key={i}>
                        <small>
                          {t.role === "candidate" ? "Vous" : "Interlocuteur"}
                        </small>
                        <p>
                          <Words text={t.text} />
                        </p>
                        {t.audioUrl && <audio src={t.audioUrl} controls />}
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    {unit.audio && (
                      <audio src={unit.audio.url} controls preload="none" />
                    )}
                    {unit.audio?.segments.map((seg, i) => (
                      <div className={s.turn} key={i}>
                        <button
                          className="button small"
                          onClick={(e) => {
                            const parent = e.currentTarget.closest("details");
                            const player = parent?.querySelector("audio");
                            if (player) {
                              player.currentTime = seg.start;
                              void player.play();
                            }
                          }}
                        >
                          {clock(Math.floor(seg.start))}
                        </button>
                        <Words text={seg.text} />
                      </div>
                    ))}
                    {unit.questions.map((q) => {
                      const correction = state!.result?.corrections.find(
                        (c) => c.id === q.id,
                      );
                      return (
                        <div key={q.id}>
                          <Words text={q.prompt} />
                          {correction && (
                            <CorrectionDetails
                              correction={correction}
                              selected={state!.answers[q.id]}
                              options={q.options}
                            />
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
                {state!.evaluation?.tasks
                  .find((t) => t.id === unit.id)
                  ?.criteria.map((criterion, i) => (
                    <div className={s.correction} key={i}>
                      <b>
                        {criterion.label} · {criterion.band}
                      </b>
                      <p>
                        <Words text={criterion.feedback} />
                      </p>
                      <blockquote>
                        <Words text={criterion.evidence} />
                      </blockquote>
                    </div>
                  ))}
              </details>
            ))}
            <ChoiceCards
              compact
              label="Mode de la prochaine tentative"
              value={mode}
              onChange={setMode}
              options={[
                { value: "practice", label: "Pratique accompagnée" },
                { value: "simulation", label: "Simulation chronométrée" },
              ]}
            />
            <div className={s.examActions}>
              <button
                className="button primary"
                onClick={() => void begin(true)}
                disabled={busy}
              >
                <RotateCcw size={16} /> Refaire cette épreuve
              </button>
              <button
                className="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("frenchprep:create-lesson", {
                      detail: {
                        skill: config.skill,
                        exam: config.exam,
                        step: 2,
                      },
                    }),
                  )
                }
              >
                <Target size={16} /> Créer un entraînement ciblé
              </button>
            </div>
          </>
        ) : (
          <div className={s.layout}>
            <section className={s.support}>
              <span className="eyebrow">CONSIGNE ET SUPPORTS</span>
              <p>
                <Words text={u.instructions} />
              </p>
              {u.documents.map((d, i) => (
                <article key={i}>
                  <h3>
                    <Words text={d.title} />
                  </h3>
                  <Words text={d.body} />
                </article>
              ))}
              {u.plan.type === "spoken_propositions" && u.visualUrls?.[0] && (
                <img
                  className={s.targetImage}
                  src={u.visualUrls[0]}
                  alt="Scène à associer à une proposition orale"
                />
              )}
              {config.skill === "listening" && (
                <>
                  <audio
                    ref={audio}
                    src={u.audio?.url}
                    preload="auto"
                    onEnded={() => void request("audio-ended").catch(() => {})}
                    onError={() => {
                      setError(
                        "Audio indisponible. La tentative doit être reprise.",
                      );
                      if (latest.current?.state.phase === "audio")
                        void request("interrupt").catch(() => {});
                    }}
                  />
                  <div className={s.stage}>
                    <Headphones size={30} />
                    <h3>
                      {state!.phase === "ready"
                        ? "Prêt à écouter"
                        : state!.phase === "preview"
                          ? "Découvrez les choix"
                          : state!.phase === "audio"
                            ? "Écoutez une seule fois"
                            : "Choisissez votre réponse"}
                    </h3>
                    {state!.phase === "ready" && (
                      <button
                        className="button primary"
                        disabled={busy}
                        onClick={() => void request("listen").catch(() => {})}
                      >
                        Lancer l'écoute
                      </button>
                    )}
                    <p className="small muted">
                      Le chronomètre continue pendant les actions sur les mots.
                    </p>
                  </div>
                </>
              )}
              {config.skill === "speaking" && (
                <>
                  <div className={s.stage}>
                    <Mic size={28} />
                    <h3>
                      {state!.phase === "prep"
                        ? "Préparez vos questions"
                        : "Votre échange"}
                    </h3>
                    <p>
                      {u.plan.prep
                        ? `${u.plan.prep / 60} min de préparation · `
                        : "Sans préparation · "}
                      {u.plan.seconds / 60} min d'échange
                    </p>
                  </div>
                  <div className={s.turn}>
                    <small>Interlocuteur · ouverture</small>
                    <p>
                      <Words text={u.opening} />
                    </p>
                    <button
                      className="button small"
                      disabled={recording}
                      onClick={() =>
                        void playFrenchAudio(u.opening, { source: EXAM_SOUND }).catch((e) =>
                          setError(String(e)),
                        )
                      }
                    >
                      <Volume2 size={14} />
                      Écouter
                    </button>
                  </div>
                  {(state!.turns[u.id] ?? []).map((t, i) => (
                    <div
                      className={`${s.turn} ${t.role === "candidate" ? s.candidate : ""}`}
                      key={i}
                    >
                      <small>
                        {t.role === "candidate" ? "Vous" : "Interlocuteur"}
                      </small>
                      <p>
                        <Words text={t.text} />
                      </p>
                    </div>
                  ))}
                </>
              )}
            </section>
            <section className={s.response}>
              {config.skill === "writing" ? (
                <>
                  <div className="row">
                    <b>Votre réponse</b>
                    <span className="badge">
                      {draft.trim() ? draft.trim().split(/\s+/).length : 0} mots
                      · {u.plan.min}
                      {u.plan.max ? `–${u.plan.max}` : " minimum"}
                    </span>
                  </div>
                  <div className={s.accentKeys}>
                    {["é", "è", "ê", "à", "ç", "ù", "œ", "É"].map((char) => (
                      <button
                        key={char}
                        aria-label={`Insérer ${char}`}
                        onClick={() => {
                          const el = textArea.current;
                          if (!el) return;
                          const pos = el.selectionStart,
                            end = el.selectionEnd;
                          rememberDraft(
                            draft.slice(0, pos) + char + draft.slice(end),
                          );
                          requestAnimationFrame(() => {
                            el.focus();
                            el.setSelectionRange(pos + 1, pos + 1);
                          });
                        }}
                      >
                        {char}
                      </button>
                    ))}
                  </div>
                  <textarea
                    ref={textArea}
                    value={draft}
                    spellCheck={state!.mode === "practice"}
                    onChange={(e) => rememberDraft(e.target.value)}
                    aria-label="Votre rédaction"
                    maxLength={20000}
                  />
                  <small className="muted">
                    Enregistrement automatique. Les mots restent accessibles
                    dans l'aperçu.
                  </small>
                  <details>
                    <summary>
                      Aperçu interactif · survol et menu des mots
                    </summary>
                    <article>
                      <Words text={draft || "Votre texte apparaîtra ici."} />
                    </article>
                  </details>
                </>
              ) : config.skill === "speaking" ? (
                <>
                  <h3>
                    {state!.phase === "prep"
                      ? "Temps de préparation"
                      : "Répondez à voix haute"}
                  </h3>
                  <p className="small muted">
                    Votre audio original et sa transcription seront conservés.
                    Aucun texte suggéré ne remplace votre réponse.
                  </p>
                  {state!.phase === "speaking" && (
                    <>
                      <button
                        className={`button primary ${s.mic} ${recording ? s.recording : ""}`}
                        disabled={uploading || busy}
                        onClick={() =>
                          recording
                            ? recorder.current?.stop()
                            : void startRecording()
                        }
                      >
                        {recording ? <Square size={20} /> : <Mic size={20} />}{" "}
                        {recording
                          ? "Arrêter et conserver l'audio"
                          : uploading
                            ? "Transcription en cours…"
                            : "Enregistrer ma réponse"}
                      </button>
                      <button
                        className="button"
                        disabled={
                          busy ||
                          uploading ||
                          recording ||
                          !state!.turns[u.id]?.some(
                            (t) => t.role === "candidate",
                          )
                        }
                        onClick={() => void aiAction("turn")}
                      >
                        Faire répondre l'interlocuteur
                      </button>
                      <p className="small muted">
                        Pour un échange en plusieurs tours, enregistrez chaque
                        réponse. L'analyse complète de la prononciation
                        nécessite Gemini API et les enregistrements originaux.
                      </p>
                    </>
                  )}
                </>
              ) : (
                questions.map((q) => (
                  <div key={q.id}>
                    <h3>
                      <Words text={q.prompt} />
                    </h3>
                    {u.plan.type === "picture_dialogue" ? (
                      <div className={s.pictures}>
                        {u.visualUrls?.map((url, i) => (
                          <div
                            className={`${s.option} ${state!.answers[q.id] === i ? s.selected : ""} ${immediateCorrection && session.practiceCorrections?.some((c) => c.id === q.id && c.answer === i) ? s.correctOption : ""} ${immediateCorrection && state!.answers[q.id] === i && session.practiceCorrections?.some((c) => c.id === q.id && c.answer !== i) ? s.wrongOption : ""}`}
                            key={url}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              aria-label={`Image ${String.fromCharCode(65 + i)}`}
                              checked={state!.answers[q.id] === i}
                              disabled={
                                state!.phase === "ready" ||
                                state!.phase === "audio"
                              }
                              onChange={() =>
                                void request("save", {
                                  answers: { [q.id]: i },
                                }).catch(() => {})
                              }
                            />
                            <img
                              src={url}
                              alt={`Scène ${String.fromCharCode(65 + i)}`}
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className={s.options}>
                        {[0, 1, 2, 3].map((i) => (
                          <div
                            className={`${s.option} ${state!.answers[q.id] === i ? s.selected : ""} ${immediateCorrection && session.practiceCorrections?.some((c) => c.id === q.id && c.answer === i) ? s.correctOption : ""} ${immediateCorrection && state!.answers[q.id] === i && session.practiceCorrections?.some((c) => c.id === q.id && c.answer !== i) ? s.wrongOption : ""}`}
                            key={i}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              aria-label={`Choix ${String.fromCharCode(65 + i)}`}
                              checked={state!.answers[q.id] === i}
                              disabled={
                                state!.phase === "ready" ||
                                state!.phase === "audio"
                              }
                              onChange={() =>
                                void request("save", {
                                  answers: { [q.id]: i },
                                }).catch(() => {})
                              }
                            />
                            <b>{String.fromCharCode(65 + i)}</b>
                            <Words text={q.options[i] ?? "Réponse orale"} />
                          </div>
                        ))}
                      </div>
                    )}
                    {immediateCorrection &&
                      session.practiceCorrections
                        ?.filter((c) => c.id === q.id)
                        .map((correction) => (
                          <CorrectionDetails
                            key={correction.id}
                            correction={correction}
                            selected={state!.answers[q.id]}
                            options={q.options}
                          />
                        ))}
                    <button
                      className="button small"
                      onClick={() =>
                        void request("save", {
                          flags: state!.flags.includes(q.id)
                            ? state!.flags.filter((id) => id !== q.id)
                            : [...state!.flags, q.id],
                        }).catch(() => {})
                      }
                    >
                      <Flag size={14} />
                      {state!.flags.includes(q.id)
                        ? "Retirer le signalement"
                        : "À revoir"}
                    </button>
                  </div>
                ))
              )}
              <div className="row" style={{ marginTop: 22 }}>
                <button
                  className="button primary"
                  disabled={
                    busy ||
                    uploading ||
                    recording ||
                    (config.skill === "listening" &&
                      state!.phase !== "response")
                  }
                  onClick={() =>
                    void request(
                      "advance",
                      config.skill === "writing"
                        ? { draft: draftRef.current }
                        : {},
                    ).catch(() => {})
                  }
                >
                  {state!.index === units.length - 1 ? (
                    <ClipboardCheck size={16} />
                  ) : (
                    <ArrowRight size={16} />
                  )}
                  {state!.phase === "prep"
                    ? "Commencer l'échange"
                    : state!.index === units.length - 1
                      ? "Terminer l'épreuve"
                      : "Tâche suivante"}
                </button>
              </div>
            </section>
          </div>
        )}
        {manualPrompt && (
          <>
            <ManualExchange
              prompt={manualPrompt}
              response={manualResponse}
              setResponse={setManualResponse}
            />
            <button
              className="button primary"
              disabled={busy || !manualResponse.trim()}
              onClick={() => void aiAction(manualAction, manualResponse)}
            >
              Appliquer l'évaluation ou la réplique
            </button>
          </>
        )}
        {finished && config.skill === "listening" && (
          <nav
            className={`panel ${s.questionNavigation}`}
            aria-label="Navigation des corrections"
          >
            <h3>
              <LayoutGrid size={18} /> Parcourir les questions
            </h3>
            <ChoiceCards
              compact
              label="Filtrer les questions"
              value={questionFilter}
              onChange={setQuestionFilter}
              options={[
                {
                  value: "all",
                  label: "Toutes",
                  icon: <LayoutGrid size={14} />,
                },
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
                {
                  value: "errors",
                  label: "Erreurs",
                  icon: <XCircle size={14} />,
                },
              ]}
            />
            <div className={s.numberMap}>
              {allQuestions.map(({ unitId, question }, index) => {
                const selected = state!.answers[question.id];
                const correction = state!.result?.corrections.find(
                  (item) => item.id === question.id,
                );
                const correct =
                  selected !== undefined && correction?.answer === selected;
                const wrong =
                  selected !== undefined && !!correction && !correct;
                if (
                  (questionFilter === "blank" && selected !== undefined) ||
                  (questionFilter === "flagged" &&
                    !state!.flags.includes(question.id)) ||
                  (questionFilter === "errors" && !wrong)
                )
                  return null;
                return (
                  <a
                    key={question.id}
                    href={`#review-${unitId}`}
                    onClick={() => setOpenReview(unitId)}
                    className={
                      correct
                        ? s.correctNumber
                        : wrong
                          ? s.wrongNumber
                          : s.unanswered
                    }
                    aria-label={`Question ${index + 1}, ${correct ? "correcte" : wrong ? "incorrecte" : "sans réponse"}`}
                  >
                    {index + 1}
                    {correct ? (
                      <Check size={10} />
                    ) : wrong ? (
                      <X size={10} />
                    ) : state!.flags.includes(question.id) ? (
                      <Flag size={10} />
                    ) : null}
                  </a>
                );
              })}
            </div>
          </nav>
        )}
        {finished && (
          <AttemptHistory
            reference={setId}
            family="competency"
            currentId={session.sessionId}
            refreshKey={`${session.sessionId}:${state!.evaluation ? "evaluated" : "completed"}`}
            onCurrentDeleted={clearAttempt}
          />
        )}
        {confirmDialog}
      </section>
    </>
  );
}
