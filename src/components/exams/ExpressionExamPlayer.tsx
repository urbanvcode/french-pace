// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { post } from "@/components/ui";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import RingMeter from "@/components/ui/RingMeter";
import SkillMark from "@/components/ui/SkillMark";
import SoundBars from "@/components/ui/SoundBars";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  ContinueIcon,
  ConversationIcon,
  CorrectIcon,
  DisclosureIcon,
  DurationIcon,
  EditIcon,
  FinishIcon,
  LoadingIcon,
  PlayIcon,
  RecordIcon,
  RefreshIcon,
  RevealIcon,
  SaveIcon,
  StopIcon,
  TaskIcon,
  TrainTaskIcon,
  VoiceIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import WritingPaper from "@/components/writing/WritingPaper";
import {
  holdWordAudio,
  playFrenchAudio,
  stopFrenchAudio,
} from "@/lib/audioSettings";
import { duration, type Config, type PublicUnit } from "@/lib/competency-exam";
import type { AttemptState, ExpressionEvaluation } from "@/lib/exams/session";
import { useAIProvider } from "@/lib/use-ai-provider";
import AttemptHistory from "./AttemptHistory";
import ExamBilan from "./ExamBilan";
import PracticeTimer, { legacyPracticeClock } from "./PracticeTimer";
import { ExamAlert, ExamPage, ExamStart, type SessionMode } from "./ExamFrame";
import { Words, paragraphs } from "./ExamDocuments";
import { EXAM_SOUND } from "./ListeningExamPlayer";
import s from "./ExamPlayer.module.css";

type Reply = {
  sessionId: string;
  state: AttemptState;
  serverNow: number;
  review?: PublicUnit[];
};
type Skill = "writing" | "speaking";
/** A marking or a turn that failed (13.6): what failed, whether a retry can help, what is kept. */
type StepFailure = {
  error: string;
  code?: string;
  retryable: boolean;
  kept?: string;
  evaluatedTasks?: string[];
};

/** Posts one AI step, reading a typed failure instead of throwing it away. */
async function aiStep<T>(
  url: string,
  body: unknown,
): Promise<{ ok: true; value: T } | { ok: false; failure: StepFailure }> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const value = await response.json().catch(() => ({}));
    if (!response.ok)
      return {
        ok: false,
        failure: {
          error:
            typeof value.error === "string"
              ? value.error
              : "Le service n’a pas répondu.",
          code: value.code,
          retryable: value.retryable !== false,
          kept: value.kept,
          evaluatedTasks: Array.isArray(value.evaluatedTasks)
            ? value.evaluatedTasks
            : undefined,
        },
      };
    return { ok: true, value: value as T };
  } catch {
    return {
      ok: false,
      failure: { error: "La connexion a été interrompue.", retryable: true },
    };
  }
}

const clock = (n: number) =>
  `${Math.floor(Math.max(0, n) / 60)}:${String(Math.floor(Math.max(0, n) % 60)).padStart(2, "0")}`;

/**
 * The writing and speaking exams (13.8), on the 13.2 engine. Writing uses the activity's writing page
 * (`WritingPaper`, 12.5) with the instructions beside it, saved as you type. Speaking prepares on a
 * stage of its own, then talks as a conversation: each answer is recorded and kept with its
 * transcript, and the examiner replies in turn. A failed marking or turn keeps everything and can
 * be tried again alone.
 */
export default function ExpressionExamPlayer({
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
  const skill = config.skill as Skill;
  const { provider } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [reply, setReply] = useState<Reply | null>(initial ?? null);
  const [mode, setMode] = useState<SessionMode>("practice");
  const [error, setError] = useState("");
  /** Something to know that needs no action, such as a recording kept without its transcript. */
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [draft, setDraft] = useState("");
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "failed">(
    "idle",
  );
  const [recording, setRecording] = useState(false);
  const [recordStart, setRecordStart] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [thinking, setThinking] = useState<"" | "turn" | "evaluate">("");
  const [failure, setFailure] = useState<{
    step: "turn" | "evaluate";
    detail: StepFailure;
  } | null>(null);
  const [reread, setReread] = useState(false);
  const [brief, setBrief] = useState(false);
  const [handIns, setHandIns] = useState(0);
  const latest = useRef<Reply | null>(initial ?? null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const offset = useRef(0);
  const draftRef = useRef(draft);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recordRelease = useRef<(() => void) | null>(null);
  const syncing = useRef(false);
  const saveCounter = useRef(0);
  const mounted = useRef(true);
  draftRef.current = draft;

  const state = reply?.state;
  const finished = state?.phase === "finished";
  const unit = units[state?.index ?? 0];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      recorder.current?.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
      recordRelease.current?.();
    };
  }, []);

  const accept = useCallback(
    (next: Reply) => {
      if (!mounted.current) return;
      offset.current = next.serverNow - Date.now();
      latest.current = next;
      setReply(next);
      try {
        localStorage.setItem(`exam-attempt:${setId}`, next.sessionId);
      } catch {}
    },
    [setId],
  );

  const request = useCallback(
    (
      action: string,
      extra: Record<string, unknown> = {},
      keepalive = false,
    ) => {
      const work = queue.current
        .catch(() => {})
        .then(async () => {
          const current = latest.current;
          const next = await post<Reply>(
            "/api/exams/session",
            {
              setId,
              sessionId: current?.sessionId,
              action,
              mode,
              index: current?.state.index,
              legacyClock: legacyPracticeClock(current?.sessionId),
              ...extra,
            },
            { keepalive },
          );
          accept(next);
          return next;
        });
      queue.current = work.catch(() => {});
      return work;
    },
    [setId, mode, accept],
  );
  const run = (action: string, extra: Record<string, unknown> = {}) => {
    setNotice("");
    return request(action, extra).catch((e: Error) => {
      setError(e.message);
      return null;
    });
  };

  // Back to an attempt in progress, unless the history asked for the overview.
  useEffect(() => {
    if (forceOverview || initial) return;
    void (async () => {
      try {
        const id = localStorage.getItem(`exam-attempt:${setId}`);
        if (!id) return;
        const next = await post<Reply>("/api/exams/session", {
          setId,
          sessionId: id,
          action: "start",
          legacyClock: legacyPracticeClock(id),
        });
        if (next.state.phase !== "finished") accept(next);
      } catch {}
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setId, forceOverview]);

  useEffect(() => {
    const timer = window.setInterval(
      () => setNow(Date.now() + offset.current),
      500,
    );
    return () => clearInterval(timer);
  }, []);

  // The task's draft: the server's, or a newer one this browser kept if the last save didn't land.
  const unitId = unit?.id;
  useEffect(() => {
    if (!reply || !unitId) return;
    const server = latest.current?.state.drafts[unitId] ?? "";
    let text = server;
    try {
      const local = JSON.parse(
        localStorage.getItem(
          `frenchprep:exam-draft:${reply.sessionId}:${unitId}`,
        ) || "null",
      );
      if (local && local.baseText === server && typeof local.text === "string")
        text = local.text;
    } catch {}
    setDraft(text);
    setReread(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, reply?.sessionId]);

  function write(value: string) {
    setDraft(value);
    if (!reply || !unitId) return;
    try {
      localStorage.setItem(
        `frenchprep:exam-draft:${reply.sessionId}:${unitId}`,
        JSON.stringify({
          text: value,
          baseText: latest.current?.state.drafts[unitId] ?? "",
        }),
      );
    } catch {}
  }

  // Saved as you type, a moment after the last key.
  useEffect(() => {
    if (skill !== "writing" || !reply || finished) return;
    if (draft === (latest.current?.state.drafts[unitId ?? ""] ?? "")) return;
    const sequence = ++saveCounter.current;
    const timeout = setTimeout(() => {
      if (sequence !== saveCounter.current) return;
      setSaved("saving");
      request("save", { draft })
        .then(() => sequence === saveCounter.current && setSaved("saved"))
        .catch(() => setSaved("failed"));
    }, 700);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, unitId, reply?.sessionId, finished]);

  // The server owns time: when a phase or the attempt is due, ask it where things stand.
  const second = Math.floor(now / 1000);
  useEffect(() => {
    if (!state || finished) return;
    const due =
      (state.phaseDeadline && now >= state.phaseDeadline) ||
      (state.deadlineAt && now >= state.deadlineAt);
    if (!due) return;
    if (recording) {
      recorder.current?.stop();
      return;
    }
    if (uploading || syncing.current) return;
    syncing.current = true;
    void request("sync", skill === "writing" ? { draft: draftRef.current } : {})
      .catch(() => {})
      .finally(() => {
        syncing.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [second, state?.phase, finished, uploading, recording]);

  async function begin(fresh = false) {
    setBusy(true);
    setError("");
    setFailure(null);
    try {
      await request("start", {
        fresh,
        sessionId: fresh ? undefined : latest.current?.sessionId,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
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
        media.getTracks().forEach((track) => track.stop());
        throw new Error(
          "Votre navigateur doit prendre en charge l’enregistrement WebM.",
        );
      }
      const capturedUnit = unit.id;
      const sessionId = reply!.sessionId;
      const rec = new MediaRecorder(media, { mimeType: "audio/webm" });
      const chunks: Blob[] = [];
      recorder.current = rec;
      recordRelease.current = holdWordAudio(`record:${setId}`);
      rec.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      rec.onstop = () => {
        media.getTracks().forEach((track) => track.stop());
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
              });
              const out = await response.json();
              if (!response.ok) throw new Error(out.error);
              if (out.error)
                setNotice(
                  `Votre audio est gardé, sans transcription pour l’instant. ${out.error}`,
                );
              accept(
                await post<Reply>("/api/exams/session", {
                  setId,
                  sessionId,
                  action: "sync",
                }),
              );
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            } finally {
              if (mounted.current) setUploading(false);
            }
          });
      };
      rec.start(1000);
      setRecordStart(Date.now());
      setRecording(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function aiAction(step: "turn" | "evaluate") {
    setThinking(step);
    setError("");
    setFailure(null);
    await queue.current.catch(() => {});
    const out = await aiStep<{ prompt?: string; reply?: string }>(
      `/api/exams/${step}`,
      { sessionId: latest.current!.sessionId, provider },
    );
    if (!mounted.current) return;
    if (!out.ok) {
      setFailure({ step, detail: out.failure });
      // Tasks marked before the failure are saved: show them.
      await request("sync").catch(() => {});
    } else if (out.value.prompt)
      setError(
        "Cette action demande une connexion IA automatique. Choisissez-en une dans les réglages.",
      );
    else {
      await request("sync").catch(() => {});
      if (out.value.reply)
        void playFrenchAudio(out.value.reply, { source: EXAM_SOUND }).catch(
          (e) => setError(String(e)),
        );
    }
    setThinking("");
  }

  async function finishAttempt() {
    const yes = await confirm({
      title: "Terminer l’épreuve ?",
      message:
        "Vos réponses sont gardées. Les tâches sans réponse restent vides.",
      confirmLabel: "Terminer l’épreuve",
    });
    if (!yes) return;
    const next = await run(
      "finish",
      skill === "writing" ? { draft: draftRef.current } : {},
    );
    if (next) setHandIns((n) => n + 1);
  }

  function clearAttempt() {
    try {
      localStorage.removeItem(`exam-attempt:${setId}`);
    } catch {}
    latest.current = null;
    setReply(null);
    setDraft("");
  }

  const recommended =
    config.scope === "source"
      ? units.reduce((sum, u) => sum + u.plan.prep + u.plan.seconds, 0)
      : duration(config);
  const minutes = Math.ceil(recommended / 60);
  const examName = `${config.exam.toUpperCase()} Canada`;

  if (!reply)
    return (
      <ExamPage skill={skill} title={title}>
        <ExamStart
          skill={skill}
          facts={
            skill === "writing"
              ? [
                  {
                    icon: <TaskIcon size={iconSize.md} />,
                    text: (
                      <>
                        <b>{units.length} tâches</b> à rédiger, avec le nombre
                        de mots attendu
                      </>
                    ),
                  },
                  {
                    icon: <DurationIcon size={iconSize.md} />,
                    text: (
                      <>
                        <b>{minutes} minutes</b> au plus
                      </>
                    ),
                  },
                  {
                    icon: <SaveIcon size={iconSize.md} />,
                    text: "Votre texte est enregistré pendant que vous écrivez",
                  },
                  {
                    icon: <AiIcon size={iconSize.md} />,
                    text: "Une évaluation par critère après la remise, si vous la demandez",
                  },
                ]
              : [
                  {
                    icon: <TaskIcon size={iconSize.md} />,
                    text: (
                      <>
                        <b>{units.length} tâches</b> à l’oral, avec un
                        examinateur qui vous répond
                      </>
                    ),
                  },
                  {
                    icon: <DurationIcon size={iconSize.md} />,
                    text: (
                      <>
                        <b>{minutes} minutes</b> au plus, préparation comprise
                      </>
                    ),
                  },
                  {
                    icon: <RecordIcon size={iconSize.md} />,
                    text: "Chaque réponse est enregistrée et gardée avec sa transcription",
                  },
                  {
                    icon: <AiIcon size={iconSize.md} />,
                    text: "Une évaluation par critère après la remise, si vous la demandez",
                  },
                ]
          }
          mode={mode}
          onMode={setMode}
          practiceDetail="À votre rythme · pause possible · évaluation après la remise"
          simulationDetail={`${minutes} minutes · temps continu · évaluation à la fin`}
          busy={busy}
          error={error}
          onBegin={() => void begin()}
          onSoundCheck={
            skill === "speaking"
              ? () =>
                  void playFrenchAudio(
                    "Bonjour. Le son fonctionne. Vous pouvez commencer votre entraînement.",
                    { source: { title: "Vérification du son" } },
                  ).catch((e) => setError(String(e)))
              : undefined
          }
          note={`${examName} · un entraînement, pas une certification. Le survol des mots et leur menu restent disponibles ; les niveaux CECR et NCLC sont des estimations.`}
        />
        <AttemptHistory
          reference={setId}
          family="competency"
          skill={skill}
          onCurrentDeleted={clearAttempt}
        />
      </ExamPage>
    );

  const timer = finished ? null : state!.mode === "practice" ? (
    <PracticeTimer
      key={reply.sessionId}
      mode="practice"
      attemptId={reply.sessionId}
      timer={state!.timer}
      serverOffset={offset.current}
      recommendedSeconds={recommended}
      onPause={(reason) =>
        request("pause", { pauseReason: reason }, reason === "hidden").then(
          () => {},
        )
      }
      onResume={(reason) =>
        request("resume", { pauseReason: reason }).then(() => {})
      }
    />
  ) : (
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
          : state!.phaseDeadline !== null
            ? "Temps de la tâche"
            : "Temps total"
      }
    />
  );

  const last = state!.index === units.length - 1;
  const blocked = busy || uploading || recording || Boolean(thinking);
  const next = (
    <ControlButton
      size="row"
      variant="primary"
      icon={
        last ? (
          <FinishIcon size={iconSize.md} />
        ) : (
          <ContinueIcon size={iconSize.md} />
        )
      }
      disabled={blocked}
      onClick={() =>
        last
          ? void finishAttempt()
          : void run(
              "advance",
              skill === "writing" ? { draft: draftRef.current } : {},
            )
      }
      data-exam-next
    >
      {last ? "Terminer l’épreuve" : "Tâche suivante"}
    </ControlButton>
  );
  const finishTool = (
    <ControlButton
      variant="icon"
      size="row"
      tooltip="Terminer l’épreuve"
      disabled={blocked}
      onClick={() => void finishAttempt()}
      data-exam-finish
    >
      <FinishIcon size={iconSize.md} />
    </ControlButton>
  );
  const documents = (u: PublicUnit) =>
    u.documents.map((doc, i) => (
      <article key={i} className={s.doc} lang="fr">
        <h3 className={t.panelTitle}>
          <Words text={doc.title} />
        </h3>
        <div className={s.docBody}>
          {paragraphs(doc.body).map((para, p) => (
            <p key={p}>
              <Words text={para} />
            </p>
          ))}
        </div>
      </article>
    ));
  const alerts = (
    <>
      {error && (
        <ExamAlert
          action={
            <ControlButton
              size="row"
              icon={<RefreshIcon size={iconSize.md} />}
              onClick={() => window.location.reload()}
            >
              Recharger
            </ControlButton>
          }
        >
          {error}
        </ExamAlert>
      )}
      {notice && <ExamAlert>{notice}</ExamAlert>}
      {failure && (
        <ExamAlert
          action={
            failure.detail.retryable ? (
              <ControlButton
                size="row"
                icon={<RefreshIcon size={iconSize.md} />}
                disabled={Boolean(thinking)}
                onClick={() => void aiAction(failure.step)}
                data-exam-retry
              >
                Réessayer
              </ControlButton>
            ) : undefined
          }
        >
          {failure.detail.error} {failure.detail.kept}
        </ExamAlert>
      )}
    </>
  );

  /* ---------- After the session ---------- */
  if (finished) {
    const evaluation: ExpressionEvaluation["tasks"] =
      state!.evaluation?.tasks ?? state!.evaluationProgress?.tasks ?? [];
    const shown = reply.review ?? units;
    return (
      <ExamPage
        skill={skill}
        title={title}
        attemptsHref={`/exams/${setId}?view=overview`}
        wide
      >
        {alerts}
        <ExamBilan
          source="competency_exam"
          attemptId={reply.sessionId}
          reference={setId}
          family="competency"
          exam={config.exam}
          skill={skill}
          title={title}
          showTitle={false}
          mode={state!.mode}
          interrupted={state!.interrupted}
          estimate={state!.result?.estimate}
          marks={`${units.length - (state!.result?.unanswered ?? 0)}/${units.length} tâches remises`}
          unanswered={state!.result?.unanswered}
          elapsedSeconds={state!.completedDurationSeconds}
          moment={handIns}
          nextMode={mode}
          onNextModeChange={setMode}
          onRetry={() => void begin(true)}
          retrying={busy}
          onCurrentDeleted={clearAttempt}
          refreshKey={`${reply.sessionId}:${state!.evaluation ? "evaluated" : "completed"}`}
        >
          <Surface
            as="section"
            material="panel"
            padding="none"
            tint={skill}
            className={`${s.panel} ${s.sheet}`}
            aria-labelledby="exam-marking"
            data-exam-marking
          >
            <div className={s.markingHead}>
              <h2 id="exam-marking" className={t.panelTitle}>
                {state!.evaluation
                  ? "Évaluation de l’épreuve"
                  : evaluation.length
                    ? "Évaluation en partie faite"
                    : "Vos réponses"}
              </h2>
              {!state!.evaluation && (
                <ControlButton
                  size="row"
                  variant="primary"
                  icon={
                    thinking === "evaluate" ? (
                      <LoadingIcon size={iconSize.md} className="motion-turn" />
                    ) : (
                      <AiIcon size={iconSize.md} />
                    )
                  }
                  disabled={Boolean(thinking) || uploading}
                  aria-busy={thinking === "evaluate" || undefined}
                  onClick={() => void aiAction("evaluate")}
                  data-exam-evaluate
                >
                  {thinking === "evaluate"
                    ? "Évaluation…"
                    : evaluation.length
                      ? "Évaluer les tâches restantes"
                      : "Évaluer l’épreuve"}
                </ControlButton>
              )}
            </div>
            {shown.map((u, i) => {
              const marked = evaluation.find((task) => task.id === u.id);
              const text = state!.drafts[u.id] ?? "";
              return (
                <section
                  key={u.id}
                  className={s.taskReview}
                  aria-label={u.title}
                  data-exam-task={u.id}
                >
                  <div className={s.taskHead}>
                    <span className={t.panelTitle}>
                      {/^t[âa]che/i.test(u.title.trim()) ? (
                        <Words text={u.title} />
                      ) : (
                        <>
                          Tâche {i + 1} · <Words text={u.title} />
                        </>
                      )}
                    </span>
                    {marked ? (
                      <Badge tone="neutral" icon={<CorrectIcon />}>
                        {marked.cefr} · évaluée
                      </Badge>
                    ) : thinking === "evaluate" ? (
                      <Badge
                        tone="neutral"
                        icon={<LoadingIcon className="motion-turn" />}
                      >
                        En cours
                      </Badge>
                    ) : failure?.step === "evaluate" ? (
                      <Badge tone="warn" icon={<WarningIcon />}>
                        À réessayer
                      </Badge>
                    ) : null}
                  </div>
                  {skill === "writing" ? (
                    <div className={s.answer} lang="fr">
                      {text.trim() ? (
                        paragraphs(text).map((para, p) => (
                          <p key={p} className={t.body}>
                            <Words text={para} />
                          </p>
                        ))
                      ) : (
                        <span className={t.meta}>Aucune réponse.</span>
                      )}
                    </div>
                  ) : (
                    <Turns unit={u} turns={state!.turns[u.id] ?? []} review />
                  )}
                  {marked && (
                    <div className={s.criteria}>
                      {marked.summary && (
                        <p className={t.body}>
                          <Words text={marked.summary} />
                        </p>
                      )}
                      {marked.criteria.map((criterion, c) => (
                        <div key={c} className={s.criterion}>
                          <span className={t.label}>
                            {criterion.label} · {criterion.band}
                          </span>
                          <span className={t.body}>
                            <Words text={criterion.feedback} />
                          </span>
                          {criterion.evidence && (
                            <blockquote className={s.quote} lang="fr">
                              <Words text={criterion.evidence} />
                            </blockquote>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </Surface>
          <div className={s.nextAttempt}>
            <ControlButton
              size="row"
              icon={<TrainTaskIcon size={iconSize.md} />}
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("frenchprep:create-lesson", {
                    detail: { skill, exam: config.exam, step: 2 },
                  }),
                )
              }
            >
              Créer un entraînement ciblé
            </ControlButton>
          </div>
        </ExamBilan>
        {confirmDialog}
      </ExamPage>
    );
  }

  /* ---------- Writing ---------- */
  if (skill === "writing") {
    const navigable = config.exam === "tcf";
    return (
      <ExamPage
        skill="writing"
        title={title}
        attemptsHref={`/exams/${setId}?view=overview`}
        wide
      >
        {alerts}
        <Surface
          as="header"
          material="panel"
          padding="none"
          tint="writing"
          className={`${s.panel} ${s.deskBar}`}
        >
          <Tabs
            label="Tâches"
            value={unit.id}
            onChange={(id) =>
              void run("navigate", {
                target: units.findIndex((u) => u.id === id),
                draft: draftRef.current,
              })
            }
            size="row"
            items={units.map((u, i) => ({
              id: u.id,
              label: `Tâche ${i + 1}`,
              icon: <TaskIcon size={iconSize.sm} />,
              disabled: !navigable && u.id !== unit.id,
              marked: Boolean(
                (u.id === unit.id ? draft : state!.drafts[u.id])?.trim(),
              ),
            }))}
          />
          <div className={s.tools}>
            {timer}
            {finishTool}
          </div>
        </Surface>
        <div className={s.desk}>
          <Surface
            as="section"
            material="panel"
            padding="none"
            tint="writing"
            className={`${s.panel} ${s.writePanel}`}
            aria-label="Rédiger votre réponse"
          >
            <header className={s.writeHead}>
              <h2 className={t.panelTitle}>Votre réponse</h2>
              <Tabs
                label="Votre texte"
                value={reread ? "read" : "write"}
                onChange={(value) => setReread(value === "read")}
                size="row"
                items={[
                  {
                    id: "write",
                    label: "Écrire",
                    icon: <EditIcon size={iconSize.sm} />,
                  },
                  {
                    id: "read",
                    label: "Relire",
                    icon: <RevealIcon size={iconSize.sm} />,
                    ariaLabel: "Relire, avec le survol des mots",
                  },
                ]}
              />
            </header>
            {reread ? (
              <div className={s.reread} lang="fr" data-exam-reread>
                {draft.trim() ? (
                  paragraphs(draft).map((para, p) => (
                    <p key={p} className={t.body}>
                      <Words text={para} />
                    </p>
                  ))
                ) : (
                  <span className={t.meta}>Votre texte apparaîtra ici.</span>
                )}
              </div>
            ) : (
              <WritingPaper
                text={draft}
                onText={write}
                minWords={unit.plan.min}
                maxWords={unit.plan.max}
                connectors={state!.mode === "practice"}
                spellCheck={state!.mode === "practice"}
                placeholder="Lisez la consigne, organisez vos idées, puis écrivez votre réponse…"
                status={
                  saved === "saving"
                    ? "Enregistrement…"
                    : saved === "failed"
                      ? "Non enregistré, gardé ici"
                      : "Enregistré"
                }
              />
            )}
            <footer className={s.writeFoot}>{next}</footer>
          </Surface>
          <Surface
            as="aside"
            material="panel"
            padding="none"
            className={`${s.panel} ${s.brief}`}
            aria-label="La consigne"
          >
            <div className={s.briefHead}>
              <h2 className={t.panelTitle}>La consigne</h2>
              <Badge tone="neutral" icon={<EditIcon />}>
                {unit.plan.min}
                {unit.plan.max ? `–${unit.plan.max}` : "+"} mots
              </Badge>
            </div>
            <span className={t.label}>
              <Words text={unit.title} />
            </span>
            <p className={t.body}>
              <Words text={unit.instructions} />
            </p>
            {documents(unit)}
          </Surface>
        </div>
        {confirmDialog}
      </ExamPage>
    );
  }

  /* ---------- Speaking ---------- */
  const prep = state!.phase === "prep";
  const prepLeft = state!.phaseDeadline
    ? Math.max(0, (state!.phaseDeadline - now) / 1000)
    : null;
  const candidateSpoke = Boolean(
    state!.turns[unit.id]?.some((turn) => turn.role === "candidate"),
  );
  return (
    <ExamPage
      skill="speaking"
      title={title}
      attemptsHref={`/exams/${setId}?view=overview`}
    >
      {alerts}
      <Surface
        as="section"
        material="panel"
        padding="none"
        tint="speaking"
        className={`${s.panel} ${s.sheet}`}
        aria-label={unit.title}
        data-exam-speaking={state!.phase}
      >
        <header className={s.taskBar}>
          <SkillMark skill="speaking" />
          <span className={s.taskName}>
            <span className={t.label}>
              <Words text={unit.title} />
            </span>
            <span className={t.meta}>
              Tâche {state!.index + 1} sur {units.length} ·{" "}
              {state!.mode === "simulation"
                ? "simulation"
                : "pratique accompagnée"}
            </span>
          </span>
          <div className={s.tools}>
            {timer}
            {finishTool}
          </div>
        </header>
        {prep ? (
          <div className={`${s.prepStage} motion-enter`} data-exam-prep>
            <RingMeter
              share={
                prepLeft !== null && unit.plan.prep
                  ? prepLeft / unit.plan.prep
                  : 1
              }
              tone="speaking"
              size="lg"
            >
              <span className={s.ringFigure}>
                {prepLeft !== null ? clock(prepLeft) : clock(unit.plan.prep)}
              </span>
            </RingMeter>
            <div className={s.stageCopy}>
              <h2 className={t.panelTitle}>Préparez-vous</h2>
              <p className={t.body}>
                <Words text={unit.instructions} />
              </p>
              <span className={t.meta}>
                {clock(unit.plan.prep)} de préparation, puis{" "}
                {clock(unit.plan.seconds)} d’échange.
                {state!.mode === "simulation"
                  ? " L’échange commence seul à la fin du temps."
                  : " Commencez quand vous êtes prêt."}
              </span>
            </div>
            {documents(unit)}
            <div className={s.actions}>
              <ControlButton
                size="row"
                variant="primary"
                icon={<PlayIcon size={iconSize.md} />}
                disabled={blocked}
                onClick={() => void run("advance")}
                data-exam-begin-talk
              >
                Commencer l’échange
              </ControlButton>
            </div>
          </div>
        ) : (
          <>
            <div className={s.fold}>
              <ControlButton
                size="row"
                variant="quiet"
                icon={
                  <DisclosureIcon
                    size={iconSize.md}
                    className={s.disclosure}
                    data-open={brief || undefined}
                  />
                }
                aria-expanded={brief}
                onClick={() => setBrief(!brief)}
              >
                La consigne
              </ControlButton>
              {brief && (
                <div className={`${s.foldBody} motion-unfold`}>
                  <p className={t.body}>
                    <Words text={unit.instructions} />
                  </p>
                  {documents(unit)}
                </div>
              )}
            </div>
            <Turns
              unit={unit}
              turns={state!.turns[unit.id] ?? []}
              recording={recording}
            />
            <div className={s.recorder} data-exam-recorder>
              <ControlButton
                variant="icon"
                size="hero"
                tooltip={
                  recording
                    ? "Arrêter et garder l’audio"
                    : "Enregistrer ma réponse"
                }
                aria-pressed={recording}
                disabled={uploading || Boolean(thinking) || busy}
                onClick={() =>
                  recording ? recorder.current?.stop() : void startRecording()
                }
                data-exam-record
              >
                {recording ? (
                  <StopIcon size={iconSize.lg} />
                ) : uploading ? (
                  <LoadingIcon size={iconSize.lg} className="motion-turn" />
                ) : (
                  <RecordIcon size={iconSize.lg} />
                )}
              </ControlButton>
              <span className={s.recordState} role="status">
                {recording ? (
                  <>
                    <SoundBars /> Enregistrement ·{" "}
                    {clock((now - recordStart) / 1000)}
                  </>
                ) : uploading ? (
                  "Transcription de votre réponse…"
                ) : thinking === "turn" ? (
                  "L’examinateur prépare sa réponse…"
                ) : (
                  "Appuyez pour répondre à voix haute"
                )}
              </span>
              <div className={s.actions}>
                <ControlButton
                  size="row"
                  icon={
                    thinking === "turn" ? (
                      <LoadingIcon size={iconSize.md} className="motion-turn" />
                    ) : (
                      <ConversationIcon size={iconSize.md} />
                    )
                  }
                  disabled={blocked || !candidateSpoke}
                  onClick={() => void aiAction("turn")}
                  data-exam-turn
                >
                  Faire répondre l’examinateur
                </ControlButton>
                {next}
              </div>
              <span className={t.meta}>
                Votre audio et sa transcription sont gardés tels quels ; aucun
                texte suggéré ne remplace votre réponse.
              </span>
            </div>
          </>
        )}
      </Surface>
      {confirmDialog}
    </ExamPage>
  );
}

/** The exchange as a conversation: the examiner's opening, then each turn. */
function Turns({
  unit,
  turns,
  review = false,
  recording = false,
}: {
  unit: PublicUnit;
  turns: AttemptState["turns"][string];
  review?: boolean;
  recording?: boolean;
}) {
  const lines: {
    role: "examiner" | "candidate";
    text: string;
    audioUrl?: string;
  }[] = [
    ...(unit.opening
      ? [{ role: "examiner" as const, text: unit.opening }]
      : []),
    ...turns,
  ];
  return (
    <ol className={s.turns} aria-label="Échange">
      {lines.map((turn, i) => (
        <li key={i} className={`${s.turn} motion-enter`} data-role={turn.role}>
          <span className={t.label}>
            {turn.role === "candidate" ? "Vous" : "Examinateur"}
          </span>
          <span className={t.body} lang="fr">
            <Words text={turn.text} />
          </span>
          {turn.role === "examiner" && !review && (
            <ControlButton
              variant="icon"
              size="inline"
              tooltip="Écouter"
              disabled={recording}
              onClick={() =>
                void playFrenchAudio(turn.text, { source: EXAM_SOUND }).catch(
                  () => {},
                )
              }
            >
              <VoiceIcon size={iconSize.sm} />
            </ControlButton>
          )}
          {review && turn.audioUrl && (
            <audio
              className={s.turnAudio}
              src={turn.audioUrl}
              controls
              preload="none"
            />
          )}
        </li>
      ))}
      {!lines.length && <li className={t.meta}>L’échange apparaîtra ici.</li>}
    </ol>
  );
}
