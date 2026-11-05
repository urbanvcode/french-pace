"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import {
  Minus,
  Target,
} from "lucide-react";
import { ContinueIcon, CopyIcon, CorrectIcon, EditIcon, RestartIcon } from "@/components/ui/icons";
import TooltipButton from "@/components/ui/TooltipButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { Evaluation } from "@/lib/writing/evaluation";
import s from "./ScheduledActivities.module.css";

export default function ActivityWritingEvaluation({
  result,
  sourceText,
  onUse,
}: {
  result: Evaluation;
  sourceText: string;
  onUse?: (text: string) => void;
}) {
  const assessment = result.activityAssessment;
  const met =
    assessment?.targets.filter((target) => target.status === "met").length ?? 0;
  const outcome =
    assessment?.overall === "attained"
      ? "Objectif atteint"
      : assessment?.overall === "developing"
        ? "En progression"
        : "À retravailler";
  const correctionTerms = result.corrections
    .filter((correction) => correction.kind === "error")
    .map((correction) => correction.original)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const highlightCorrections = (evidence: string) => {
    const matches: { start: number; end: number }[] = [];
    for (const term of correctionTerms) {
      const index = evidence
        .toLocaleLowerCase("fr")
        .indexOf(term.toLocaleLowerCase("fr"));
      if (
        index >= 0 &&
        !matches.some(
          (match) => index < match.end && index + term.length > match.start,
        )
      ) {
        matches.push({ start: index, end: index + term.length });
      }
    }
    matches.sort((a, b) => a.start - b.start);
    if (!matches.length)
      return <InteractiveText text={evidence} contextText={sourceText} />;
    const parts = [];
    let cursor = 0;
    for (const [index, match] of matches.entries()) {
      if (match.start > cursor)
        parts.push(
          <InteractiveText
            key={`before-${index}`}
            text={evidence.slice(cursor, match.start)}
            contextText={sourceText}
          />,
        );
      parts.push(
        <mark className={s.evidenceHighlight} key={`match-${index}`}>
          <InteractiveText
            text={evidence.slice(match.start, match.end)}
            contextText={sourceText}
          />
        </mark>,
      );
      cursor = match.end;
    }
    if (cursor < evidence.length)
      parts.push(
        <InteractiveText
          key="after"
          text={evidence.slice(cursor)}
          contextText={sourceText}
        />,
      );
    return parts;
  };

  return formatQuotedNodes((
    <div className={s.activityEvaluation}>
      <header className={s.evaluationHero}>
        <div className={s.evaluationHeroTop}>
          <span className={s.evaluationKicker}>
            <Target size={17} /> Bilan de la mission
          </span>
          {assessment && <span className={s.outcome}>{outcome}</span>}
        </div>
        <h2>{assessment?.goal || result.taskAchievement}</h2>
        <p>
          <InteractiveText text={result.summary} />
        </p>
        {assessment && (
          <div className={s.evaluationCounts}>
            <span>
              <strong>
                {met}/{assessment.targets.length}
              </strong>{" "}
              objectifs réussis
            </span>
            <span>
              <strong>{result.corrections.length}</strong>{" "}
              {result.corrections.length === 1
                ? "point à corriger"
                : "points à corriger"}
            </span>
          </div>
        )}
      </header>

      <div className={s.evaluationColumns}>
        <section className={s.evaluationSection}>
          <div className={s.evaluationSectionHeading}>
            <div>
              <span className={s.evaluationKicker}>À retenir</span>
              <h3>Vos corrections</h3>
            </div>
            <span className={s.sectionCount}>{result.corrections.length}</span>
          </div>
          {result.corrections.length ? (
            <div className={s.correctionList}>
              {result.corrections.map((correction, index) => (
                <article className={s.correctionRow} key={index}>
                  <span className={s.correctionNumber}>
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <span className={s.correctionKind}>
                      {correction.kind === "suggestion"
                        ? "Suggestion"
                        : "Correction"}
                    </span>
                    <p className={s.correctionChange}>
                      <del>
                        <InteractiveText
                          text={correction.original}
                          contextText={sourceText}
                        />
                      </del>
                      <ContinueIcon size={15} aria-hidden="true" />
                      <strong>
                        <InteractiveText
                          text={correction.corrected}
                          contextText={result.rewrite}
                        />
                      </strong>
                    </p>
                    <p className={s.correctionExplanation}>
                      <InteractiveText text={correction.explanation} />
                    </p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className={s.evaluationEmpty}>
              Aucune erreur relevée dans cette réponse.
            </p>
          )}
        </section>

        <section className={s.evaluationSection}>
          <div className={s.evaluationSectionHeading}>
            <div>
              <span className={s.evaluationKicker}>Votre progression</span>
              <h3>Objectifs de la mission</h3>
            </div>
            {assessment && (
              <span className={s.sectionCount}>
                {met}/{assessment.targets.length}
              </span>
            )}
          </div>
          {assessment && (
            <div className={s.targetResults}>
              {assessment.targets.map((target, index) => {
                const Icon =
                  target.status === "met"
                    ? CorrectIcon
                    : target.status === "partial"
                      ? Minus
                      : RestartIcon;
                const label =
                  target.status === "met"
                    ? "Réussi"
                    : target.status === "partial"
                      ? "À ajuster"
                      : "À reprendre";
                return (
                  <article
                    key={index}
                    className={s.targetResult}
                    data-status={target.status}
                  >
                    <div className={s.targetTitle}>
                      <Icon size={16} aria-hidden="true" />
                      <strong>{target.target}</strong>
                      <span>{label}</span>
                    </div>
                    {target.evidence && (
                      <blockquote>
                        « {highlightCorrections(target.evidence)} »
                      </blockquote>
                    )}
                    <p>
                      <InteractiveText text={target.explanation} />
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className={s.nextPracticePanel}>
        <span className={s.evaluationKicker}>La suite</span>
        <h3>Pour votre prochaine pratique</h3>
        <p>
          <InteractiveText
            text={assessment?.nextPractice || result.nextSteps.join(" ")}
          />
        </p>
      </section>

      <div className={s.evaluationReferences}>
        <details>
          <summary>Voir ma réponse envoyée</summary>
          <p className={s.originalResponse}>
            {highlightCorrections(sourceText)}
          </p>
        </details>
        <details>
          <summary>Voir une formulation corrigée</summary>
          <p className={s.originalResponse}>
            <InteractiveText text={result.rewrite} />
          </p>
          <div className={s.inlineActions}>
            <TooltipButton
              className={s.icon}
              tooltip="Copier la formulation"
              aria-label="Copier la formulation"
              onClick={() => void navigator.clipboard.writeText(result.rewrite)}
            >
              <CopyIcon size={17} />
            </TooltipButton>
            {onUse && (
              <TooltipButton
                className={s.icon}
                tooltip="Reprendre cette formulation dans le brouillon"
                aria-label="Reprendre cette formulation dans le brouillon"
                onClick={() => onUse(result.rewrite)}
              >
                <EditIcon size={17} />
              </TooltipButton>
            )}
          </div>
        </details>
      </div>
    </div>
  ));
}
