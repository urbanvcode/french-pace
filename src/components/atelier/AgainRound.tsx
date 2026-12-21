// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import { post } from "@/components/ui";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton from "@/components/ui/ControlButton";
import DeckCard, { StepDots } from "@/components/ui/DeckCard";
import { ContinueIcon, iconSize } from "@/components/ui/icons";
import { closedStep, firstPlaces, missedSteps, moveKey, stepAgain, toFix, type AtelierProgress, type PublicAtelier } from "@/lib/atelier/engine";
import type { AtelierGame } from "@/lib/atelier/games";
import { ATELIER_ROUNDS } from "@/lib/atelier/schema";
import AtelierStepView, { soundAnswer, type PlayInput } from "./AtelierStepView";
import { CardName } from "./CardParts";
import s from "./Atelier.module.css";

/** Every question missed in the workshop, whichever round it was in. */
export const missedIn = (exercise: PublicAtelier, progress: AtelierProgress) =>
  ATELIER_ROUNDS.flatMap(({ id }) => missedSteps(exercise[id].steps, progress).map((step) => ({ round: id, step })));
const isLeft = (step: { id: string; moves: unknown[] }, progress: AtelierProgress) => step.moves.some((_, index) => toFix(moveKey(step.id, index), progress));
export const fixedCount = (exercise: PublicAtelier, progress: AtelierProgress) => missedIn(exercise, progress).filter(({ step }) => !isLeft(step, progress)).length;

/**
 * « Reprendre mes erreurs » (the user, 21 Dec 2026): between the look back and the writing, only the
 * questions answered wrong come back, their choices in a new order. One missed again goes to the end
 * of the line, until each is right. The score keeps the first answers.
 */
export default function AgainRound({ attemptId, exercise, progress, game, nav, deal, onProgress, onDone }: { attemptId: string; exercise: PublicAtelier; progress: AtelierProgress; game: AtelierGame; nav: ReactNode; deal?: "forward" | "back"; onProgress: (next: AtelierProgress) => void; onDone: () => void }) {
  const missed = missedIn(exercise, progress);
  // The line holds still while a question is answered: it moves on with « Continuer ».
  const [line, setLine] = useState(() => missed.filter(({ step }) => isLeft(step, progress)).map(({ step }) => step.id));
  const [turn, setTurn] = useState(0);
  const item = missed.find(({ step }) => step.id === line[0]);
  const head = (
    <>
      <CardName icon="again" name="Reprendre mes erreurs" how={item ? "Chaque question revient jusqu’à ce qu’elle soit juste." : undefined} />
      <span className={s.actions}>
        <StepDots done={missed.length - line.length} total={missed.length} label={`${missed.length - line.length} sur ${missed.length} corrigées`} />
        {nav}
      </span>
    </>
  );
  if (!item)
    return (
      <DeckCard deal={deal} aria-label="Reprendre mes erreurs" head={head}>
        <h2 className={s.introTitle}><French text="Tout est corrigé" /></h2>
        <p className={s.introLine}><French text="Ces points reviendront dans La Revanche, avec de nouvelles phrases." /></p>
        <div className={s.next}>
          <ControlButton variant="primary" size="comfortable" icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={onDone}>
            Passer à l’écriture
          </ControlButton>
        </div>
      </DeckCard>
    );
  return (
    <DeckCard key={`${item.step.id}-${turn}`} deal={turn ? "forward" : deal} aria-label="Reprendre mes erreurs" head={head}>
      <Question
        attemptId={attemptId}
        exercise={exercise}
        progress={progress}
        game={game}
        round={item.round}
        id={item.step.id}
        seed={`${attemptId}:${item.step.id}:${turn}`}
        last={line.length === 1}
        onProgress={onProgress}
        onContinue={(right) => {
          if (right && line.length === 1) return onDone();
          setLine(([first, ...rest]) => (right ? rest : [...rest, first]));
          setTurn((count) => count + 1);
        }}
      />
    </DeckCard>
  );
}

/** One missed question, asked again. Mounted anew each time, so it keeps the order it was dealt. */
function Question({ attemptId, exercise, progress, game, round, id, seed, last, onProgress, onContinue }: { attemptId: string; exercise: PublicAtelier; progress: AtelierProgress; game: AtelierGame; round: (typeof ATELIER_ROUNDS)[number]["id"]; id: string; seed: string; last: boolean; onProgress: (next: AtelierProgress) => void; onContinue: (right: boolean) => void }) {
  const steps = exercise[round].steps;
  const at = steps.findIndex((step) => step.id === id);
  const board = round === "play" ? game.board : "cards";
  const [asked] = useState(() => stepAgain(steps[at], progress, seed, board === "film" || board === "witnesses"));
  const [answers, setAnswers] = useState(asked.answers);
  const right = Object.values(answers).every((answer) => answer.right);
  const play = async (input: PlayInput) => {
    const index = asked.step.moves.findIndex((_, move) => moveKey(id, move) === input.key);
    const answer = input.answer ?? "";
    const result = await post<{ right: boolean; progress: AtelierProgress }>("/api/scheduled-activities", { action: "retry", attemptId, key: input.key, answer: firstPlaces(answer, asked.places[index]) });
    const next = { ...answers, [input.key]: { answer, right: result.right, helped: false } };
    soundAnswer(input, { ...progress, answers: next });
    setAnswers(next);
    onProgress(result.progress);
  };
  return (
    <AtelierStepView
      step={closedStep(asked.step, answers)}
      progress={{ ...progress, answers }}
      board={board}
      speaks={round === "play" && game.speaks}
      before={round === "play" ? steps.slice(0, at) : []}
      hero={exercise.skill === "vocabulary" && round === "discover" ? exercise.points.find((point) => point.id === steps[at].point)?.label : undefined}
      reveal
      continueLabel={last && right ? "Passer à l’écriture" : "Continuer"}
      onPlay={play}
      onContinue={() => onContinue(right)}
    />
  );
}
