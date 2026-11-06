"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QuizShell, type QuizMode } from "@/components/quiz-system";
import AnswerRow, { type AnswerState } from "@/components/ui/AnswerRow";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { CorrectIcon, HintIcon, OpenIcon, PartialIcon, RestartIcon, WrongIcon } from "@/components/ui/icons";
import Toggle from "@/components/ui/Toggle";
import { clearSample, createSampleAdapter, type SampleCalls, type SampleFault, type SampleGrade } from "./sample-adapter";
import s from "./quiz.module.css";

const modes: { id: QuizMode; label: string }[] = [
  { id: "practice-immediate", label: "Correction immédiate" },
  { id: "practice-batch", label: "Correction à la fin" },
  { id: "exam", label: "Épreuve" },
  { id: "review", label: "Relecture" },
];

const verdicts = {
  correct: { tone: "correct", icon: <CorrectIcon />, word: "Juste" },
  partial: { tone: "partial", icon: <PartialIcon />, word: "En partie juste" },
  incorrect: { tone: "incorrect", icon: <WrongIcon />, word: "Faux" },
} as const;

declare global {
  interface Window {
    __quizSample?: { calls: SampleCalls; faults: Set<SampleFault> };
  }
}

/** A plain renderer for the shell's sample. The real one comes with Chunk 10.2. */
export default function QuizSample({
  mode,
  count,
  delay,
  initialFaults,
  retryable,
}: {
  mode: QuizMode;
  count: number;
  delay: number;
  initialFaults: SampleFault[];
  retryable: boolean;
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
    () => createSampleAdapter(mode, { count, delay, faults: faults.current, calls: calls.current }),
    [mode, count, delay],
  );
  const restart = () => {
    clearSample(mode);
    setAttempt((value) => value + 1);
  };

  return (
    <div className={s.page}>
      <div className={s.controls}>
        <ChipRow label="Mode du quiz">
          {modes.map((item) => (
            <Chip key={item.id} selected={item.id === mode} onClick={() => router.push(`/design/quiz?mode=${item.id}`)}>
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

      <QuizShell<{ id: string; text: string; options: string[] }, number, SampleGrade, { score: number; total: number }>
        key={`${mode}-${attempt}`}
        mode={mode}
        adapter={adapter}
        retryable={retryable}
        label="Exemple de quiz"
        skill="reading"
        tools={
          <ControlButton variant="icon" tooltip="Indice">
            <HintIcon size={16} />
          </ControlButton>
        }
        keyAnswer={(question, number) => (number <= question.options.length ? number - 1 : undefined)}
        renderQuestion={({ question, answer, setAnswer, locked, revealed, grade }) => (
          <div className={s.question}>
            <h2 className={s.questionText}>{question.text}</h2>
            <div className={s.options} role="radiogroup" aria-label="Réponses">
              {question.options.map((option, index) => {
                const picked = answer === index;
                let rowState: AnswerState = picked ? "picked" : "idle";
                if (revealed && picked) rowState = grade?.verdict === "correct" ? "right" : "wrong";
                return (
                  <AnswerRow
                    key={option}
                    number={index + 1}
                    state={rowState}
                    settle={rowState === "right"}
                    aria-disabled={locked || undefined}
                    onClick={() => setAnswer(index)}
                  >
                    {option}
                  </AnswerRow>
                );
              })}
            </div>
          </div>
        )}
        renderFeedback={({ grade }) => {
          const verdict = verdicts[grade.verdict];
          return (
            <div className={s.feedback}>
              <Badge tone={verdict.tone} icon={verdict.icon}>
                {verdict.word}
              </Badge>
              <span>{grade.why}</span>
            </div>
          );
        }}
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
