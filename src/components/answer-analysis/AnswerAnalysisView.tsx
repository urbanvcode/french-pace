// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import {
  AiIcon,
  BackIcon,
  CorrectIcon,
  LoadingIcon,
  NotRecordedIcon,
  PartialIcon,
  RecurringIcon,
  SaveIcon,
  StopIcon,
  WarningIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type {
  AnalysisQuestion,
  AnalysisSource,
  AnalysisVerdict,
  AnswerAnalysis,
} from "@/lib/quiz/answer-analysis";
import { groupResults } from "@/lib/quiz/patterns";
import type { QuestionAnalysis } from "@/lib/server/quiz-diagnosis";
import AnalysisAnswers, { Notice } from "./AnalysisAnswers";
import AnalysisDocuments, {
  QuestionEvidence,
  scrollToBlock,
} from "./AnalysisDocuments";
import {
  EvidenceLinksProvider,
  MarkedField,
  numberEvidence,
  type EvidenceLinks,
  type NumberedEvidence,
} from "./AnalysisEvidenceMarks";
import QuestionAnalysisPanel from "./QuestionAnalysisPanel";
import ResultsChart from "./ResultsChart";
import {
  analysable,
  unanalysed,
  useAttemptAnalysis,
} from "./useAttemptAnalysis";
import s from "./AnswerAnalysis.module.css";

const verdicts: Record<
  AnalysisVerdict,
  {
    tone: "neutral" | "correct" | "incorrect" | "partial";
    label: string;
    icon: typeof CorrectIcon;
  }
> = {
  correct: { tone: "correct", label: "Juste", icon: CorrectIcon },
  partial: { tone: "partial", label: "En partie", icon: PartialIcon },
  incorrect: { tone: "incorrect", label: "Faux", icon: WrongIcon },
  not_recorded: {
    tone: "neutral",
    label: "Choix non enregistré",
    icon: NotRecordedIcon,
  },
  ungraded: { tone: "neutral", label: "Sans verdict", icon: NotRecordedIcon },
};

/** The bilan counts answers, so its words agree with "réponse". */
const countLabel = (verdict: AnalysisVerdict, count: number) => {
  const plural = count > 1 ? "s" : "";
  return {
    correct: `juste${plural}`,
    partial: "en partie",
    incorrect: `fausse${plural}`,
    not_recorded: "sans choix enregistré",
    ungraded: "sans verdict",
  }[verdict];
};

function VerdictBadge({
  verdict,
  count,
}: {
  verdict: AnalysisVerdict;
  count?: number;
}) {
  const { tone, label, icon: Icon } = verdicts[verdict];
  return (
    <Badge
      tone={tone}
      icon={<Icon size={iconSize.sm} aria-hidden="true" />}
      data-verdict={verdict}
    >
      {count !== undefined && <strong className={s.badgeCount}>{count}</strong>}
      {count !== undefined ? countLabel(verdict, count) : label}
    </Badge>
  );
}

function BackButton() {
  return (
    <ControlButton
      size="comfortable"
      variant="secondary"
      icon={<BackIcon size={iconSize.md} aria-hidden="true" />}
      onClick={() => history.back()}
    >
      Retour
    </ControlButton>
  );
}

function QuestionCard({
  question,
  analysis,
  active,
  onJump,
  ai,
  engineOn,
  lit,
  onLight,
  onAnalyse,
}: {
  question: AnalysisQuestion;
  analysis: AnswerAnalysis;
  active: boolean;
  onJump: (questionId: string, blockId: string) => void;
  ai: QuestionAnalysis | null;
  engineOn: boolean;
  lit: number[];
  onLight: (questionId: string, numbers: number[] | null) => void;
  onAnalyse: (questionIds: string[]) => void;
}) {
  const evidence = useMemo(() => numberEvidence(ai?.analysis), [ai?.analysis]);
  const links: EvidenceLinks = useMemo(
    () => ({
      questionId: question.id,
      evidence,
      lit,
      light: (numbers) => onLight(question.id, numbers),
    }),
    [question.id, evidence, lit, onLight],
  );
  const go = (entry: NumberedEvidence) => {
    onLight(question.id, [entry.number]);
    if (entry.location.target === "document")
      return onJump(question.id, entry.location.blockId);
    const behavior: ScrollBehavior = matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "auto"
      : "smooth";
    document
      .getElementById(`analysis-question-${question.id}`)
      ?.querySelector(`[data-evidence-numbers~="${entry.number}"]`)
      ?.scrollIntoView({ block: "center", behavior });
  };
  return (
    <EvidenceLinksProvider value={links}>
      <Surface
        as="article"
        padding="regular"
        id={`analysis-question-${question.id}`}
        className={s.card}
        data-question={question.id}
        data-verdict={question.verdict}
        data-active={active || undefined}
        tabIndex={-1}
      >
        <header className={s.cardHead}>
          <span className={s.cardNumber}>
            Question {question.number}
            {question.section && (
              <span className={s.quiet}> · {question.section}</span>
            )}
          </span>
          <span className={s.cardStatus}>
            <VerdictBadge verdict={question.verdict} />
            {engineOn && ai?.state === "idle" && (
              <ControlButton
                variant="icon"
                tooltip={`Analyser la question ${question.number}`}
                data-analyse-question={question.id}
                onClick={() => onAnalyse([question.id])}
              >
                <AiIcon size={iconSize.md} />
              </ControlButton>
            )}
          </span>
        </header>
        {question.instruction && (
          <p className={s.instruction}>
            <MarkedField
              text={question.instruction}
              match={(location) => location.target === "instruction"}
            />
          </p>
        )}
        <h2 className={s.prompt}>
          <MarkedField
            text={question.prompt}
            match={(location) => location.target === "prompt"}
          />
        </h2>
        {question.sourceText && (
          <p className={s.sourceText}>
            <MarkedField
              text={question.sourceText}
              match={(location) => location.target === "sourceText"}
              ranges={question.errorRange ? [question.errorRange] : []}
            />
          </p>
        )}
        {question.heardText && (
          <div className={s.sentenceLine} data-heard-text>
            <span className={s.fieldLabel}>Phrase entendue</span>
            <p className={s.sourceText}>
              <MarkedField
                text={question.heardText}
                match={(location) => location.target === "heardText"}
              />
            </p>
          </div>
        )}
        {question.verdict === "not_recorded" && (
          <Notice>
            {(engineOn && ai?.message) ||
              "Votre choix n’a pas été enregistré pour cette question."}
          </Notice>
        )}
        <AnalysisAnswers
          body={question.body}
          answered={question.verdict !== "not_recorded"}
        />
        {question.explanation && (
          <section className={s.section}>
            <h3 className={s.sectionTitle}>Explication</h3>
            <p className={s.sectionText}>
              <InteractiveText text={question.explanation} />
            </p>
          </section>
        )}
        {question.comment && (
          <section className={s.section}>
            <h3 className={s.sectionTitle}>Commentaire de la correction</h3>
            <p className={s.sectionText}>
              <InteractiveText text={question.comment} />
            </p>
          </section>
        )}
        <QuestionEvidence
          question={question}
          documents={analysis.documents}
          onJump={onJump}
        />
        {ai && (engineOn || ai.state === "ready") && (
          <QuestionAnalysisPanel
            question={question}
            state={ai}
            evidence={evidence}
            onRetry={() => onAnalyse([question.id])}
            onGo={go}
          />
        )}
      </Surface>
    </EvidenceLinksProvider>
  );
}

/** The whole attempt's analysis: the one click that starts it, its progress, and how it ended. */
function AttemptBar({ ai }: { ai: ReturnType<typeof useAttemptAnalysis> }) {
  const { state, stopped, error, ready, analyse, stop } = ai;
  if (!state) return null;
  const possible = analysable(state).length;
  const done = state.counts.ready;
  const left = unanalysed(state);
  const failures = state.counts.failed;
  if (!state.engineOn)
    return (
      <p className={s.quiet} data-analysis-bar="off">
        Cette page relit ce qui a été enregistré pour cette tentative, sans
        appel à l’IA.
      </p>
    );
  return (
    <div
      className={s.bar}
      data-analysis-bar={
        state.working ? "working" : left.length ? "ready-to-start" : "done"
      }
    >
      {state.working ? (
        <>
          <div className={s.progress}>
            <span className={s.progressLabel}>
              <LoadingIcon
                size={iconSize.md}
                className="motion-turn"
                aria-hidden="true"
              />
              <span role="status" data-analysis-progress>
                {done} sur {possible}{" "}
                {possible > 1 ? "questions analysées" : "question analysée"}
              </span>
            </span>
            <span className={s.progressTrack} aria-hidden="true">
              <span
                className={s.progressFill}
                style={{ width: `${possible ? (done / possible) * 100 : 0}%` }}
              />
            </span>
          </div>
          <ControlButton
            size="row"
            icon={<StopIcon size={iconSize.md} aria-hidden="true" />}
            onClick={stop}
            data-analysis-stop
          >
            Arrêter
          </ControlButton>
        </>
      ) : left.length > 0 ? (
        <>
          <ControlButton
            variant="primary"
            size="row"
            disabled={!ready}
            icon={<AiIcon size={iconSize.md} aria-hidden="true" />}
            onClick={() => analyse()}
            data-analysis-start
          >
            {left.length === failures
              ? "Réessayer"
              : done
                ? "Analyser les autres"
                : "Analyser mes réponses"}
          </ControlButton>
          <span className={s.quiet} data-analysis-cost>
            {left.length > 1
              ? `${left.length} questions à analyser par l’IA`
              : "1 question à analyser par l’IA"}
            {done
              ? `, ${done} déjà ${done > 1 ? "enregistrées" : "enregistrée"} et gratuites à relire.`
              : ". L’IA n’est appelée que si vous cliquez."}
          </span>
        </>
      ) : done > 0 ? (
        <span className={s.savedNote} data-analysis-saved>
          <SaveIcon size={iconSize.md} aria-hidden="true" />
          Analyse enregistrée : la rouvrir est immédiat et gratuit.
        </span>
      ) : null}
      {(state.ended || error) && (
        <div
          className={s.barNotice}
          role="alert"
          data-analysis-ended={state.ended?.kind ?? "refused"}
        >
          <Notice icon={<WarningIcon size={iconSize.md} aria-hidden="true" />}>
            {error ?? state.ended?.message}
          </Notice>
        </div>
      )}
      {stopped && !state.working && (
        <p
          className={`${s.quiet} ${s.barNotice}`}
          role="status"
          data-analysis-stopped
        >
          Analyse arrêtée.{" "}
          {done > 0
            ? "Ce qui est déjà fait reste enregistré."
            : "Rien n’a été enregistré."}
        </p>
      )}
    </div>
  );
}

function Analysis({
  analysis,
  openAt,
}: {
  analysis: AnswerAnalysis;
  openAt: string | null;
}) {
  const [filter, setFilter] = useState<"all" | "review">("all");
  const review = useMemo(
    () =>
      analysis.questions.filter((question) => question.verdict !== "correct"),
    [analysis],
  );
  const shown = filter === "all" ? analysis.questions : review;
  // By part when the attempt has several, else by what the questions train: either says where the misses are.
  const chart = useMemo(() => {
    const parts = groupResults(analysis.questions, "section");
    if (parts.length) return { title: "Par partie", rowLabel: "Partie", groups: parts };
    const targets = groupResults(analysis.questions, "target");
    return targets.length ? { title: "Par cible", rowLabel: "Cible", groups: targets } : null;
  }, [analysis]);
  const hasDocuments = analysis.documents.length > 0;
  const [activeId, setActiveId] = useState(
    analysis.questions.find((question) => question.documentIds.length)?.id ??
      null,
  );
  const [jumped, setJumped] = useState<{
    questionId: string;
    blockId: string;
  } | null>(null);
  const active =
    analysis.questions.find((question) => question.id === activeId) ?? null;
  const list = useRef<HTMLDivElement>(null);
  const ai = useAttemptAnalysis({ source: analysis.source, id: analysis.id });
  const engineOn = !!ai.state?.engineOn;
  const aiOf = (questionId: string) =>
    ai.state?.questions.find((entry) => entry.questionId === questionId) ??
    null;
  const [lit, setLit] = useState<{
    questionId: string;
    numbers: number[];
  } | null>(null);
  const light = useCallback(
    (questionId: string, numbers: number[] | null) =>
      setLit(numbers ? { questionId, numbers } : null),
    [],
  );
  const activeAnalysis = active ? aiOf(active.id)?.analysis : null;
  const activeLinks: EvidenceLinks | null = active
    ? {
        questionId: active.id,
        evidence: numberEvidence(activeAnalysis),
        lit: lit?.questionId === active.id ? lit.numbers : [],
        light: (numbers) => light(active.id, numbers),
      }
    : null;

  // Arriving from one question of the results: open there.
  useEffect(() => {
    if (!openAt) return;
    const card = document.getElementById(`analysis-question-${openAt}`);
    card?.scrollIntoView({ block: "start" });
    card?.focus({ preventScroll: true });
    if (card) setActiveId(openAt);
  }, [openAt]);

  // On a wide screen the source sits beside the list and follows the question being read.
  useEffect(() => {
    if (
      !hasDocuments ||
      !list.current ||
      !matchMedia("(min-width: 1100px)").matches
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        const next = entries
          .find((entry) => entry.isIntersecting)
          ?.target.getAttribute("data-question");
        if (next) {
          setActiveId(next);
          setJumped((current) =>
            current?.questionId === next ? current : null,
          );
        }
      },
      { rootMargin: "-35% 0px -60% 0px" },
    );
    list.current
      .querySelectorAll("[data-question]")
      .forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [hasDocuments, shown]);

  const jump = (questionId: string, blockId: string) => {
    setActiveId(questionId);
    setJumped({ questionId, blockId });
    // After the panel has drawn this question's documents.
    requestAnimationFrame(() => scrollToBlock(blockId));
  };
  const backToQuestion = () => {
    if (!jumped) return;
    const card = document.getElementById(
      `analysis-question-${jumped.questionId}`,
    );
    const behavior: ScrollBehavior = matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "auto"
      : "smooth";
    card?.scrollIntoView({ block: "start", behavior });
    card?.focus({ preventScroll: true });
    setJumped(null);
  };
  const date = analysis.finishedAt
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(
        new Date(analysis.finishedAt),
      )
    : null;

  return (
    <div className={s.page} data-analysis-source={analysis.source}>
      <header className={s.head}>
        <BackButton />
        <p className={s.eyebrow}>
          Analyser mes réponses · {analysis.formatLabel}
          {date && ` · ${date}`}
        </p>
        <h1 className={s.title}>{analysis.title}</h1>
        <ControlLink
          size="row"
          icon={<RecurringIcon size={iconSize.md} aria-hidden="true" />}
          href="/analyser/tendances"
          data-patterns-link
        >
          Mes tendances
        </ControlLink>
        <div className={s.summary} aria-label="Bilan">
          {(
            [
              "correct",
              "partial",
              "incorrect",
              "not_recorded",
              "ungraded",
            ] as const
          ).map(
            (verdict) =>
              analysis.counts[verdict] > 0 && (
                <VerdictBadge
                  key={verdict}
                  verdict={verdict}
                  count={analysis.counts[verdict]}
                />
              ),
          )}
        </div>
        <AttemptBar ai={ai} />
        {chart && (
          <Surface padding="regular" className={s.chart}>
            <ResultsChart id="attempt" title={chart.title} rowLabel={chart.rowLabel} groups={chart.groups} />
          </Surface>
        )}
        <ChipRow label="Afficher">
          <Chip
            selected={filter === "all"}
            count={analysis.questions.length}
            onClick={() => setFilter("all")}
          >
            Tout
          </Chip>
          <Chip
            selected={filter === "review"}
            count={review.length}
            onClick={() => setFilter("review")}
          >
            À revoir
          </Chip>
        </ChipRow>
      </header>
      <div className={s.layout} data-with-documents={hasDocuments || undefined}>
        <div className={s.list} ref={list}>
          {shown.length ? (
            shown.map((question) => (
              <QuestionCard
                key={question.id}
                question={question}
                analysis={analysis}
                active={question.id === activeId}
                onJump={jump}
                ai={aiOf(question.id)}
                engineOn={engineOn}
                lit={lit?.questionId === question.id ? lit.numbers : noNumbers}
                onLight={light}
                onAnalyse={ai.analyse}
              />
            ))
          ) : (
            <Surface padding="regular">
              <p className={s.sectionText}>
                Rien à revoir dans cette tentative : toutes les réponses sont
                justes.
              </p>
            </Surface>
          )}
        </div>
        {hasDocuments && (
          <AnalysisDocuments
            documents={analysis.documents}
            question={active}
            jumpedBlock={jumped?.blockId ?? null}
            links={activeLinks}
            onReturn={backToQuestion}
          />
        )}
      </div>
    </div>
  );
}

type Loaded =
  | { state: "loading" }
  | { state: "ready"; analysis: AnswerAnalysis }
  | { state: "closed"; message: string };

const noNumbers: number[] = [];

const offlineMessage =
  "L’analyse n’a pas pu être chargée. Vérifiez que l’application est ouverte, puis réessayez.";

export default function AnswerAnalysisView({
  source,
  id,
  question = null,
}: {
  source: AnalysisSource | null;
  id: string | null;
  question?: string | null;
}) {
  const [loaded, setLoaded] = useState<Loaded>(
    source && id
      ? { state: "loading" }
      : { state: "closed", message: "Cette tentative n’existe plus." },
  );
  useEffect(() => {
    if (!source || !id) return;
    const request = new AbortController();
    (async () => {
      try {
        const response = await fetch(
          `/api/answer-analysis?source=${source}&id=${encodeURIComponent(id)}`,
          {
            signal: request.signal,
          },
        );
        const body = await response.json();
        setLoaded(
          response.ok
            ? { state: "ready", analysis: body }
            : { state: "closed", message: body.error || offlineMessage },
        );
      } catch {
        if (!request.signal.aborted)
          setLoaded({ state: "closed", message: offlineMessage });
      }
    })();
    return () => request.abort();
  }, [source, id]);

  if (loaded.state === "ready")
    return <Analysis analysis={loaded.analysis} openAt={question} />;
  return (
    <div className={s.page} data-analysis-state={loaded.state}>
      <header className={s.head}>
        <BackButton />
        <p className={s.eyebrow}>Analyser mes réponses</p>
      </header>
      <Surface padding="regular">
        {loaded.state === "loading" ? (
          <p className={s.loading} role="status">
            <LoadingIcon
              size={iconSize.md}
              className="motion-turn"
              aria-hidden="true"
            />
            Chargement de vos réponses…
          </p>
        ) : (
          <p className={s.sectionText} role="status">
            {loaded.message}
          </p>
        )}
      </Surface>
    </div>
  );
}
