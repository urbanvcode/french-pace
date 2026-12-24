// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { post } from "@/components/ui";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { CloseIcon, NextIcon, PreviousIcon, iconSize } from "@/components/ui/icons";
import { atelierMinutes, closedStep, firstPlaces, moveKey, stepAgain, stepDone, toFix, type AtelierProgress, type PublicAtelier, type PublicStep } from "@/lib/atelier/engine";
import { gameById, gameOf } from "@/lib/atelier/games";
import { ATELIER_ROUNDS, type AtelierRound } from "@/lib/atelier/schema";
import { formatMinutes } from "@/lib/schedule/planner";
import type { activityAttemptView } from "@/lib/server/scheduled-activities";
import { readEvaluation } from "@/lib/writing/evaluation";
import { soundAnswer, type PlayInput } from "./AtelierStepView";
import WorkshopPath, { type Stage, type Turn } from "./WorkshopPath";
import Question from "./WorkshopQuestion";
import { End, firstRoundName, Memory, Review, Rule, STAGE_ICON, Start, Words, Write, type AtelierReference, type Writing } from "./WorkshopScreens";
import q from "./WorkshopQuestion.module.css";
import s from "./Workshop.module.css";

export type { AtelierReference };
type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
type Item = { round: AtelierRound; name: string; step: PublicStep; index: number };
const endpoint = "/api/scheduled-activities";
const md = { size: iconSize.md, "aria-hidden": true } as const;

const loadWriting = (attemptId: string) => post<Writing>(endpoint, { action: "writing", attemptId });

/** Every question of the workshop in order, each with its round's name. */
function itemsOf(exercise: PublicAtelier): Item[] {
  return ATELIER_ROUNDS.flatMap(({ id }) => exercise[id].steps.map((step, index) => ({ round: id, name: id === "play" ? gameOf(exercise, step).label : id === "discover" ? firstRoundName(exercise) : "De mémoire", step, index })));
}
const answersOf = (step: PublicStep, progress: AtelierProgress) => step.moves.map((_, index) => progress.answers[moveKey(step.id, index)]);
const isMissed = (step: PublicStep, progress: AtelierProgress) => answersOf(step, progress).some((answer) => answer?.right === false);
const isLeft = (step: PublicStep, progress: AtelierProgress) => step.moves.some((_, index) => toFix(moveKey(step.id, index), progress));
const allDone = (exercise: PublicAtelier, progress: AtelierProgress, rounds: readonly { id: AtelierRound }[] = ATELIER_ROUNDS) => rounds.every(({ id }) => exercise[id].steps.every((step) => stepDone(step, progress)));

/** Where the learner stopped. */
function resumeAt(exercise: PublicAtelier, progress: AtelierProgress) {
  if (!Object.keys(progress.answers).length) return "start";
  for (const { id } of ATELIER_ROUNDS) {
    const step = exercise[id].steps.find((one) => !stepDone(one, progress));
    if (!step) continue;
    const fresh = exercise[id].steps[0] === step && !progress.answers[moveKey(step.id, 0)];
    return fresh && id === "play" ? "rule" : fresh && id === "use" ? "memory" : step.id;
  }
  if (progress.production) return "production";
  // Left in the middle of the missed questions: straight back to those still to put right.
  const steps = ATELIER_ROUNDS.flatMap(({ id }) => exercise[id].steps);
  return progress.fixed?.length && steps.some((step) => isLeft(step, progress)) ? "again" : "review";
}

/**
 * A grammar or vocabulary workshop (redrawn 23 Dec 2026): three rounds, a look back, the missed questions
 * again, the learner's own sentences, then the results. One card, one path, one thing at a time.
 */
export default function AtelierPlayer({ attempt, onFinished, onNew, reference }: { attempt: Attempt; onFinished: (attempt: Attempt) => void; onNew?: () => void; reference?: AtelierReference }) {
  const [exercise, setExercise] = useState(attempt.exercise as PublicAtelier), [progress, setProgress] = useState(attempt.atelierProgress!);
  const finished = attempt.status === "completed";
  const [screen, setScreen] = useState(() => (finished ? "end" : resumeAt(exercise, progress)));
  const [writing, setWriting] = useState<Writing | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null), saveText = useRef<(() => Promise<void>) | null>(null);
  const game = gameById(exercise.game)!, words = exercise.skill === "vocabulary";
  const all = itemsOf(exercise), missed = all.filter(({ step }) => isMissed(step, progress)), left = missed.filter(({ step }) => isLeft(step, progress));
  const done = allDone(exercise, progress);

  const go = (next: string) => {
    if (next === screen) return;
    setError("");
    setScreen(next);
    requestAnimationFrame(() => {
      const box = root.current;
      if (box && box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: "start" });
    });
  };
  const screens = ["start", ...exercise.discover.steps.map(({ id }) => id), "rule", ...exercise.play.steps.map(({ id }) => id), "memory", ...exercise.use.steps.map(({ id }) => id), "review"];
  const opened = screen.startsWith("see:") ? screen.slice(4) : "", item = all.find(({ step }) => step.id === (opened || screen)), at = screens.indexOf(screen);
  const next = () => go(screens[at + 1] ?? "review");
  const play = async (input: PlayInput) => {
    const result = await post<{ progress: AtelierProgress; exercise: PublicAtelier }>(endpoint, { action: "play", attemptId: attempt.id, ...input });
    soundAnswer(input, result.progress);
    setProgress(result.progress);
    setExercise(result.exercise);
  };

  // The writing page, and what was written, are asked for once they are needed.
  const wantsWriting = screen === "production" || screen === "end", asked = useRef(false);
  useEffect(() => {
    if (!wantsWriting || asked.current) return;
    asked.current = true;
    loadWriting(attempt.id).then(setWriting, (cause: Error) => {
      asked.current = false;
      setError(cause.message);
    });
  }, [wantsWriting, attempt.id]);
  const finish = async () => {
    if (finished) return go("end");
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await saveText.current?.();
      const { attempt: closed } = await post<{ attempt: Attempt }>(endpoint, { action: "finish", attemptId: attempt.id });
      // The results show the text as it was left, and its latest evaluation.
      const last = await loadWriting(attempt.id).catch(() => null);
      if (last) setWriting(last);
      onFinished(closed);
      go("end");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  /** The latest evaluation of the text, or the short correction older workshops had. */
  const written = useMemo(() => {
    const last = writing?.submissions[0], result = last ? readEvaluation(last.feedbackJson) : null;
    if (last && result) {
      const errors = result.corrections.filter((one) => one.kind !== "suggestion");
      return { before: last.userText, after: errors.reduce((text, one) => text.replace(one.original, one.corrected), last.userText), notes: [...errors.slice(0, 4).map((one) => one.explanation), ...(errors.length ? [] : [result.summary])].filter(Boolean) };
    }
    return progress.review ? { before: progress.reviewed ?? progress.production, after: progress.review.corrected, notes: progress.review.notes } : undefined;
  }, [writing, progress.review, progress.reviewed, progress.production]);

  const turnOf = ({ step }: Item): Turn => {
    const given = answersOf(step, progress), over = given.every(Boolean), right = given.filter((one) => one?.right).length;
    return { id: step.id, here: screen === step.id, state: screen === step.id && !over ? "now" : !over ? "todo" : right === given.length ? "right" : right ? "partial" : "wrong", open: over || screen === step.id || all.find((one) => !stepDone(one.step, progress))?.step.id === step.id };
  };
  const stageNow = opened ? "review" : screen === "start" || screen === "rule" ? "discover" : screen === "memory" ? "use" : screen === "end" ? "production" : (item?.round ?? screen);
  // Two games in a row: the path unfolds the one on the page, or sixteen marks would not fit.
  const playing = item?.round === "play" ? item.step.game : undefined;
  const stages: Stage[] = [
    ...ATELIER_ROUNDS.map(({ id, label }, order) => ({ id, label, icon: STAGE_ICON[id], done: allDone(exercise, progress, [{ id }]), current: stageNow === id, locked: !allDone(exercise, progress, ATELIER_ROUNDS.slice(0, order)), turns: screen === "start" ? [] : all.filter((one) => one.round === id && (id !== "play" || one.step.game === playing)).map(turnOf) })),
    { id: "review", label: "Revoir", icon: STAGE_ICON.review, done: done && (["again", "production", "end"].includes(screen) || finished || !!progress.production), current: stageNow === "review", locked: !done, turns: [] },
    ...(missed.length && done && !finished ? [{ id: "again", label: "Reprendre", icon: STAGE_ICON.again, done: !left.length, current: stageNow === "again", locked: false, turns: [] }] : []),
    { id: "production", label: "Écrire", icon: STAGE_ICON.production, done: finished, current: stageNow === "production", locked: !done, turns: [] },
  ];
  const openStage = (id: string) => {
    if (["review", "again", "production"].includes(id)) return go(finished && id === "production" ? "end" : id);
    const steps = exercise[id as AtelierRound].steps, begun = steps.some((step) => answersOf(step, progress).some(Boolean));
    go(!begun ? { discover: "start", play: "rule", use: "memory" }[id as AtelierRound] : (steps.find((step) => !stepDone(step, progress)) ?? steps[0]).id);
  };

  const cast = [...new Set(exercise.play.steps.flatMap((step) => (gameOf(exercise, step).speaks && step.label ? [step.label] : [])))];
  /** What a question is drawn with, whoever asks it. */
  const drawn = (one: Item) => {
    // A long set plays two games: each has its own board, and says how to play on its first turn.
    const game = gameOf(exercise, one.step), turns = exercise.play.steps.filter((step) => step.game === one.step.game), at = one.round === "play" ? turns.indexOf(one.step) : one.index;
    return {
    at,
    board: one.round === "play" ? game.board : ("cards" as const),
    cast: one.round === "play" ? cast : [],
    before: one.round === "play" ? turns.slice(0, at) : [],
    // A recall asks for the word, so it can't open with it.
    hero: words && !exercise.stage && one.round === "discover" ? exercise.points.find((point) => point.id === one.step.point)?.label : undefined,
    brief: one.round !== "play" ? undefined
      : exercise.play.start && ["grow", "locks"].includes(game.board) ? <p className={s.brief}><b>{game.board === "grow" ? "Au départ" : "Votre mission"}</b><French text={exercise.play.start} /></p>
      : at === 0 ? <p className={s.brief}><French text={["case", "witnesses"].includes(game.board) ? exercise.instructions : game.how} /></p> : undefined,
    };
  };
  const give = { exercise, game, reference, onGo: next }, scored = all.filter((one) => one.round !== "discover");
  const isRight = ({ step }: Item) => answersOf(step, progress).every((answer) => answer?.right);
  const spare = attempt.activity.minutes - atelierMinutes(exercise);
  return (
    <div className={s.page} ref={root} data-atelier={exercise.game} data-working={finished ? undefined : ""}>
      <section className={s.shop} data-short={screen === "production" || undefined} aria-label={exercise.title}>
        <WorkshopPath stages={stages} onStage={openStage} onTurn={(id) => go(finished ? `see:${id}` : id)} />
        {screen !== "production" && (
          <div key={screen === "again" ? "again" : screen} className="motion-fade-in">
            {screen === "start" && <Start {...give} />}
            {screen === "rule" && (words ? <Words {...give} /> : <Rule {...give} />)}
            {screen === "memory" && <Memory {...give} />}
            {item && <Question key={screen} step={item.step} round={item.name} progress={progress} {...drawn(item)} full={!!opened} onPlay={play} onContinue={opened ? undefined : next} />}
            {opened && (
              <footer className={s.foot}>
                <ControlButton size="row" icon={<CloseIcon {...md} />} onClick={() => go("review")}>Mon résultat</ControlButton>
                {missed.length > 1 && <ControlButton variant="primary" size="row" className={q.main} icon={<NextIcon {...md} />} onClick={() => go(`see:${missed[(missed.findIndex(({ step }) => step.id === opened) + 1) % missed.length].step.id}`)}>Erreur suivante</ControlButton>}
              </footer>
            )}
            {screen === "review" && (
              <Review
                right={scored.filter(isRight).length}
                total={scored.length}
                left={finished ? 0 : left.length}
                missed={missed.length}
                finished={finished}
                weak={[...new Set(missed.filter((one) => one.round !== "discover").map(({ step }) => exercise.points.find((point) => point.id === step.point)?.label ?? ""))].filter(Boolean)}
                rounds={ATELIER_ROUNDS.map(({ id }) => ({ name: all.find((one) => one.round === id)!.name, counts: id !== "discover", seen: all.filter((one) => one.round === id).map((one) => ({ id: one.step.id, number: one.index + 1, text: one.step.result || one.step.text, right: isRight(one) })) }))}
                onOpen={(id) => go(`see:${id}`)}
                onAgain={() => go("again")}
                onWrite={() => go(finished ? "end" : "production")}
              />
            )}
            {screen === "again" && <Again attemptId={attempt.id} missed={missed} progress={progress} drawn={drawn} onProgress={setProgress} onDone={() => go("production")} />}
            {screen === "end" && (
              <End
                game={game}
                results={[...(attempt.atelierResults || [])].sort((a, b) => Number(b.weak) - Number(a.weak))}
                text={written?.before || writing?.text || progress.production}
                written={written}
                spare={spare >= 10 ? `Votre programme réservait ${formatMinutes(attempt.activity.minutes)} : un autre jeu ou Mes erreurs peut occuper le temps qui reste.` : undefined}
                onReview={() => go("review")}
                onNew={onNew}
              />
            )}
          </div>
        )}
        {at > 0 && screen !== "review" && (
          <footer className={s.foot}>
            <ControlGroup aria-label="Naviguer entre les questions">
              <ControlButton variant="icon" size="row" tooltip="Précédent" onClick={() => go(screens[at - 1])}><PreviousIcon {...md} /></ControlButton>
              <ControlButton variant="icon" size="row" tooltip={item && !stepDone(item.step, progress) ? "Répondez d’abord" : "Suivant"} aria-label="Suivant" disabled={!!item && !stepDone(item.step, progress)} onClick={next}><NextIcon {...md} /></ControlButton>
            </ControlGroup>
          </footer>
        )}
      </section>
      {screen === "production" && <Write exercise={exercise} writing={writing} busy={busy} error={error} doneLabel="Voir mon bilan" onSave={(save) => (saveText.current = save)} onDone={() => void finish()} />}
    </div>
  );
}

/**
 * « Reprendre mes erreurs » (the user, 21 Dec 2026): only the questions answered wrong come back, their
 * choices in a new order. One missed again goes to the end of the line, until each is right. The score
 * keeps the first answers.
 */
function Again({ attemptId, missed, progress, drawn, onProgress, onDone }: { attemptId: string; missed: Item[]; progress: AtelierProgress; drawn: (one: Item) => Omit<Parameters<typeof Question>[0], "step" | "round" | "progress" | "onPlay" | "onContinue" | "full" | "action">; onProgress: (next: AtelierProgress) => void; onDone: () => void }) {
  // The line holds still while a question is answered: it moves on with « Continuer ».
  const [line, setLine] = useState(() => missed.filter(({ step }) => isLeft(step, progress)).map(({ step }) => step.id)), [turn, setTurn] = useState(0);
  const item = missed.find(({ step }) => step.id === line[0]);
  if (!item)
    return <div className={s.done}><h2>Tout est corrigé</h2><p>Ces points reviendront dans Mes erreurs, avec de nouvelles phrases.</p><ControlButton variant="primary" size="row" className={q.main} icon={<NextIcon {...md} />} onClick={onDone}>Passer à l’écriture</ControlButton></div>;
  return (
    <AskAgain
      key={`${item.step.id}-${turn}`}
      attemptId={attemptId}
      item={item}
      progress={progress}
      drawn={drawn(item)}
      left={line.length}
      seed={`${attemptId}:${item.step.id}:${turn}`}
      onProgress={onProgress}
      onContinue={(right) => {
        setLine(([first, ...rest]) => (right ? rest : [...rest, first]));
        setTurn((count) => count + 1);
      }}
    />
  );
}
/** One missed question, asked again. Mounted anew each time, so it keeps the order it was dealt. */
function AskAgain({ attemptId, item, progress, drawn, left, seed, onProgress, onContinue }: { attemptId: string; item: Item; progress: AtelierProgress; drawn: Omit<Parameters<typeof Question>[0], "step" | "round" | "progress" | "onPlay" | "onContinue" | "full" | "action">; left: number; seed: string; onProgress: (next: AtelierProgress) => void; onContinue: (right: boolean) => void }) {
  const [asked] = useState(() => stepAgain(item.step, progress, seed, drawn.board === "film" || drawn.board === "witnesses"));
  const [answers, setAnswers] = useState(asked.answers);
  const play = async (input: PlayInput) => {
    const index = asked.step.moves.findIndex((_, move) => moveKey(item.step.id, move) === input.key), answer = input.answer ?? "";
    const result = await post<{ right: boolean; progress: AtelierProgress }>(endpoint, { action: "retry", attemptId, key: input.key, answer: firstPlaces(answer, asked.places[index]) });
    const next = { ...answers, [input.key]: { answer, right: result.right, helped: false } };
    soundAnswer(input, { ...progress, answers: next });
    setAnswers(next);
    onProgress(result.progress);
  };
  return <Question {...drawn} step={closedStep(asked.step, answers)} round={`Reprendre · ${left === 1 ? "la dernière" : `encore ${left}`}`} progress={{ ...progress, answers }} onPlay={play} onContinue={() => onContinue(Object.values(answers).every((answer) => answer.right))} />;
}
