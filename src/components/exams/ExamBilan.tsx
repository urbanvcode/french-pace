// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { RowMark } from "@/components/ui/SectionHeading";
import { Skeleton } from "@/components/ui/Progress";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import {
  DurationIcon,
  ListIcon,
  PlayIcon,
  RestartIcon,
  TrainTaskIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { ResultsAnalyseAction } from "@/components/answer-analysis/ResultsAnalysisActions";
import { useSavedAnalysis } from "@/components/answer-analysis/useAttemptAnalysis";
import QuizResults from "@/components/quiz-system/QuizResults";
import { asLeftBlank, toReviewItem, type ReviewItem } from "@/components/quiz-system/results";
import { competencyLabels, type Competency, type ExamName, type LevelEstimate } from "@/lib/exam-scoring";
import type { AnswerAnalysis } from "@/lib/quiz/answer-analysis";
import AttemptHistory from "./AttemptHistory";
import ExamResults from "./ExamResults";
import { examLabel } from "./exam-overview-format";
import s from "./ExamBilan.module.css";

type Mode = "practice" | "simulation";
type Review = { state: "loading" } | { state: "ready"; items: ReviewItem[] } | { state: "none" } | { state: "failed" };

export type ExamBilanProps = {
  /** The stored attempt, as the answer analysis names it. */
  source: "reading_exam" | "competency_exam";
  attemptId: string;
  /** The series: a competency set's id, or a reading set's lesson. */
  reference: string;
  family: "reading" | "competency";
  exam: ExamName;
  skill: Competency;
  title: string;
  /**
   * False where the page above already names the series in its own heading (the players' head): the
   * bilan then opens on its status line and « Analyser mes réponses ».
   */
  showTitle?: boolean;
  mode: Mode;
  interrupted?: boolean;
  /** The estimate stored with the attempt. Absent while a writing or speaking exam awaits its marking. */
  estimate?: LevelEstimate;
  /** « 23/39 », or « 2/3 tâches remises ». */
  marks: string;
  unanswered?: number;
  elapsedSeconds?: number;
  /** Plays the shared « results » mark once when the attempt has just been handed in. */
  moment?: number;
  /** The next attempt's mode, kept by the player that starts it. */
  nextMode: Mode;
  onNextModeChange: (mode: Mode) => void;
  /** Starts a new attempt on the same series in `nextMode`. */
  onRetry: () => void;
  retrying?: boolean;
  /** The attempt shown here was deleted from « Mes tentatives ». */
  onCurrentDeleted: () => void;
  refreshKey?: string;
  /** Opens one question in the player's own review, where it has one. */
  onOpenQuestion?: (questionId: string) => void;
  /**
   * Inside QuizShell's `renderResults` (13.7's comprehension players): the shell's results context,
   * so the list opens questions in the shell's own review, and the graded items it already holds.
   * With `items`, nothing is fetched. Without them, the answers come from the answer analysis.
   */
  controls?: ComponentProps<typeof QuizResults>["controls"];
  items?: ReviewItem[];
  /** More round buttons on a question, as QuizResults' `itemActions`. Its own « Analyser » stays otherwise. */
  itemActions?: ComponentProps<typeof QuizResults>["itemActions"];
  /** The player's own part of the bilan (a written exam's marking, each task to revisit), after the answers. */
  children?: ReactNode;
};

/**
 * A finished exam's bilan (13.9, the user's pick « B · Repenser », 11 Nov 2026). The bilan leads on
 * the left: the score with its CECR and NCLC, then the shared list of answers (« À revoir » and
 * « Tout », each with « Analyser »). The series sits in a column on the right: « Mes tentatives » and
 * the next attempt. « Analyser mes réponses » is the page's action, in its head. On narrow screens the
 * column follows the bilan. The answers come from the answer analysis, so they reach the browser only
 * once the attempt is finished.
 */
export default function ExamBilan(props: ExamBilanProps) {
  const { source, attemptId, reference, family, exam, skill, title, mode, interrupted, estimate, marks, unanswered = 0 } = props;
  const attempt = { source, id: attemptId };
  const saved = useSavedAnalysis(attempt);
  const given = props.items;
  const [fetched, setReview] = useState<Review>({ state: "loading" });
  const review: Review = given ? (given.length ? { state: "ready", items: given } : { state: "none" }) : fetched;
  const [resultsView, setResultsView] = useState<string | null>(null);

  useEffect(() => {
    if (given) return;
    let active = true;
    setReview({ state: "loading" });
    fetch(`/api/answer-analysis?${new URLSearchParams({ source, id: attemptId })}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (response.ok) {
          const items = (data as AnswerAnalysis).questions.map(toReviewItem).map(asLeftBlank);
          setReview(items.length ? { state: "ready", items } : { state: "none" });
        } else setReview(data.code === "no_questions" ? { state: "none" } : { state: "failed" });
      })
      .catch(() => active && setReview({ state: "failed" }));
    return () => {
      active = false;
    };
  }, [source, attemptId, given]);

  const score = estimate ? (
    <ExamResults
      estimate={estimate}
      marks={marks}
      unanswered={unanswered}
      exam={exam}
      skill={skill}
      elapsedSeconds={props.elapsedSeconds}
      moment={props.moment}
    />
  ) : null;
  const summary = (
    <div className={s.summary}>
      {interrupted && (
        <Surface material="panel" padding="none" className={s.notice} role="note" data-exam-bilan-interrupted>
          <WarningIcon size={iconSize.md} aria-hidden="true" className={s.noticeIcon} />
          <span className={t.body}>Tentative interrompue. Vos réponses sont conservées ; aucun niveau complet n’est attribué.</span>
        </Surface>
      )}
      {score}
    </div>
  );

  return (
    <div className={s.bilan} data-exam-bilan data-skill={skill}>
      <header className={s.head}>
        <div className={s.headText}>
          {props.showTitle !== false ? (
            <>
              <span className={`${t.label} ${s.onWash}`}>
                {examLabel(exam)} · {competencyLabels[skill]}
              </span>
              <h1 className={t.pageTitle}>{title}</h1>
              <span className={`${t.meta} ${s.onWash}`}>
                Votre bilan · {mode === "simulation" ? "Simulation" : "Pratique accompagnée"} · Épreuve terminée
              </span>
            </>
          ) : (
            <>
              <h2 className={t.panelTitle}>Votre bilan</h2>
              <span className={`${t.meta} ${s.onWash}`}>
                {examLabel(exam)} · {mode === "simulation" ? "Simulation" : "Pratique accompagnée"} · Épreuve terminée
              </span>
            </>
          )}
        </div>
        {review.state === "ready" && (
          <span className={s.headAction}>
            <ResultsAnalyseAction attempt={attempt} saved={saved} />
          </span>
        )}
      </header>

      <div className={s.split}>
        <div className={s.main}>
          {review.state === "ready" ? (
            <QuizResults
              items={review.items}
              skill={skill}
              controls={
                props.controls ?? {
                  questions: props.onOpenQuestion ? review.items.map((item) => ({ id: item.id })) : [],
                  startReview: (questionId?: string) => questionId && props.onOpenQuestion?.(questionId),
                  resultsView,
                  setResultsView,
                }
              }
              analysisAttempt={attempt}
              itemActions={props.itemActions}
              summary={summary}
            />
          ) : (
            <>
              {summary}
              {review.state === "loading" && <Skeleton lines={3} label="Chargement de vos réponses…" />}
              {review.state === "failed" && (
                <Surface material="panel" padding="regular" className={t.meta} role="status">
                  Vos réponses n’ont pas pu être chargées. Rechargez la page pour réessayer.
                </Surface>
              )}
            </>
          )}
          {props.children}
        </div>

        <aside className={s.rail} aria-label="Cette série">
          <AttemptHistory
            compact
            reference={reference}
            family={family}
            currentId={attemptId}
            refreshKey={props.refreshKey}
            onCurrentDeleted={props.onCurrentDeleted}
            skill={skill}
          />
          <Surface as="section" material="panel" padding="none" className={s.next} aria-labelledby={`${attemptId}-next`} data-exam-bilan-next>
            <header className={s.nextHead}>
              <RowMark icon={RestartIcon} tone="flag-3" />
              <h2 id={`${attemptId}-next`} className={t.panelTitle}>
                Prochaine tentative
              </h2>
            </header>
            <Tabs<Mode>
              label="Mode de la prochaine tentative"
              fill
              value={props.nextMode}
              onChange={props.onNextModeChange}
              items={[
                { id: "practice", label: "Pratique", ariaLabel: "Pratique accompagnée", icon: <ListIcon size={iconSize.md} aria-hidden="true" /> },
                { id: "simulation", label: "Simulation", ariaLabel: "Simulation chronométrée", icon: <DurationIcon size={iconSize.md} aria-hidden="true" /> },
              ]}
            />
            <div className={s.nextActions}>
              <ControlButton size="row" icon={<PlayIcon size={iconSize.md} />} disabled={props.retrying} onClick={props.onRetry}>
                Refaire l’épreuve
              </ControlButton>
              <ControlButton
                size="row"
                variant="quiet"
                icon={<TrainTaskIcon size={iconSize.md} />}
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill, exam, step: 2 } }))
                }
              >
                Entraînement ciblé
              </ControlButton>
            </div>
          </Surface>
        </aside>
      </div>
    </div>
  );
}
