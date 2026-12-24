// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { ReviewItem } from "@/components/quiz-system";
import { post } from "@/components/ui";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, FinishIcon, NextIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import type { activityAttemptView } from "@/lib/server/scheduled-activities";
import ActivityQuiz from "./ActivityQuiz";
import ReadingDesk, { ReadingProof } from "./ReadingDesk";
import { leaveAt } from "@/lib/quiz/correction-return";
import s from "./ReadingSetPlayer.module.css";

type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
type Reading = Extract<NonNullable<Attempt["exercise"]>, { format: "reading" }>;
const endpoint = "/api/scheduled-activities";
const md = { size: iconSize.md, "aria-hidden": true } as const;
const SIZES = { short: "court", medium: "moyen", long: "long" } as const;

/**
 * A long reading (the user, 24 Dec 2026): seven texts of three sizes, one at a time. Each is corrected as
 * soon as it is answered, in any order, and the learner may stop after any of them.
 */
export default function ReadingSetPlayer({ back, attempt: given, provider, flush, onAttempt, onFinished, onNotice, onNew }: { /** The text and the correction left for « Analyser mes réponses », when this is the way back. */ back?: { open: string | null; part?: string | number } | null; attempt: Attempt; provider: string; /** Saves what is still on its way, for the page to call before it leaves. */ flush: RefObject<(() => Promise<void>) | null>; /** Something was corrected: the page keeps the attempt up to date. */ onAttempt: (attempt: Attempt) => void; onFinished: (attempt: Attempt) => void; onNotice: (message: string) => void; onNew?: () => void }) {
  const [attempt, setAttempt] = useState(given), exercise = attempt.exercise as Reading, { passages } = exercise;
  // What each text's quiz saves, and the revision the next save must name.
  const live = useRef({ responses: given.responses, revision: given.revision });
  const top = useRef<HTMLElement>(null);
  const done = attempt.doneTexts ?? [], over = attempt.status === "completed";
  const questionsOf = (passage: number) => exercise.questions.filter((question) => question.passage === passage);
  const reviewOf = (passage: number): ReviewItem[] => { const ids = new Set(questionsOf(passage).map(({ id }) => id)); return done.includes(passage) ? (attempt.results?.review ?? []).filter(({ id }) => ids.has(id)) : []; };
  const rightIn = (review: ReviewItem[]) => review.filter(({ verdict }) => verdict === "correct").length;
  const started = (passage: number) => questionsOf(passage).some(({ id }) => given.responses[id]);
  const [at, setAt] = useState<number | "end">(() => (over && typeof back?.part === "number" && passages[back.part] ? back.part : over ? "end" : (passages.findIndex((_, index) => !done.includes(index) && started(index)) + 1 || passages.findIndex((_, index) => !done.includes(index)) + 1) - 1));
  const [open, setOpen] = useState<string | null>(back?.open ?? null), [ending, setEnding] = useState(false), [error, setError] = useState("");

  useEffect(() => {
    if (over) leaveAt(attempt.id, open, at);
  }, [attempt.id, over, open, at]);

  const go = async (to: number | "end") => {
    // What was just answered is saved before another text takes its place.
    try {
      await flush.current?.();
    } catch (cause) {
      return setError(cause instanceof Error ? cause.message : "Vos réponses ne sont pas enregistrées. Réessayez.");
    }
    setError("");
    setOpen(null);
    setAt(to);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  };
  const receive = (next: Attempt) => {
    live.current = { responses: next.responses, revision: next.revision };
    setAttempt(next);
    if (next.status === "completed") onFinished(next);
    else onAttempt(next);
  };
  /** One text as an attempt of its own, for the shared quiz. */
  const alone = (from: Attempt, passage: number) => {
    const ids = new Set(questionsOf(passage).map(({ id }) => id)), corrected = from.doneTexts?.includes(passage);
    return {
      id: from.id, status: corrected ? "completed" : "in_progress", revision: live.current.revision,
      responses: Object.fromEntries(Object.entries(live.current.responses).filter(([id]) => ids.has(id))),
      exercise: { questions: questionsOf(passage) },
      feedback: corrected ? {} : null,
      results: corrected && from.results ? { review: from.results.review.filter(({ id }) => ids.has(id)), grades: from.results.grades } : null,
    };
  };
  const correct = async (passage: number) => {
    setError("");
    try {
      const { attempt: next } = await post<{ attempt: Attempt }>(endpoint, { action: "text", attemptId: attempt.id, passage, responses: live.current.responses, revision: live.current.revision });
      receive(next);
      return alone(next, passage);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La correction n’a pas abouti. Réessayez.");
      throw cause;
    }
  };
  const finish = async () => {
    setEnding(true);
    setError("");
    try {
      receive((await post<{ attempt: Attempt }>(endpoint, { action: "evaluate", attemptId: attempt.id, provider })).attempt);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de terminer. Réessayez.");
    } finally {
      setEnding(false);
    }
  };

  const all = done.flatMap(reviewOf), right = rightIn(all);
  /** The next text not read yet, going round. */
  const nextOf = (from: number) => passages.map((_, step) => (from + 1 + step) % passages.length).find((other) => other !== from && !done.includes(other));
  const next = at === "end" ? passages.findIndex((_, index) => !done.includes(index)) : (nextOf(at) ?? -1);
  const onward = next >= 0 && !over
    ? { label: `Texte suivant : ${(passages[next].genre ?? "texte").toLocaleLowerCase("fr")}`, icon: <NextIcon {...md} />, onClick: () => void go(next) }
    : { label: "Voir mon bilan", icon: <FinishIcon {...md} />, onClick: () => void go("end") };
  const text = at === "end" ? null : passages[at];
  return (
    <section ref={top} className={s.set} aria-label={exercise.title} data-reading-set>
      <p className={s.count} role="status">{done.length ? `${done.length} texte${done.length > 1 ? "s" : ""} sur ${passages.length} · ${right} bonne${right > 1 ? "s" : ""} réponse${right > 1 ? "s" : ""} sur ${all.length}` : `${passages.length} textes · ${exercise.questions.length} questions · arrêtez-vous quand vous voulez`}</p>
      <ol className={s.path} aria-label="Les textes">
        {passages.map((passage, index) => {
          const review = reviewOf(index), count = questionsOf(index).length, corrected = done.includes(index);
          return (
            <li key={index} style={{ "--share": count } as CSSProperties}>
              <SurfaceButton aria-current={at === index ? "step" : undefined} data-done={corrected || undefined} disabled={over && !corrected} aria-label={`Texte ${index + 1}, ${passage.genre ?? "texte"}, ${SIZES[passage.size ?? "medium"]}${corrected ? `, ${rightIn(review)} sur ${count}` : over ? ", non lu" : ""}`} onClick={() => void go(index)}>
                <i>{corrected ? <ConfirmIcon {...md} /> : index + 1}</i>
                <span><b>{passage.genre ?? "Texte"}</b><small>{corrected ? `${rightIn(review)} / ${count}` : `${count} questions`}</small></span>
              </SurfaceButton>
            </li>
          );
        })}
      </ol>
      {error && <p role="alert" className={s.error}>{error}</p>}
      {!text ? (
        <section className={`${s.end} motion-fade-in`} aria-label="Bilan">
          <strong>{right}<small> sur {all.length}</small></strong>
          <div>
            <h2>{done.length === passages.length ? "Vous avez tout lu" : `${done.length} texte${done.length > 1 ? "s" : ""} lu${done.length > 1 ? "s" : ""} sur ${passages.length}`}</h2>
            <p>Touchez un texte ci-dessus pour revoir ses corrections.</p>
            {over && onNew && <ControlButton variant="primary" size="row" icon={<RestartIcon {...md} />} onClick={onNew}>Nouvelle lecture</ControlButton>}
          </div>
        </section>
      ) : (
        <ReadingDesk key={`${attempt.id}:${at}`} passages={[text]} review={reviewOf(at as number)} open={open} onOpen={setOpen}>
          <ActivityQuiz
            attempt={alone(attempt, at as number)}
            part={String(at)}
            skill="reading"
            parallelOptions={false}
            analysis={over}
            flush={flush}
            finishLabel="Corriger ce texte"
            onCorrect={() => correct(at as number)}
            onSaved={(responses, revision) => { live.current = { responses: { ...live.current.responses, ...responses }, revision }; }}
            onNotice={onNotice}
            onView={() => {}}
            onward={onward}
            proofFor={(evidence) => <ReadingProof evidence={evidence} passages={[text]} />}
            textFor={() => text.text}
            open={open}
            onOpen={setOpen}
          />
        </ReadingDesk>
      )}
      {!over && done.length > 0 && done.length < passages.length && (
        <footer className={s.foot}>
          <span>Vos textes corrigés sont enregistrés : vous pouvez reprendre plus tard.</span>
          <ControlButton size="row" icon={<FinishIcon {...md} />} disabled={ending} onClick={() => void finish().then(() => go("end"))}>Terminer ici</ControlButton>
        </footer>
      )}
    </section>
  );
}
