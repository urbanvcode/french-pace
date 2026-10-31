"use client";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  GitCompareArrows,
  History,
  Pencil,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { WritingPrompt } from "@prisma/client-frenchprep-v4";
import { wordCount } from "@/lib/schemas";
import {
  readEvaluation,
  evaluationScore,
  criterionKeys,
  criterionLabels,
  textDiff,
  type Evaluation,
} from "@/lib/writing/evaluation";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ActivityWritingEvaluation from "@/components/flashcards/ActivityWritingEvaluation";
import { ManualExchange } from "../ui";
import AccentKeyboard from "@/components/AccentKeyboard";
import WritingEvaluation from "./WritingEvaluation";
import WritingAssistance from "./WritingAssistance";
import { useWritingDraft } from "./useWritingDraft";
import s from "./WritingWorkspace.module.css";
export type Attempt = {
  id: string;
  promptId: string;
  userText: string;
  wordCount: number;
  estimatedCefr: string;
  scoreGrammar: number;
  scoreVocabulary: number;
  scoreCoherence: number;
  feedbackJson: string;
  submittedAt: string;
};
const date = (value: string) =>
  new Date(value).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export default function WritingEditor({
  prompts,
  initialId,
  history,
  total,
  embedded = false,
  assistanceHidden = false,
  onEvaluated,
  onRegisterSave,
  activityBrief,
  suggestionContext,
  initialEvaluation = false,
  examTask = false,
  documents,
}: {
  prompts: WritingPrompt[];
  initialId: string;
  history: Attempt[];
  total: number;
  embedded?: boolean;
  assistanceHidden?: boolean;
  onEvaluated?: () => void;
  onRegisterSave?: (save: (() => Promise<void>) | null) => void;
  suggestionContext?: WritingActivityContext;
  activityBrief?: import("react").ReactNode;
  initialEvaluation?: boolean;
  /** An écrit activity: studio help and the full writing rubric. */
  examTask?: boolean;
  documents?: import("@/lib/writing/documents").WritingDocument[];
}) {
  const task = prompts.find((item) => item.id === initialId)!;
  const { provider, ready } = useAIProvider(),
    { confirm, confirmDialog } = useConfirmDialog();
  const draft = useWritingDraft(task.id);
  useEffect(() => {
    onRegisterSave?.(draft.save);
    return () => onRegisterSave?.(null);
  }, [onRegisterSave, draft.save]);
  const [attempts, setAttempts] = useState(history),
    [count, setCount] = useState(total),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [view, setView] = useState<"write" | "evaluation">(
      initialEvaluation && history.length ? "evaluation" : "write",
    ),
    [current, setCurrent] = useState<Attempt | null>(history[0] || null),
    [expanded, setExpanded] = useState<string | null>(null),
    [selected, setSelected] = useState<string[]>([]),
    [compare, setCompare] = useState(false),
    [loadingHistory, setLoadingHistory] = useState(false),
    [manualPrompt, setManualPrompt] = useState(""),
    [manualResponse, setManualResponse] = useState("");
  const accentScope = useRef<HTMLElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null),
    evaluationTop = useRef<HTMLDivElement>(null),
    historyTop = useRef<HTMLElement>(null),
    inFlight = useRef(false);
  const active = useRef(true),
    manualText = useRef(""),
    manualForce = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const result = current ? readEvaluation(current.feedbackJson) : null;
  const words = wordCount(draft.text),
    outOfRange = Boolean(
      (task.minWords && words < task.minWords) ||
      (task.maxWords && words > task.maxWords),
    );
  const target = task.minWords
    ? `${task.minWords}${task.maxWords ? `–${task.maxWords}` : "+"} mots`
    : `Environ ${task.suggestedWords} mots`;
  const connectors = [
    ...new Set(
      draft.text.match(
        /\b(?:cependant|toutefois|néanmoins|donc|puisque|ainsi|pourtant|car|mais|en revanche|par conséquent|de plus|en effet)\b/giu,
      ) || [],
    ),
  ];
  async function fetchHistory(more = false) {
    setLoadingHistory(true);
    try {
      const response = await fetch(
        `/api/writing/history?promptId=${encodeURIComponent(task.id)}&offset=${more ? attempts.length : 0}`,
      );
      if (!response.ok) throw new Error("Impossible de charger l’historique.");
      const data = await response.json();
      if (active.current) {
        setAttempts((items) =>
          more
            ? [
                ...items,
                ...data.items.filter(
                  (item: Attempt) =>
                    !items.some((existing) => existing.id === item.id),
                ),
              ]
            : data.items,
        );
        setCount(data.total);
      }
      return data.items as Attempt[];
    } finally {
      if (active.current) setLoadingHistory(false);
    }
  }
  async function useText(text: string) {
    setError("");
    try {
      await draft.replace(text);
      setManualPrompt("");
      setManualResponse("");
      setView("write");
      requestAnimationFrame(() => {
        editor.current?.focus();
        editor.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de remplacer le brouillon.",
      );
    }
  }
  async function evaluate(text = draft.text, force = false) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await draft.save();
      const submitted = manualResponse ? manualText.current : text;
      const response = await fetch("/api/writing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          promptId: task.id,
          userText: submitted,
          provider,
          response: manualResponse || undefined,
          force: manualResponse ? manualForce.current : force,
          requestId: crypto.randomUUID(),
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "L’évaluation n’a pas pu être terminée.");
      if (!active.current) return;
      if (data.prompt) {
        manualText.current = text;
        manualForce.current = force;
        setManualPrompt(data.prompt);
        return;
      }
      const saved: Attempt = {
        id: data.id,
        promptId: task.id,
        userText: submitted,
        wordCount: wordCount(submitted),
        estimatedCefr: data.result.estimatedCefr,
        scoreGrammar: data.result.scoreGrammar,
        scoreVocabulary: data.result.scoreVocabulary,
        scoreCoherence: data.result.scoreCoherence,
        feedbackJson: JSON.stringify(data.result),
        submittedAt: new Date().toISOString(),
      };
      setCurrent(saved);
      onEvaluated?.();
      setView("evaluation");
      setManualPrompt("");
      setManualResponse("");
      try {
        const fresh = await fetchHistory();
        setCurrent(fresh.find((item) => item.id === data.id) || saved);
      } catch {
        setError(
          "Évaluation enregistrée. L’historique n’a pas pu être actualisé ; réessayez ci-dessous.",
        );
      }
      requestAnimationFrame(() =>
        evaluationTop.current?.scrollIntoView({
          block: "start",
          behavior: "smooth",
        }),
      );
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error ? cause.message : "Évaluation impossible.",
        );
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  async function deleteAttempt(attempt: Attempt) {
    if (
      !(await confirm({
        title: "Supprimer cet essai ?",
        message:
          "Ce texte envoyé et sa correction seront supprimés définitivement. Le brouillon actuel est conservé.",
        confirmLabel: "Supprimer l’essai",
        destructive: true,
      }))
    )
      return;
    try {
      const response = await fetch(`/api/writing/submissions/${attempt.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Suppression impossible.");
      setAttempts((items) => items.filter((item) => item.id !== attempt.id));
      setCount((value) => value - 1);
      setSelected((items) => items.filter((id) => id !== attempt.id));
      if (current?.id === attempt.id) {
        setCurrent(null);
        setView("write");
      }
      if (expanded === attempt.id) setExpanded(null);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Suppression impossible.",
      );
    }
  }
  const comparisons = selected
    .map((id) => attempts.find((item) => item.id === id))
    .filter(Boolean) as Attempt[];
  comparisons.sort(
    (a, b) =>
      new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime(),
  );
  return (
    <div className={`${s.workspace} ${embedded ? s.activityWorkspace : ""}`}>
      {!embedded && (
        <div className={s.breadcrumb}>
          <Link
            href="/writing"
            onClick={() => void draft.save().catch(() => {})}
          >
            <ArrowLeft size={16} /> Tous les exercices
          </Link>
          <span>Expression écrite</span>
        </div>
      )}
      {!embedded && (
        <header className={s.lessonHeader}>
          <div>
            <span className={s.eyebrow}>Votre atelier d’écriture</span>
            <h1>{task.title}</h1>
            <div className={s.metadata}>
              <span>
                {task.examType === "general"
                  ? "Français général"
                  : task.examType.toUpperCase()}
              </span>
              <span>Niveau {task.targetCefr}</span>
              <span>{target}</span>
              <button
                onClick={() =>
                  historyTop.current?.scrollIntoView({ behavior: "smooth" })
                }
              >
                <History size={15} />
                {count} essai{count !== 1 ? "s" : ""}
              </button>
            </div>
          </div>
        </header>
      )}
      <div className={s.modeBar}>
        <div className={s.tabs} role="tablist" aria-label="Espace de rédaction">
          <button
            role="tab"
            aria-selected={view === "write"}
            onClick={() => setView("write")}
          >
            <Pencil size={17} /> Rédiger
          </button>
          <button
            role="tab"
            aria-selected={view === "evaluation"}
            disabled={!result}
            onClick={() => setView("evaluation")}
          >
            <Check size={17} /> Mon évaluation
          </button>
        </div>
        <span>
          <Save size={15} />
          {draft.status}
        </span>
      </div>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      {draft.error && (
        <div className={s.error} role="alert">
          <p>{draft.error}</p>
          {draft.conflict ? (
            <div className={s.actions}>
              <button
                className={s.secondary}
                onClick={() =>
                  void draft
                    .resolveConflict(false)
                    .catch((cause) => setError(cause.message))
                }
              >
                Recharger la version enregistrée
              </button>
              <button
                className={s.secondary}
                onClick={() =>
                  void draft
                    .resolveConflict(true)
                    .catch((cause) => setError(cause.message))
                }
              >
                Conserver ma copie locale
              </button>
            </div>
          ) : (
            <button
              className={s.secondary}
              onClick={() =>
                draft.loaded
                  ? void draft.save().catch(() => {})
                  : window.location.reload()
              }
            >
              Réessayer
            </button>
          )}
        </div>
      )}
      {draft.recovery !== null && (
        <div className={s.recovery}>
          <div>
            <strong>Une copie locale différente est disponible</strong>
            <p>
              Vous pouvez la récupérer ; la version actuelle sera conservée dans
              les brouillons précédents.
            </p>
          </div>
          <button
            className={s.secondary}
            onClick={() => void useText(draft.recovery!)}
          >
            Récupérer
          </button>
          <button
            className={s.iconButton}
            aria-label="Ignorer la copie locale"
            onClick={draft.dismissRecovery}
          >
            <X size={18} />
          </button>
        </div>
      )}
      <div
        ref={evaluationTop}
        className={
          view === "write"
            ? `${s.workbench} ${assistanceHidden && !activityBrief ? s.withoutAssistance : ""}`
            : s.evaluationOnly
        }
      >
        {view === "write" ? (
          <>
            {(!assistanceHidden || activityBrief) && (
              <WritingAssistance
                activityMode={embedded}
                examTask={examTask}
                documents={documents}
                briefContent={activityBrief}
                hideHelp={assistanceHidden}
                task={task}
                text={draft.text}
                provider={provider}
                ready={ready}
                onUse={(text) => void useText(text)}
              />
            )}
            <section
              className={s.writingCard}
              ref={accentScope}
              aria-label="Rédiger votre réponse"
            >
              <header className={s.editorHeading}>
                <div>
                  <h2>Votre réponse</h2>
                  <p>Un premier jet, puis une version plus juste.</p>
                </div>
                <Pencil size={23} />
              </header>
              {current && (
                <div className={s.previousResult}>
                  <span>
                    <Check size={16} />
                    {current.userText.trim() === draft.text.trim()
                      ? "La correction de ce texte est disponible."
                      : "Votre précédent essai et sa correction sont conservés."}
                  </span>
                  <button onClick={() => setView("evaluation")}>
                    Revoir <ArrowRight size={16} />
                  </button>
                </div>
              )}
              <label className={s.editorLabel}>
                <span className={s.srOnly}>Votre réponse</span>
                <textarea
                  ref={editor}
                  aria-label="Votre réponse"
                  className={s.editor}
                  lang="fr"
                  value={draft.text}
                  disabled={!draft.loaded}
                  maxLength={20000}
                  onChange={(event) => {
                    draft.setText(event.target.value);
                    setManualPrompt("");
                    setManualResponse("");
                  }}
                  placeholder="Prenez un instant pour organiser vos idées, puis commencez à écrire…"
                />
              </label>
              <div className={s.accentToolbar}>
                <AccentKeyboard
                  scope={accentScope}
                  suggestionsKey={`writing:${task.id}`}
                  suggestionContext={{
                    title: (suggestionContext?.title || task.title).slice(0, 500),
                    instructions: [
                      task.instructions,
                      suggestionContext?.instructions,
                    ]
                      .filter(Boolean)
                      .join("\n")
                      .slice(0, 4000),
                    focusItems: suggestionContext?.focusItems
                      ?.slice(0, 20)
                      .map((item) => item.slice(0, 180)),
                  }}
                  disabled={!draft.loaded || busy}
                  onInsert={(value) => {
                    draft.setText(value);
                    setManualPrompt("");
                    setManualResponse("");
                  }}
                />
              </div>
              <div className={s.editorFooter}>
                <span className={outOfRange ? s.warning : s.good}>
                  <strong>{words}</strong> mots <span>/ {target}</span>
                </span>
                <span className={s.saveState}>
                  <Save size={15} />
                  {draft.status}
                </span>
              </div>
              <div
                className={s.wordProgress}
                role="progressbar"
                aria-label="Longueur du texte"
                aria-valuenow={words}
                aria-valuemin={0}
                aria-valuemax={Math.max(
                  words,
                  task.maxWords || task.minWords || task.suggestedWords,
                )}
              >
                <i
                  style={{
                    width: `${Math.min(100, (words / (task.maxWords || task.minWords || task.suggestedWords)) * 100)}%`,
                  }}
                />
              </div>
              <details className={s.connectorDetails}>
                <summary>
                  Connecteurs repérés <span>{connectors.length}</span>
                </summary>
                {connectors.length ? (
                  <div className={s.chips}>
                    {connectors.map((item) => (
                      <span key={item}>{item}</span>
                    ))}
                  </div>
                ) : (
                  <p>Reliez vos idées avec des connecteurs naturels.</p>
                )}
              </details>
              {draft.snapshots.length > 0 && (
                <details className={s.connectorDetails}>
                  <summary>
                    Brouillons précédents <span>{draft.snapshots.length}</span>
                  </summary>
                  {draft.snapshots.map((item, index) => (
                    <div className={s.snapshot} key={index}>
                      <span>
                        {date(item.createdAt)} · {wordCount(item.text)} mots
                      </span>
                      <button
                        className={s.textButton}
                        onClick={() => void useText(item.text)}
                      >
                        Restaurer
                      </button>
                    </div>
                  ))}
                </details>
              )}
              <footer className={s.submitArea}>
                {manualPrompt && (
                  <ManualExchange
                    prompt={manualPrompt}
                    response={manualResponse}
                    setResponse={setManualResponse}
                  />
                )}
                {embedded ? (
                  <button
                    type="button"
                    className={s.primary}
                    disabled={
                      busy ||
                      !ready ||
                      !draft.loaded ||
                      draft.text.trim().length < 20 ||
                      Boolean(manualPrompt && !manualResponse)
                    }
                    onClick={() => void evaluate()}
                  >
                    <Sparkles size={18} />
                    {busy
                      ? "Évaluation en cours…"
                      : manualResponse
                        ? "Valider l’évaluation"
                        : examTask
                          ? "Évaluer mon texte"
                          : "Évaluer l’activité"}
                    <ArrowRight size={17} />
                  </button>
                ) : (
                  <button
                    className={s.primary}
                    disabled={
                      busy ||
                      !ready ||
                      !draft.loaded ||
                      draft.text.trim().length < 20 ||
                      Boolean(manualPrompt && !manualResponse)
                    }
                    onClick={() => void evaluate()}
                  >
                    <Sparkles size={19} />
                    {busy
                      ? "Évaluation en cours…"
                      : manualResponse
                        ? "Valider et enregistrer"
                        : current?.userText.trim() === draft.text.trim()
                          ? "Revoir l’évaluation enregistrée"
                          : "Évaluer mon texte"}
                    <ArrowRight size={18} />
                  </button>
                )}
                <p>
                  {busy
                    ? "Votre texte envoyé est figé. Vous pouvez continuer à écrire pendant l’évaluation."
                    : "Un bilan expliqué, des corrections précises et des pistes pour réécrire."}
                </p>
                <small>
                  Votre consigne et votre texte sont envoyés à la connexion IA
                  choisie uniquement pour une nouvelle évaluation. Résultat
                  pédagogique, non officiel.
                </small>
              </footer>
            </section>
          </>
        ) : result && current ? (
          <section className={s.evaluationCard}>
            <div className={s.evaluationToolbar}>
              <button className={s.textButton} onClick={() => setView("write")}>
                <ArrowLeft size={17} /> Retour à mon brouillon
              </button>
              <span>Texte envoyé · {date(current.submittedAt)}</span>
            </div>
            {current.userText !== draft.text && (
              <p className={s.contextNote}>
                Ce bilan concerne votre version envoyée. Votre brouillon actuel
                reste enregistré séparément.
              </p>
            )}
            {embedded && !examTask ? (
              <ActivityWritingEvaluation
                result={result}
                sourceText={current.userText}
                onUse={(text) => void useText(text)}
              />
            ) : (
              <WritingEvaluation
                key={current.id}
                result={result}
                sourceText={current.userText}
                onUse={(text) => void useText(text)}
                onEvaluate={(text) => void evaluate(text)}
                busy={busy}
              />
            )}
            <details className={s.reevaluate}>
              <summary>
                Demander une nouvelle évaluation de ce même texte
              </summary>
              <p>
                Cette action utilise votre connexion IA et conserve l’évaluation
                précédente.
              </p>
              <button
                className={s.secondary}
                disabled={busy}
                onClick={() => void evaluate(current.userText, true)}
              >
                Réévaluer avec l’IA
              </button>
            </details>
            {manualPrompt && (
              <div className={s.submitArea}>
                <ManualExchange
                  prompt={manualPrompt}
                  response={manualResponse}
                  setResponse={setManualResponse}
                />
                <button
                  className={s.primary}
                  disabled={busy || !manualResponse.trim()}
                  onClick={() => void evaluate()}
                >
                  Valider et enregistrer
                </button>
              </div>
            )}
          </section>
        ) : null}
      </div>
      {!embedded && (
        <section
          ref={historyTop}
          className={s.history}
          aria-labelledby="writing-history-heading"
        >
          <header className={s.historyHeader}>
            <div>
              <span className={s.eyebrow}>
                Votre progression · cet exercice
              </span>
              <h2 id="writing-history-heading">Historique de vos essais</h2>
              <p>
                Retrouvez chaque version et sa correction, sans nouvelle
                génération.
              </p>
            </div>
            <span className={s.countBadge}>
              {count} essai{count !== 1 ? "s" : ""}
            </span>
          </header>
          {count === 0 ? (
            <div className={s.emptyHistory}>
              <Clock3 size={26} />
              <h3>Votre premier essai commence ici</h3>
              <p>
                Après l’évaluation, votre texte et son bilan apparaîtront dans
                cet espace.
              </p>
            </div>
          ) : (
            <>
              {attempts.length > 1 && (
                <div className={s.compareToolbar}>
                  <span>
                    Sélectionnez deux essais pour voir ce qui a changé.
                  </span>
                  <button
                    className={s.secondary}
                    disabled={selected.length !== 2}
                    onClick={() => setCompare((value) => !value)}
                  >
                    <GitCompareArrows size={17} />
                    {compare
                      ? "Fermer la comparaison"
                      : `Comparer${selected.length ? ` (${selected.length}/2)` : ""}`}
                  </button>
                </div>
              )}
              {compare && comparisons.length === 2 && (
                <Comparison
                  attempts={comparisons}
                  onClose={() => setCompare(false)}
                />
              )}
              <div className={s.attemptList}>
                {attempts.map((attempt, index) => {
                  const feedback = readEvaluation(attempt.feedbackJson),
                    isOpen = expanded === attempt.id;
                  return (
                    <article
                      className={`${s.attempt} ${isOpen ? s.attemptOpen : ""}`}
                      key={attempt.id}
                    >
                      <div className={s.attemptHeader}>
                        <label className={s.compareCheck}>
                          <input
                            type="checkbox"
                            aria-label={`Comparer l’essai ${count - index}`}
                            checked={selected.includes(attempt.id)}
                            disabled={
                              !selected.includes(attempt.id) &&
                              selected.length === 2
                            }
                            onChange={(event) => {
                              setSelected((items) =>
                                event.target.checked
                                  ? [...items, attempt.id]
                                  : items.filter((id) => id !== attempt.id),
                              );
                              setCompare(false);
                            }}
                          />
                        </label>
                        <button
                          className={s.attemptToggle}
                          aria-expanded={isOpen}
                          aria-controls={`attempt-${attempt.id}`}
                          onClick={() =>
                            setExpanded(isOpen ? null : attempt.id)
                          }
                        >
                          <span className={s.attemptNumber}>
                            {String(count - index).padStart(2, "0")}
                          </span>
                          <span className={s.attemptMeta}>
                            <strong>{date(attempt.submittedAt)}</strong>
                            <span>
                              {attempt.wordCount} mots <i /> Niveau estimé{" "}
                              {attempt.estimatedCefr}
                              {feedback?.schemaVersion !== 2 && (
                                <small>Ancien barème</small>
                              )}
                            </span>
                          </span>
                          <span className={s.attemptScore}>
                            {feedback ? evaluationScore(feedback) : "—"}
                            <small>/100</small>
                          </span>
                          <ChevronDown
                            size={20}
                            className={isOpen ? s.rotated : ""}
                          />
                        </button>
                        <button
                          className={s.deleteButton}
                          aria-label={`Supprimer l’essai ${count - index}`}
                          disabled={busy}
                          onClick={() => void deleteAttempt(attempt)}
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                      {isOpen && (
                        <div
                          className={s.attemptBody}
                          id={`attempt-${attempt.id}`}
                        >
                          <div className={s.savedAttemptNote}>
                            <span>
                              <Check size={16} /> Essai enregistré · votre texte
                              original est conservé
                            </span>
                            <button
                              className={s.textButton}
                              disabled={busy}
                              onClick={() => void useText(attempt.userText)}
                            >
                              <Pencil size={16} /> Reprendre ce texte
                            </button>
                          </div>
                          {feedback ? (
                            <WritingEvaluation
                              result={feedback}
                              sourceText={attempt.userText}
                              onUse={(text) => void useText(text)}
                              busy={busy}
                            />
                          ) : (
                            <>
                              <p className={s.warning}>
                                Le bilan de cet ancien essai ne peut pas être
                                affiché. Votre texte reste disponible.
                              </p>
                              <div className={s.annotatedText}>
                                {attempt.userText}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
              {attempts.length < count && (
                <button
                  className={s.loadMore}
                  disabled={loadingHistory}
                  onClick={() =>
                    void fetchHistory(true).catch((cause) =>
                      setError(cause.message),
                    )
                  }
                >
                  {loadingHistory
                    ? "Chargement…"
                    : `Afficher les essais précédents (${count - attempts.length})`}
                </button>
              )}
            </>
          )}
          <button
            className={s.textButton}
            disabled={loadingHistory}
            onClick={() =>
              void fetchHistory().catch((cause) => setError(cause.message))
            }
          >
            Actualiser l’historique
          </button>
        </section>
      )}
      {confirmDialog}
    </div>
  );
}
function Comparison({
  attempts,
  onClose,
}: {
  attempts: Attempt[];
  onClose: () => void;
}) {
  const [before, after] = attempts,
    oldResult = readEvaluation(before.feedbackJson),
    newResult = readEvaluation(after.feedbackJson);
  return (
    <section className={s.comparison}>
      <div className={s.sectionHeading}>
        <h3>Ce qui a changé</h3>
        <button
          className={s.iconButton}
          aria-label="Fermer la comparaison"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <p>
        {date(before.submittedAt)} → {date(after.submittedAt)}
      </p>
      <p>
        {after.wordCount - before.wordCount >= 0 ? "+" : ""}
        {after.wordCount - before.wordCount} mots · Comparaison locale, sans IA
      </p>
      {oldResult?.criteria && newResult?.criteria ? (
        <div className={s.comparisonScores}>
          {criterionKeys.map((key) => {
            const delta =
              newResult.criteria![key].score - oldResult.criteria![key].score;
            return (
              <span key={key}>
                {criterionLabels[key]}
                <strong>
                  {delta > 0 ? "+" : ""}
                  {delta}/20
                </strong>
              </span>
            );
          })}
        </div>
      ) : (
        <p className={s.helpText}>
          Les scores des anciens et nouveaux barèmes ne sont pas directement
          comparables.
        </p>
      )}
      <p className={s.diffLegend}>
        <del>Passage retiré</del>
        <ins>Passage ajouté</ins>
      </p>
      <div className={s.diff}>
        {textDiff(before.userText, after.userText).map((part, index) =>
          part.kind === "removed" ? (
            <del key={index}>{part.text}</del>
          ) : part.kind === "added" ? (
            <ins key={index}>{part.text}</ins>
          ) : (
            <span key={index}>{part.text}</span>
          ),
        )}
      </div>
    </section>
  );
}
