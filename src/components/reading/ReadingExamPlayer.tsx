// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DemoBadge from "@/components/ui/DemoBadge";
import { post } from "@/components/ui";
import { QuizConflictError, QuizShell, choiceKeyAnswer, type QuizAdapter } from "@/components/quiz-system";
import { choiceReviewItem } from "@/lib/quiz/client-review";
import { asLeftBlank } from "@/components/quiz-system";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import t from "@/components/ui/Type.module.css";
import { CorrectIcon, DurationIcon, FinishIcon, FlagIcon, QuestionsIcon, ReadingSheetIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import { taskLabels, type Letter, type PublicExam } from "@/lib/reading-exam";
import type { AttemptMeta, ExamAnswers, ExamResult } from "@/lib/exams/session";
import type { PauseReason } from "@/lib/exams/practice-timer";
import AttemptHistory from "@/components/exams/AttemptHistory";
import PracticeTimer, { legacyPracticeClock } from "@/components/exams/PracticeTimer";
import { ExamAlert, ExamPage, ExamStart, type SessionMode } from "@/components/exams/ExamFrame";
import { ReadingDocuments } from "@/components/exams/ExamDocuments";
import {
  ComprehensionResults,
  ExamChoice,
  ExamFeedback,
  letters,
  type ExamGrade,
  type ExamItem,
  type ExamOutcome,
} from "@/components/exams/ComprehensionParts";
import s from "@/components/exams/ExamPlayer.module.css";

type Correction = ExamResult["corrections"][number];
type Reply = {
  sessionId: string;
  meta: AttemptMeta;
  answers: ExamAnswers;
  serverNow: number;
  result: ExamResult | null;
  correction?: Correction;
};

const toLetters = (answers: Record<string, number>) =>
  Object.fromEntries(Object.entries(answers).map(([id, index]) => [id, letters[index]])) as ExamAnswers;
const toIndexes = (answers: ExamAnswers) =>
  Object.fromEntries(Object.entries(answers).map(([id, letter]) => [id, letters.indexOf(letter as Letter)]));

const gradeOf = (correction: Correction, picked: Letter | undefined): ExamGrade => ({
  verdict: picked === correction.correctOption ? "correct" : "incorrect",
  correctIndex: letters.indexOf(correction.correctOption),
  why: correction.explanation,
  evidence: correction.evidence.quote,
  evidenceSource: correction.evidence.sourceId,
  reasoning: correction.evidence.reasoning,
  notes: letters.map((letter) => correction.distractorNotes[letter]),
});

/**
 * The reading exam (13.7): one column like an exam sheet, the document then its question, on the
 * shared quiz in its exam mode. The 13.2 session engine keeps the attempt and the keys: practice may
 * correct a question once answered, a simulation gets nothing until it ends. After the session each
 * question opens again with its document and the evidence lit.
 */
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
  const storageKey = `reading-exam-attempt:${lessonId}`;
  const [reply, setReply] = useState<Reply | null>(null);
  const [mode, setMode] = useState<SessionMode>("practice");
  const [immediate, setImmediate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const [handIns, setHandIns] = useState(0);
  // The bilan has a rail beside the answers: the page widens while it shows, not while reading a question.
  const [phase, setPhase] = useState("");
  const onView = useCallback((view: { phase: string }) => setPhase(view.phase), []);
  const [now, setNow] = useState(() => Date.now());
  const latest = useRef<Reply | null>(null);
  const lastSnapshot = useRef<{ answers: Record<string, number>; flags: string[]; index: number } | null>(null);
  const offset = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const expiring = useRef(false);
  const { confirm, confirmDialog } = useConfirmDialog();

  const units = exam.units;
  const items = useMemo<ExamItem[]>(
    () =>
      units.flatMap((unit) =>
        unit.questions.map((q) => ({
          id: q.id,
          unitId: unit.id,
          prompt: { text: q.questionFrench },
          options: letters.map((letter) => q.options[letter]),
        })),
      ),
    [units],
  );
  const unitOf = (id: string) => units.find((unit) => unit.questions.some((q) => q.id === id))!;

  useEffect(() => {
    try {
      setImmediate(localStorage.getItem(`${storageKey}:immediate`) === "true");
    } catch {}
  }, [storageKey]);

  const adopt = useCallback(
    (next: Reply) => {
      offset.current = next.serverNow - Date.now();
      latest.current = next;
      setReply(next);
      setMode(next.meta.mode);
      try {
        localStorage.setItem(storageKey, JSON.stringify({ sessionId: next.sessionId }));
      } catch {}
    },
    [storageKey],
  );

  /** Requests one after another, so a pause can't overtake a save. */
  const send = useCallback(
    (body: Record<string, unknown>, keepalive = false) => {
      const work = queue.current
        .catch(() => {})
        .then(() =>
          post<Reply>(
            "/api/reading/exam/session",
            { lessonId, legacyClock: legacyPracticeClock(latest.current?.sessionId), ...body },
            { keepalive },
          ),
        );
      queue.current = work.catch(() => {});
      return work;
    },
    [lessonId],
  );

  // Back to an attempt in progress, or the one the history opened.
  useEffect(() => {
    if (forceOverview) return;
    let active = true;
    let sessionId = initialAttemptId;
    if (!sessionId)
      try {
        sessionId = JSON.parse(localStorage.getItem(storageKey) || "null")?.sessionId;
      } catch {}
    if (!sessionId) return;
    setBusy(true);
    post<Reply>("/api/reading/exam/session", { lessonId, action: "start", sessionId, legacyClock: legacyPracticeClock(sessionId) })
      .then((next) => {
        if (active && (!next.result || initialAttemptId)) adopt(next);
      })
      .catch((e: Error) => {
        if (!active) return;
        setError(e.message);
        try {
          localStorage.removeItem(storageKey);
        } catch {}
      })
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
  }, [lessonId, initialAttemptId, forceOverview, storageKey, adopt]);

  async function start(fresh = false) {
    setBusy(true);
    setError("");
    try {
      const next = await send({ action: "start", mode, fresh });
      adopt(next);
      setGeneration((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de démarrer.");
    } finally {
      setBusy(false);
    }
  }

  // The shell's view of the server. It holds no key: grades come from the server's own correction.
  const adapter = useMemo<QuizAdapter<ExamItem, number, ExamGrade, ExamOutcome>>(() => {
    const outcomeOf = (next: Reply): { result: ExamOutcome; grades: Record<string, ExamGrade> } => {
      const result = next.result!;
      const grades: Record<string, ExamGrade> = {};
      const review = items.map((item, i) => {
        const correction = result.corrections.find((c) => c.id === item.id);
        const picked = next.answers[item.id] as Letter | undefined;
        if (correction) grades[item.id] = gradeOf(correction, picked);
        return asLeftBlank(
          choiceReviewItem({
            id: item.id,
            number: i + 1,
            prompt: item.prompt.text,
            section: taskLabels[unitOf(item.id).type],
            options: item.options,
            picked: picked ? letters.indexOf(picked) : undefined,
            correctIndex: correction ? letters.indexOf(correction.correctOption) : -1,
            why: correction?.explanation,
            reasons: correction ? letters.map((letter) => correction.distractorNotes[letter]) : [],
          }),
        );
      });
      return {
        grades,
        result: {
          review: result.corrections.length ? review : undefined,
          score: result.score,
          total: result.total,
          unanswered: result.unanswered,
          estimate: result.estimate,
          elapsedSeconds: next.meta.completedDurationSeconds,
          breakdown: Object.entries(result.breakdown).map(([type, row]) => ({
            type,
            label: taskLabels[type as keyof typeof taskLabels] ?? type,
            ...row,
          })),
        },
      };
    };
    const conflict = (e: unknown) =>
      e instanceof Error && /autre fenêtre/.test(e.message) ? new QuizConflictError(e.message) : e;
    /** Time ran out while saving: the server ended the attempt, so open it on its results. */
    const ended = (next: Reply) => {
      // Kept without a render, so the quiz reopens (correction switched on or off) where it is now.
      latest.current = { ...next, correction: undefined };
      if (next.result) {
        adopt(next);
        setGeneration((n) => n + 1);
      }
    };
    return {
      async load() {
        const current = latest.current!;
        return {
          questions: items,
          saved: { answers: toIndexes(current.answers), flags: current.meta.flags, index: current.meta.index },
          finished: current.result ? outcomeOf(current) : null,
        };
      },
      async save(snapshot) {
        lastSnapshot.current = snapshot;
        try {
          const next = await send({
            action: "save",
            sessionId: latest.current!.sessionId,
            answers: toLetters(snapshot.answers),
            flags: snapshot.flags,
            index: snapshot.index,
          });
          ended(next);
        } catch (e) {
          throw conflict(e);
        }
      },
      async grade({ questionId, answer }) {
        const snapshot = lastSnapshot.current;
        const answers = { ...(snapshot?.answers ?? {}), [questionId]: answer };
        const next = await send({
          action: "correct",
          sessionId: latest.current!.sessionId,
          questionId,
          answers: toLetters(answers),
          ...(snapshot ? { flags: snapshot.flags, index: snapshot.index } : {}),
        });
        ended(next);
        if (!next.correction) throw new Error("Correction indisponible.");
        return gradeOf(next.correction, letters[answer]);
      },
      async finish(snapshot) {
        try {
          const next = await send({
            action: "finish",
            sessionId: latest.current!.sessionId,
            answers: toLetters(snapshot.answers),
            flags: snapshot.flags,
            index: snapshot.index,
          });
          latest.current = next;
          setReply(next);
          setHandIns((n) => n + 1);
          return outcomeOf(next);
        } catch (e) {
          throw conflict(e);
        }
      },
    };
  }, [items, send, adopt]);

  // A simulation that runs out: the server ends it at its next request, with what was saved.
  const deadline = reply?.meta.deadlineAt ?? null;
  useEffect(() => {
    if (!deadline || reply?.result) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [deadline, reply?.result]);
  useEffect(() => {
    if (!deadline || reply?.result || expiring.current) return;
    if (now + offset.current < deadline) return;
    expiring.current = true;
    const snapshot = lastSnapshot.current;
    send({
      action: "save",
      sessionId: latest.current!.sessionId,
      ...(snapshot ? { answers: toLetters(snapshot.answers), flags: snapshot.flags, index: snapshot.index } : {}),
    })
      .then((next) => {
        if (next.result) {
          adopt(next);
          setHandIns((n) => n + 1);
          setGeneration((n) => n + 1);
        }
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        expiring.current = false;
      });
  }, [now, deadline, reply?.result, send, adopt]);

  function clockAction(action: "pause" | "resume", reason: PauseReason) {
    const current = latest.current;
    if (!current || current.result) return Promise.resolve();
    return send({ action, sessionId: current.sessionId, pauseReason: reason }, action === "pause" && reason === "hidden").then((next) => {
      offset.current = next.serverNow - Date.now();
      const merged = { ...latest.current!, meta: next.meta, serverNow: next.serverNow };
      latest.current = merged;
      setReply(merged);
    });
  }

  /**
   * Ends a practice attempt early while it corrects each question (the shared quiz then waits for
   * every question). Unanswered questions count as wrong, as they always have here.
   */
  async function finishEarly() {
    const current = latest.current;
    if (!current || current.result) return;
    const left = items.filter((item) => lastSnapshot.current?.answers[item.id] === undefined && !current.answers[item.id]).length;
    const yes = await confirm({
      title: "Terminer l’épreuve ?",
      message: left ? `Il reste ${left} question${left > 1 ? "s" : ""} sans réponse. Vous ne pourrez plus changer vos réponses.` : "Vous ne pourrez plus changer vos réponses.",
      confirmLabel: "Terminer l’épreuve",
    });
    if (!yes) return;
    const snapshot = lastSnapshot.current;
    try {
      const next = await send({
        action: "finish",
        sessionId: current.sessionId,
        ...(snapshot ? { answers: toLetters(snapshot.answers), flags: snapshot.flags, index: snapshot.index } : {}),
      });
      adopt(next);
      setHandIns((n) => n + 1);
      setGeneration((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de terminer.");
    }
  }

  function clearAttempt() {
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    latest.current = null;
    setReply(null);
  }

  const training = (type: string) =>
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
    );

  const examName = `${exam.config.exam.toUpperCase()} Canada`;
  const minutes = Math.round(exam.durationSeconds / 60);
  const finished = Boolean(reply?.result);
  const shellMode = reply && !finished && reply.meta.mode === "practice" && immediate ? "practice-immediate" : "exam";

  if (!reply)
    return (
      <ExamPage skill="reading" title={exam.title} badge={<DemoBadge kind="lessons" id={lessonId} />}>
        <ExamStart
          skill="reading"
          facts={[
            { icon: <QuestionsIcon size={iconSize.md} />, text: <><b>{exam.count} questions</b> sur {exam.units.length} documents, du plus simple au plus difficile</> },
            { icon: <DurationIcon size={iconSize.md} />, text: <><b>{minutes} minutes</b> en simulation, sans pause</> },
            { icon: <ReadingSheetIcon size={iconSize.md} />, text: "Chaque document juste au-dessus de sa question" },
            { icon: <FlagIcon size={iconSize.md} />, text: "Marquez une question pour y revenir avant la fin" },
          ]}
          mode={mode}
          onMode={setMode}
          practiceDetail="À votre rythme · pause possible · correction question par question si vous le voulez"
          simulationDetail={`${minutes} minutes · temps continu · correction à la fin`}
          busy={busy}
          error={error}
          onBegin={() => void start()}
          note={`${examName} · un entraînement, pas une certification. Le survol des mots et leur menu restent disponibles ; les niveaux CECR et NCLC sont des estimations.`}
        />
        <AttemptHistory reference={lessonId} family="reading" skill="reading" onCurrentDeleted={clearAttempt} />
      </ExamPage>
    );

  const timer =
    reply.meta.mode === "practice" ? (
      <PracticeTimer
        key={reply.sessionId}
        mode="practice"
        attemptId={reply.sessionId}
        timer={reply.meta.timer}
        serverOffset={offset.current}
        recommendedSeconds={exam.durationSeconds}
        onPause={(reason) => clockAction("pause", reason)}
        onResume={(reason) => clockAction("resume", reason)}
      />
    ) : (
      <PracticeTimer mode="simulation" deadlineAt={reply.meta.deadlineAt} totalSeconds={exam.durationSeconds} serverOffset={offset.current} />
    );

  const shell = (
      <QuizShell<ExamItem, number, ExamGrade, ExamOutcome>
        key={`${reply!.sessionId}:${shellMode}:${generation}`}
        {...(shellMode === "exam" ? { mode: "exam" as const, adapter } : { mode: "practice-immediate" as const, adapter })}
        label={`${exam.title}, compréhension écrite`}
        skill="reading"
        keyAnswer={choiceKeyAnswer}
        onViewChange={onView}
        tools={
          finished ? undefined : (
            <>
              {timer}
              {shellMode === "practice-immediate" && (
                <ControlButton variant="icon" tooltip="Terminer l’épreuve" onClick={() => void finishEarly()} data-quiz-finish-tool>
                  <FinishIcon size={iconSize.md} />
                </ControlButton>
              )}
            </>
          )
        }
        finishTool
        frame={false}
        renderQuestion={(context) => {
          const unit = unitOf(context.question.id);
          const question = unit.questions.find((q) => q.id === context.question.id)!;
          const grade = context.grade;
          const filled = grade?.correctIndex !== undefined && question.blank ? { [question.blank]: context.question.options[grade.correctIndex] } : undefined;
          return (
            <Surface as="div" material="panel" padding="none" tint="reading" className={`${s.panel} ${s.sheet}`}>
              <div className={s.sheetDoc}>
                <span className={t.label}>{taskLabels[unit.type]}</span>
                <ReadingDocuments
                  unit={unit}
                  evidence={grade?.evidence ? { sourceId: grade.evidenceSource ?? question.sourceIds[0] ?? unit.documents[0]?.id, quote: grade.evidence } : undefined}
                  filled={filled}
                />
              </div>
              <ExamChoice context={context} />
              {context.revealed && grade && <ExamFeedback grade={grade} answer={context.answer} source="document" />}
            </Surface>
          );
        }}
        renderResults={(context) => (
          <ComprehensionResults
            context={context}
            outcome={context.result}
            skill="reading"
            exam={exam.config.exam}
            moment={handIns}
            title={exam.title}
            attempt={{ source: "reading_exam", id: reply!.sessionId, reference: lessonId, family: "reading" }}
            attemptMode={reply!.meta.mode}
            onCurrentDeleted={clearAttempt}
            mode={mode}
            onMode={setMode}
            busy={busy}
            onRestart={() => void start(true)}
            onTrain={training}
          />
        )}
      />
      );

  return (
    <ExamPage skill="reading" title={exam.title} badge={<DemoBadge kind="lessons" id={lessonId} />} attemptsHref={`/study/${lessonId}?mode=reading&view=overview`} wide={finished && phase === "finished"}>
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
      {!finished && reply.meta.mode === "practice" && (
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
                localStorage.setItem(`${storageKey}:immediate`, String(value));
              } catch {}
            }}
            data-exam-immediate
          >
            Correction immédiate
          </ControlButton>
        </div>
      )}
      {shell}
      {confirmDialog}
    </ExamPage>
  );
}
