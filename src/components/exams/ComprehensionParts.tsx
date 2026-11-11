"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import {
  ChoiceFeedback,
  ChoiceQuestion,
  QuizResults,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type QuizQuestionContext,
  type QuizResultsContext,
  type ReviewItem,
} from "@/components/quiz-system";
import ControlButton from "@/components/ui/ControlButton";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import { ContinueIcon, CorrectIcon, DisclosureIcon, DurationIcon, EvidenceIcon, GuideIcon, RestartIcon, TrainTaskIcon, iconSize } from "@/components/ui/icons";
import type { SkillId } from "@/lib/skill-appearance";
import type { ExamName, LevelEstimate } from "@/lib/exam-scoring";
import ExamResults from "./ExamResults";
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
  review: ReviewItem[];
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
 * After the session: the level estimate, the shared review list (each question opens with its
 * document or audio, the evidence lit), training by task, and the next attempt. Chunk 13.9 replaces
 * the estimate and the attempts list with its `ExamBilan` here.
 */
export function ComprehensionResults({
  context,
  outcome,
  skill,
  exam,
  moment,
  mode,
  onMode,
  onRestart,
  busy,
  onTrain,
  after,
}: {
  context: QuizResultsContext<ExamItem, number, ExamGrade, ExamOutcome>;
  outcome: ExamOutcome;
  skill: SkillId;
  exam: ExamName;
  moment: number;
  mode: SessionMode;
  onMode: (mode: SessionMode) => void;
  onRestart: () => void;
  busy: boolean;
  /** A targeted training for one task type. */
  onTrain?: (type: string) => void;
  after?: ReactNode;
}) {
  return (
    <div className={s.results} data-exam-outcome>
      <ExamResults
        moment={moment}
        elapsedSeconds={outcome.elapsedSeconds}
        exam={exam}
        skill={skill as "reading" | "listening"}
        estimate={outcome.estimate}
        marks={`${outcome.score}/${outcome.total}`}
        unanswered={outcome.unanswered}
      />
      <QuizResults
        items={outcome.review}
        // The estimate above plays the one « results » moment, after a hand-in only; the list starts quiet.
        controls={{ ...context, resultsView: context.resultsView ?? "exam" }}
        skill={skill}
        actions={
          <>
            <Tabs
              label="Mode de la prochaine tentative"
              value={mode}
              onChange={onMode}
              size="row"
              items={[
                { id: "practice", label: "Pratique", icon: <GuideIcon size={iconSize.sm} />, ariaLabel: "Pratique accompagnée" },
                { id: "simulation", label: "Simulation", icon: <DurationIcon size={iconSize.sm} />, ariaLabel: "Simulation chronométrée" },
              ]}
            />
            <ControlButton size="row" variant="primary" icon={<RestartIcon size={iconSize.md} />} disabled={busy} onClick={onRestart} data-exam-restart>
              Refaire cette épreuve
            </ControlButton>
          </>
        }
      />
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
      {after}
    </div>
  );
}
