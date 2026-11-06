"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import {
  BackIcon,
  CorrectIcon,
  LoadingIcon,
  NotRecordedIcon,
  PartialIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { AnalysisQuestion, AnalysisSource, AnalysisVerdict, AnswerAnalysis } from "@/lib/quiz/answer-analysis";
import AnalysisAnswers, { Notice } from "./AnalysisAnswers";
import AnalysisDocuments, { MarkedText, QuestionEvidence, scrollToBlock } from "./AnalysisDocuments";
import s from "./AnswerAnalysis.module.css";

const verdicts: Record<AnalysisVerdict, { tone: "neutral" | "correct" | "incorrect" | "partial"; label: string; icon: typeof CorrectIcon }> = {
  correct: { tone: "correct", label: "Juste", icon: CorrectIcon },
  partial: { tone: "partial", label: "En partie", icon: PartialIcon },
  incorrect: { tone: "incorrect", label: "Faux", icon: WrongIcon },
  not_recorded: { tone: "neutral", label: "Choix non enregistré", icon: NotRecordedIcon },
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

function VerdictBadge({ verdict, count }: { verdict: AnalysisVerdict; count?: number }) {
  const { tone, label, icon: Icon } = verdicts[verdict];
  return (
    <Badge tone={tone} icon={<Icon size={iconSize.sm} aria-hidden="true" />} data-verdict={verdict}>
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
}: {
  question: AnalysisQuestion;
  analysis: AnswerAnalysis;
  active: boolean;
  onJump: (questionId: string, blockId: string) => void;
}) {
  return (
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
          {question.section && <span className={s.quiet}> · {question.section}</span>}
        </span>
        <VerdictBadge verdict={question.verdict} />
      </header>
      {question.instruction && <p className={s.instruction}>{question.instruction}</p>}
      <h2 className={s.prompt}>
        <InteractiveText text={question.prompt} />
      </h2>
      {question.sourceText && (
        <p className={s.sourceText}>
          <MarkedText text={question.sourceText} ranges={question.errorRange ? [question.errorRange] : []} />
        </p>
      )}
      {question.verdict === "not_recorded" && <Notice>Votre choix n’a pas été enregistré pour cette question.</Notice>}
      <AnalysisAnswers body={question.body} answered={question.verdict !== "not_recorded"} />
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
      <QuestionEvidence question={question} documents={analysis.documents} onJump={onJump} />
    </Surface>
  );
}

function Analysis({ analysis }: { analysis: AnswerAnalysis }) {
  const [filter, setFilter] = useState<"all" | "review">("all");
  const review = useMemo(() => analysis.questions.filter((question) => question.verdict !== "correct"), [analysis]);
  const shown = filter === "all" ? analysis.questions : review;
  const hasDocuments = analysis.documents.length > 0;
  const [activeId, setActiveId] = useState(analysis.questions.find((question) => question.documentIds.length)?.id ?? null);
  const [jumped, setJumped] = useState<{ questionId: string; blockId: string } | null>(null);
  const active = analysis.questions.find((question) => question.id === activeId) ?? null;
  const list = useRef<HTMLDivElement>(null);

  // On a wide screen the source sits beside the list and follows the question being read.
  useEffect(() => {
    if (!hasDocuments || !list.current || !matchMedia("(min-width: 1100px)").matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const next = entries.find((entry) => entry.isIntersecting)?.target.getAttribute("data-question");
        if (next) {
          setActiveId(next);
          setJumped((current) => (current?.questionId === next ? current : null));
        }
      },
      { rootMargin: "-35% 0px -60% 0px" },
    );
    list.current.querySelectorAll("[data-question]").forEach((card) => observer.observe(card));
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
    const card = document.getElementById(`analysis-question-${jumped.questionId}`);
    const behavior: ScrollBehavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    card?.scrollIntoView({ block: "start", behavior });
    card?.focus({ preventScroll: true });
    setJumped(null);
  };
  const date = analysis.finishedAt
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(analysis.finishedAt))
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
        <div className={s.summary} aria-label="Bilan">
          {(["correct", "partial", "incorrect", "not_recorded", "ungraded"] as const).map(
            (verdict) =>
              analysis.counts[verdict] > 0 && <VerdictBadge key={verdict} verdict={verdict} count={analysis.counts[verdict]} />,
          )}
        </div>
        <ChipRow label="Afficher">
          <Chip selected={filter === "all"} count={analysis.questions.length} onClick={() => setFilter("all")}>
            Tout
          </Chip>
          <Chip selected={filter === "review"} count={review.length} onClick={() => setFilter("review")}>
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
              />
            ))
          ) : (
            <Surface padding="regular">
              <p className={s.sectionText}>Rien à revoir dans cette tentative : toutes les réponses sont justes.</p>
            </Surface>
          )}
        </div>
        {hasDocuments && (
          <AnalysisDocuments
            documents={analysis.documents}
            question={active}
            jumpedBlock={jumped?.blockId ?? null}
            onReturn={backToQuestion}
          />
        )}
      </div>
    </div>
  );
}

type Loaded = { state: "loading" } | { state: "ready"; analysis: AnswerAnalysis } | { state: "closed"; message: string };

const offlineMessage = "L’analyse n’a pas pu être chargée. Vérifiez que l’application est ouverte, puis réessayez.";

export default function AnswerAnalysisView({ source, id }: { source: AnalysisSource | null; id: string | null }) {
  const [loaded, setLoaded] = useState<Loaded>(
    source && id ? { state: "loading" } : { state: "closed", message: "Cette tentative n’existe plus." },
  );
  useEffect(() => {
    if (!source || !id) return;
    const request = new AbortController();
    (async () => {
      try {
        const response = await fetch(`/api/answer-analysis?source=${source}&id=${encodeURIComponent(id)}`, {
          signal: request.signal,
        });
        const body = await response.json();
        setLoaded(response.ok ? { state: "ready", analysis: body } : { state: "closed", message: body.error || offlineMessage });
      } catch {
        if (!request.signal.aborted) setLoaded({ state: "closed", message: offlineMessage });
      }
    })();
    return () => request.abort();
  }, [source, id]);

  if (loaded.state === "ready") return <Analysis analysis={loaded.analysis} />;
  return (
    <div className={s.page} data-analysis-state={loaded.state}>
      <header className={s.head}>
        <BackButton />
        <p className={s.eyebrow}>Analyser mes réponses</p>
      </header>
      <Surface padding="regular">
        {loaded.state === "loading" ? (
          <p className={s.loading} role="status">
            <LoadingIcon size={iconSize.md} className="motion-spin" aria-hidden="true" />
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
