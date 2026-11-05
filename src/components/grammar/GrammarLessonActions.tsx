"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AiIcon, DeleteIcon, LoadingIcon, RefreshIcon } from "@/components/ui/icons";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";

export default function GrammarLessonActions({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const { provider } = useAIProvider();
  const [regenerating, setRegenerating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");

  async function regenerate(manualResponse?: string) {
    setRegenerating(true);
    setError("");
    try {
      const result = await post(`/api/grammar/${id}/regenerate`, { provider, response: manualResponse || undefined });
      if (result.prompt) setPrompt(result.prompt);
      else {
        setPrompt("");
        setResponse("");
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La régénération a échoué.");
    } finally {
      setRegenerating(false);
    }
  }

  async function removeLesson() {
    setDeleting(true);
    setError("");
    try {
      const result = await fetch("/api/library", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: [{ id, kind: "grammar", entity: "grammarLesson" }] }),
      });
      const payload = await result.json().catch(() => ({}));
      if (!result.ok) throw new Error(payload.error || "La suppression a échoué.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "La suppression a échoué.");
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  return formatQuotedNodes(<div className="grammar-card-actions">
    <button type="button" className="grammar-regenerate-action" disabled={regenerating || deleting} onClick={() => void regenerate()}><span className="grammar-ai-icon">{regenerating ? <LoadingIcon size={15} className="spin" /> : <AiIcon size={15} />}</span><span>{regenerating ? "Régénération…" : "Régénérer"}</span></button>
    {!confirmDelete ? <button type="button" className="grammar-delete-action" disabled={regenerating || deleting} onClick={() => { setConfirmDelete(true); setError(""); }}><DeleteIcon size={15} /><span>Supprimer</span></button> : <span className="grammar-delete-confirm"><span>Supprimer « {title} » ?</span><button type="button" disabled={deleting} onClick={() => void removeLesson()}>{deleting ? "Suppression…" : "Confirmer"}</button><button type="button" disabled={deleting} onClick={() => setConfirmDelete(false)}>Annuler</button></span>}
    {prompt && <div className="grammar-regenerate-panel"><div className="grammar-regenerate-panel-head"><RefreshIcon size={15} /><span>Créer une version mise à jour</span></div><ManualExchange prompt={prompt} response={response} setResponse={setResponse} /><button type="button" className="button grammar-regenerate-submit" disabled={regenerating || response.trim().length < 2} onClick={() => void regenerate(response)}><AiIcon size={15} />{regenerating ? "Mise à jour…" : "Valider la nouvelle version"}</button></div>}
    {error && <div className="grammar-card-action-error"><ErrorMessage message={error} /></div>}
  </div>);
}
