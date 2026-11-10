"use client";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import { useEffect, useRef, useState } from "react";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import RingMeter from "@/components/ui/RingMeter";
import Popover from "@/components/ui/Popover";
import {
  AiIcon,
  BackIcon,
  CloseIcon,
  CompareIcon,
  ConnectorIcon,
  DeleteIcon,
  DisclosureIcon,
  EditIcon,
  ExamIcon,
  HistoryIcon,
  LevelIcon,
  RefreshIcon,
  ReportIcon,
  RestartIcon,
  SaveIcon,
  SelectedIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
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
import w from "./WritingWorkshop.module.css";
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
  const goal = task.maxWords || task.minWords || task.suggestedWords;
  const evaluateLabel = busy
    ? "Évaluation en cours…"
    : manualResponse
      ? embedded
        ? "Valider l’évaluation"
        : "Valider et enregistrer"
      : embedded
        ? examTask
          ? "Évaluer mon texte"
          : "Évaluer l’activité"
        : current?.userText.trim() === draft.text.trim()
          ? "Revoir l’évaluation enregistrée"
          : "Évaluer mon texte";
  return (
    <div className={`${w.workshop} ${embedded ? w.embedded : ""}`} data-writing-workshop>
      {!embedded && <PageWash skill="writing" />}
      {!embedded && (
        <header className={`${w.head} motion-enter`}>
          <ControlLink
            href="/writing"
            variant="quiet"
            size="row"
            icon={<BackIcon size={iconSize.md} />}
            className={w.back}
            onClick={() => void draft.save().catch(() => {})}
          >
            Tous les exercices
          </ControlLink>
          <div className={w.titleRow}>
            <SkillMark skill="writing" size="lg" />
            <div className={w.titles}>
              <h1 className={t.pageTitle}>{task.title}</h1>
              <div className={w.facts}>
                <span className={t.meta}>
                  <ExamIcon size={iconSize.sm} aria-hidden="true" />
                  {task.examType === "general"
                    ? "Français général"
                    : task.examType.toUpperCase()}
                </span>
                <span className={t.meta}>
                  <LevelIcon size={iconSize.sm} aria-hidden="true" />
                  Niveau {task.targetCefr}
                </span>
                <span className={t.meta}>
                  <EditIcon size={iconSize.sm} aria-hidden="true" />
                  {target}
                </span>
                <SurfaceButton
                  className={`${t.meta} ${w.factLink}`}
                  onClick={() =>
                    historyTop.current?.scrollIntoView({ behavior: "smooth" })
                  }
                >
                  <HistoryIcon size={iconSize.sm} aria-hidden="true" />
                  {count} essai{count !== 1 ? "s" : ""}
                </SurfaceButton>
              </div>
            </div>
          </div>
        </header>
      )}
      <div className={w.modeBar}>
        <Tabs
          label="Espace de rédaction"
          idPrefix="writing-view"
          size="row"
          value={view}
          onChange={setView}
          items={[
            { id: "write", label: "Rédiger", icon: <EditIcon size={iconSize.md} /> },
            {
              id: "evaluation",
              label: "Mon évaluation",
              icon: <ReportIcon size={iconSize.md} />,
              disabled: !result,
            },
          ]}
        />
        <span className={`${t.meta} ${w.saved}`}>
          <SaveIcon size={iconSize.sm} aria-hidden="true" />
          {draft.status}
        </span>
      </div>
      {error && (
        <p role="alert" className={`${t.meta} ${w.problem}`}>
          <WarningIcon size={iconSize.md} aria-hidden="true" />
          {error}
        </p>
      )}
      {draft.error && (
        <div className={w.problemRow} role="alert">
          <p className={`${t.meta} ${w.problem}`}>
            <WarningIcon size={iconSize.md} aria-hidden="true" />
            {draft.error}
          </p>
          {draft.conflict ? (
            <div className={w.actions}>
              <ControlButton
                size="row"
                icon={<RefreshIcon size={iconSize.md} />}
                onClick={() =>
                  void draft
                    .resolveConflict(false)
                    .catch((cause) => setError(cause.message))
                }
              >
                Recharger la version enregistrée
              </ControlButton>
              <ControlButton
                size="row"
                icon={<SaveIcon size={iconSize.md} />}
                onClick={() =>
                  void draft
                    .resolveConflict(true)
                    .catch((cause) => setError(cause.message))
                }
              >
                Conserver ma copie locale
              </ControlButton>
            </div>
          ) : (
            <ControlButton
              size="row"
              icon={<RefreshIcon size={iconSize.md} />}
              onClick={() =>
                draft.loaded
                  ? void draft.save().catch(() => {})
                  : window.location.reload()
              }
            >
              Réessayer
            </ControlButton>
          )}
        </div>
      )}
      {draft.recovery !== null && (
        <Surface as="div" material="panel" padding="none" className={`${w.recovery} motion-unfold`}>
          <div className={w.recoveryText}>
            <strong className={t.body}>Une copie locale différente est disponible</strong>
            <span className={t.meta}>
              Vous pouvez la récupérer ; la version actuelle sera conservée dans
              les brouillons précédents.
            </span>
          </div>
          <ControlButton
            size="row"
            icon={<RestartIcon size={iconSize.md} />}
            onClick={() => void useText(draft.recovery!)}
          >
            Récupérer
          </ControlButton>
          <ControlButton
            variant="icon"
            size="row"
            tooltip="Ignorer la copie locale"
            aria-label="Ignorer la copie locale"
            onClick={draft.dismissRecovery}
          >
            <CloseIcon size={iconSize.md} />
          </ControlButton>
        </Surface>
      )}
      <div
        ref={evaluationTop}
        className={
          view === "write"
            ? `${w.workbench} ${assistanceHidden && !activityBrief ? w.single : ""}`
            : w.evaluationOnly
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
            <Surface
              as="section"
              material="panel"
              padding="none"
              className={`${w.writing} motion-enter`}
              ref={accentScope}
              aria-label="Rédiger votre réponse"
            >
              <header className={w.writingHead}>
                <h2 className={t.panelTitle}>Votre réponse</h2>
                <span className={t.meta}>Un premier jet, puis une version plus juste.</span>
              </header>
              {current && (
                <div className={w.previous}>
                  <span className={t.meta}>
                    <SelectedIcon size={iconSize.md} aria-hidden="true" />
                    {current.userText.trim() === draft.text.trim()
                      ? "La correction de ce texte est disponible."
                      : "Votre précédent essai et sa correction sont conservés."}
                  </span>
                  <ControlButton
                    variant="quiet"
                    size="row"
                    icon={<ReportIcon size={iconSize.md} />}
                    onClick={() => setView("evaluation")}
                  >
                    Revoir
                  </ControlButton>
                </div>
              )}
              <div className={w.paper}>
              <label className={w.editorLabel}>
                <span className={w.srOnly}>Votre réponse</span>
                <textarea
                  ref={editor}
                  aria-label="Votre réponse"
                  className={w.editor}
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
              <div className={w.accents}>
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
                  look="workshop"
                  disabled={!draft.loaded || busy}
                  onInsert={(value) => {
                    draft.setText(value);
                    setManualPrompt("");
                    setManualResponse("");
                  }}
                />
              </div>
              </div>
              <div className={w.connectorLine} aria-live="polite">
                <span className={`${t.meta} ${w.connectorLabel}`}>
                  <ConnectorIcon size={iconSize.sm} aria-hidden="true" />
                  Connecteurs repérés
                </span>
                {connectors.length ? (
                  <ul className={w.connectors}>
                    {connectors.map((item) => (
                      <li key={item.toLowerCase()} className={`${t.meta} motion-mark`}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <span className={t.meta}>aucun pour l’instant · reliez vos idées avec des connecteurs naturels</span>
                )}
              </div>
              <div className={w.bar}>
                <div className={w.length} data-out={outOfRange || undefined}>
                  <RingMeter
                    share={goal ? words / goal : 0}
                    tone="writing"
                    className={w.lengthRing}
                  >
                    <span className={w.lengthWords}>{words}</span>
                  </RingMeter>
                  <span className={w.lengthText}>
                    <span className={t.body}>
                      <strong>{words}</strong> mots
                    </span>
                    <span className={t.meta}>
                      {outOfRange && words > 0
                        ? task.maxWords && words > task.maxWords
                          ? `au-delà de ${target}`
                          : `${target} attendus`
                        : `${target} attendus`}
                    </span>
                  </span>
                  <progress
                    className={w.srOnly}
                    aria-label="Longueur du texte"
                    value={Math.min(words, Math.max(words, goal))}
                    max={Math.max(words, goal)}
                  />
                </div>
                <ControlGroup aria-label="Outils du brouillon" className={w.barTools}>
                  <span className={`${t.meta} ${w.saved}`} title={draft.status}>
                    <SaveIcon size={iconSize.sm} aria-hidden="true" />
                    <span className={w.savedText}>{draft.status}</span>
                  </span>
                  {draft.snapshots.length > 0 && (
                    <Popover
                      label="Brouillons précédents"
                      className={w.drafts}
                      trigger={(props) => (
                        <ControlButton
                          {...props}
                          variant="icon"
                          tooltip={`Brouillons précédents (${draft.snapshots.length})`}
                          aria-label={`Brouillons précédents (${draft.snapshots.length})`}
                        >
                          <HistoryIcon size={iconSize.md} />
                        </ControlButton>
                      )}
                    >
                      {(close) => (
                        <>
                          <strong className={t.label}>Brouillons précédents</strong>
                          <ul className={w.snapshots}>
                            {draft.snapshots.map((item, index) => (
                              <li className={w.snapshot} key={index}>
                                <span className={t.meta}>
                                  {date(item.createdAt)} · {wordCount(item.text)} mots
                                </span>
                                <ControlButton
                                  variant="quiet"
                                  size="row"
                                  icon={<RestartIcon size={iconSize.md} />}
                                  onClick={() => {
                                    close();
                                    void useText(item.text);
                                  }}
                                >
                                  Restaurer
                                </ControlButton>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </Popover>
                  )}
                </ControlGroup>
              </div>
              <footer className={w.submit}>
                {manualPrompt && (
                  <ManualExchange
                    prompt={manualPrompt}
                    response={manualResponse}
                    setResponse={setManualResponse}
                  />
                )}
                <ControlButton
                  variant="primary"
                  size="comfortable"
                  className={w.evaluate}
                  icon={<AiIcon size={iconSize.md} />}
                  disabled={
                    busy ||
                    !ready ||
                    !draft.loaded ||
                    draft.text.trim().length < 20 ||
                    Boolean(manualPrompt && !manualResponse)
                  }
                  onClick={() => void evaluate()}
                >
                  {evaluateLabel}
                </ControlButton>
                <span className={t.meta}>
                  {busy
                    ? "Votre texte envoyé est figé. Vous pouvez continuer à écrire pendant l’évaluation."
                    : "Un bilan expliqué, des corrections précises et des pistes pour réécrire."}
                </span>
                <span className={`${t.meta} ${w.fine}`}>
                  Votre consigne et votre texte sont envoyés à la connexion IA
                  choisie uniquement pour une nouvelle évaluation. Résultat
                  pédagogique, non officiel.
                </span>
              </footer>
            </Surface>
          </>
        ) : result && current ? (
          <Surface
            as="section"
            material="panel"
            padding="none"
            className={`${w.evaluation} motion-enter`}
            aria-label="Mon évaluation"
          >
            <div className={w.evaluationBar}>
              <ControlButton
                variant="quiet"
                size="row"
                icon={<BackIcon size={iconSize.md} />}
                onClick={() => setView("write")}
              >
                Retour à mon brouillon
              </ControlButton>
              <span className={t.meta}>Texte envoyé · {date(current.submittedAt)}</span>
            </div>
            {current.userText !== draft.text && (
              <p className={`${t.meta} ${w.contextNote}`}>
                Ce bilan concerne votre version envoyée. Votre brouillon actuel
                reste enregistré séparément.
              </p>
            )}
            <div className={w.evaluationBody}>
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
            </div>
            <details className={`${w.fold} ${w.reevaluate}`}>
              <summary>
                <AiIcon size={iconSize.md} aria-hidden="true" />
                <span className={t.body}>Demander une nouvelle évaluation de ce même texte</span>
                <DisclosureIcon size={iconSize.md} className={w.foldArrow} aria-hidden="true" />
              </summary>
              <div className={`${w.foldBody} motion-unfold`}>
                <span className={t.meta}>
                  Cette action utilise votre connexion IA et conserve l’évaluation
                  précédente.
                </span>
                <ControlButton
                  size="row"
                  icon={<AiIcon size={iconSize.md} />}
                  disabled={busy}
                  onClick={() => void evaluate(current.userText, true)}
                >
                  Réévaluer avec l’IA
                </ControlButton>
              </div>
            </details>
            {manualPrompt && (
              <div className={w.submit}>
                <ManualExchange
                  prompt={manualPrompt}
                  response={manualResponse}
                  setResponse={setManualResponse}
                />
                <ControlButton
                  variant="primary"
                  size="comfortable"
                  className={w.evaluate}
                  icon={<SaveIcon size={iconSize.md} />}
                  disabled={busy || !manualResponse.trim()}
                  onClick={() => void evaluate()}
                >
                  Valider et enregistrer
                </ControlButton>
              </div>
            )}
          </Surface>
        ) : null}
      </div>
      {!embedded && (
        <Surface
          as="section"
          material="panel"
          padding="none"
          ref={historyTop}
          className={`${w.history} motion-enter`}
          aria-labelledby="writing-history-heading"
        >
          <header className={w.historyHead}>
            <div className={w.historyTitles}>
              <h2 id="writing-history-heading" className={t.panelTitle}>
                Historique de vos essais
              </h2>
              <span className={t.meta}>
                Retrouvez chaque version et sa correction, sans nouvelle
                génération.
              </span>
            </div>
            <ControlGroup aria-label="Outils de l’historique">
              {attempts.length > 1 && (
                <ControlButton
                  variant="icon"
                  tooltip={
                    compare
                      ? "Fermer la comparaison"
                      : selected.length === 2
                        ? "Comparer les deux essais choisis"
                        : "Choisissez deux essais à comparer"
                  }
                  aria-label={
                    compare
                      ? "Fermer la comparaison"
                      : `Comparer${selected.length ? ` (${selected.length}/2)` : ""}`
                  }
                  aria-pressed={compare}
                  disabled={selected.length !== 2}
                  onClick={() => setCompare((value) => !value)}
                >
                  <CompareIcon size={iconSize.md} />
                </ControlButton>
              )}
              <ControlButton
                variant="icon"
                tooltip="Actualiser l’historique"
                aria-label="Actualiser l’historique"
                disabled={loadingHistory}
                onClick={() =>
                  void fetchHistory().catch((cause) => setError(cause.message))
                }
              >
                <RefreshIcon size={iconSize.md} />
              </ControlButton>
            </ControlGroup>
          </header>
          {count === 0 ? (
            <div className={w.empty}>
              <HistoryIcon size={iconSize.xl} aria-hidden="true" />
              <h3 className={t.body}>Votre premier essai commence ici</h3>
              <span className={t.meta}>
                Après l’évaluation, votre texte et son bilan apparaîtront dans
                cet espace.
              </span>
            </div>
          ) : (
            <>
              {attempts.length > 1 && (
                <span className={`${t.meta} ${w.compareHint}`}>
                  {selected.length === 2
                    ? "Deux essais choisis : comparez-les avec le bouton en haut."
                    : "Choisissez deux essais pour voir ce qui a changé."}
                </span>
              )}
              {compare && comparisons.length === 2 && (
                <Comparison
                  attempts={comparisons}
                  onClose={() => setCompare(false)}
                />
              )}
              <ol className={w.attempts}>
                {attempts.map((attempt, index) => {
                  const feedback = readEvaluation(attempt.feedbackJson),
                    isOpen = expanded === attempt.id,
                    score = feedback ? evaluationScore(feedback) : null,
                    chosen = selected.includes(attempt.id),
                    number = count - index;
                  return (
                    <li
                      className={`${w.attempt} motion-enter`}
                      style={{ "--motion-order": Math.min(index, 8) } as React.CSSProperties}
                      data-open={isOpen || undefined}
                      key={attempt.id}
                    >
                      <div className={w.attemptRow}>
                        {attempts.length > 1 && (
                          <ControlButton
                            variant="icon"
                            size="row"
                            className={w.pick}
                            tooltip={chosen ? `Retirer l’essai ${number} de la comparaison` : `Comparer l’essai ${number}`}
                            aria-label={`Comparer l’essai ${number}`}
                            aria-pressed={chosen}
                            disabled={!chosen && selected.length === 2}
                            onClick={() => {
                              setSelected((items) =>
                                chosen
                                  ? items.filter((id) => id !== attempt.id)
                                  : [...items, attempt.id],
                              );
                              setCompare(false);
                            }}
                          >
                            <SelectedIcon size={iconSize.md} />
                          </ControlButton>
                        )}
                        <SurfaceButton
                          className={w.attemptToggle}
                          aria-expanded={isOpen}
                          aria-controls={`attempt-${attempt.id}`}
                          onClick={() => setExpanded(isOpen ? null : attempt.id)}
                        >
                          <span className={w.attemptNumber}>
                            {String(number).padStart(2, "0")}
                          </span>
                          <span className={w.attemptMeta}>
                            <strong className={t.body}>{date(attempt.submittedAt)}</strong>
                            <span className={t.meta}>
                              {attempt.wordCount} mots · Niveau estimé{" "}
                              {attempt.estimatedCefr}
                              {feedback?.schemaVersion !== 2 && " · Ancien barème"}
                            </span>
                          </span>
                          <span className={w.attemptScore}>
                            {score !== null && (
                              <RingMeter share={score / 100} tone="writing" size="sm" />
                            )}
                            <span className={t.body}>
                              <strong>{score ?? "—"}</strong>
                              <span className={t.meta}>/100</span>
                            </span>
                          </span>
                          <DisclosureIcon size={iconSize.lg} className={w.attemptArrow} aria-hidden="true" />
                        </SurfaceButton>
                        <ControlButton
                          variant="icon"
                          size="row"
                          danger
                          className={w.attemptDelete}
                          tooltip={`Supprimer l’essai ${number}`}
                          aria-label={`Supprimer l’essai ${number}`}
                          disabled={busy}
                          onClick={() => void deleteAttempt(attempt)}
                        >
                          <DeleteIcon size={iconSize.md} />
                        </ControlButton>
                      </div>
                      {isOpen && (
                        <div
                          className={`${w.attemptBody} motion-unfold`}
                          id={`attempt-${attempt.id}`}
                        >
                          <div className={w.previous}>
                            <span className={t.meta}>
                              <SelectedIcon size={iconSize.md} aria-hidden="true" />
                              Essai enregistré · votre texte original est conservé
                            </span>
                            <ControlButton
                              variant="quiet"
                              size="row"
                              icon={<EditIcon size={iconSize.md} />}
                              disabled={busy}
                              onClick={() => void useText(attempt.userText)}
                            >
                              Reprendre ce texte
                            </ControlButton>
                          </div>
                          <div className={w.evaluationBody}>
                            {feedback ? (
                              <WritingEvaluation
                                result={feedback}
                                sourceText={attempt.userText}
                                onUse={(text) => void useText(text)}
                                busy={busy}
                              />
                            ) : (
                              <>
                                <p className={`${t.meta} ${w.problem}`}>
                                  Le bilan de cet ancien essai ne peut pas être
                                  affiché. Votre texte reste disponible.
                                </p>
                                <div className={w.plainCopy}>
                                  {attempt.userText}
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
              {attempts.length < count && (
                <ControlButton
                  size="row"
                  className={w.more}
                  icon={<HistoryIcon size={iconSize.md} />}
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
                </ControlButton>
              )}
            </>
          )}
        </Surface>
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
    <section className={`${w.comparison} motion-unfold`} aria-label="Ce qui a changé">
      <header className={w.comparisonHead}>
        <div className={w.historyTitles}>
          <h3 className={t.body}>Ce qui a changé</h3>
          <span className={t.meta}>
            {date(before.submittedAt)} → {date(after.submittedAt)} ·{" "}
            {after.wordCount - before.wordCount >= 0 ? "+" : ""}
            {after.wordCount - before.wordCount} mots · Comparaison locale, sans IA
          </span>
        </div>
        <ControlButton
          variant="icon"
          size="row"
          tooltip="Fermer la comparaison"
          aria-label="Fermer la comparaison"
          onClick={onClose}
        >
          <CloseIcon size={iconSize.md} />
        </ControlButton>
      </header>
      {oldResult?.criteria && newResult?.criteria ? (
        <ul className={w.deltas}>
          {criterionKeys.map((key) => {
            const delta =
              newResult.criteria![key].score - oldResult.criteria![key].score;
            return (
              <li key={key}>
                <span className={t.meta}>{criterionLabels[key]}</span>
                <strong className={t.body} data-trend={delta > 0 ? "up" : delta < 0 ? "down" : undefined}>
                  {delta > 0 ? "+" : ""}
                  {delta}/20
                </strong>
              </li>
            );
          })}
        </ul>
      ) : (
        <span className={t.meta}>
          Les scores des anciens et nouveaux barèmes ne sont pas directement
          comparables.
        </span>
      )}
      <p className={`${t.meta} ${w.diffLegend}`}>
        <del>Passage retiré</del>
        <ins>Passage ajouté</ins>
      </p>
      <div className={`${t.body} ${w.diff}`}>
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
