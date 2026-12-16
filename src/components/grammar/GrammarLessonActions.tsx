// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AiIcon, CancelIcon, ConfirmIcon, DeleteIcon, LoadingIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import SurfaceButton from "@/components/ui/SurfaceButton";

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
    <ControlButton icon={regenerating ? <LoadingIcon size={iconSize.md} className="spin" aria-hidden="true" /> : <AiIcon size={iconSize.md} aria-hidden="true" />} disabled={regenerating || deleting} onClick={() => void regenerate()}>{regenerating ? "Régénération…" : "Régénérer"}</ControlButton>
    {!confirmDelete ? <ControlButton variant="danger" icon={<DeleteIcon size={iconSize.md} aria-hidden="true" />} disabled={regenerating || deleting} onClick={() => { setConfirmDelete(true); setError(""); }}>Supprimer</ControlButton> : <span className="grammar-delete-confirm"><span>Supprimer « {title} » ?</span><ControlButton variant="danger" icon={<ConfirmIcon size={iconSize.md} aria-hidden="true" />} disabled={deleting} onClick={() => void removeLesson()}>{deleting ? "Suppression…" : "Confirmer"}</ControlButton><ControlButton icon={<CancelIcon size={iconSize.md} aria-hidden="true" />} disabled={deleting} onClick={() => setConfirmDelete(false)}>Annuler</ControlButton></span>}
    {prompt && <div className="grammar-regenerate-panel"><div className="grammar-regenerate-panel-head"><RefreshIcon size={15} /><span>Créer une version mise à jour</span></div><ManualExchange prompt={prompt} response={response} setResponse={setResponse} /><SurfaceButton type="button" className="button grammar-regenerate-submit" disabled={regenerating || response.trim().length < 2} onClick={() => void regenerate(response)}><AiIcon size={15} />{regenerating ? "Mise à jour…" : "Valider la nouvelle version"}</SurfaceButton></div>}
    {error && <div className="grammar-card-action-error"><ErrorMessage message={error} report="Grammar: lesson" /></div>}
  </div>);
}
