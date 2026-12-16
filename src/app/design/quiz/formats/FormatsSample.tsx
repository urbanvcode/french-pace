// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FormatFeedbackView,
  FormatQuestionView,
  FormatReview,
  QuizShell,
  formatIsAnswered,
  type FormatAnswer,
  type FormatGrade,
  type FormatQuestionData,
  type FormatReviewInput,
  type QuizMode,
} from "@/components/quiz-system";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { OpenIcon, RestartIcon } from "@/components/ui/icons";
import Toggle from "@/components/ui/Toggle";
import {
  clearFormatSample,
  createFormatSampleAdapter,
  type FormatSampleCalls,
  type FormatSampleEntry,
  type FormatSampleFault,
  type FormatSampleResult,
  type FormatSampleSet,
} from "./format-sample-adapter";
import s from "./formats.module.css";

const modes: { id: QuizMode; label: string }[] = [
  { id: "practice-immediate", label: "Correction immédiate" },
  { id: "practice-batch", label: "Correction à la fin" },
  { id: "exam", label: "Épreuve" },
  { id: "review", label: "Relecture" },
];
const sets: { id: FormatSampleSet; label: string }[] = [
  { id: "click", label: "Formats à cliquer" },
  { id: "legacy", label: "Anciennes réponses écrites" },
];

declare global {
  interface Window {
    __formatsSample?: { calls: FormatSampleCalls; faults: Set<FormatSampleFault> };
  }
}

/** The shell with every click-and-choose renderer, on real stored questions. Results stay a stand-in until 10.4. */
export default function FormatsSample({
  mode,
  delay,
  initialFaults,
  retryable,
  set,
  entries,
  name,
  english,
  deck = false,
}: {
  mode: QuizMode;
  delay: number;
  initialFaults: FormatSampleFault[];
  retryable: boolean;
  set: FormatSampleSet;
  /** The questions to show, with their keys, made on the server. */
  entries: FormatSampleEntry[];
  /** Names this choice of questions, so a saved attempt only comes back for the same ones. */
  name: string;
  english: boolean;
  /** `&look=deck`: the activities' card look. */
  deck?: boolean;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [saveFault, setSaveFault] = useState(initialFaults.includes("save"));
  const faults = useRef(new Set<FormatSampleFault>(initialFaults));
  const calls = useRef<FormatSampleCalls>({ load: 0, save: [], grade: [], finish: 0 });
  useEffect(() => {
    window.__formatsSample = { calls: calls.current, faults: faults.current };
  }, []);
  const adapter = useMemo(
    () => createFormatSampleAdapter(mode, { delay, faults: faults.current, calls: calls.current, entries, name, retryable }),
    [mode, delay, entries, name, retryable],
  );
  const assist = mode !== "exam";
  const restart = () => {
    clearFormatSample(mode, name);
    setAttempt((value) => value + 1);
  };
  const go = (next: { mode?: QuizMode; set?: FormatSampleSet }) =>
    router.push(`/design/quiz/formats?mode=${next.mode ?? mode}&set=${next.set ?? set}`);

  return (
    <div className={s.page}>
      <div className={s.controls}>
        <ChipRow label="Mode du quiz">
          {modes.map((item) => (
            <Chip key={item.id} selected={item.id === mode} onClick={() => go({ mode: item.id })}>
              {item.label}
            </Chip>
          ))}
        </ChipRow>
        <ChipRow label="Questions">
          {sets.map((item) => (
            <Chip key={item.id} selected={item.id === set} onClick={() => go({ set: item.id })}>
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

      <QuizShell<FormatQuestionData, FormatAnswer, FormatGrade, FormatSampleResult>
        key={`${mode}-${attempt}-${name}`}
        mode={mode}
        adapter={adapter}
        retryable={retryable}
        label="Exemple de quiz, autres formats"
        look={deck ? "deck" : undefined}
        skill="grammar"
        isAnswered={formatIsAnswered}
        renderQuestion={(context) => <FormatQuestionView {...context} assist={assist} englishAtStart={english} />}
        renderFeedback={({ question, answer, grade }) => <FormatFeedbackView question={question} answer={answer} grade={grade} assist={assist} />}
        renderResults={({ result, questions, answers, grades, startReview }) => (
          <div className={s.results}>
            <h2 className={s.score}>
              {result.score} sur {result.total}
            </h2>
            <p className={s.note}>Exemple seulement : le vrai écran de résultats arrive avec le chunk 10.4. Voici les vues de relecture de chaque format.</p>
            {questions.map((question) => (
              <section key={question.id} className={s.reviewItem} data-review-item={question.id}>
                <h3 className={s.reviewTitle}>{question.prompt.text}</h3>
                <FormatReview {...({ question, answer: answers[question.id], grade: grades[question.id] ?? null } as FormatReviewInput)} />
              </section>
            ))}
            <div className={s.controlRow}>
              <ControlButton variant="primary" size="comfortable" icon={<OpenIcon size={16} />} onClick={() => startReview()}>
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
