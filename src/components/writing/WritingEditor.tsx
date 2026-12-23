// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import { useEffect, useRef, useState } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import { AiIcon, BackIcon, CorrectIcon, EditIcon, HistoryIcon, LoadingIcon, RatingIcon, RefreshIcon, RestartIcon, SaveIcon, TaskIcon, TrendUpIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import type { WritingPrompt } from "@prisma/client-frenchprep-v4";
import { wordCount } from "@/lib/schemas";
import { readEvaluation } from "@/lib/writing/evaluation";
import type { AssistAction } from "@/lib/writing/assistance";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ActivityWritingEvaluation from "@/components/flashcards/ActivityWritingEvaluation";
import { ManualExchange } from "../ui";
import WritingPaper from "./WritingPaper";
import WritingEvaluation from "./WritingEvaluation";
import WritingCopy from "./WritingCopy";
import Aid, { AID_DOORS } from "./panel/Aids";
import Brief, { useBrief, useTicks } from "./panel/Brief";
import Tries, { when } from "./panel/Tries";
import { Sides, type Door } from "./panel/parts";
import { AID_ACTIONS, useWritingAids } from "./useWritingAids";
import { useWritingDraft } from "./useWritingDraft";
import { useCopyPractice } from "./useCopyPractice";
import s from "./WritingEditor.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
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
/** In a practice, the aids go by what they give there. */
const PRACTICE_NAMES: Partial<Record<AssistAction, string>> = { ideas: "Pistes", outline: "Étapes" };

/**
 * The writing workshop (redrawn 23 Dec 2026), at /writing, in lessons and inside the activities: your text
 * on the left, one panel on the right with the consigne and its four aids; then « Mon évaluation », on
 * the same two sides. Every draft, evaluation and try is kept.
 */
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
    [door, setDoor] = useState<"brief" | AssistAction>("brief"),
    [toTries, setToTries] = useState(0),
    [loadingHistory, setLoadingHistory] = useState(false),
    [manualPrompt, setManualPrompt] = useState(""),
    [manualResponse, setManualResponse] = useState("");
  const copy = useCopyPractice(task.id);
  const editor = useRef<HTMLTextAreaElement>(null),
    top = useRef<HTMLDivElement>(null),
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
  const target = task.minWords
    ? `${task.minWords}${task.maxWords ? `–${task.maxWords}` : "+"} mots`
    : `Environ ${task.suggestedWords} mots`;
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
      copy.close();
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
          "Évaluation enregistrée. La liste des essais n’a pas pu être actualisée ; réessayez dans « Essais ».",
        );
      }
      requestAnimationFrame(() =>
        top.current?.scrollIntoView({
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
      if (current?.id === attempt.id) {
        const next = attempts.find((item) => item.id !== attempt.id) ?? null;
        setCurrent(next);
        if (!next) setView("write");
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Suppression impossible.",
      );
    }
  }
  const brief = useBrief(task, documents), { ticks, tick } = useTicks(task.id);
  const practice = embedded && !examTask;
  const helped = !assistanceHidden;
  const aids = useWritingAids({ promptId: task.id, text: draft.text, provider, activityMode: embedded, off: !helped });
  const ticked = ticks.filter((index) => index < brief.points.length).length;
  const doors: Door<"brief" | AssistAction>[] = [
    ...(helped || activityBrief ? [{ id: "brief" as const, name: "Consigne", tone: "var(--skill-writing)", Icon: TaskIcon, ...(ticked && !activityBrief ? { badge: ticked === brief.points.length ? <CorrectIcon size={iconSize.sm} aria-hidden="true" /> : `${ticked}/${brief.points.length}`, badgeName: `${ticked} points sur ${brief.points.length}` } : {}) }] : []),
    ...(helped ? AID_ACTIONS.map((id) => ({ id, ...AID_DOORS[id], name: (practice && PRACTICE_NAMES[id]) || AID_DOORS[id].name, empty: aids.loaded && !aids.version(id), making: aids.making.includes(id) })) : []),
  ];
  const shownDoor = doors.some((one) => one.id === door) ? door : "brief";
  const same = current?.userText.trim() === draft.text.trim();
  const evaluateLabel = busy
    ? "Lecture…"
    : manualResponse
      ? embedded ? "Valider l’évaluation" : "Valider et enregistrer"
      : embedded ? (examTask ? "Évaluer mon texte" : "Évaluer l’activité") : same ? "Revoir l’évaluation enregistrée" : "Évaluer mon texte";
  const least = task.minWords ?? task.suggestedWords;
  const manual = manualPrompt && <ManualExchange prompt={manualPrompt} response={manualResponse} setResponse={setManualResponse} />;
  const tries = current && (
    <Tries
      attempts={attempts}
      total={count}
      current={current.id}
      busy={busy}
      loading={loadingHistory}
      onShow={(attempt) => { setCurrent(attempt); setToTries((now) => now + 1); }}
      onUse={(text) => void useText(text)}
      onDelete={(attempt) => void deleteAttempt(attempt)}
      onMore={() => void fetchHistory(true).catch((cause) => setError(cause.message))}
      onRefresh={() => void fetchHistory().catch((cause) => setError(cause.message))}
      onAgain={() => void evaluate(current.userText, true)}
    />
  );
  return (
    <div className={s.workshop} data-writing-workshop ref={top}>
      {!embedded && <PageWash skill="writing" />}
      {!embedded && (
        <header className={`${s.head} motion-enter`}>
          <ControlLink href="/writing" variant="icon" size="row" tooltip="Tous les exercices" onClick={() => void draft.save().catch(() => {})}><BackIcon {...md} /></ControlLink>
          <i><EditIcon size={iconSize.lg} aria-hidden="true" /></i>
          <div>
            <h1>{task.title}</h1>
            <p>{task.examType === "general" ? "Français général" : task.examType.toUpperCase()} · Niveau {task.targetCefr} · {task.minWords ? `${least}${task.maxWords ? ` à ${task.maxWords}` : " au moins"}` : `environ ${least}`} mots</p>
          </div>
          {count > 0 && <ControlButton size="row" icon={<TrendUpIcon {...md} />} onClick={() => { setCurrent((now) => now ?? attempts[0] ?? null); setToTries((now) => now + 1); setView("evaluation"); }}>{count} essai{count > 1 ? "s" : ""}</ControlButton>}
        </header>
      )}
      <div className={s.modes}>
        <Tabs
          label="Espace de rédaction"
          idPrefix="writing-view"
          size="row"
          value={view}
          onChange={(next) => { setToTries(0); setView(next); }}
          items={[
            { id: "write", label: "Rédiger", icon: <EditIcon {...md} /> },
            { id: "evaluation", label: "Mon évaluation", icon: <RatingIcon {...md} />, disabled: !current },
          ]}
        />
      </div>
      {error && <Notice text={error} />}
      {draft.error && (
        <Notice text={draft.error}>
          {draft.conflict ? (
            <>
              <ControlButton size="row" icon={<SaveIcon {...md} />} onClick={() => void draft.resolveConflict(true).catch((cause) => setError(cause.message))}>Conserver ma copie locale</ControlButton>
              <ControlButton variant="quiet" size="row" icon={<RefreshIcon {...md} />} onClick={() => void draft.resolveConflict(false).catch((cause) => setError(cause.message))}>Recharger la version enregistrée</ControlButton>
            </>
          ) : (
            <ControlButton size="row" icon={<RefreshIcon {...md} />} onClick={() => (draft.loaded ? void draft.save().catch(() => {}) : window.location.reload())}>Réessayer</ControlButton>
          )}
        </Notice>
      )}
      {draft.recovery !== null && (
        <Notice calm text="Une copie locale différente est disponible. La version actuelle restera dans les brouillons précédents.">
          <ControlButton size="row" icon={<RestartIcon {...md} />} onClick={() => void useText(draft.recovery!)}>Récupérer</ControlButton>
          <ControlButton variant="quiet" size="row" icon={<CorrectIcon {...md} />} onClick={draft.dismissRecovery}>Ignorer la copie locale</ControlButton>
        </Notice>
      )}
      {view === "write" ? (
        <Sides
          doors={doors}
          value={shownDoor}
          onPick={setDoor}
          label="Consigne et aides de rédaction"
          textLabel="Rédiger votre réponse"
          text={copy.practice ? <WritingCopy practice={copy.practice} onChange={copy.save} onClose={copy.close} editorRef={editor} /> : (
            <>
              <WritingPaper
                text={draft.text}
                disabled={!draft.loaded}
                onText={(value) => {
                  draft.setText(value);
                  setManualPrompt("");
                  setManualResponse("");
                }}
                editorRef={editor}
                placeholder={/^M(?:\.|onsieur)/.test(brief.to) ? "Monsieur," : /^M(?:me|adame|lle)/.test(brief.to) ? "Madame," : brief.to ? `Bonjour ${brief.to},` : undefined}
                minWords={task.minWords}
                maxWords={task.maxWords}
                suggestedWords={task.suggestedWords}
                suggestionsKey={`writing:${task.id}`}
                suggestionContext={{
                  title: (suggestionContext?.title || task.title).slice(0, 500),
                  instructions: [task.instructions, suggestionContext?.instructions].filter(Boolean).join("\n").slice(0, 4000),
                  focusItems: suggestionContext?.focusItems?.slice(0, 20).map((item) => item.slice(0, 180)),
                }}
                status={draft.status}
                tools={draft.snapshots.length > 0 && (
                  <Popover label="Brouillons précédents" trigger={(props) => <ControlButton {...props} variant="icon" size="row" tooltip={`Brouillons précédents (${draft.snapshots.length})`}><HistoryIcon {...md} /></ControlButton>}>
                    {(close) => (
                      <div className={s.drafts}>
                        <h3>Brouillons précédents</h3>
                        <ul>{draft.snapshots.map((item, index) => <li key={index}><SurfaceButton aria-label={`Restaurer le brouillon du ${when(item.createdAt)}`} onClick={() => { close(); void useText(item.text); }}><RestartIcon {...md} /><span><b>{when(item.createdAt)}</b>{wordCount(item.text)} mots</span></SurfaceButton></li>)}</ul>
                      </div>
                    )}
                  </Popover>
                )}
                action={
                  <ControlButton
                    variant="primary"
                    size="row"
                    className={s.main}
                    icon={busy ? <LoadingIcon {...md} /> : <AiIcon {...md} />}
                    disabled={busy || !ready || !draft.loaded || draft.text.trim().length < 20 || Boolean(manualPrompt && !manualResponse)}
                    onClick={() => void evaluate()}
                  >
                    {evaluateLabel}
                  </ControlButton>
                }
              />
              {manual}
              <p className={s.fine} role={busy ? "status" : undefined}>
                {busy ? "Votre texte envoyé est figé. Vous pouvez continuer à écrire pendant la lecture." : "Votre consigne et votre texte ne partent vers votre IA que pour l’évaluer."}
              </p>
            </>
          )}
        >
          {shownDoor === "brief" ? activityBrief ?? <Brief task={task} brief={brief} text={draft.text} ticks={ticks} tick={tick} /> : (
            <Aid
              id={shownDoor}
              name={doors.find((one) => one.id === shownDoor)!.name}
              aids={aids}
              ready={ready}
              text={draft.text}
              hideModel={!!copy.practice && copy.practice.mode !== "full"}
              onUse={(text) => void useText(text)}
              onCopy={(text) => {
                copy.start(text);
                requestAnimationFrame(() => {
                  editor.current?.focus({ preventScroll: true });
                  // The page to write on, wherever the panel stands.
                  editor.current?.closest("section")?.scrollIntoView({ block: "start", behavior: "smooth" });
                });
              }}
            />
          )}
        </Sides>
      ) : current ? (
        <>
          {current.userText !== draft.text && <Notice calm text="Ce bilan concerne la version envoyée. Votre brouillon actuel reste enregistré à part."><ControlButton size="row" icon={<BackIcon {...md} />} onClick={() => setView("write")}>Retour à mon brouillon</ControlButton></Notice>}
          {!result ? (
            <Sides doors={[{ id: "tries", name: "Essais", tone: "var(--skill-writing)", Icon: TrendUpIcon }]} value="tries" onPick={() => {}} label="Vos essais" textLabel="Votre texte" text={<><p role="status">Le bilan de cet ancien essai ne peut pas être affiché. Votre texte reste disponible.</p><p className={s.plain} lang="fr">{current.userText}</p></>}>{tries}</Sides>
          ) : practice ? (
            <section className={s.card} aria-label="Mon évaluation">
              <ActivityWritingEvaluation result={result} sourceText={current.userText} onUse={(text) => void useText(text)} />
              <ControlButton size="row" icon={<AiIcon {...md} />} disabled={busy} onClick={() => void evaluate(current.userText, true)}>Réévaluer avec l’IA</ControlButton>
            </section>
          ) : (
            <WritingEvaluation
              key={`${current.id}${toTries}`}
              startAt={toTries ? "tries" : "score"}
              result={result}
              sourceText={current.userText}
              onUse={(text) => void useText(text)}
              onEvaluate={(text) => void evaluate(text)}
              busy={busy}
              sent={`Envoyé le ${when(current.submittedAt)} · ${current.wordCount} mots`}
              tries={tries}
            />
          )}
          {manualPrompt && <div className={s.card}>{manual}<ControlButton variant="primary" size="row" className={s.main} icon={<SaveIcon {...md} />} disabled={busy || !manualResponse.trim()} onClick={() => void evaluate()}>Valider et enregistrer</ControlButton></div>}
        </>
      ) : null}
      {confirmDialog}
    </div>
  );
}
/** A word about your draft or an error, with what can be done about it. */
const Notice = ({ text, calm = false, children }: { text: string; calm?: boolean; children?: import("react").ReactNode }) => (
  <div className={`${s.notice} motion-unfold`} role={calm ? "status" : "alert"}><WarningIcon {...md} /><p>{text}</p>{children}</div>
);
