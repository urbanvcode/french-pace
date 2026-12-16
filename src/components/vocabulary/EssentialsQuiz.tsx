// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  QuizResults,
  QuizShell,
  choiceKeyAnswer,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type QuizAdapter,
} from "@/components/quiz-system";
import { post } from "@/components/ui";
import Surface from "@/components/ui/Surface";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { BackIcon, HistoryIcon } from "@/components/ui/icons";
import type { EssentialsResults } from "@/lib/server/essentials-results";
import NeighborhoodMap from "./EssentialsMap";
import {
  restoreEssentials,
  toEssentialGrade,
  toEssentialQuestion,
  type EssentialCorrection,
  type EssentialSession,
} from "./essentials-quiz";

const endpoint = "/api/vocabulary/essentials";

type Result = { results: EssentialsResults | null };
type Adapter = QuizAdapter<ChoiceQuestionData, number, ChoiceGrade, Result>;

/**
 * An Essentials practice on the shared quiz shell. Each answer is checked and kept by the server at
 * once, as it always was, and can be changed with « Réessayer »; « Terminer » ends the session and
 * opens the shared results, with their page of answers. Closing it without history is the screen's.
 */
export default function EssentialsQuiz({
  session,
  onExit,
  onFinished,
  onBack,
}: {
  session: EssentialSession;
  /** Asks to close the session without history; the screen confirms. */
  onExit: () => void;
  /** The session ended and its progress was written: the screen reloads what it shows. */
  onFinished: () => void;
  onBack: () => void;
}) {
  const live = useRef({ onFinished });
  useEffect(() => {
    live.current = { onFinished };
  });
  const topicOf = useMemo(() => new Map(session.questions.map((question) => [question.id, question.topicId])), [session]);
  const adapter = useMemo<Adapter>(() => {
    const questions = session.questions.map(toEssentialQuestion);
    return {
      async load() {
        const restored = restoreEssentials(session);
        return { questions, saved: restored };
      },
      // Each answer is kept by the server when it is checked: there is nothing else to keep.
      async save() {},
      async grade({ questionId, answer }) {
        const reply = await post<EssentialCorrection>(endpoint, { action: "answer", sessionId: session.id, questionId, answer });
        return toEssentialGrade(reply);
      },
      async finish(snapshot) {
        const reply = await post<{ results?: EssentialsResults | null }>(endpoint, { action: "finish", sessionId: session.id });
        live.current.onFinished();
        const results = reply.results ?? null;
        return { result: { results }, grades: results?.grades ?? snapshot.grades };
      },
    };
  }, [session]);

  const actions = (
    <>
      <ControlButton size="row" icon={<BackIcon size={16} />} onClick={onBack} data-essentials-back>
        Retour aux repères
      </ControlButton>
      <ControlLink href="/flashcards" icon={<HistoryIcon size={16} />}>
        Voir tout l’historique
      </ControlLink>
    </>
  );

  return (
    <QuizShell<ChoiceQuestionData, number, ChoiceGrade, Result>
      mode="practice-immediate"
      retryable
      saveStatus={false}
      adapter={adapter}
      label={`Pratique : ${session.meta.topicTitles?.[0] ?? "repères essentiels"}`}
      skill="vocabulary"
      finishLabel="Terminer"
      keyAnswer={choiceKeyAnswer}
      onExit={onExit}
      exitLabel="Fermer la séance"
      renderQuestion={(context) => (
        <>
          {topicOf.get(context.question.id) === "espace-positions" && <NeighborhoodMap />}
          <ChoiceQuestion {...context} />
        </>
      )}
      renderFeedback={({ answer, grade }) => <ChoiceFeedback grade={grade} answer={answer} />}
      renderResults={(context) =>
        context.result.results ? (
          <QuizResults
            items={context.result.results.review}
            controls={context}
            actions={actions}
            analysisAttempt={{ source: "practice", id: session.id }}
          />
        ) : (
          <Surface padding="roomy" data-results-fallback>
            <p>Séance terminée.</p>
            {actions}
          </Surface>
        )
      }
    />
  );
}
