// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  FormatFeedbackView,
  FormatQuestionView,
  LegacyTypedQuestion,
  QuizResults,
  QuizShell,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type FormatAnswer,
  type FormatGrade,
  type FormatQuestionData,
  type LegacyTypedQuestionData,
  type QuizAdapter,
  type QuizQuestionContext,
  type ReviewItem,
} from "@/components/quiz-system";
import {
  activityIsAnswered,
  activityKeyAnswer,
  type ActivityQuizAnswer,
  type ActivityQuizGrade,
  type ActivityQuizQuestion,
} from "@/components/flashcards/activity-quiz";
import { post } from "@/components/ui";
import Surface from "@/components/ui/Surface";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, TranslateIcon } from "@/components/ui/icons";
import type { Provider } from "@/lib/ai/client";
import InteractiveText from "./InteractiveText";
import {
  answerForRoute,
  isClickExercise,
  toExerciseQuestion,
  type Correction,
  type Exercise,
  type ExerciseOutcome,
} from "./exercise-quiz";
import s from "./ExerciseQuiz.module.css";

type Result = { review: ReviewItem | null };
type Adapter = QuizAdapter<ActivityQuizQuestion, ActivityQuizAnswer, ActivityQuizGrade, Result>;

/**
 * One generated word exercise on the shared quiz shell: choose, « Vérifier » (the AI route reads the
 * answer, as before), read why, « Réessayer » to change it, then the shared results. An old typed
 * exercise opens read only, with its model answer, since nothing here is typed any more.
 */
export default function ExerciseQuiz({
  exercise,
  provider,
  englishAtStart,
  busy,
  onCorrected,
  onSimilar,
  onNew,
}: {
  exercise: Exercise;
  provider: Provider;
  englishAtStart: boolean;
  /** A new exercise is being made. */
  busy: boolean;
  onCorrected: (correction: Correction) => void;
  onSimilar: () => void;
  onNew: () => void;
}) {
  const question = useMemo(() => toExerciseQuestion(exercise), [exercise]);
  const live = useRef({ onCorrected, provider });
  useEffect(() => {
    live.current = { onCorrected, provider };
  });
  const [correction, setCorrection] = useState<Correction | null>(null);
  const last = useRef<Result>({ review: null });

  const adapter = useMemo<Adapter>(() => {
    const questions = [question];
    if (!isClickExercise(exercise)) return { async load() { return { questions }; }, async save() {}, async grade() { throw new Error("Cet exercice ne se corrige plus ici."); }, async finish() { return { result: { review: null } }; } };
    return {
      async load() {
        return { questions };
      },
      // Nothing to keep: the exercise itself is kept in this browser by the screen around it.
      async save() {},
      async grade({ answer }) {
        const text = answerForRoute(question, answer);
        const output = await post<{ correction?: Correction; outcome?: ExerciseOutcome }>("/api/vocabulary/exercise", {
          action: "correct",
          provider: live.current.provider,
          exercise,
          answer: text,
        });
        if (!output.correction) throw new Error("La correction n’a pas pu être lue.");
        // The route returns the grade with its key and the review line, now that it has read the answer.
        const outcome: ExerciseOutcome = output.outcome ?? { grade: { verdict: output.correction.verdict }, review: null };
        last.current = { review: outcome.review };
        setCorrection(output.correction);
        live.current.onCorrected(output.correction);
        return outcome.grade;
      },
      async finish(snapshot) {
        return { result: last.current, grades: snapshot.grades };
      },
    };
  }, [exercise, question]);

  const actions = (
    <>
      <ControlButton size="row" icon={<AiIcon size={16} />} disabled={busy} onClick={onSimilar}>
        Exercice similaire sur « {exercise.targetWord} »
      </ControlButton>
      <ControlButton size="row" icon={<AiIcon size={16} />} disabled={busy} onClick={onNew}>
        Nouvel exercice
      </ControlButton>
    </>
  );

  if (!isClickExercise(exercise))
    return (
      <QuizShell<ActivityQuizQuestion, ActivityQuizAnswer, ActivityQuizGrade, Result>
        mode="review"
        adapter={adapter}
        label="Exercice de vocabulaire"
        skill="vocabulary"
        renderQuestion={({ question: shown }) => (
          <div className={s.legacy} data-exercise-legacy>
            <LegacyTypedQuestion question={shown as LegacyTypedQuestionData} answer={undefined} grade={null} englishAtStart={englishAtStart} />
            <Surface material="sunken" padding="compact" className={s.model}>
              <p lang="fr" className={s.line}>
                <strong>Réponse modèle : </strong>
                <InteractiveText text={exercise.answer} />
              </p>
              {exercise.explanation && (
                <p lang="fr" className={s.line}>
                  <InteractiveText text={exercise.explanation} />
                </p>
              )}
            </Surface>
            <div className={s.actions}>{actions}</div>
          </div>
        )}
        renderResults={() => null}
      />
    );

  return (
    <QuizShell<ActivityQuizQuestion, ActivityQuizAnswer, ActivityQuizGrade, Result>
      mode="practice-immediate"
      retryable
      saveStatus={false}
      adapter={adapter}
      label="Exercice de vocabulaire"
      skill="vocabulary"
      finishLabel="Voir le résultat"
      isAnswered={activityIsAnswered}
      keyAnswer={activityKeyAnswer}
      numbersApply={(shown) => shown.kind === "choice"}
      renderQuestion={(context) =>
        context.question.kind === "choice" ? (
          <ChoiceQuestion
            {...(context as unknown as QuizQuestionContext<ChoiceQuestionData, number, ChoiceGrade>)}
            englishAtStart={englishAtStart}
          />
        ) : (
          <FormatQuestionView
            {...(context as unknown as QuizQuestionContext<FormatQuestionData, FormatAnswer, FormatGrade>)}
            englishAtStart={englishAtStart}
          />
        )
      }
      renderFeedback={({ question: shown, answer, grade }) => (
        <>
          {shown.kind === "choice" ? (
            <ChoiceFeedback grade={grade as ChoiceGrade} answer={answer as number | undefined} />
          ) : (
            <FormatFeedbackView question={shown} answer={answer as FormatAnswer | undefined} grade={grade as FormatGrade} />
          )}
          {correction && <Details correction={correction} />}
          <div className={s.actions}>
            <ControlButton size="row" icon={<AiIcon size={16} />} disabled={busy} onClick={onSimilar} data-exercise-similar>
              Exercice similaire sur « {exercise.targetWord} »
            </ControlButton>
          </div>
        </>
      )}
      renderResults={(context) =>
        context.result.review ? (
          <QuizResults items={[context.result.review]} controls={context} actions={actions} />
        ) : (
          <Surface padding="roomy" className={s.fallback} data-results-fallback>
            <p>Exercice terminé.</p>
            <div className={s.actions}>{actions}</div>
          </Surface>
        )
      }
    />
  );
}

/** What the correction adds to the shared feedback: the slips it found, and a more natural way to say it. */
function Details({ correction }: { correction: Correction }) {
  const [english, setEnglish] = useState(false);
  const hasEnglish = correction.mistakes.some((slip) => slip.reasonEnglish) || Boolean(correction.naturalAlternativeEnglish);
  if (!correction.mistakes.length && !correction.naturalAlternative) return null;
  return (
    <Surface material="sunken" padding="compact" className={s.details} data-exercise-details>
      {hasEnglish && (
        <ControlButton
          variant="icon"
          tooltip={english ? "Masquer les traductions" : "Traduire la correction"}
          aria-pressed={english}
          className={s.translate}
          onClick={() => setEnglish((value) => !value)}
        >
          <TranslateIcon size={16} />
        </ControlButton>
      )}
      {correction.mistakes.map((slip, index) => (
        <div key={index} className={s.mistake} data-exercise-mistake>
          <span lang="fr" className={s.change}>
            <del>{slip.original}</del> → <strong>{slip.corrected}</strong>
          </span>
          <p lang="fr" className={s.line}>
            <InteractiveText text={slip.reason} />
          </p>
          {english && slip.reasonEnglish && (
            <p lang="en" className={s.translation}>
              {slip.reasonEnglish}
            </p>
          )}
        </div>
      ))}
      {correction.naturalAlternative && (
        <p lang="fr" className={s.line}>
          <strong>Autre formulation naturelle : </strong>
          <InteractiveText text={correction.naturalAlternative} />
        </p>
      )}
      {english && correction.naturalAlternativeEnglish && (
        <p lang="en" className={s.translation}>
          {correction.naturalAlternativeEnglish}
        </p>
      )}
    </Surface>
  );
}

