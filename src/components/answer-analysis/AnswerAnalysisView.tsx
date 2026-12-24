// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ExplainAnswer from "@/components/quiz-system/ExplainAnswer";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import PieceRing, { type PieceTone } from "@/components/ui/PieceRing";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import {
  AiIcon,
  BackIcon,
  ConstructionIcon,
  CorrectIcon,
  DisclosureIcon,
  LoadingIcon,
  NotRecordedIcon,
  PartialIcon,
  RecurringIcon,
  ReportIcon,
  SaveIcon,
  StopIcon,
  WarningIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { markReturn } from "@/lib/quiz/correction-return";
import type {
  AnalysisDocument,
  AnalysisQuestion,
  AnalysisSource,
  AnalysisVerdict,
  AnswerAnalysis,
} from "@/lib/quiz/answer-analysis";
import { groupResults } from "@/lib/quiz/patterns";
import type { SkillId } from "@/lib/skill-appearance";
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

const md = { size: iconSize.md, "aria-hidden": true } as const;
const verdicts: Record<AnalysisVerdict, { tone: PieceTone; label: string; icon: typeof CorrectIcon }> = {
  correct: { tone: "right", label: "Juste", icon: CorrectIcon },
  partial: { tone: "partial", label: "En partie juste", icon: PartialIcon },
  incorrect: { tone: "wrong", label: "À revoir", icon: WrongIcon },
  not_recorded: { tone: "plain", label: "Choix non enregistré", icon: NotRecordedIcon },
  ungraded: { tone: "plain", label: "Sans verdict", icon: NotRecordedIcon },
};
/** The page takes the colour of what was practised, when it is one competence. */
const skillOf = (format: string): SkillId | undefined =>
  /écrite/iu.test(format) ? (/production|expression/iu.test(format) ? "writing" : "reading") : /orale/iu.test(format) ? (/production|expression/iu.test(format) ? "speaking" : "listening") : undefined;

/** Where an explanation's own quote stands in the saved texts: an older reading kept no passage of its own. */
function located(documents: AnalysisDocument[], quote: string) {
  const plain = (text: string) => text.replace(/[’‘]/gu, "'").replace(/\s/gu, " "), words = plain(quote).trim();
  for (const document of documents)
    for (const block of document.blocks) {
      const start = words ? plain(block.text).indexOf(words) : -1;
      if (start >= 0) return { documentId: document.id, blockId: block.id, turnNumber: null, start, end: start + words.length };
    }
  return null;
}

function BackButton() {
  const router = useRouter();
  return (
    <ControlButton
      size="row"
      variant="secondary"
      icon={<BackIcon {...md} />}
      onClick={() => (history.length > 1 ? history.back() : router.push("/"))}
    >
      Retour
    </ControlButton>
  );
}

/** The one text a question is about. */
const textOf = (documents: AnalysisDocument[], question: AnalysisQuestion) =>
  documents
    .filter((document) => question.documentIds.includes(document.id))
    .map((document) => document.blocks.map((block) => (block.speaker ? `${block.speaker} : ${block.text}` : block.text)).join("\n"))
    .join("\n\n");

function QuestionCard({
  question,
  analysis,
  active,
  open,
  onToggle,
  onClue,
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
  open: boolean;
  onToggle: () => void;
  /** An explanation found the words that settle a question saved without its passage. */
  onClue: (clue: string) => void;
  onJump: (questionId: string, blockId: string) => void;
  ai: QuestionAnalysis | null;
  engineOn: boolean;
  lit: number[];
  onLight: (questionId: string, numbers: number[] | null) => void;
  onAnalyse: (questionIds: string[]) => void;
}) {
  const { tone, icon: Icon, label } = verdicts[question.verdict];
  const options = question.body.kind === "choice" ? question.body.options : [];
  const correct = options.findIndex((option) => option.correct), chosen = question.verdict === "not_recorded" ? -1 : options.findIndex((option) => option.yours);
  // A choice has its reason on the card where the detailed one unfolds, as in the correction.
  const comment = question.comment && question.comment !== question.explanation ? question.comment : "";
  const explains = correct >= 0 && !!(question.explanation || comment);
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
      <article
        id={`analysis-question-${question.id}`}
        className={s.card}
        data-question={question.id}
        data-verdict={question.verdict}
        data-active={active || undefined}
        data-open={open || undefined}
        tabIndex={-1}
      >
        <SurfaceButton className={s.row} aria-expanded={open} onClick={onToggle} data-tone={tone}>
          <i>
            <Icon size={iconSize.md} aria-hidden="true" />
          </i>
          <span className={s.rowText}>
            <small>
              Question {question.number}
              {question.section && `, ${question.section}`}
              <span className="sr-only"> : {label}</span>
            </small>
            {/* Folded, the question is on its row; open, it is written below with its words to press. */}
            {!open && <span lang="fr">{question.prompt.replace(/[«»]/gu, "").split("\n")[0]}</span>}
          </span>
          <DisclosureIcon {...md} />
        </SurfaceButton>
        {open && (
        <div className={`${s.inside} motion-fade-in`} lang="fr">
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
        {explains && question.body.kind === "choice" && (
          <ExplainAnswer
            text={(textOf(analysis.documents, question) || question.sourceText || question.heardText || "").slice(0, 6000)}
            question={question.prompt}
            options={question.body.options.map((option) => option.text)}
            chosen={chosen < 0 ? null : chosen}
            correct={correct}
            onClue={question.evidence.length ? undefined : onClue}
            right={question.explanation ?? ""}
            said={chosen === correct ? comment : ""}
            mine={chosen >= 0 && chosen !== correct ? comment : ""}
          />
        )}
        {!explains && question.explanation && (
          <section className={s.section}>
            <h3 className={s.sectionTitle}>Explication</h3>
            <p className={s.sectionText}>
              <InteractiveText text={question.explanation} />
            </p>
          </section>
        )}
        {!explains && comment && (
          <section className={s.section}>
            <h3 className={s.sectionTitle}>Commentaire de la correction</h3>
            <p className={s.sectionText}>
              <InteractiveText text={comment} />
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
        {engineOn && ai?.state === "idle" && (
          <ControlButton
            variant="icon"
            size="row"
            tooltip={`Analyser la question ${question.number}`}
            data-analyse-question={question.id}
            onClick={() => onAnalyse([question.id])}
          >
            <AiIcon size={iconSize.md} />
          </ControlButton>
        )}
        </div>
        )}
      </article>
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
  if (!state.engineOn) return null;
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
  const review = useMemo(
    () =>
      analysis.questions.filter((question) => question.verdict !== "correct"),
    [analysis],
  );
  const named = analysis.questions.some((question) => question.id === openAt) ? openAt : null;
  const [filter, setFilter] = useState<"all" | "review">(() =>
    review.length && (!named || review.some((question) => question.id === named)) ? "review" : "all",
  );
  // The first mistake is open; others open beside it, so nothing moves away while reading.
  const [open, setOpen] = useState<string[]>(() => [named ?? (review[0] ?? analysis.questions[0])?.id].filter((id): id is string => !!id));
  const [clues, setClues] = useState<Record<string, string>>({});
  const shown = filter === "all" ? analysis.questions : review;
  // By part when the attempt has several, else by what the questions train: either says where the misses are.
  const chart = useMemo(() => {
    const parts = groupResults(analysis.questions, "section");
    if (parts.length) return { title: "Par partie", rowLabel: "Partie", groups: parts };
    const targets = groupResults(analysis.questions, "target");
    return targets.length ? { title: "Par cible", rowLabel: "Cible", groups: targets } : null;
  }, [analysis]);
  const hasDocuments = analysis.documents.length > 0;
  const [activeId, setActiveId] = useState<string | null>(open[0] ?? null);
  const [jumped, setJumped] = useState<{
    questionId: string;
    blockId: string;
  } | null>(null);
  const active = useMemo(() => {
    const found = analysis.questions.find((question) => question.id === activeId);
    if (!found) return null;
    const quote = found.evidence.length ? "" : clues[found.id], location = quote ? located(analysis.documents, quote) : null;
    return location ? { ...found, documentIds: found.documentIds.length ? found.documentIds : [location.documentId], evidence: [{ quote, itemLabel: null, reasoning: null, location }] } : found;
  }, [analysis, activeId, clues]);
  const toggle = (id: string) => {
    if (!open.includes(id)) setActiveId(id);
    setOpen(open.includes(id) ? open.filter((one) => one !== id) : [...open, id]);
  };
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

  // Going back lands on the correction this page was opened from.
  useEffect(() => markReturn(analysis.id), [analysis.id]);

  // The text scrolls to the words an explanation has just found.
  useEffect(() => {
    const quote = activeId ? clues[activeId] : "", location = quote ? located(analysis.documents, quote) : null;
    if (location) scrollToBlock(location.blockId, false);
  }, [analysis, activeId, clues]);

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
          .find((entry) => entry.isIntersecting && entry.target.hasAttribute("data-open"))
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
    ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(
        new Date(analysis.finishedAt),
      )
    : null;

  const { correct, partial, incorrect, not_recorded: lost, ungraded } = analysis.counts, scored = correct + partial + incorrect;
  const said = [
    scored ? `${correct} sur ${scored}${partial ? `, dont ${partial} en partie juste${partial > 1 ? "s" : ""} en plus` : ""}.` : "",
    review.length ? (incorrect + partial > 1 ? `Vos ${incorrect + partial} erreurs, l’une après l’autre.` : incorrect + partial ? "Votre erreur, expliquée." : "") : "Rien à revoir : toutes les réponses sont justes.",
    lost + ungraded ? `${lost + ungraded} ${lost + ungraded > 1 ? "réponses" : "réponse"} sans verdict.` : "",
  ].filter(Boolean).join(" ");

  return (
    <div className={s.page} data-analysis-source={analysis.source}>
      <PageWash skill={skillOf(analysis.formatLabel)} />
      <header className={s.head}>
        <PieceRing pieces={analysis.questions.map((question) => verdicts[question.verdict].tone)} play>
          <strong>{correct}</strong>
        </PieceRing>
        <div className={s.titles}>
          <p>
            {analysis.formatLabel}
            {date && `, ${date}`}
          </p>
          <h1 lang="fr">{analysis.title}</h1>
          <p data-analysis-summary>{said}</p>
        </div>
        <nav aria-label="Autour de cette copie">
          <ControlLink size="row" icon={<RecurringIcon {...md} />} href="/analyser/tendances" data-patterns-link>
            Mes tendances
          </ControlLink>
          <BackButton />
        </nav>
      </header>
      <AttemptBar ai={ai} />
      {chart && chart.groups.length > 1 && (
        <Surface padding="regular" className={s.chart}>
          <ResultsChart id="attempt" title={chart.title} rowLabel={chart.rowLabel} groups={chart.groups} />
        </Surface>
      )}
      <div className={s.layout} data-with-documents={hasDocuments || undefined}>
        {hasDocuments && (
          <AnalysisDocuments
            documents={analysis.documents}
            question={active}
            jumpedBlock={jumped?.blockId ?? null}
            links={activeLinks}
            onReturn={backToQuestion}
          />
        )}
        <div className={s.side}>
        {review.length > 0 && review.length < analysis.questions.length && (
          <Tabs
            label="Afficher"
            size="row"
            fill
            value={filter}
            onChange={setFilter}
            items={[
              { id: "review", label: "Mes erreurs", icon: <ConstructionIcon {...md} />, count: review.length },
              { id: "all", label: "Toute ma copie", icon: <ReportIcon {...md} />, count: analysis.questions.length },
            ]}
          />
        )}
        <div className={s.list} ref={list}>
            {shown.map((question) => (
              <QuestionCard
                key={question.id}
                question={question}
                analysis={analysis}
                active={question.id === activeId}
                open={open.includes(question.id)}
                onToggle={() => toggle(question.id)}
                onClue={(clue) => setClues((now) => (now[question.id] === clue ? now : { ...now, [question.id]: clue }))}
                onJump={jump}
                ai={aiOf(question.id)}
                engineOn={engineOn}
                lit={lit?.questionId === question.id ? lit.numbers : noNumbers}
                onLight={light}
                onAnalyse={ai.analyse}
              />
            ))}
        </div>
        </div>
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
      <PageWash />
      <BackButton />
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
