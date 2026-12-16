// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type QuizQuestionContext,
  type QuizResultsContext,
  type ReviewItem,
} from "@/components/quiz-system";
import ControlButton from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import { ContinueIcon, CorrectIcon, DisclosureIcon, EvidenceIcon, TrainTaskIcon, iconSize } from "@/components/ui/icons";
import type { SkillId } from "@/lib/skill-appearance";
import type { ExamName, LevelEstimate } from "@/lib/exam-scoring";
import ExamBilan from "./ExamBilan";
import { Words } from "./ExamDocuments";
import type { SessionMode } from "./ExamFrame";
import s from "./ExamPlayer.module.css";

export const letters = ["A", "B", "C", "D"] as const;

/** One question of a comprehension exam, as the shared quiz holds it. Never a key. */
export type ExamItem = ChoiceQuestionData & {
  unitId: string;
  /** Picture choices (listening's picture dialogue): one image per answer. */
  pictures?: string[];
};
/** A corrected question: the shared grade plus where the answer is in the document or the audio. */
export type ExamGrade = ChoiceGrade & {
  evidence?: string;
  /** The document the evidence is in, for reading. */
  evidenceSource?: string;
  /** Why the evidence answers it. */
  reasoning?: string;
  /** Why each answer is or isn't right, A to D. */
  notes?: string[];
};
export type ExamOutcome = {
  /**
   * The graded questions, when this attempt stored its corrections. Left out for an older attempt
   * that didn't: the bilan then reads them from the server's answer analysis.
   */
  review?: ReviewItem[];
  score: number;
  total: number;
  unanswered: number;
  estimate: LevelEstimate;
  breakdown: { type: string; label: string; correct: number; total: number }[];
  elapsedSeconds?: number;
};
export type ExamContext = QuizQuestionContext<ExamItem, number, ExamGrade>;

/** Picture choices: four images, one picked. Keys 1 to 4 work through the shell. */
function PictureChoice({ context }: { context: ExamContext }) {
  const { question, answer, setAnswer, locked, grade } = context;
  return (
    <div className={s.pictures} role="radiogroup" aria-label="Choisir une image">
      {question.pictures!.map((url, i) => {
        const right = grade && grade.correctIndex === i;
        const wrong = grade && answer === i && !right;
        return (
          <SurfaceButton
            key={url}
            role="radio"
            aria-checked={answer === i}
            aria-label={`Image ${letters[i]}`}
            aria-disabled={locked || undefined}
            className={s.picture}
            data-state={right ? "right" : wrong ? "wrong" : answer === i ? "picked" : undefined}
            onClick={() => !locked && setAnswer(i)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a stored exam image */}
            <img src={url} alt={`Scène ${letters[i]}`} />
            <span className={s.pictureLetter}>{right ? <CorrectIcon size={iconSize.sm} /> : letters[i]}</span>
          </SurfaceButton>
        );
      })}
    </div>
  );
}

/** The answers of a question: written rows, or pictures. Help is off in an exam. */
export function ExamChoice({ context }: { context: ExamContext }) {
  if (context.question.pictures?.length)
    return (
      <div className={s.pictureQuestion}>
        <h2 className={t.panelTitle} lang="fr">
          <Words text={context.question.prompt.text} />
        </h2>
        <PictureChoice context={context} />
      </div>
    );
  return (
    <ChoiceQuestion
      question={context.question}
      answer={context.answer}
      setAnswer={context.setAnswer}
      locked={context.locked}
      revealed={context.revealed}
      grade={context.grade}
      assist={false}
    />
  );
}

/** The correction under a question: the shared verdict, the evidence, then each answer explained. */
export function ExamFeedback({ grade, answer, source }: { grade: ExamGrade; answer: number | undefined; source: "document" | "audio" }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={s.feedback}>
      <ChoiceFeedback grade={grade} answer={answer} assist={false} />
      {grade.evidence && (
        <div className={s.evidence} data-exam-evidence>
          <span className={`${t.label} ${s.withIcon}`}>
            <EvidenceIcon size={iconSize.sm} aria-hidden="true" /> {source === "document" ? "Preuve dans le document" : "Preuve dans l’audio"}
          </span>
          <blockquote className={s.quote} lang="fr">
            <Words text={grade.evidence} />
          </blockquote>
          {grade.reasoning && (
            <span className={t.meta}>
              <Words text={grade.reasoning} />
            </span>
          )}
        </div>
      )}
      {grade.notes?.some(Boolean) && (
        <>
          <ControlButton
            size="row"
            variant="quiet"
            icon={<DisclosureIcon size={iconSize.md} className={s.disclosure} data-open={open || undefined} />}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            Comprendre les quatre choix
          </ControlButton>
          {open && (
            <ul className={`${s.notes} motion-unfold`}>
              {grade.notes.map((note, i) =>
                note ? (
                  <li key={i}>
                    <span className={s.noteLetter} data-right={grade.correctIndex === i || undefined}>
                      {letters[i]}
                    </span>
                    <span className={t.body}>
                      <Words text={note} />
                    </span>
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/**
 * After the session (13.7, mounted on 13.9's `ExamBilan`): the level estimate, the shared review list
 * (each question opens in the shell's own review, with its document or audio and the evidence lit),
 * the attempts and the next attempt, then training by task.
 */
export function ComprehensionResults({
  context,
  outcome,
  skill,
  exam,
  moment,
  title,
  attempt,
  mode,
  attemptMode,
  interrupted,
  onMode,
  onRestart,
  busy,
  onTrain,
  onCurrentDeleted,
}: {
  context: QuizResultsContext<ExamItem, number, ExamGrade, ExamOutcome>;
  outcome: ExamOutcome;
  skill: "reading" | "listening";
  exam: ExamName;
  moment: number;
  title: string;
  /** The stored attempt and its series. */
  attempt: { source: "reading_exam" | "competency_exam"; id: string; reference: string; family: "reading" | "competency" };
  /** The next attempt's mode. */
  mode: SessionMode;
  /** The mode this attempt was taken in. */
  attemptMode: SessionMode;
  interrupted?: boolean;
  onMode: (mode: SessionMode) => void;
  onRestart: () => void;
  busy: boolean;
  /** A targeted training for one task type. */
  onTrain?: (type: string) => void;
  onCurrentDeleted: () => void;
}) {
  return (
    <div className={s.results} data-exam-outcome>
      <ExamBilan
        source={attempt.source}
        attemptId={attempt.id}
        reference={attempt.reference}
        family={attempt.family}
        exam={exam}
        skill={skill}
        title={title}
        showTitle={false}
        mode={attemptMode}
        interrupted={interrupted}
        estimate={outcome.estimate}
        marks={`${outcome.score}/${outcome.total}`}
        unanswered={outcome.unanswered}
        elapsedSeconds={outcome.elapsedSeconds}
        moment={moment}
        nextMode={mode}
        onNextModeChange={onMode}
        onRetry={onRestart}
        retrying={busy}
        onCurrentDeleted={onCurrentDeleted}
        refreshKey={`${attempt.id}:completed`}
        controls={context}
        items={outcome.review}
      >
        {onTrain && outcome.breakdown.length > 0 && (
          <section className={s.training} aria-label="S’entraîner par tâche">
            <h2 className={t.panelTitle}>S’entraîner par tâche</h2>
            <div className={s.trainingList}>
              {outcome.breakdown.map((row, i) => (
                <SurfaceButton
                  key={row.type}
                  className={`${s.trainingRow} motion-enter`}
                  style={{ "--motion-order": i } as CSSProperties}
                  onClick={() => onTrain(row.type)}
                >
                  <SkillMark skill={skill} size="md" icon={TrainTaskIcon} />
                  <span className={s.trainingCopy}>
                    <span className={t.body}>{row.label}</span>
                    <span className={t.meta}>
                      {row.correct} sur {row.total} · créer un entraînement ciblé
                    </span>
                  </span>
                  <ContinueIcon size={iconSize.md} aria-hidden="true" />
                </SurfaceButton>
              ))}
            </div>
          </section>
        )}
      </ExamBilan>
    </div>
  );
}
