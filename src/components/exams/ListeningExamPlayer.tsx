// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { post } from "@/components/ui";
import { QuizConflictError, QuizShell, asLeftBlank, choiceKeyAnswer, type QuizAdapter } from "@/components/quiz-system";
import { choiceReviewItem } from "@/lib/quiz/client-review";
import ControlButton from "@/components/ui/ControlButton";
import RingMeter from "@/components/ui/RingMeter";
import SoundBars from "@/components/ui/SoundBars";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import {
  CorrectIcon,
  DurationIcon,
  FlagIcon,
  PlayIcon,
  QuestionsIcon,
  RefreshIcon,
  SourceAudioIcon,
  iconSize,
} from "@/components/ui/icons";
import { holdWordAudio, playFrenchAudio, stopFrenchAudio } from "@/lib/audioSettings";
import { duration, type Config, type PublicUnit } from "@/lib/competency-exam";
import type { AttemptState } from "@/lib/exams/session";
import AttemptHistory from "./AttemptHistory";
import PracticeTimer, { legacyPracticeClock } from "./PracticeTimer";
import { ExamAlert, ExamPage, ExamStart, type SessionMode } from "./ExamFrame";
import { Words } from "./ExamDocuments";
import { ComprehensionResults, ExamChoice, ExamFeedback, letters, type ExamGrade, type ExamItem, type ExamOutcome } from "./ComprehensionParts";
import s from "./ExamPlayer.module.css";

type Correction = NonNullable<AttemptState["result"]>["corrections"][number];
export type ListeningReply = {
  sessionId: string;
  state: AttemptState;
  serverNow: number;
  review?: PublicUnit[];
  practiceCorrections?: Correction[];
};

/** An examiner's words: heard as in the exam, so the sound popup neither shows them nor replays them. */
export const EXAM_SOUND = {
  title: "Examen en cours",
  hideText: true,
  seekBlocked: "Pendant l’examen, on ne revient pas en arrière dans ce que dit l’examinateur.",
  speedBlocked: "Pendant l’examen, l’examinateur parle à sa vitesse.",
};

const breakdownWords: Record<string, string> = {
  conversation: "Conversations",
  reportage: "Reportages et interviews",
  spoken_propositions: "Propositions orales",
  spoken_responses: "Réponses orales",
  picture_dialogue: "Dialogues en images",
};

const gradeOf = (correction: Correction, picked: number | undefined): ExamGrade => ({
  verdict: picked === correction.answer ? "correct" : "incorrect",
  correctIndex: correction.answer,
  why: correction.explanation,
  evidence: correction.evidence,
  notes: correction.distractors,
});

/**
 * Picture answers: the picture dialogue's, and any question whose four answers are only placeholders
 * (« Option A ») beside four stored images, as some older sets have.
 */
const picturesOf = (u: PublicUnit, options: string[]) =>
  u.visualUrls?.length === 4 &&
  (u.plan.type === "picture_dialogue" || (options.length === 4 && options.every((text) => /^option [a-d]$/i.test(text.trim()))));

const clock = (n: number) => `${Math.floor(Math.max(0, n) / 60)}:${String(Math.floor(Math.max(0, n) % 60)).padStart(2, "0")}`;

/**
 * The listening exam (13.7): the reading sheet's sibling, on the shared quiz in its exam mode, paced
 * by the 13.2 engine. Each question has a stage with its three moments: read the choices, hear the
 * audio once, answer. Answers wait during the audio, and the attempt only moves forward. After the
 * session each question opens with its transcript, the evidence lit, each line heard again.
 */
export default function ListeningExamPlayer({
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
  initial?: ListeningReply;
  forceOverview?: boolean;
}) {
  const [reply, setReply] = useState<ListeningReply | null>(initial ?? null);
  const [mode, setMode] = useState<SessionMode>("practice");
  const [immediate, setImmediate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [audioReady, setAudioReady] = useState(false);
  const [audioLoaded, setAudioLoaded] = useState(0);
  const [heard, setHeard] = useState(0);
  const [generation, setGeneration] = useState(0);
  const [handIns, setHandIns] = useState(0);
  // The bilan has a rail beside the answers: the page widens while it shows, not while reading a question.
  const [shellPhase, setShellPhase] = useState("");
  const onView = useCallback((view: { phase: string }) => setShellPhase(view.phase), []);
  const latest = useRef<ListeningReply | null>(initial ?? null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const offset = useRef(0);
  const audio = useRef<HTMLAudioElement>(null);
  const review = useRef<HTMLAudioElement>(null);
  const played = useRef("");
  const syncing = useRef(false);
  const mounted = useRef(true);

  const state = reply?.state;
  const finished = state?.phase === "finished";
  const unit = units[state?.index ?? 0];
  const reviewUnits = reply?.review ?? units;

  const items = useMemo<ExamItem[]>(
    () =>
      (finished ? reviewUnits : units).flatMap((u) =>
        u.questions.map((q) => ({
          id: q.id,
          unitId: u.id,
          prompt: { text: q.prompt },
          options: q.options.length ? q.options : letters.map((letter) => `Réponse ${letter}, entendue dans l’audio`),
          ...(picturesOf(u, q.options) ? { pictures: u.visualUrls } : {}),
        })),
      ),
    [finished, reviewUnits, units],
  );
  const unitOf = (id: string) => reviewUnits.find((u) => u.questions.some((q) => q.id === id)) ?? units[0];

  useEffect(() => {
    mounted.current = true;
    try {
      setImmediate(localStorage.getItem(`exam-correction:${setId}`) === "true");
    } catch {}
    return () => {
      mounted.current = false;
      audio.current?.pause();
      review.current?.pause();
    };
  }, [setId]);

  const accept = useCallback(
    (next: ListeningReply) => {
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

  /** Requests one after another. `quiet` keeps a failure off the screen (the caller handles it). */
  const request = useCallback(
    (action: string, extra: Record<string, unknown> = {}, keepalive = false) => {
      const work = queue.current
        .catch(() => {})
        .then(async () => {
          const current = latest.current;
          const next = await post<ListeningReply>(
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

  // Every audio is fetched before the start, so none can fail halfway through an attempt.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        for (let i = 0; i < units.length; i++) {
          const url = units[i].audio?.url;
          if (!url) throw new Error("Un audio manque dans cette série. Recréez-la.");
          const response = await fetch(url, { cache: "force-cache" });
          if (!response.ok) throw new Error("Un audio n’est plus disponible. Recréez la série.");
          await response.arrayBuffer();
          if (active) setAudioLoaded(i + 1);
        }
        if (active) setAudioReady(true);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      active = false;
    };
  }, [units]);

  // Back to an attempt: an audio cut off by leaving can't be heard again, so the attempt stops there.
  useEffect(() => {
    if (forceOverview) return;
    if (initial) {
      if (initial.state.phase === "audio") {
        played.current = units[initial.state.index].id;
        void request("interrupt").catch(() => {});
      }
      return;
    }
    void (async () => {
      try {
        const id = localStorage.getItem(`exam-attempt:${setId}`);
        if (!id) return;
        const next = await post<ListeningReply>("/api/exams/session", { setId, sessionId: id, action: "start", legacyClock: legacyPracticeClock(id) });
        if (next.state.phase === "finished") return;
        accept(next);
        if (next.state.phase === "audio") {
          played.current = units[next.state.index].id;
          await request("interrupt");
        }
      } catch {}
    })();
    // Only when the series or the view changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setId, forceOverview]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() + offset.current), 500);
    return () => clearInterval(timer);
  }, []);

  // The server owns time: once a phase or the whole attempt is due, ask it where things stand.
  const second = Math.floor(now / 1000);
  useEffect(() => {
    if (!state || finished || syncing.current) return;
    const due = (state.phaseDeadline && now >= state.phaseDeadline && state.phase !== "audio") || (state.deadlineAt && now >= state.deadlineAt);
    if (!due) return;
    syncing.current = true;
    void request("sync")
      .catch(() => {})
      .finally(() => {
        syncing.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [second, state?.phase, finished]);

  // The audio plays once, when the server says it is time. Word sounds wait until it ends.
  useEffect(() => {
    if (state?.phase !== "audio" || !unit?.audio || !audio.current) return;
    if (played.current === unit.id) return;
    played.current = unit.id;
    stopFrenchAudio();
    const release = holdWordAudio(`exam:${setId}`);
    const element = audio.current;
    void element.play().catch(() => {
      setError("La lecture audio a été bloquée. Recommencez une tentative après avoir autorisé le son.");
      void request("interrupt").catch(() => {});
    });
    return () => {
      release();
      element.pause();
    };
  }, [state?.phase, unit?.id, unit?.audio, setId, request]);

  async function begin(fresh = false) {
    if (!audioReady) return;
    setBusy(true);
    setError("");
    played.current = "";
    try {
      await request("start", { fresh, sessionId: fresh ? undefined : latest.current?.sessionId });
      setGeneration((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const outcomeOf = useCallback(
    (next: ListeningReply): { result: ExamOutcome; grades: Record<string, ExamGrade> } => {
      const result = next.state.result!;
      const shown = next.review ?? units;
      const grades: Record<string, ExamGrade> = {};
      let number = 0;
      const reviewItems = shown.flatMap((u) =>
        u.questions.map((q) => {
          number += 1;
          const correction = result.corrections.find((c) => c.id === q.id);
          const picked = next.state.answers[q.id];
          if (correction) grades[q.id] = gradeOf(correction, picked);
          return asLeftBlank(
            choiceReviewItem({
              id: q.id,
              number,
              prompt: q.prompt,
              section: breakdownWords[u.plan.type] ?? u.title,
              options: q.options.length ? q.options : letters.map((letter) => `Réponse ${letter}`),
              picked,
              correctIndex: correction?.answer ?? -1,
              why: correction?.explanation,
              reasons: correction?.distractors,
            }),
          );
        }),
      );
      return {
        grades,
        result: {
          review: result.corrections.length ? reviewItems : undefined,
          score: result.score,
          total: result.total,
          unanswered: result.unanswered,
          estimate: result.estimate,
          elapsedSeconds: next.state.completedDurationSeconds,
          breakdown: Object.entries(result.breakdown).map(([type, row]) => ({ type, label: breakdownWords[type] ?? type.replaceAll("_", " "), ...row })),
        },
      };
    },
    [units],
  );

  const adapter = useMemo<Omit<QuizAdapter<ExamItem, number, ExamGrade, ExamOutcome>, "grade">>(() => {
    const conflict = (e: unknown) => (e instanceof Error && /a changé/.test(e.message) ? new QuizConflictError(e.message) : e);
    return {
      async load() {
        const current = latest.current!;
        const at = items.findIndex((item) => item.unitId === units[current.state.index]?.id);
        return {
          questions: items,
          saved: { answers: current.state.answers, flags: current.state.flags, index: Math.max(0, at) },
          finished: current.state.phase === "finished" ? outcomeOf(current) : null,
        };
      },
      async save(snapshot) {
        const current = latest.current!;
        const active = units[current.state.index];
        // Only the open question's answers can change; the server refuses any other.
        const answers = Object.fromEntries(
          active.questions
            .filter((q) => snapshot.answers[q.id] !== undefined && snapshot.answers[q.id] !== current.state.answers[q.id])
            .map((q) => [q.id, snapshot.answers[q.id]]),
        );
        try {
          await request("save", { ...(Object.keys(answers).length ? { answers } : {}), flags: snapshot.flags });
        } catch (e) {
          throw conflict(e);
        }
      },
      async finish() {
        try {
          const next = await request("finish");
          setHandIns((n) => n + 1);
          return outcomeOf(next);
        } catch (e) {
          throw conflict(e);
        }
      },
    };
  }, [items, units, request, outcomeOf]);

  function clearAttempt() {
    try {
      localStorage.removeItem(`exam-attempt:${setId}`);
    } catch {}
    latest.current = null;
    setReply(null);
    played.current = "";
  }

  const recommended = config.scope === "source" ? units.reduce((sum, u) => sum + (u.audio?.duration ?? 0) + u.plan.preview + u.plan.response, 0) : duration(config);
  const minutes = Math.ceil(recommended / 60);
  const count = units.reduce((sum, u) => sum + u.questions.length, 0);
  const examName = `${config.exam.toUpperCase()} Canada`;

  if (!reply)
    return (
      <ExamPage skill="listening" title={title}>
        <ExamStart
          skill="listening"
          facts={[
            { icon: <QuestionsIcon size={iconSize.md} />, text: <><b>{count} questions</b> sur {units.length} audios, du plus simple au plus difficile</> },
            { icon: <DurationIcon size={iconSize.md} />, text: <><b>{minutes} minutes</b> au plus</> },
            { icon: <SourceAudioIcon size={iconSize.md} />, text: "Chaque audio une seule fois, après quelques secondes pour lire les choix" },
            { icon: <FlagIcon size={iconSize.md} />, text: "On avance seulement ; marquez une question pour la revoir après" },
          ]}
          mode={mode}
          onMode={setMode}
          practiceDetail="À votre rythme · pause possible · correction après chaque audio si vous le voulez"
          simulationDetail={`${minutes} minutes · temps continu · correction à la fin`}
          busy={busy}
          ready={audioReady}
          waiting={`Préparation des audios · ${audioLoaded} sur ${units.length}`}
          error={error}
          onBegin={() => void begin()}
          onSoundCheck={() =>
            void playFrenchAudio("Bonjour. Le son fonctionne. Vous pouvez commencer votre entraînement.", { source: { title: "Vérification du son" } }).catch((e) =>
              setError(String(e)),
            )
          }
          note={`${examName} · un entraînement, pas une certification. Le survol des mots reste disponible ; les sons des mots attendent la fin de l’audio. Les niveaux CECR et NCLC sont des estimations.`}
        />
        <AttemptHistory reference={setId} family="competency" skill="listening" onCurrentDeleted={clearAttempt} />
      </ExamPage>
    );

  const phase = state!.phase;
  const steps = [
    { id: "preview", label: "Lire les choix" },
    { id: "audio", label: "Écouter une fois" },
    { id: "response", label: "Répondre" },
  ];
  const at = steps.findIndex((step) => step.id === phase);
  const phaseSeconds = phase === "preview" ? unit.plan.preview : phase === "response" ? unit.plan.response : unit.audio?.duration ?? 0;
  const left = state!.phaseDeadline ? Math.max(0, (state!.phaseDeadline - now) / 1000) : null;
  const share =
    phase === "audio" ? (heard ? Math.min(1, heard / Math.max(1, unit.audio?.duration ?? 1)) : 0) : left !== null && phaseSeconds ? left / phaseSeconds : phase === "ready" ? 0 : 1;
  const words = {
    ready: { title: "Prêt à écouter", note: "L’audio ne s’écoute qu’une fois. Lancez-le quand vous êtes prêt." },
    preview: { title: "Lisez les choix", note: left !== null ? `L’audio commence dans ${Math.ceil(left)} s.` : "L’audio commence dans un instant." },
    audio: { title: "Écoutez", note: "Une seule écoute, sans retour en arrière, comme à l’examen." },
    response: { title: "Choisissez votre réponse", note: left !== null ? `Encore ${Math.ceil(left)} s pour répondre.` : "Répondez, puis passez à la suite." },
  }[phase as "ready" | "preview" | "audio" | "response"] ?? { title: "", note: "" };
  const corrections = immediate && state!.mode === "practice" ? reply.practiceCorrections ?? [] : [];

  const stage = finished ? null : (
    <div className={s.stage} data-phase={phase} data-exam-stage>
      <RingMeter share={share} tone="listening" size="lg">
        {phase === "audio" ? <SoundBars /> : <SourceAudioIcon size={iconSize.lg} aria-hidden="true" />}
      </RingMeter>
      <div className={s.stageCopy}>
        <h2 className={t.panelTitle} aria-live="polite">
          {words.title}
        </h2>
        <span className={t.meta}>{words.note}</span>
        <ol className={s.track} aria-label="Moments de la question">
          {steps.map((step, i) => (
            <li key={step.id} data-state={at < 0 ? "next" : i < at ? "done" : i === at ? "now" : "next"} aria-current={i === at ? "step" : undefined}>
              {i < at && <CorrectIcon size={iconSize.xs} aria-hidden="true" />}
              {step.label}
            </li>
          ))}
        </ol>
      </div>
      {phase === "ready" && (
        <ControlButton variant="primary" size="comfortable" icon={<PlayIcon size={iconSize.md} />} disabled={busy} onClick={() => void request("listen").catch((e: Error) => setError(e.message))} data-exam-listen>
          Lancer l’écoute
        </ControlButton>
      )}
    </div>
  );

  const timer = finished ? undefined : state!.mode === "practice" ? (
    <PracticeTimer
      key={reply.sessionId}
      mode="practice"
      attemptId={reply.sessionId}
      timer={state!.timer}
      serverOffset={offset.current}
      recommendedSeconds={recommended}
      onPause={(reason) => request("pause", { pauseReason: reason }, reason === "hidden").then(() => {})}
      onResume={(reason) => request("resume", { pauseReason: reason }).then(() => {})}
    />
  ) : (
    <PracticeTimer
      mode="simulation"
      deadlineAt={state!.phaseDeadline ?? state!.deadlineAt}
      totalSeconds={state!.phaseDeadline === null && state!.deadlineAt ? Math.round((state!.deadlineAt - state!.startedAt) / 1000) : undefined}
      serverOffset={offset.current}
      label={phase === "preview" ? "Lecture des choix" : phase === "audio" ? "Écoute" : state!.phaseDeadline !== null ? "Temps de réponse" : "Temps total"}
    />
  );

  const playLine = (url: string, start: number) => {
    const element = review.current;
    if (!element) return;
    if (!element.src.endsWith(url)) element.src = url;
    element.currentTime = start;
    void element.play().catch(() => {});
  };

  const shell = (
    <QuizShell<ExamItem, number, ExamGrade, ExamOutcome>
      key={`${reply.sessionId}:${finished ? "done" : state!.index}:${generation}`}
      mode="exam"
      adapter={adapter}
      label={`${title}, compréhension orale`}
      skill="listening"
      keyAnswer={choiceKeyAnswer}
      onViewChange={onView}
      tools={timer}
      finishTool
      frame={false}
      pace={{
        hold: phase === "ready" || phase === "audio",
        forwardOnly: true,
        beforeNext: async (next) => {
          if (items[next]?.unitId === unit.id) return true;
          if (phase !== "response") return false;
          await request("advance").catch((e: Error) => setError(e.message));
          return false;
        },
      }}
      stage={stage}
      renderQuestion={(context) => {
        const own = unitOf(context.question.id);
        const correction = corrections.find((c) => c.id === context.question.id);
        const grade = context.grade ?? (correction ? gradeOf(correction, context.answer) : null);
        const shown = grade ? { ...context, grade, revealed: true, locked: true } : context;
        return (
          <Surface as="div" material="panel" padding="none" tint="listening" className={`${s.panel} ${s.sheet}`}>
            {own.plan.type === "spoken_propositions" && own.visualUrls?.[0] && (
              // eslint-disable-next-line @next/next/no-img-element -- a stored exam image
              <img className={s.target} src={own.visualUrls[0]} alt="Scène à associer à une proposition entendue" />
            )}
            <ExamChoice context={shown} />
            {grade && <ExamFeedback grade={grade} answer={context.answer} source="audio" />}
            {context.revealed && finished && own.audio?.segments.length ? (
              <div className={s.transcript} data-exam-transcript>
                <span className={t.label}>Transcription</span>
                {own.audio.segments.map((seg, i) => (
                  <div key={i} className={s.line}>
                    <ControlButton variant="icon" size="inline" tooltip={`Réécouter à ${clock(seg.start)}`} onClick={() => playLine(own.audio!.url, seg.start)}>
                      <PlayIcon size={iconSize.sm} />
                    </ControlButton>
                    <span className={t.body} lang="fr">
                      <Words text={seg.text} evidence={grade?.evidence} />
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </Surface>
        );
      }}
      renderResults={(context) => (
        <ComprehensionResults
          context={context}
          outcome={context.result}
          skill="listening"
          exam={config.exam}
          moment={handIns}
          title={title}
          attempt={{ source: "competency_exam", id: reply.sessionId, reference: setId, family: "competency" }}
          attemptMode={state!.mode}
          interrupted={state!.interrupted}
          onCurrentDeleted={clearAttempt}
          mode={mode}
          onMode={setMode}
          busy={busy}
          onRestart={() => void begin(true)}
          onTrain={() =>
            window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "listening", exam: config.exam, step: 2 } }))
          }
        />
      )}
    />
  );

  return (
    <ExamPage skill="listening" title={title} attemptsHref={`/exams/${setId}?view=overview`} wide={finished && shellPhase === "finished"}>
      <audio
        ref={audio}
        src={unit?.audio?.url}
        preload="auto"
        className={s.hidden}
        onTimeUpdate={(e) => setHeard(e.currentTarget.currentTime)}
        onEnded={() => {
          setHeard(0);
          void request("audio-ended").catch(() => {});
        }}
        onError={() => {
          if (latest.current?.state.phase !== "audio") return;
          setError("Audio indisponible. La tentative doit être reprise.");
          void request("interrupt").catch(() => {});
        }}
      />
      <audio ref={review} preload="none" className={s.hidden} />
      {error && (
        <ExamAlert
          action={
            <ControlButton size="row" icon={<RefreshIcon size={iconSize.md} />} onClick={() => window.location.reload()}>
              Recharger
            </ControlButton>
          }
        >
          {error}
        </ExamAlert>
      )}
      {!finished && state!.mode === "practice" && (
        <div className={s.sessionLine}>
          <span className={t.meta}>{examName} · Pratique accompagnée</span>
          <ControlButton
            size="row"
            aria-pressed={immediate}
            icon={<CorrectIcon size={iconSize.md} />}
            onClick={() => {
              const value = !immediate;
              setImmediate(value);
              try {
                localStorage.setItem(`exam-correction:${setId}`, String(value));
              } catch {}
            }}
            data-exam-immediate
          >
            Correction après l’audio
          </ControlButton>
        </div>
      )}
      {shell}
    </ExamPage>
  );
}
