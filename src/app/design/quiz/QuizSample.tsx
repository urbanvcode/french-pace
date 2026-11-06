"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  choiceKeyAnswer,
  QuizShell,
  type ChoiceAnswer,
  type ChoiceQuestionData,
  type QuizMode,
} from "@/components/quiz-system";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { OpenIcon, RestartIcon } from "@/components/ui/icons";
import Toggle from "@/components/ui/Toggle";
import { clearSample, createSampleAdapter, type SampleCalls, type SampleFault, type SampleGrade, type SampleSet } from "./sample-adapter";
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

/** The shell's sample, with the real choice renderer. Results stay a stand-in until Chunk 10.4. */
export default function QuizSample({
  mode,
  count,
  delay,
  initialFaults,
  retryable,
  set,
  only,
  english,
}: {
  mode: QuizMode;
  count: number;
  delay: number;
  initialFaults: SampleFault[];
  retryable: boolean;
  set: SampleSet;
  only: string;
  english: boolean;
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
      }),
    [mode, count, delay, set, only, retryable],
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

      <QuizShell<ChoiceQuestionData, ChoiceAnswer, SampleGrade, { score: number; total: number }>
        key={`${mode}-${attempt}-${set}-${only}`}
        mode={mode}
        adapter={adapter}
        retryable={retryable}
        label="Exemple de quiz"
        skill="reading"
        keyAnswer={choiceKeyAnswer}
        renderQuestion={(context) => <ChoiceQuestion {...context} assist={assist} englishAtStart={english} />}
        renderFeedback={({ grade, answer }) => <ChoiceFeedback grade={grade} answer={answer} assist={assist} />}
        renderResults={({ result, startReview }) => (
          <div className={s.results}>
            <h2 className={s.questionText}>
              {result.score} sur {result.total}
            </h2>
            <p className={s.resultNote}>Exemple seulement : le vrai écran de résultats arrive avec le chunk 10.4.</p>
            <div className={s.controlRow}>
              <ControlButton variant="primary" size="comfortable" icon={<OpenIcon size={16} />} onClick={startReview}>
                Revoir les questions
              </ControlButton>
              <ControlButton size="comfortable" icon={<RestartIcon size={16} />} onClick={restart}>
                Recommencer
              </ControlButton>
            </div>
          </div>
        )}
      />
    </div>
  );
}
