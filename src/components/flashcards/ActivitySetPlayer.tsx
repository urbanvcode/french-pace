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
import ActivityListeningPlayer from "./ActivityListeningPlayer";
import ListeningDesk from "./ListeningDesk";
import ListeningProof from "./ListeningProof";
import ListeningSetAudio from "./ListeningSetAudio";
import Tabs from "@/components/ui/Tabs";
import { audioKey, audioOf, firstTurn } from "@/lib/listening-set/shape";
import { leaveAt } from "@/lib/quiz/correction-return";
import s from "./ActivitySetPlayer.module.css";

type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
type SetOf = Extract<NonNullable<Attempt["exercise"]>, { format: "reading" | "listening" }>;
/** What differs between texts to read and recordings to hear. */
const SAID = {
  reading: { one: "texte", all: "Les textes", skill: "reading", every: "Vous avez tout lu", past: "lu", unmet: "non lu", again: "Nouvelle lecture", review: "Touchez un texte ci-dessus pour revoir ses corrections." },
  listening: { one: "audio", all: "Les audios", skill: "listening", every: "Vous avez tout écouté", past: "écouté", unmet: "non écouté", again: "Nouvelle écoute", review: "Touchez un audio ci-dessus pour revoir ses corrections." },
} as const;
type Mode = "train" | "exam";
const modeKey = (id: string) => `frenchprep:listening:mode:${id}`;
const endpoint = "/api/scheduled-activities";
const md = { size: iconSize.md, "aria-hidden": true } as const;
const SIZES = { short: "court", medium: "moyen", long: "long" } as const;

/**
 * A long reading or listening (the user, 24 Dec 2026): seven texts or recordings of three sizes, one at a
 * time. Each is corrected as soon as it is answered, in any order, and the learner may stop after any of
 * them. A listening can also be heard as in the exam: once, with no text.
 */
export default function ActivitySetPlayer({ back, attempt: given, provider, flush, onAttempt, onFinished, onNotice, onNew }: { /** The text and the correction left for « Analyser mes réponses », when this is the way back. */ back?: { open: string | null; part?: string | number } | null; attempt: Attempt; provider: string; /** Saves what is still on its way, for the page to call before it leaves. */ flush: RefObject<(() => Promise<void>) | null>; /** Something was corrected: the page keeps the attempt up to date. */ onAttempt: (attempt: Attempt) => void; onFinished: (attempt: Attempt) => void; onNotice: (message: string) => void; onNew?: () => void }) {
  const [attempt, setAttempt] = useState(given), exercise = attempt.exercise as SetOf, said = SAID[exercise.format], heard = exercise.format === "listening";
  const pieces: { genre?: string; size?: keyof typeof SIZES }[] = exercise.format === "listening" ? exercise.audios! : exercise.passages;
  const [mode, setMode] = useState<Mode>("train"), [remade, setRemade] = useState(0);
  // What each text's quiz saves, and the revision the next save must name.
  const live = useRef({ responses: given.responses, revision: given.revision });
  const top = useRef<HTMLElement>(null);
  const done = attempt.doneTexts ?? [], over = attempt.status === "completed";
  const questionsOf = (passage: number) => (exercise.questions as { id: string; passage?: number }[]).filter((question) => question.passage === passage);
  /** The corrections of one of them. A line is told by its place in its own recording, not in all of them. */
  const itsOwn = (from: Attempt, passage: number): ReviewItem[] => {
    const ids = new Set(questionsOf(passage).map(({ id }) => id)), before = exercise.format === "listening" ? firstTurn(exercise, passage) : 0;
    return (from.results?.review ?? []).filter(({ id }) => ids.has(id)).map((item) => (before && item.evidence ? { ...item, evidence: item.evidence.map((entry) => (entry.location?.turnNumber ? { ...entry, location: { ...entry.location, turnNumber: entry.location.turnNumber - before } } : entry)) } : item));
  };
  const reviewOf = (passage: number): ReviewItem[] => (done.includes(passage) ? itsOwn(attempt, passage) : []);
  const rightIn = (review: ReviewItem[]) => review.filter(({ verdict }) => verdict === "correct").length;
  const started = (passage: number) => questionsOf(passage).some(({ id }) => given.responses[id]);
  const [at, setAt] = useState<number | "end">(() => (over && typeof back?.part === "number" && pieces[back.part] ? back.part : over ? "end" : (pieces.findIndex((_, index) => !done.includes(index) && started(index)) + 1 || pieces.findIndex((_, index) => !done.includes(index)) + 1) - 1));
  const [open, setOpen] = useState<string | null>(back?.open ?? null), [ending, setEnding] = useState(false), [error, setError] = useState("");

  useEffect(() => {
    if (over) leaveAt(attempt.id, open, at);
  }, [attempt.id, over, open, at]);

  useEffect(() => {
    try { if (localStorage.getItem(modeKey(attempt.id)) === "exam") setMode("exam"); } catch {}
  }, [attempt.id]);
  const listenAs = (next: Mode) => { setMode(next); try { localStorage.setItem(modeKey(attempt.id), next); } catch {} };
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
      results: corrected && from.results ? { review: itsOwn(from, passage), grades: from.results.grades } : null,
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
  const nextOf = (from: number) => pieces.map((_, step) => (from + 1 + step) % pieces.length).find((other) => other !== from && !done.includes(other));
  const next = at === "end" ? pieces.findIndex((_, index) => !done.includes(index)) : (nextOf(at) ?? -1);
  const onward = next >= 0 && !over
    ? { label: `${heard ? "Audio" : "Texte"} suivant : ${(pieces[next].genre ?? said.one).toLocaleLowerCase("fr")}`, icon: <NextIcon {...md} />, onClick: () => void go(next) }
    : { label: "Voir mon bilan", icon: <FinishIcon {...md} />, onClick: () => void go("end") };
  const text = at === "end" || exercise.format !== "reading" ? null : exercise.passages[at];
  const quizOf = (at: number) => (
    <ActivityQuiz
        attempt={alone(attempt, at)}
        part={String(at)}
        skill={said.skill}
        parallelOptions={false}
        analysis={over}
        flush={flush}
        finishLabel={heard ? "Corriger cet audio" : "Corriger ce texte"}
        onCorrect={() => correct(at)}
        onSaved={(responses, revision) => { live.current = { responses: { ...live.current.responses, ...responses }, revision }; }}
        onNotice={onNotice}
        onView={() => {}}
        onward={onward}
        proofFor={(evidence) => (text ? <ReadingProof evidence={evidence} passages={[text]} /> : <ListeningProof evidence={evidence} />)}
        textFor={text ? () => text.text : undefined}
        open={open}
        onOpen={setOpen}
      />
  );
  return (
    <section ref={top} className={s.set} aria-label={exercise.title} data-reading-set={!heard || undefined} data-listening-set={heard || undefined}>
      <div className={s.top}>
        <p className={s.count} role="status">{done.length ? `${done.length} ${said.one}${done.length > 1 ? "s" : ""} sur ${pieces.length} · ${right} bonne${right > 1 ? "s" : ""} réponse${right > 1 ? "s" : ""} sur ${all.length}` : `${pieces.length} ${said.one}s · ${exercise.questions.length} questions · ${mode === "exam" ? "une seule écoute par audio" : "arrêtez-vous quand vous voulez"}`}</p>
        {heard && !over && (
          <div className={s.tools}>
            <ListeningSetAudio attemptId={attempt.id} onReady={(fresh) => { if (typeof at === "number" && fresh.includes(at)) setRemade((value) => value + 1); }} onError={setError} />
            <Tabs size="row" label="Façon d’écouter" value={mode} onChange={listenAs} items={[{ id: "train", label: "Entraînement" }, { id: "exam", label: "Comme à l’examen" }]} />
          </div>
        )}
      </div>
      <ol className={s.path} aria-label={said.all}>
        {pieces.map((passage, index) => {
          const review = reviewOf(index), count = questionsOf(index).length, corrected = done.includes(index);
          return (
            <li key={index} style={{ "--share": count } as CSSProperties}>
              <SurfaceButton aria-current={at === index ? "step" : undefined} data-done={corrected || undefined} disabled={over && !corrected} aria-label={`${heard ? "Audio" : "Texte"} ${index + 1}, ${passage.genre ?? said.one}, ${SIZES[passage.size ?? "medium"]}${corrected ? `, ${rightIn(review)} sur ${count}` : over ? `, ${said.unmet}` : ""}`} onClick={() => void go(index)}>
                <i>{corrected ? <ConfirmIcon {...md} /> : index + 1}</i>
                <span><b>{passage.genre ?? (heard ? "Audio" : "Texte")}</b><small>{corrected ? `${rightIn(review)} / ${count}` : `${count} questions`}</small></span>
              </SurfaceButton>
            </li>
          );
        })}
      </ol>
      {error && <p role="alert" className={s.error}>{error}</p>}
      {at === "end" ? (
        <section className={`${s.end} motion-fade-in`} aria-label="Bilan">
          <strong>{right}<small> sur {all.length}</small></strong>
          <div>
            <h2>{done.length === pieces.length ? said.every : `${done.length} ${said.one}${done.length > 1 ? "s" : ""} ${said.past}${done.length > 1 ? "s" : ""} sur ${pieces.length}`}</h2>
            <p>{said.review}</p>
            {over && onNew && <ControlButton variant="primary" size="row" icon={<RestartIcon {...md} />} onClick={onNew}>{said.again}</ControlButton>}
          </div>
        </section>
      ) : (
        text ? <ReadingDesk key={`${attempt.id}:${at}`} passages={[text]} review={reviewOf(at)} open={open} onOpen={setOpen}>{quizOf(at)}</ReadingDesk>
          : exercise.format === "listening" && (
            <ListeningDesk key={`${attempt.id}:${at}`} results={done.includes(at)} questions={quizOf(at)} player={
              <ActivityListeningPlayer key={`${mode}:${remade}`} attemptId={audioKey(attempt.id, at)} storyKey={`${attempt.id}:${at}`} exercise={audioOf(exercise, at)} level={attempt.activity.cefrLevel} completed={over || done.includes(at)} once={mode === "exam"} onReveal={async () => { await post(endpoint, { action: "help", attemptId: attempt.id }); }} />
            } />
          )
      )}
      {!over && done.length > 0 && done.length < pieces.length && (
        <footer className={s.foot}>
          <span>Vos {said.one}s corrigés sont enregistrés : vous pouvez reprendre plus tard.</span>
          <ControlButton size="row" icon={<FinishIcon {...md} />} disabled={ending} onClick={() => void finish().then(() => go("end"))}>Terminer ici</ControlButton>
        </footer>
      )}
    </section>
  );
}
