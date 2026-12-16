// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";
import { useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import {
  iconSize,
  LoadingIcon,
  SavedWordIcon,
  SaveWordIcon,
} from "@/components/ui/icons";
import type { WordAddJob } from "@/lib/server/word-add-queue";
import { useRouter } from "next/navigation";
import { useAIProvider } from "@/lib/use-ai-provider";
import { ErrorMessage, ManualExchange, patch, post } from "@/components/ui";

type SavedWord = {
  id: string;
  french: string;
  english: string;
  detailsJson?: string;
  cefrLevel?: string;
};
export default function WordCollectionAction({
  word,
  context,
  existing = false,
  disabled = false,
  onAdd,
  onSaved,
  onBusyChange,
  onErrorChange,
  onQueued,
  keepOpen = false,
  pending = false,
  retryJobId,
  control = false,
}: {
  word: string;
  context: string;
  existing?: boolean;
  disabled?: boolean;
  onAdd?: (word: string, context?: string) => Promise<void>;
  onSaved: (word: SavedWord) => void;
  onBusyChange?: (busy: boolean) => void;
  onErrorChange?: (error: string) => void;
  onQueued?: (job: WordAddJob) => void;
  keepOpen?: boolean;
  pending?: boolean;
  retryJobId?: string;
  /** On a rebuilt screen: the shared labelled control instead of the word menu's row. */
  control?: boolean;
}) {
  const { provider, ready } = useAIProvider();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  async function add(submit = false) {
    if (busy || pending) return;
    setBusy(true);
    if (onAdd || keepOpen) onBusyChange?.(true);
    setError("");
    onErrorChange?.("");
    try {
      if (!onAdd && !submit) {
        const result = retryJobId
          ? await patch<{ jobs: WordAddJob[] }>("/api/vocabulary/queue", {
              id: retryJobId,
              action: "retry",
            })
          : await post<{ job: WordAddJob }>("/api/vocabulary/queue", {
              query: word,
              contextSentence: context.slice(0, 2000),
              provider,
            });
        const job =
          "job" in result
            ? result.job
            : result.jobs.find((item) => item.id === retryJobId);
        if (!job)
          throw new Error("La préparation n’a pas pu démarrer. Réessayez.");
        onQueued?.(job);
        window.dispatchEvent(
          new CustomEvent("frenchprep:word-queued", {
            detail: { inline: keepOpen },
          }),
        );
        return;
      }
      let result;
      if (onAdd && !submit) {
        await onAdd(word, context);
        const lookup = await fetch(
          `/api/vocabulary/search?query=${encodeURIComponent(word)}`,
        );
        if (!lookup.ok)
          throw new Error("Impossible de retrouver la fiche. Réessayez.");
        result = await lookup.json();
      } else {
        result = await post<{ word?: SavedWord; prompt?: string }>(
          "/api/vocabulary/search",
          {
            query: word,
            provider,
            requireFullDetails: true,
            contextSentence: context,
            response: submit ? response : undefined,
          },
        );
      }
      if (result.prompt) {
        setPrompt(result.prompt);
        return;
      }
      if (!result.word?.id)
        throw new Error("La fiche n’a pas été enregistrée. Réessayez.");
      setPrompt("");
      setResponse("");
      playSound("word-save");
      onSaved(result.word);
      window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
      if (!keepOpen) router.refresh();
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "Impossible de créer la fiche.";
      setError(msg);
      onErrorChange?.(msg);
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return (
    <>
      {control ? (
        <ControlButton
          size="comfortable"
          icon={busy || pending ? <LoadingIcon size={iconSize.md} className="spin" /> : <SavedWordIcon size={iconSize.md} />}
          disabled={!ready || disabled || busy || pending}
          data-word-save
          onClick={() => void add()}
        >
          {pending || busy ? "Préparation de la fiche…" : retryJobId ? "Réessayer" : existing ? "Compléter la fiche" : "Enregistrer le mot"}
        </ControlButton>
      ) : (
      <ControlButton
        size="comfortable"
        tinted
        className="word-collection-action"
        icon={
          busy || pending ? (
            <LoadingIcon size={iconSize.md} className="spin" />
          ) : (
            <SaveWordIcon size={iconSize.md} />
          )
        }
        aria-label={
          retryJobId
            ? "Réessayer la création de la fiche"
            : existing
              ? "Compléter la fiche"
              : "Ajouter à ma collection"
        }
        tooltip={
          retryJobId
            ? "Réessayer la création de la fiche"
            : existing
              ? "Compléter la fiche"
              : "Ajouter à ma collection"
        }
        disabled={!ready || disabled || busy || pending}
        onClick={() => void add()}
      >
        {pending
          ? "Fiche en préparation…"
          : busy
            ? onAdd
              ? "Création de la fiche…"
              : "Ajout à la file…"
            : retryJobId
              ? "Réessayer"
              : existing
                ? "Compléter la fiche"
                : "Ajouter"}
      </ControlButton>
      )}
      {!onBusyChange && busy && (
        <span className="word-collection-feedback" role="status">
          Préparation du sens, des exemples et de la grammaire…
        </span>
      )}
      {prompt && (
        <div className="word-collection-manual">
          <ManualExchange
            prompt={prompt}
            response={response}
            setResponse={setResponse}
          />
          <ControlButton
            size="comfortable"
            tinted
            icon={<SaveWordIcon size={iconSize.md} />}
            disabled={!response || busy}
            onClick={() => void add(true)}
          >
            Créer la fiche
          </ControlButton>
        </div>
      )}
      {!onErrorChange && error && (
        <div className="word-collection-feedback">
          <ErrorMessage message={error} report="Word card: save" />
        </div>
      )}
    </>
  );
}
