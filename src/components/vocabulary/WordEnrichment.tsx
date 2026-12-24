// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState } from "react";
import { refreshWords } from "@/lib/word-changes";
import { useRouter } from "next/navigation";
import { post, ManualExchange, ErrorMessage } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import ControlButton from "@/components/ui/ControlButton";
import {
  AiIcon,
  CloseIcon,
  LoadingIcon,
  iconSize,
} from "@/components/ui/icons";
import VocabularyProgress from "./VocabularyProgress";
import s from "./WordEnrichment.module.css";

/** « Créer / Actualiser la fiche complète »: one AI action, round in the card's footer (compact). */
export default function WordEnrichment({
  id,
  regenerate = false,
  compact = false,
  autoStart = false,
  onComplete,
}: {
  id: string;
  regenerate?: boolean;
  compact?: boolean;
  /** Asked for from a menu: it starts as soon as it is there. */
  autoStart?: boolean;
  onComplete?: (details: unknown) => void;
}) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false),
    [prompt, setPrompt] = useState(""),
    [response, setResponse] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  const [draftId, setDraftId] = useState<string | undefined>();
  const [progress, setProgress] = useState<{
    preparedWords?: number;
    preparedFamilies?: number;
  }>({});
  async function run() {
    setBusy(true);
    setError("");
    try {
      let r = await post("/api/vocabulary/enrich", {
        id,
        provider,
        onlyIfIncomplete: true,
        draftId,
        response: response || undefined,
      });
      while (r.draftId && !r.ready && !r.prompt) {
        setProgress(r);
        setDraftId(r.draftId);
        r = await post("/api/vocabulary/enrich", {
          id,
          provider,
          onlyIfIncomplete: true,
          draftId: r.draftId,
        });
      }
      if (r.draftId) setDraftId(r.draftId);
      setProgress(r);
      if (r.prompt) {
        setPrompt(r.prompt);
        setResponse("");
      } else {
        setDraftId(undefined);
        setPrompt("");
        setResponse("");
        setOpen(false);
        onComplete?.(r.details);
        refreshWords(router);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not add details.");
    } finally {
      setBusy(false);
    }
  }

  const name = busy
    ? "Création de la fiche en cours"
    : regenerate
      ? "Actualiser la fiche complète"
      : "Créer la fiche complète";
  const icon = busy ? (
    <LoadingIcon size={iconSize.md} className="spin" aria-hidden="true" />
  ) : (
    <AiIcon size={iconSize.md} aria-hidden="true" />
  );
  const start = () => (provider === "manual" ? setOpen(true) : void run());
  const started = useRef(false);
  useEffect(() => {
    if (!autoStart || !ready || started.current) return;
    started.current = true;
    start();
  });

  return (
    <div className={`${s.root} ${compact ? s.compact : ""}`} data-busy={busy || undefined}>
      {busy && (
        <VocabularyProgress
          busy
          words={progress.preparedWords}
          families={progress.preparedFamilies}
          label={
            regenerate
              ? "Actualisation de la fiche et de sa famille…"
              : "Préparation de la fiche et de sa famille…"
          }
        />
      )}
      {!open && <ErrorMessage message={error} report="Word card: enrichment" />}
      {!open ? (
        compact ? (
          <ControlButton
            variant="icon"
            onClick={start}
            disabled={busy || !ready}
            aria-label={name}
            tooltip={name}
            aria-busy={busy}
          >
            {icon}
          </ControlButton>
        ) : (
          <ControlButton
            size="comfortable"
            variant="secondary"
            onClick={start}
            disabled={busy || !ready}
            aria-label={name}
            aria-busy={busy}
            icon={icon}
          >
            {busy
              ? regenerate
                ? "Actualisation…"
                : "Création…"
              : regenerate
                ? "Actualiser la fiche"
                : "Créer la fiche complète"}
          </ControlButton>
        )
      ) : (
        <div className={s.manual}>
          {prompt && (
            <ManualExchange
              prompt={prompt}
              response={response}
              setResponse={setResponse}
            />
          )}
          <ErrorMessage message={error} report="Word card: enrichment" />
          <div className={s.row}>
            <ControlButton
              size="comfortable"
              tinted
              disabled={busy || !ready}
              onClick={run}
              icon={<AiIcon size={iconSize.md} aria-hidden="true" />}
            >
              {busy
                ? "Création…"
                : response
                  ? "Enregistrer la fiche"
                  : provider === "manual"
                    ? "Préparer la demande IA"
                    : "Générer la fiche"}
            </ControlButton>
            <ControlButton
              size="comfortable"
              variant="quiet"
              disabled={busy}
              onClick={() => setOpen(false)}
              icon={<CloseIcon size={iconSize.md} aria-hidden="true" />}
            >
              Fermer
            </ControlButton>
          </div>
        </div>
      )}
    </div>
  );
}
