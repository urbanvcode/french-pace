// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { markReturn } from "@/lib/quiz/correction-return";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { AiIcon, AnalyseIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import { analysisHref } from "@/components/quiz-system/results";
import type { AnalysisSource } from "@/lib/quiz/answer-analysis";
import type { AttemptAnalysis } from "@/lib/server/quiz-diagnosis";
import { useAIProvider } from "@/lib/use-ai-provider";
import { requestAnalysis, unanalysed } from "./useAttemptAnalysis";

type Attempt = { source: AnalysisSource; id: string };

/**
 * "Analyser mes réponses" on the results. With the AI analysis off, or nothing left to pay for, it's a
 * link to the page. With it on, the click starts the analysis and then opens the page, which shows it.
 * A refused start still opens the page: the answers are there and it says what went wrong when asked again.
 */
export function ResultsAnalyseAction({ attempt, saved, compact = false }: { attempt: Attempt; saved: AttemptAnalysis | null; /** An icon in a capsule of icons, its name on hover. */ compact?: boolean }) {
  const router = useRouter();
  const { provider } = useAIProvider();
  const [starting, setStarting] = useState(false);
  if (compact) {
    const pays = !!saved?.engineOn && unanalysed(saved).length > 0;
    return (
      <ControlButton
        variant="icon"
        size="row"
        tooltip="Analyser mes réponses"
        disabled={starting}
        data-results-analyse
        onClick={async () => {
          setStarting(true);
          if (pays) await requestAnalysis(attempt, provider).catch(() => undefined);
          // Marked now, not once the analysis has loaded: « Retour » may be pressed before.
          markReturn(attempt.id);
          router.push(analysisHref(attempt));
        }}
      >
        {starting ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : pays ? <AiIcon size={iconSize.md} /> : <AnalyseIcon size={iconSize.md} />}
      </ControlButton>
    );
  }
  if (!saved?.engineOn || !unanalysed(saved).length)
    return <ControlLink href={analysisHref(attempt)} icon={<AnalyseIcon size={iconSize.md} aria-hidden="true" />}>Analyser mes réponses</ControlLink>;
  return (
    <ControlButton
      size="row"
      disabled={starting}
      icon={starting ? <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" /> : <AiIcon size={iconSize.md} aria-hidden="true" />}
      data-results-analyse
      onClick={async () => {
        setStarting(true);
        await requestAnalysis(attempt, provider).catch(() => undefined);
        // Marked now, not once the analysis has loaded: « Retour » may be pressed before.
        markReturn(attempt.id);
        router.push(analysisHref(attempt));
      }}
    >
      Analyser mes réponses
    </ControlButton>
  );
}

/** "Analyser" on one question of the results. Spends only if the AI analysis is on and this one isn't saved. */
export function ResultsQuestionAction({
  attempt,
  questionId,
  number,
  saved,
}: {
  attempt: Attempt;
  questionId: string;
  number: number;
  saved: AttemptAnalysis | null;
}) {
  const router = useRouter();
  const { provider } = useAIProvider();
  const [starting, setStarting] = useState(false);
  const state = saved?.questions.find((question) => question.questionId === questionId)?.state;
  if (state === "not_recorded" || state === "unavailable") return null;
  const pays = !!saved?.engineOn && (state === "idle" || state === "failed");
  const href = analysisHref(attempt, questionId);
  return (
    <ControlButton
      variant="icon"
      disabled={starting}
      tooltip={pays ? `Analyser la question ${number}` : `Voir la question ${number} dans l’analyse`}
      data-results-question-analyse={questionId}
      onClick={async () => {
        if (pays) {
          setStarting(true);
          await requestAnalysis(attempt, provider, [questionId]).catch(() => undefined);
        }
        // Marked now, not once the analysis has loaded: « Retour » may be pressed before.
        markReturn(attempt.id);
        router.push(href);
      }}
    >
      {starting ? (
        <LoadingIcon size={iconSize.md} className="motion-turn" />
      ) : pays ? (
        <AiIcon size={iconSize.md} />
      ) : (
        <AnalyseIcon size={iconSize.md} />
      )}
    </ControlButton>
  );
}
