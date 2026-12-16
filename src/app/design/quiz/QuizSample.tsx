// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  choiceKeyAnswer,
  QuizResults,
  QuizShell,
  type ChoiceAnswer,
  type ChoiceQuestionData,
  type QuizMode,
} from "@/components/quiz-system";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { RestartIcon } from "@/components/ui/icons";
import Toggle from "@/components/ui/Toggle";
import { resultStates, type ResultState } from "./results-samples";
import {
  clearSample,
  createSampleAdapter,
  type SampleCalls,
  type SampleFault,
  type SampleGrade,
  type SampleResult,
  type SampleSet,
} from "./sample-adapter";
import s from "./quiz.module.css";

const modes: { id: QuizMode; label: string }[] = [
  { id: "practice-immediate", label: "Correction immédiate" },
  { id: "practice-batch", label: "Correction à la fin" },
  { id: "exam", label: "Épreuve" },
  { id: "review", label: "Relecture" },
];

declare global {
  interface Window {
    __quizSample?: { calls: SampleCalls; faults: Set<SampleFault> };
  }
}

const resultLabels: Record<ResultState, string> = {
  "all-right": "Tout juste",
  mixed: "Mélangé",
  "all-wrong": "Tout faux",
  partial: "En partie",
  long: "Longue liste",
  missing: "Choix perdus",
  "missing-all": "Rien d’enregistré",
  formats: "Chaque format",
  real: "Vraies questions",
};

/** The shell's sample, with the real choice renderer and the real results. */
export default function QuizSample({
  mode,
  count,
  delay,
  initialFaults,
  retryable,
  set,
  only,
  english,
  results,
}: {
  mode: QuizMode;
  count: number;
  delay: number;
  initialFaults: SampleFault[];
  retryable: boolean;
  set: SampleSet;
  only: string;
  english: boolean;
  results: ResultState | null;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [saveFault, setSaveFault] = useState(initialFaults.includes("save"));
  const faults = useRef(new Set<SampleFault>(initialFaults));
  const calls = useRef<SampleCalls>({ load: 0, save: [], grade: [], finish: 0 });
  useEffect(() => {
    window.__quizSample = { calls: calls.current, faults: faults.current };
  }, []);
  const adapter = useMemo(
    () =>
      createSampleAdapter(mode, {
        count,
        delay,
        faults: faults.current,
        calls: calls.current,
        set,
        only: only ? only.split(",") : [],
        retryable,
        results,
      }),
    [mode, count, delay, set, only, retryable, results],
  );
  const assist = mode !== "exam";
  const restart = () => {
    clearSample(mode, set);
    setAttempt((value) => value + 1);
  };

  return (
    <div className={s.page}>
      <div className={s.controls}>
        <ChipRow label="Mode du quiz">
          {modes.map((item) => (
            <Chip key={item.id} selected={item.id === mode} onClick={() => router.push(`/design/quiz?mode=${item.id}${set === "real" ? "&set=real" : ""}`)}>
              {item.label}
            </Chip>
          ))}
        </ChipRow>
        <ChipRow label="Résultats d’exemple">
          {resultStates.map((item) => (
            <Chip
              key={item}
              selected={item === results}
              onClick={() => router.push(`/design/quiz?mode=practice-batch&results=${item}`)}
            >
              {resultLabels[item]}
            </Chip>
          ))}
        </ChipRow>
        <div className={s.controlRow}>
          {mode !== "review" && (
            <Toggle
              label="Simuler une panne d’enregistrement"
              checked={saveFault}
              onChange={(event) => {
                setSaveFault(event.target.checked);
                if (event.target.checked) faults.current.add("save");
                else faults.current.delete("save");
              }}
            />
          )}
          {mode !== "review" && (
            <ControlButton variant="icon" tooltip="Recommencer l’exemple" onClick={restart}>
              <RestartIcon size={16} />
            </ControlButton>
          )}
        </div>
      </div>

      <QuizShell<ChoiceQuestionData, ChoiceAnswer, SampleGrade, SampleResult>
        key={`${mode}-${attempt}-${set}-${only}-${results}`}
        mode={mode}
        adapter={adapter}
        retryable={retryable}
        label="Exemple de quiz"
        skill="reading"
        keyAnswer={choiceKeyAnswer}
        renderQuestion={(context) =>
          context.question.options.length ? (
            <ChoiceQuestion {...context} assist={assist} englishAtStart={english} />
          ) : (
            // The sample's attempts are choice questions played here. The other formats' own screen is /design/quiz/formats.
            <div className={s.results} data-sample-standin>
              <h2 className={s.questionText}>{context.question.prompt.text}</h2>
              <p className={s.resultNote}>Exemple seulement : ce format se relit sur la page des formats, et sur les vrais écrans dès le chunk 10.5.</p>
            </div>
          )
        }
        renderFeedback={({ grade, answer, question }) =>
          question.options.length ? <ChoiceFeedback grade={grade} answer={answer} assist={assist} /> : null
        }
        renderResults={(context) => (
          <QuizResults
            items={context.result.review}
            controls={context}
            nextStep={context.result.nextStep}
            analysisAttempt={context.result.attempt}
            actions={
              <ControlButton size="row" icon={<RestartIcon size={16} />} onClick={restart}>
                Recommencer
              </ControlButton>
            }
          />
        )}
      />
    </div>
  );
}
