"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { ResultsAnalyseAction, ResultsQuestionAction } from "@/components/answer-analysis/ResultsAnalysisActions";
import { useSavedAnalysis } from "@/components/answer-analysis/useAttemptAnalysis";
import {
  CorrectIcon,
  HintIcon,
  NotRecordedIcon,
  OpenIcon,
  PartialIcon,
  RecurringIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import MomentMark from "@/components/ui/MomentMark";
import RingMeter from "@/components/ui/RingMeter";
import Surface from "@/components/ui/Surface";
import type { SkillId } from "@/lib/skill-appearance";
import type { AnalysisSource } from "@/lib/quiz/answer-analysis";
import { choicePromptLayout } from "@/lib/quiz-question-text";
import { French, Sentence } from "./ChoiceQuestion";
import type { QuizResultsContext } from "./QuizShell";
import type { QuizGradeBase, QuizQuestionBase } from "./quiz-session";
import {
  headline,
  lookOf,
  scoreCaption,
  sectionBreakdown,
  startingFilter,
  summarize,
  summaryBadges,
  unscoredNote,
  visibleItems,
  needsReview,
  type ResultsFilter,
  type ResultsSummary,
  type ReviewItem,
  type VerdictLook,
} from "./results";
import { reviewViews, type ReviewViewProps, type ReviewViews } from "./ReviewViews";
import s from "./QuizResults.module.css";

const looks: Record<VerdictLook, { tone: "correct" | "partial" | "incorrect" | "neutral"; icon: typeof CorrectIcon; word: string }> = {
  correct: { tone: "correct", icon: CorrectIcon, word: "Juste" },
  partial: { tone: "partial", icon: PartialIcon, word: "En partie juste" },
  incorrect: { tone: "incorrect", icon: WrongIcon, word: "Faux" },
  blank: { tone: "incorrect", icon: WrongIcon, word: "Sans réponse" },
  not_recorded: { tone: "neutral", icon: NotRecordedIcon, word: "Choix non enregistré" },
  ungraded: { tone: "neutral", icon: NotRecordedIcon, word: "Sans verdict" },
};

function LookIcon({ look }: { look: VerdictLook }) {
  const Icon = looks[look].icon;
  return <Icon size={iconSize.sm} aria-hidden="true" />;
}

/** Decorative: every share it draws is also said in words beside it. */
function Meter({ summary }: { summary: ResultsSummary }) {
  const shares = [
    { tone: "right", count: summary.right },
    { tone: "partial", count: summary.partial },
    { tone: "wrong", count: summary.wrong + summary.blank },
    { tone: "plain", count: summary.notRecorded + summary.ungraded },
  ];
  return (
    <span className={s.meter} aria-hidden="true" data-results-meter>
      {shares.map(
        ({ tone, count }) => count > 0 && <span key={tone} className={s.meterShare} data-tone={tone} style={{ flexGrow: count }} />,
      )}
    </span>
  );
}

function Prompt({ item }: { item: ReviewItem }) {
  const sourceText = item.sourceText ?? undefined;
  const errorSpan = sourceText && item.errorRange ? sourceText.slice(item.errorRange.start, item.errorRange.end) : undefined;
  const layout = choicePromptLayout({
    text: item.prompt,
    instruction: item.instruction ?? undefined,
    sourceText,
    errorSpan,
  });
  return (
    <div lang="fr" className={s.prompt}>
      {layout.situation && (
        <div className={s.quiet} data-review-situation>
          <French text={layout.situation} context={item.prompt} />
        </div>
      )}
      <h4 className={s.promptHeading}>
        <French text={layout.heading} context={item.prompt} />
      </h4>
      {layout.instruction && (
        <div className={s.quiet}>
          <French text={layout.instruction} context={item.prompt} />
        </div>
      )}
      {layout.sentence && (
        <div className={s.promptSentence} data-review-sentence>
          {layout.speaker && <span className={s.speaker}>{layout.speaker}</span>}
          <span>
            <Sentence text={layout.sentence} errorSpan={layout.errorSpan} context={item.prompt} />
          </span>
        </div>
      )}
    </div>
  );
}

function ReviewRow({
  item,
  views,
  onOpen,
  actions,
}: {
  item: ReviewItem;
  views: ReviewViews;
  onOpen: (() => void) | null;
  actions?: ReactNode;
}) {
  const look = lookOf(item);
  const View = views[item.body.kind] as ComponentType<ReviewViewProps>;
  return (
    <li
      className={s.item}
      tabIndex={-1}
      data-quiz-result-question={item.id}
      data-verdict={look}
      data-review-kind={item.body.kind}
    >
      <div className={s.itemHead}>
        <span className={s.itemNumber}>
          {item.itemLabel ?? `Question ${item.number}`}
          {item.section && ` · ${item.section}`}
        </span>
        <Badge tone={looks[look].tone} icon={<LookIcon look={look} />} data-review-verdict={look}>
          {item.verdictWord ?? looks[look].word}
        </Badge>
        {(actions || onOpen) && (
          <span className={s.itemActions}>
            {actions}
            {onOpen && (
              <ControlButton variant="icon" tooltip={`Revoir la question ${item.number}`} onClick={onOpen}>
                <OpenIcon size={iconSize.md} />
              </ControlButton>
            )}
          </span>
        )}
      </div>
      <Prompt item={item} />
      <View body={item.body as never} verdict={item.verdict} emptyLabel={item.leftBlank ? "Sans réponse" : "Non enregistré"} />
      {item.explanation && (
        <div lang="fr" className={s.why} data-review-why>
          <French text={item.explanation} />
        </div>
      )}
      {item.comment && (
        <div lang="fr" className={s.why} data-review-comment>
          <French text={item.comment} />
        </div>
      )}
    </li>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

/**
 * The results of a finished attempt, one screen for every quiz: the score once, what to look at, and
 * your answer next to the right one. It receives only graded data, so it can't show a key early, and
 * it says what wasn't kept instead of guessing. Draw it from the shell's `renderResults`.
 */
export default function QuizResults({
  items,
  controls,
  nextStep,
  actions,
  wording,
  analysisAttempt,
  analysisAction,
  itemActions,
  views,
  skill,
  summary: ownSummary,
}: {
  items: ReviewItem[];
  /**
   * A screen's own score panel in place of the shared one (13.9: an exam's bilan, with its CECR and
   * NCLC). The breakdown by part and the list of answers stay shared.
   */
  summary?: ReactNode;
  /** The competence the quiz belongs to: the score's ring takes its colour. Flag colours otherwise. */
  skill?: SkillId;
  /** Hand over the shell's whole results context. */
  controls: Pick<
    QuizResultsContext<QuizQuestionBase, unknown, QuizGradeBase, unknown>,
    "questions" | "startReview" | "resultsView" | "setResultsView"
  >;
  /** A saved next step for this learner, where the correction wrote one. */
  nextStep?: string | null;
  /** The screen's own way on, such as trying again. */
  actions?: ReactNode;
  /** Words for a quiz whose items aren't questions with right answers. */
  wording?: { caption?: string; headline?: string; open?: string };
  /** The stored attempt, where there is one: links to its page of answers. */
  analysisAttempt?: { source: AnalysisSource; id: string } | null;
  /** Replaces that link: Chunk 11.3's "Analyser mes réponses". */
  analysisAction?: ReactNode;
  /** More round buttons on a question: Chunk 11.3's "Analyser". */
  itemActions?: (item: ReviewItem) => ReactNode;
  /** A format's own view, in place of the shared one. */
  views?: Partial<ReviewViews>;
}) {
  const [filter, setFilter] = useState<ResultsFilter>(() => startingFilter(items, controls.resultsView));
  // The « results » mark plays once when the results first open, not on coming back from the questions.
  const [moment] = useState(() => (controls.resultsView === null ? 1 : 0));
  const summary = summarize(items);
  const note = unscoredNote(summary);
  const shown = visibleItems(items, filter);
  const sections = sectionBreakdown(items);
  const toReview = items.filter(needsReview).length;
  const allViews = { ...reviewViews, ...views };
  const saved = useSavedAnalysis(analysisAttempt);
  const choose = (next: ResultsFilter) => {
    setFilter(next);
    controls.setResultsView(next);
  };
  const analysis =
    analysisAction ??
    (analysisAttempt && <ResultsAnalyseAction attempt={analysisAttempt} saved={saved} />);

  return (
    <section className={s.results} aria-labelledby={ownSummary ? undefined : "quiz-results-title"} aria-label={ownSummary ? "Résultats" : undefined}>
      {ownSummary ?? (
      <Surface material="panel" padding="roomy" className={s.summary} data-skill={skill}>
        <MomentMark name="results" trigger={moment} size="lg" />
        <h2 id="quiz-results-title" className={s.summaryTitle}>
          Résultats
        </h2>
        {/* The score element holds the ring, the count and its caption only; the headline and the
            other counts sit beside it in the same grid (the score wrapper is display: contents). */}
        <div className={s.score}>
          {summary.scored > 0 ? (
            <div className={s.scoreParts} data-results-score>
              {/* The share as a ring with nothing in it: the count beside it says the number. */}
              <span className={s.ring} data-none={summary.right === 0 || undefined}>
                <RingMeter share={summary.right / summary.scored} tone={skill ?? "flag-1"} size="lg" />
              </span>
              <strong className={s.scoreValue}>
                {summary.right} <span className={s.scoreTotal}>sur {summary.scored}</span>
              </strong>
              <span className={s.scoreCaption}>{wording?.caption ?? scoreCaption(summary)}</span>
            </div>
          ) : (
            <div className={s.scoreParts} data-results-score="none">
              <span className={`${s.ring} ${s.scoreMark}`} data-none aria-hidden="true">
                <NotRecordedIcon size={iconSize.xl} />
              </span>
              <strong className={s.scoreCaption}>Score indisponible</strong>
            </div>
          )}
          <p className={s.headline} data-results-headline>
            {wording?.headline ?? headline(summary)}
            {note && ` ${note}`}
          </p>
          {summaryBadges(summary).length > 0 && (
            <ul className={s.badges} aria-label="Le reste en détail">
              {summaryBadges(summary).map(({ look, count, word }) => (
                <li key={look}>
                  <Badge tone={looks[look].tone} icon={<LookIcon look={look} />} data-results-count={look}>
                    <strong>{count}</strong> {word}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={s.actions}>
          <ControlButton
            size="row"
            icon={<OpenIcon size={iconSize.md} aria-hidden="true" />}
            onClick={() => controls.startReview()}
            data-results-open
          >
            {wording?.open ?? "Revoir les questions"}
          </ControlButton>
          {actions}
          {/* 11.4: the patterns across attempts, beside the analysis of this one. */}
          {analysisAttempt && !analysisAction && (
            <ControlLink
              size="row"
              icon={<RecurringIcon size={iconSize.md} aria-hidden="true" />}
              href="/analyser/tendances"
              data-results-patterns
            >
              Mes tendances
            </ControlLink>
          )}
          {analysis && (
            <span className={s.analysis} data-results-analysis>
              {analysis}
            </span>
          )}
        </div>
        {nextStep?.trim() && (
          <p lang="fr" className={s.nextStep} data-results-next>
            <HintIcon size={iconSize.md} aria-hidden="true" />
            <span>
              <strong>Votre prochaine étape : </strong>
              <French text={nextStep} />
            </span>
          </p>
        )}
      </Surface>
      )}

      {sections.length > 0 && (
        <Surface material="panel" padding="regular" className={s.sections} data-results-sections>
          <h3 className={s.sectionTitle}>Par partie</h3>
          <ul className={s.sectionList}>
            {sections.map(({ name, summary: part }) => (
              <li key={name} className={s.sectionRow} data-results-section={name}>
                <span lang="fr" className={s.sectionName}>
                  {name}
                </span>
                <span className={s.sectionCount}>{part.scored ? `${part.right} sur ${part.scored}` : "Non enregistré"}</span>
                <Meter summary={part} />
              </li>
            ))}
          </ul>
        </Surface>
      )}

      <section className={s.review} aria-labelledby="quiz-results-review">
        <div className={s.reviewHead}>
          <h3 id="quiz-results-review" className={s.sectionTitle}>
            Vos réponses
          </h3>
          <ChipRow label="Afficher" className={s.filter}>
            <Chip selected={filter === "review"} count={toReview} onClick={() => choose("review")} data-results-filter="review">
              À revoir
            </Chip>
            <Chip selected={filter === "all"} count={items.length} onClick={() => choose("all")} data-results-filter="all">
              Tout
            </Chip>
          </ChipRow>
        </div>
        <p className="sr-only" role="status" data-results-shown>
          {plural(shown.length, "question")} {shown.length > 1 ? "affichées" : "affichée"}
        </p>
        {shown.length ? (
          <Surface material="panel" padding="none">
            <ul key={filter} className={`${s.list} motion-fade-in-quick`} data-results-list>
              {shown.map((item) => (
                <ReviewRow
                  key={item.id}
                  item={item}
                  views={allViews}
                  actions={
                    itemActions?.(item) ??
                    (analysisAttempt && item.verdict !== "not_recorded" && (
                      <ResultsQuestionAction attempt={analysisAttempt} questionId={item.id} number={item.number} saved={saved} />
                    ))
                  }
                  onOpen={
                    controls.questions.some((question) => question.id === item.id)
                      ? () => controls.startReview(item.id)
                      : null
                  }
                />
              ))}
            </ul>
          </Surface>
        ) : (
          <Surface material="panel" padding="regular" className={s.empty} data-results-empty>
            <CorrectIcon size={iconSize.md} aria-hidden="true" />
            Rien à revoir : toutes vos réponses sont justes.
          </Surface>
        )}
      </section>
    </section>
  );
}
