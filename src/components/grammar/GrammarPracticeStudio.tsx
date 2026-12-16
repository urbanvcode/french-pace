// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import TooltipButton from "@/components/ui/TooltipButton";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import {
  togglePracticeFormat,
  selectedPracticeFormats,
  practiceFormats,
  practiceFormatLabels,
} from "@/lib/interactive-practice";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRightLeft, ArrowDownWideNarrow, ArrowUpWideNarrow, LayoutGrid, ArrowUpDown, CircleHelp, ListChecks, PenLine, Search } from "lucide-react";
import { AiIcon, BackIcon, CloseIcon, ContinueIcon, DeleteIcon, DurationIcon, OptionsIcon, PlayIcon, RestartIcon, SelectedIcon } from "@/components/ui/icons";
import PracticeRunner from "@/components/PracticeRunner";
import GrammarSectionAsk from "@/components/grammar/GrammarSectionAsk";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";

type ExerciseFormat = string;

type AttemptSummary = { score: number; total: number; createdAt: string };
export type GrammarExerciseHistoryItem = {
  id: string;
  titleFrench: string;
  instructionsFrench: string;
  format: ExerciseFormat;
  focus: string;
  questionCount: number;
  createdAt: string;
  attemptCount: number;
  latestAttempt: AttemptSummary | null;
};

const FORMATS: {
  id: ExerciseFormat;
  label: string;
  detail: string;
  Icon: typeof CircleHelp;
}[] = [
  {
    id: "mixed",
    label: "Mix progressif",
    detail: "Des exercices variés",
    Icon: CircleHelp,
  },
  {
    id: "fill_blank",
    label: "Phrases à trous",
    detail: "Saisir la bonne forme",
    Icon: PenLine,
  },
  {
    id: "correction",
    label: "Corriger une erreur",
    detail: "Repérer et corriger",
    Icon: SelectedIcon,
  },
  {
    id: "transformation",
    label: "Transformer",
    detail: "Reformuler selon la règle",
    Icon: ArrowRightLeft,
  },
];
FORMATS.push(
  ...practiceFormats
    .filter((id) => !["mixed", "typed_gap", "repair", "transform"].includes(id))
    .map((id) => ({
      id,
      label: practiceFormatLabels[id],
      detail: "Réponse interactive",
      Icon:
        id === "matching"
          ? ArrowRightLeft
          : id === "sentence_builder" || id === "listen_build"
            ? ArrowUpDown
            : id === "choice"
              ? ListChecks
              : PenLine,
    })),
);

export default function GrammarPracticeStudio({
  lessonId,
  level,
  history,
  historyPage,
  historyPageCount,
  historyTotalCount,
  historySearch,
  historyFormat,
  historySort,
  initialFocus,
  initialStage,
}: {
  lessonId: string;
  level: string;
  history: GrammarExerciseHistoryItem[];
  historyPage: number;
  historyPageCount: number;
  historyTotalCount: number;
  historySearch: string;
  historyFormat: string;
  historySort: string;
  initialFocus?: string;
  initialStage?: string;
}) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [format, setFormat] = useState<ExerciseFormat>(initialStage === "correction" ? "correction" : initialStage === "application" ? "transformation" : initialStage === "recognition" ? "fill_blank" : "mixed");
  const [count, setCount] = useState(6);
  const [focus, setFocus] = useState(initialFocus || "");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const [variantSourceId, setVariantSourceId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<GrammarExerciseHistoryItem | null>(
    null,
  );
  const [restartCounter, setRestartCounter] = useState(0);
  const [freshAttempt, setFreshAttempt] = useState(false);
  const [activeSetId, setActiveSetId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  function navigateHistory(url: string) {
    router.push(url, { scroll: false });
  }

  const exerciseSets = useMemo(
    () =>
      created
        ? [created, ...history.filter((item) => item.id !== created.id)]
        : history,
    [created, history],
  );
  const activeSet =
    exerciseSets.find((item) => item.id === activeSetId) || null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (activeSetId && dialog && !dialog.open) dialog.showModal();
  }, [activeSetId]);

  const activeStorageKey = `frenchprep.quiz.open:${lessonId}`;
  const [restoredOpen, setRestoredOpen] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(activeStorageKey);
      if (saved && history.some((item) => item.id === saved))
        setActiveSetId(saved);
    } catch {}
    setRestoredOpen(true);
  }, [activeStorageKey]);
  useEffect(() => {
    if (!restoredOpen) return;
    try {
      if (activeSetId) localStorage.setItem(activeStorageKey, activeSetId);
      else localStorage.removeItem(activeStorageKey);
    } catch {}
  }, [activeSetId, activeStorageKey, restoredOpen]);
  async function generateSet() {
    setBusy(true);
    setError("");
    try {
      const result = await post<{
        prompt?: string;
        id?: string;
        titleFrench?: string;
        instructionsFrench?: string;
        format?: ExerciseFormat;
        focus?: string;
        questionCount?: number;
        createdAt?: string;
      }>(`/api/grammar/${encodeURIComponent(lessonId)}/exercises`, {
        format,
        count,
        focus: focus.trim() || undefined,
        sourceSetId: variantSourceId || undefined,
        provider,
        response: response || undefined,
      });
      if (result.prompt) {
        setPrompt(result.prompt);
        return;
      }
      if (!result.id || !result.titleFrench || !result.instructionsFrench)
        throw new Error("La série générée est incomplète. Réessayez.");
      const nextSet: GrammarExerciseHistoryItem = {
        id: result.id,
        titleFrench: result.titleFrench,
        instructionsFrench: result.instructionsFrench,
        format: result.format || format,
        focus: result.focus || focus.trim(),
        questionCount: result.questionCount || count,
        createdAt: result.createdAt || new Date().toISOString(),
        attemptCount: 0,
        latestAttempt: null,
      };
      setCreated(nextSet);
      setActiveSetId(nextSet.id);
      setPrompt("");
      setResponse("");
      setVariantSourceId("");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de créer les exercices.",
      );
    } finally {
      setBusy(false);
    }
  }

  function improveSet(item: GrammarExerciseHistoryItem) {
    setFormat(item.format);
    setCount(item.questionCount);
    setFocus(item.focus || "");
    setVariantSourceId(item.id);
    setPrompt("");
    setResponse("");
    setError("");
    document
      .getElementById("grammar-exercise-builder")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const historyHref = (
    overrides: {
      page?: number;
      format?: string;
      sort?: string;
      search?: string;
    } = {},
  ) => {
    const query = new URLSearchParams();
    const page = overrides.page ?? historyPage;
    const search = overrides.search ?? historySearch;
    const format = overrides.format ?? historyFormat;
    const sort = overrides.sort ?? historySort;
    if (page > 1) query.set("exercisePage", String(page));
    if (search) query.set("exerciseSearch", search);
    if (format) query.set("exerciseFormat", format);
    if (sort && sort !== "recent") query.set("exerciseSort", sort);
    return `/grammar/${encodeURIComponent(lessonId)}${query.size ? `?${query}` : ""}#historique-exercices`;
  };

  async function deleteSet(item: GrammarExerciseHistoryItem) {
    if (confirmDeleteId !== item.id || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      const result = await fetch(
        `/api/grammar/${encodeURIComponent(lessonId)}/exercises`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        },
      );
      const payload = await result.json().catch(() => ({}));
      if (!result.ok)
        throw new Error(
          payload.error || "Impossible de supprimer cette série.",
        );
      if (activeSetId === item.id) {
        dialogRef.current?.close();
        setActiveSetId(null);
      }
      setCreated((current) => (current?.id === item.id ? null : current));
      setConfirmDeleteId(null);
      router.refresh();
    } catch (cause) {
      setDeleteError(
        cause instanceof Error
          ? cause.message
          : "Impossible de supprimer cette série.",
      );
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <section
      className="grammar-v3-card grammar-v3-practice"
      id="exercices"
      aria-labelledby="grammar-practice-title"
    >
      <header className="grammar-v3-section-heading">
        <span className="grammar-v3-section-icon grammar-v3-icon-blue">
          <ListChecks size={18} />
        </span>
        <div className="grammar-v3-section-heading-copy">
          <span className="grammar-v3-eyebrow">S’ENTRAÎNER ET PROGRESSER</span>
          <h2 id="grammar-practice-title">Exercices de cette leçon</h2>
          <p>
            Créez des séries ciblées. Vos résultats restent enregistrés dans
            l’historique.
          </p>
        </div>
        <div className="grammar-v3-heading-actions">
          <GrammarSectionAsk
            lessonId={lessonId}
            level={level}
            sectionTitle="Exercices de cette leçon"
            sectionContext="Choix du type et du nombre de questions, séries d'exercices générées par l'IA et résultats conservés pour cette leçon."
          />
        </div>
      </header>

      <div
        className="grammar-v3-exercise-builder"
        id="grammar-exercise-builder"
      >
        <div className="grammar-v3-builder-title">
          <span className="grammar-ai-icon">
            <AiIcon size={15} />
          </span>
          <div>
            <b>Créer une nouvelle série</b>
            <small>
              Niveau {level} · réponses corrigées immédiatement avec explication
            </small>
          </div>
        </div>
        <div
          className="grammar-v3-format-grid"
          role="group"
          aria-label="Format des exercices"
        >
          {FORMATS.filter(({ id }) => !["fill_blank", "correction", "transformation"].includes(id)).map(({ id, label, detail }) => (
            <TooltipButton
              type="button"
              key={id}
              className={`grammar-v3-format-option ${selectedPracticeFormats(format).includes(id) ? "selected" : ""}`}
              aria-label={label}
              tooltip={`${label} · ${detail}`}
              aria-pressed={selectedPracticeFormats(format).includes(id)}
              onClick={() => setFormat(togglePracticeFormat(format, id))}
            >
              <PracticeFormatIcon format={id} size={16} />

              {selectedPracticeFormats(format).includes(id) && (
                <SelectedIcon
                  className="grammar-v3-format-check"
                  size={15}
                  aria-hidden="true"
                />
              )}
            </TooltipButton>
          ))}
        </div>
        <p className="grammar-selected-formats" aria-live="polite">
          {FORMATS.filter((option) =>
            selectedPracticeFormats(format).includes(option.id),
          )
            .map((option) => option.label)
            .join(" · ")}
        </p>
        <div className="grammar-v3-builder-controls">
          <label className="grammar-v3-focus-field">
            <span>
              Point à travailler <small>(facultatif)</small>
            </span>
            <input
              value={focus}
              onChange={(event) => setFocus(event.target.value)}
              maxLength={600}
              placeholder="Ex. choisir entre le futur proche et le présent"
            />
          </label>
          <div className="grammar-v3-count-field">
            <span>Nombre de questions</span>
            <div role="group" aria-label="Nombre de questions">
              {[4, 6, 8, 10].map((value) => (
                <TooltipButton
                  type="button"
                  key={value}
                  className={count === value ? "active" : ""}
                  tooltip={`${value} questions`}
                  aria-label={`${value} questions`}
                  aria-pressed={count === value}
                  onClick={() => setCount(value)}
                >
                  {value}
                </TooltipButton>
              ))}
            </div>
          </div>
        </div>
        {variantSourceId && (
          <p className="grammar-v3-variant-note">
            <AiIcon size={13} /> La série précédente sert de référence ; les
            questions générées seront nouvelles.
            <TooltipButton
              type="button"
              tooltip="Retirer la référence"
              aria-label="Retirer la référence"
              onClick={() => setVariantSourceId("")}
            >
              <CloseIcon size={16} />
            </TooltipButton>
          </p>
        )}
        {prompt && (
          <ManualExchange
            prompt={prompt}
            response={response}
            setResponse={setResponse}
            placeholder={
              '{"titleFrench":"…","instructionsFrench":"…","questions":[…]}'
            }
          />
        )}
        <ErrorMessage message={error} report="Grammar: practice" />
        <TooltipButton
          type="button"
          className="grammar-v3-generate"
          tooltip={
            busy
              ? "Création en cours…"
              : response
                ? "Valider la série générée"
                : provider === "manual"
                  ? "Préparer la demande IA"
                  : variantSourceId
                    ? "Créer une version améliorée"
                    : "Générer les exercices avec l’IA"
          }
          aria-label={
            busy
              ? "Création en cours…"
              : response
                ? "Valider la série générée"
                : provider === "manual"
                  ? "Préparer la demande IA"
                  : variantSourceId
                    ? "Créer une version améliorée"
                    : "Générer les exercices avec l’IA"
          }
          aria-busy={busy}
          disabled={busy || !ready}
          onClick={() => void generateSet()}
        >
          <AiIcon size={16} />
        </TooltipButton>
      </div>

      {activeSet && (
        <dialog
          className="grammar-v3-quiz-dialog"
          ref={dialogRef}
          key={activeSet.id}
          aria-labelledby="grammar-quiz-dialog-title"
          onCancel={(event) => {
            event.preventDefault();
            setActiveSetId(null);
          }}
          onClose={() => setActiveSetId(null)}
        >
          <div className="grammar-v3-active-heading">
            <div>
              <span className="grammar-v3-eyebrow">
                QUIZ · {activeSet.questionCount} QUESTIONS
              </span>
              <h3 id="grammar-quiz-dialog-title">{activeSet.titleFrench}</h3>
              <p>{activeSet.instructionsFrench}</p>
            </div>
            <TooltipButton
              type="button"
              aria-label="Fermer la série"
              tooltip="Fermer la série"
              onClick={() => dialogRef.current?.close()}
            >
              <CloseIcon size={17} />
            </TooltipButton>
          </div>
          <PracticeRunner
            key={`${activeSet.id}:${restartCounter}`}
            autoStart={freshAttempt}
            kind="grammar"
            reference={lessonId}
            exerciseSetId={activeSet.id}
            label="Commencer la série"
          />
        </dialog>
      )}

      <div className="grammar-v3-exercise-history" id="historique-exercices">
        <div className="grammar-v3-history-heading">
          <div>
            <span className="grammar-v3-eyebrow">VOTRE HISTORIQUE</span>
            <h3>Séries générées</h3>
            <p>Retrouvez vos quiz, résultats et créez une version améliorée.</p>
          </div>
          <span>
            {historyTotalCount} {historyTotalCount === 1 ? "série" : "séries"}
          </span>
        </div>
        {(historyTotalCount > 0 || historySearch || historyFormat) && (
          <div className="grammar-v3-history-tools">
            <form
              className="grammar-v3-history-search-form"
              method="get"
              action={`/grammar/${encodeURIComponent(lessonId)}#historique-exercices`}
            >
              <label className="grammar-v3-history-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">Rechercher une série</span>
                <input
                  type="search"
                  name="exerciseSearch"
                  defaultValue={historySearch}
                  placeholder="Rechercher dans tous les quiz…"
                />
              </label>
              <input
                type="hidden"
                name="exerciseFormat"
                value={historyFormat}
              />
              <input type="hidden" name="exerciseSort" value={historySort} />
              <TooltipButton
                className="grammar-v3-history-apply"
                type="submit"
                aria-label="Rechercher"
                tooltip="Rechercher"
              >
                <Search size={15} />
              </TooltipButton>
              <TooltipButton
                className="grammar-history-filter-toggle"
                tooltip={
                  filtersOpen
                    ? "Masquer les filtres et le tri"
                    : "Afficher les filtres et le tri"
                }
                aria-label={
                  filtersOpen
                    ? "Masquer les filtres et le tri"
                    : "Afficher les filtres et le tri"
                }
                aria-expanded={filtersOpen}
                aria-controls={filtersId}
                onClick={() => setFiltersOpen(!filtersOpen)}
              >
                <OptionsIcon size={17} />
                {historyFormat && <i aria-hidden="true" />}
              </TooltipButton>
              {(historySearch || historyFormat) && (
                <Link
                  href={historyHref({ search: "", format: "", page: 1 })}
                  className="grammar-v3-history-reset app-tooltip-trigger"
                  aria-label="Effacer les filtres"
                  data-tooltip="Effacer les filtres"
                >
                  <CloseIcon size={16} />
                </Link>
              )}
            </form>
            <div className="grammar-history-filter-summary" aria-live="polite">
              {historyFormat
                ? FORMATS.find((option) => option.id === historyFormat)
                    ?.label || historyFormat
                : "Tous les formats"}
              <span aria-hidden="true"> · </span>
              {historySort === "oldest"
                ? "Plus anciennes"
                : historySort === "attempts"
                  ? "Plus jouées"
                  : "Plus récentes"}
            </div>
            <div
              className="grammar-history-filter-drawer"
              data-open={filtersOpen}
              id={filtersId}
              aria-hidden={!filtersOpen}
              inert={!filtersOpen}
            >
              <div className="grammar-history-filter-inner">
                <div className="grammar-v3-history-filter-row">
                  <div
                    className="grammar-v3-history-chips"
                    role="group"
                    aria-label="Filtrer les séries par format"
                  >
                    <span>Format</span>
                    <TooltipButton
                      className={`${!historyFormat ? "active" : ""}`}
                      aria-current={!historyFormat ? "true" : undefined}
                      aria-label="Tous les formats"
                      tooltip="Tous les formats"
                      onClick={() =>
                        navigateHistory(historyHref({ format: "", page: 1 }))
                      }
                    >
                      <LayoutGrid size={16} />
                    </TooltipButton>
                    {FORMATS.map((option) => (
                      <TooltipButton
                        aria-label={option.label}
                        tooltip={option.label}
                        key={option.id}
                        className={`${historyFormat === option.id ? "active" : ""}`}
                        aria-current={
                          historyFormat === option.id ? "true" : undefined
                        }
                        onClick={() =>
                          navigateHistory(
                            historyHref({
                              format:
                                historyFormat === option.id ? "" : option.id,
                              page: 1,
                            }),
                          )
                        }
                      >
                        <PracticeFormatIcon format={option.id} size={16} />
                      </TooltipButton>
                    ))}
                  </div>
                  <div
                    className="grammar-v3-history-sort"
                    role="group"
                    aria-label="Trier les séries"
                  >
                    <span>
                      <ArrowUpDown size={13} /> Trier
                    </span>
                    <TooltipButton
                      className={`${historySort === "recent" ? "active" : ""}`}
                      aria-current={
                        historySort === "recent" ? "true" : undefined
                      }
                      aria-label="Récentes"
                      tooltip="Récentes"
                      onClick={() =>
                        navigateHistory(
                          historyHref({ sort: "recent", page: 1 }),
                        )
                      }
                    >
                      <ArrowDownWideNarrow size={16} />
                    </TooltipButton>
                    <TooltipButton
                      className={`${historySort === "oldest" ? "active" : ""}`}
                      aria-current={
                        historySort === "oldest" ? "true" : undefined
                      }
                      aria-label="Anciennes"
                      tooltip="Anciennes"
                      onClick={() =>
                        navigateHistory(
                          historyHref({ sort: "oldest", page: 1 }),
                        )
                      }
                    >
                      <ArrowUpWideNarrow size={16} />
                    </TooltipButton>
                    <TooltipButton
                      className={`${historySort === "attempts" ? "active" : ""}`}
                      aria-current={
                        historySort === "attempts" ? "true" : undefined
                      }
                      aria-label="Plus jouées"
                      tooltip="Plus jouées"
                      onClick={() =>
                        navigateHistory(
                          historyHref({ sort: "attempts", page: 1 }),
                        )
                      }
                    >
                      <PlayIcon size={16} />
                    </TooltipButton>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        <ErrorMessage message={deleteError} />
        {exerciseSets.length ? (
          <div className="grammar-v3-set-list">
            {exerciseSets.map((item) => (
              <article
                className={`grammar-v3-set-row ${activeSetId === item.id ? "active" : ""}`}
                key={item.id}
              >
                <div className="grammar-v3-set-copy">
                  <div className="grammar-v3-set-title">
                    <h4>{item.titleFrench}</h4>
                  </div>
                  <p title={item.focus || item.instructionsFrench}>
                    {item.focus || item.instructionsFrench}
                  </p>
                  <small>
                    {(() => {
                      const savedFormat = FORMATS.find(
                        (option) => option.id === item.format,
                      );
                      const formatLabels = selectedPracticeFormats(
                        item.format,
                      ).map(
                        (id) =>
                          FORMATS.find((option) => option.id === id)?.label ||
                          id,
                      );
                      const formatLabel =
                        savedFormat?.label ||
                        (formatLabels.length > 1
                          ? `${formatLabels.length} formats`
                          : formatLabels[0]);
                      const formatDescription =
                        savedFormat?.label || formatLabels.join(" · ");
                      return (
                        <span
                          className="grammar-v3-format-tag"
                          title={formatDescription}
                        >
                          <PracticeFormatIcon format={item.format} size={12} />
                          <span>{formatLabel}</span>
                        </span>
                      );
                    })()}
                    <span>{item.questionCount} questions</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={item.createdAt}>
                      {new Date(item.createdAt).toLocaleDateString("fr-FR", {
                        dateStyle: "medium",
                      })}
                    </time>
                  </small>
                </div>
                <div className="grammar-v3-set-result">
                  {item.latestAttempt ? (
                    <>
                      <span className="grammar-history-score-label">
                        Dernier résultat
                      </span>
                      <b>
                        <SelectedIcon size={14} /> {item.latestAttempt.score}
                        <span>/{item.latestAttempt.total}</span>
                      </b>
                      <small>
                        <DurationIcon size={12} /> {item.attemptCount}{" "}
                        {item.attemptCount === 1 ? "essai" : "essais"}
                      </small>
                    </>
                  ) : (
                    <small>
                      <DurationIcon size={12} />{" "}
                      {item.attemptCount
                        ? `${item.attemptCount} essai${item.attemptCount > 1 ? "s" : ""}`
                        : "À commencer"}
                    </small>
                  )}
                </div>
                <div className="grammar-v3-history-actions">
                  <TooltipButton
                    type="button"
                    className="grammar-v3-start-set"
                    disabled={!ready}
                    aria-label={`${item.attemptCount ? "Continuer" : "Commencer"} ${item.titleFrench}`}
                    tooltip={
                      item.attemptCount
                        ? "Continuer cette série"
                        : "Commencer cette série"
                    }
                    onClick={() => {
                      setFreshAttempt(false);
                      setActiveSetId(activeSetId === item.id ? null : item.id);
                    }}
                  >
                    {activeSetId === item.id ? (
                      <CloseIcon size={15} />
                    ) : (
                      <PlayIcon size={14} />
                    )}
                  </TooltipButton>
                  <TooltipButton
                    type="button"
                    className="grammar-v3-redo-set"
                    tooltip="Recommencer depuis la première question"
                    aria-label={`Recommencer ${item.titleFrench}`}
                    onClick={() => {
                      try {
                        localStorage.removeItem(
                          `frenchprep.quiz.v1:grammar:${lessonId}:${item.id}`,
                        );
                      } catch {}
                      setFreshAttempt(true);
                      setRestartCounter((n) => n + 1);
                      setActiveSetId(item.id);
                    }}
                  >
                    <RestartIcon size={14} />
                  </TooltipButton>
                  <TooltipButton
                    type="button"
                    className="grammar-v3-improve-set"
                    tooltip="Créer une version améliorée de cette série"
                    aria-label={`Créer une version améliorée de ${item.titleFrench}`}
                    onClick={() => improveSet(item)}
                  >
                    <AiIcon size={14} />
                  </TooltipButton>
                  <TooltipButton
                    type="button"
                    className="grammar-v3-delete-set"
                    tooltip="Supprimer cette série"
                    aria-label={`Supprimer ${item.titleFrench}`}
                    onClick={() => {
                      setConfirmDeleteId(
                        confirmDeleteId === item.id ? null : item.id,
                      );
                      setDeleteError("");
                    }}
                  >
                    <DeleteIcon size={14} />
                  </TooltipButton>
                </div>
                {confirmDeleteId === item.id && (
                  <div className="grammar-v3-delete-confirm">
                    <span>
                      Supprimer la série et ses essais ? Cette action est
                      définitive.
                    </span>
                    <TooltipButton
                      type="button"
                      tooltip="Annuler"
                      aria-label="Annuler"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      <CloseIcon size={16} />
                    </TooltipButton>
                    <TooltipButton
                      type="button"
                      className="confirm"
                      tooltip="Confirmer la suppression"
                      aria-label="Confirmer la suppression"
                      disabled={deleteBusy}
                      onClick={() => void deleteSet(item)}
                    >
                      <DeleteIcon size={16} />
                    </TooltipButton>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : historyTotalCount || historySearch || historyFormat ? (
          <div className="grammar-v3-empty">
            <span className="grammar-v3-empty-icon">
              <Search size={18} />
            </span>
            <div>
              <b>Aucune série ne correspond</b>
              <p>Essayez un autre mot ou effacez les filtres.</p>
            </div>
          </div>
        ) : (
          <div className="grammar-v3-empty">
            <span className="grammar-v3-empty-icon">
              <ListChecks size={18} />
            </span>
            <div>
              <b>Aucune série pour l’instant</b>
              <p>
                Choisissez un format puis créez votre première série
                d’exercices.
              </p>
            </div>
          </div>
        )}
        {historyPageCount > 1 && (
          <nav
            className="grammar-v3-exercise-pagination"
            aria-label="Pages de l’historique d’exercices"
          >
            <span>
              Page {historyPage} sur {historyPageCount}
            </span>
            <div>
              {historyPage > 1 && (
                <Link
                  aria-label="Page précédente"
                  className="app-tooltip-trigger"
                  data-tooltip="Page précédente"
                  href={historyHref({ page: historyPage - 1 })}
                >
                  <BackIcon size={17} />
                </Link>
              )}
              {historyPage < historyPageCount && (
                <Link
                  aria-label="Page suivante"
                  className="app-tooltip-trigger"
                  data-tooltip="Page suivante"
                  href={historyHref({ page: historyPage + 1 })}
                >
                  <ContinueIcon size={17} />
                </Link>
              )}
            </div>
          </nav>
        )}
      </div>
    </section>
  );
}
