"use client";
import { useState } from "react";
import { BookPlus, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAIProvider } from "@/lib/use-ai-provider";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";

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
}: {
  word: string;
  context: string;
  existing?: boolean;
  disabled?: boolean;
  onAdd?: (word: string, context?: string) => Promise<void>;
  onSaved: (word: SavedWord) => void;
  onBusyChange?: (busy: boolean) => void;
  onErrorChange?: (error: string) => void;
  onQueued?: () => void;
}) {
  const { provider, ready } = useAIProvider();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  async function add(submit = false) {
    if (busy) return;
    setBusy(true);
    if (onAdd) onBusyChange?.(true);
    setError("");
    onErrorChange?.("");
    try {
      if (!onAdd && !submit) {
        await post("/api/vocabulary/queue", { query: word, contextSentence: context.slice(0, 2000), provider });
        window.dispatchEvent(new Event("frenchprep:word-queued"));
        onQueued?.();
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
      onSaved(result.word);
      window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
      router.refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Impossible de créer la fiche.";
      setError(msg);
      onErrorChange?.(msg);
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="word-collection-action"
        aria-label={existing ? "Compléter la fiche" : "Ajouter à ma collection"}
        title={existing ? "Compléter la fiche" : "Ajouter à ma collection"}
        disabled={!ready || disabled || busy}
        onClick={() => void add()}
      >
        {busy ? <Loader2 size={15} className="spin" /> : <BookPlus size={15} />}
        {busy
          ? onAdd ? "Création de la fiche…" : "Ajout à la file…"
          : existing
            ? "Compléter la fiche"
            : "Ajouter"}
      </button>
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
          <button
            type="button"
            className="button primary"
            disabled={!response || busy}
            onClick={() => void add(true)}
          >
            Créer la fiche
          </button>
        </div>
      )}
      {!onErrorChange && error && (
        <div className="word-collection-feedback">
          <ErrorMessage message={error} />
        </div>
      )}
    </>
  );
}
