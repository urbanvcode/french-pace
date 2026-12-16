// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ComponentType, ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import TooltipButton from "@/components/ui/TooltipButton";
import {
  AiIcon,
  ContinueIcon,
  CorrectIcon,
  FlagIcon,
  HintIcon,
  LoadingIcon,
  RuleIcon,
  SearchIcon,
  TrapIcon,
  WarningIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { AnalysisQuestion } from "@/lib/quiz/answer-analysis";
import type { AnswerAnalysisView, EvidenceStep } from "@/lib/quiz-diagnosis";
import type { QuestionAnalysis } from "@/lib/server/quiz-diagnosis";
import { Notice } from "./AnalysisAnswers";
import { useEvidenceLinks, type NumberedEvidence } from "./AnalysisEvidenceMarks";
import s from "./AnswerAnalysis.module.css";

type Icon = ComponentType<{ size?: number; "aria-hidden"?: "true" }>;

const stepNames: Record<EvidenceStep, string> = {
  clue: "l’indice",
  rule: "la règle",
  conclusion: "la conclusion",
  tempting: "ce qui pouvait tenter",
  fails: "pourquoi cela ne va pas",
  right: "ce qui convient",
  trap: "le piège",
};

/** A number that goes to its passage, lighting it on the way. */
function EvidenceChip({ entry, onGo }: { entry: NumberedEvidence; onGo: (entry: NumberedEvidence) => void }) {
  const links = useEvidenceLinks();
  const label = `Voir le passage ${entry.number}`;
  return (
    <TooltipButton
      tooltip={label}
      aria-label={label}
      className={s.evidenceChip}
      data-evidence-chip={entry.number}
      data-lit={links?.lit.includes(entry.number) || undefined}
      onPointerEnter={() => links?.light([entry.number])}
      onPointerLeave={() => links?.light(null)}
      onFocus={() => links?.light([entry.number])}
      onBlur={() => links?.light(null)}
      onClick={() => onGo(entry)}
    >
      {entry.number}
    </TooltipButton>
  );
}

function Linked({
  steps,
  evidence,
  onGo,
  className,
  children,
  ...rest
}: {
  steps: EvidenceStep[];
  evidence: NumberedEvidence[];
  onGo: (entry: NumberedEvidence) => void;
  className: string;
  children: ReactNode;
  [data: `data-${string}`]: unknown;
}) {
  const links = useEvidenceLinks();
  const own = evidence.filter((entry) => steps.includes(entry.supports));
  const numbers = own.map((entry) => entry.number);
  return (
    <li
      {...rest}
      className={className}
      data-lit={numbers.some((number) => links?.lit.includes(number)) || undefined}
      onPointerEnter={numbers.length ? () => links?.light(numbers) : undefined}
      onPointerLeave={numbers.length ? () => links?.light(null) : undefined}
    >
      {children}
      {own.length > 0 && (
        <span className={s.chips}>
          {own.map((entry) => (
            <EvidenceChip key={entry.number} entry={entry} onGo={onGo} />
          ))}
        </span>
      )}
    </li>
  );
}

const pathSteps: { key: "clue" | "rule" | "conclusion"; label: string; icon: Icon }[] = [
  { key: "clue", label: "L’indice", icon: SearchIcon },
  { key: "rule", label: "La règle", icon: RuleIcon },
  { key: "conclusion", label: "Donc, ici", icon: FlagIcon },
];

/** Clue, rule, conclusion: the reasoning as steps, drawn left to right or top to bottom as space allows. */
function DecisionPath({
  path,
  evidence,
  onGo,
}: {
  path: AnswerAnalysisView["path"];
  evidence: NumberedEvidence[];
  onGo: (entry: NumberedEvidence) => void;
}) {
  return (
    <div className={s.pathFrame}>
      <ol className={s.path} aria-label="Le chemin de décision" data-decision-path>
        {pathSteps.map(({ key, label, icon: StepIcon }) => (
          <Linked key={key} steps={[key]} evidence={evidence} onGo={onGo} className={s.pathStep} data-step={key}>
            <span className={s.pathNode} aria-hidden="true">
              <StepIcon size={iconSize.md} aria-hidden="true" />
            </span>
            <span className={s.pathArrow} aria-hidden="true">
              <ContinueIcon size={iconSize.sm} aria-hidden="true" />
            </span>
            <span className={s.pathLabel}>{label}</span>
            <span className={s.pathText}>
              <InteractiveText text={path[key]} />
            </span>
          </Linked>
        ))}
      </ol>
    </div>
  );
}

function reasonsOf(view: AnswerAnalysisView): { step: EvidenceStep; label: string; text: string; icon: Icon }[] {
  if (view.ifWrong)
    return [
      { step: "tempting", label: "Ce qui pouvait tenter", text: view.ifWrong.tempting, icon: HintIcon },
      { step: "fails", label: "Pourquoi cela ne va pas ici", text: view.ifWrong.failsHere, icon: WrongIcon },
      { step: "right", label: "Pourquoi la bonne réponse convient", text: view.ifWrong.rightWorks, icon: CorrectIcon },
    ];
  if (view.ifRight)
    return [
      { step: "right", label: "Pourquoi votre raisonnement tient", text: view.ifRight.reasoningHolds, icon: CorrectIcon },
      { step: "trap", label: "Le piège évité", text: view.ifRight.trapAvoided, icon: TrapIcon },
    ];
  return [];
}

function Ready({
  question,
  view,
  evidence,
  onGo,
}: {
  question: AnalysisQuestion;
  view: AnswerAnalysisView;
  evidence: NumberedEvidence[];
  onGo: (entry: NumberedEvidence) => void;
}) {
  const inDocument = evidence.filter((entry) => entry.location.target === "document");
  const held = view.quotesHeldBack;
  return (
    <section className={`${s.aiPanel} motion-fade-in-quick`} aria-label={`Analyse de la question ${question.number}`} data-analysis-state="ready">
      <h3 className={s.aiTitle}>
        <AiIcon size={iconSize.md} aria-hidden="true" />
        L’analyse
      </h3>
      {view.status === "question_needs_review" && (
        <Notice icon={<WarningIcon size={iconSize.md} aria-hidden="true" />} data-needs-review>
          <strong>Question à vérifier. </strong>
          {view.reviewReason && <InteractiveText text={view.reviewReason} />} Votre résultat, lui, ne change pas.
        </Notice>
      )}
      <DecisionPath path={view.path} evidence={evidence} onGo={onGo} />
      {reasonsOf(view).length > 0 && (
        <ul className={s.reasons}>
          {reasonsOf(view).map(({ step, label, text, icon: ReasonIcon }) => (
            <Linked key={step} steps={[step]} evidence={evidence} onGo={onGo} className={s.reason} data-reason={step}>
              <span className={s.reasonIcon} aria-hidden="true">
                <ReasonIcon size={iconSize.sm} aria-hidden="true" />
              </span>
              <span className={s.reasonText}>
                <span className={s.fieldLabel}>{label}</span>
                <span className={s.sectionText}>
                  <InteractiveText text={text} />
                </span>
              </span>
            </Linked>
          ))}
        </ul>
      )}
      {view.minimalChange && (
        <div className={s.change} data-minimal-change>
          <span className={s.fieldLabel}>La plus petite correction</span>
          <p className={s.changeLine}>
            <span className={s.diffMark} data-tone="wrong">
              {view.minimalChange.before}
            </span>
            <ContinueIcon size={iconSize.sm} aria-label="devient" />
            <span className={s.diffMark} data-tone="right">
              {view.minimalChange.after}
            </span>
          </p>
          <p className={s.quiet}>
            <InteractiveText text={view.minimalChange.reason} />
          </p>
        </div>
      )}
      {inDocument.length > 0 && (
        <div className={s.citations}>
          <span className={s.fieldLabel}>Les passages</span>
          <ul className={s.citationList}>
            {inDocument.map((entry) => (
              <li key={entry.number} className={s.citation} data-citation={entry.number}>
                <EvidenceChip entry={entry} onGo={onGo} />
                <span className={s.citationText}>
                  <span className={s.sectionText}>{entry.quote}</span>
                  <span className={s.quiet}>
                    {entry.location.target === "document" && entry.location.turnNumber ? `Réplique ${entry.location.turnNumber} · ` : ""}
                    appuie {stepNames[entry.supports]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {held > 0 && (
        <p className={s.quiet} data-quotes-held>
          {held > 1 ? `${held} passages cités par l’analyse ne figuraient pas tels quels dans la source : ils ne sont pas montrés.` : "Un passage cité par l’analyse ne figurait pas tel quel dans la source : il n’est pas montré."}
        </p>
      )}
    </section>
  );
}

/** The shape of the answer to come, so the card doesn't jump when it arrives. */
function Waiting({ queued }: { queued: boolean }) {
  return (
    <section className={s.aiPanel} data-analysis-state={queued ? "queued" : "running"}>
      <p className={s.loading} role="status">
        <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
        {queued ? "En attente de son tour…" : "Analyse en cours…"}
      </p>
      <div className={s.pathFrame} aria-hidden="true">
        <ol className={s.path} data-ghost>
          {pathSteps.map(({ key, label, icon: StepIcon }) => (
            <li key={key} className={s.pathStep}>
              <span className={s.pathNode}>
                <StepIcon size={iconSize.md} aria-hidden="true" />
              </span>
              <span className={s.pathArrow}>
                <ContinueIcon size={iconSize.sm} aria-hidden="true" />
              </span>
              <span className={s.pathLabel}>{label}</span>
              <span className={`${s.ghostLine} motion-breathe`} />
              <span className={`${s.ghostLine} motion-breathe`} data-short />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** One question's analysis, whatever state it's in. Nothing here affects any other question. */
export default function QuestionAnalysisPanel({
  question,
  state,
  evidence,
  onRetry,
  onGo,
}: {
  question: AnalysisQuestion;
  state: QuestionAnalysis;
  evidence: NumberedEvidence[];
  onRetry: () => void;
  onGo: (entry: NumberedEvidence) => void;
}) {
  switch (state.state) {
    case "ready":
      return state.analysis && <Ready question={question} view={state.analysis} evidence={evidence} onGo={onGo} />;
    case "queued":
    case "running":
      return <Waiting queued={state.state === "queued"} />;
    case "failed":
      return (
        <div className={s.failure} data-analysis-state="failed" role="status">
          <Notice icon={<WarningIcon size={iconSize.md} aria-hidden="true" />}>{state.message}</Notice>
          <ControlButton variant="icon" tooltip={`Réessayer la question ${question.number}`} onClick={onRetry} data-analysis-retry={question.id}>
            <AiIcon size={iconSize.md} />
          </ControlButton>
        </div>
      );
    case "unavailable":
      return (
        <p className={s.quiet} data-analysis-state="unavailable">
          {state.message}
        </p>
      );
    default:
      return null;
  }
}
