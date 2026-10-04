"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post, ManualExchange, ErrorMessage } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { Loader2, Sparkles, X } from "lucide-react";

export default function WordEnrichment({
  id,
  regenerate = false,
  compact = false,
  onComplete,
}: {
  id: string;
  regenerate?: boolean;
  compact?: boolean;
  onComplete?: (details: unknown) => void;
}) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false),
    [prompt, setPrompt] = useState(""),
    [response, setResponse] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const r = await post("/api/vocabulary/enrich", {
        id,
        provider,
        response: response || undefined,
      });
      if (r.prompt) setPrompt(r.prompt);
      else {
        setOpen(false);
        onComplete?.(r.details);
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add details.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={
        compact
          ? { display: "inline-flex", alignItems: "center", margin: 0 }
          : { marginTop: 14 }
      }
    >
      {!open ? (
        <button
          className={
            compact
              ? "button word-action-icon-button app-tooltip-trigger"
              : "button small"
          }
          onClick={() => (provider === "manual" ? setOpen(true) : void run())}
          disabled={busy || !ready}
          aria-label={
            busy
              ? "Création de la fiche en cours"
              : regenerate
                ? "Actualiser la fiche complète"
                : "Créer la fiche complète"
          }
          data-tooltip={
            busy
              ? "Création de la fiche en cours"
              : regenerate
                ? "Actualiser la fiche complète"
                : "Créer la fiche complète"
          }
          aria-busy={busy}
        >
          {busy ? (
            <Loader2
              size={16}
              className="word-action-spinning"
              aria-hidden="true"
            />
          ) : (
            <Sparkles size={16} aria-hidden="true" />
          )}
          {!compact && (
            <span>
              {busy
                ? regenerate
                  ? "Actualisation…"
                  : "Création…"
                : regenerate
                  ? "Actualiser la fiche"
                  : "Créer la fiche complète"}
            </span>
          )}
        </button>
      ) : (
        <div className="stack" style={compact ? { marginTop: 4 } : undefined}>
          {prompt && (
            <ManualExchange
              prompt={prompt}
              response={response}
              setResponse={setResponse}
            />
          )}
          <ErrorMessage message={error} />
          <div className="row gap-xs align-center">
            <button
              className={compact ? "button primary" : "button small primary"}
              disabled={busy || !ready}
              onClick={run}
            >
              <Sparkles size={15} aria-hidden="true" />
              {busy
                ? "Création…"
                : response
                  ? "Enregistrer la fiche"
                  : provider === "manual"
                    ? "Préparer la demande IA"
                    : "Générer la fiche"}
            </button>
            <button
              className={compact ? "button" : "button small"}
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              <X size={15} aria-hidden="true" />
              <span>Fermer</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
