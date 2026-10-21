"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import GenerationProgress from "./GenerationProgress";
import TooltipButton from "@/components/ui/TooltipButton";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  formatDate,
  formatMinutes,
  type Activity,
} from "@/lib/schedule/planner";
import { ActivityCards, PlannerDialog } from "./PlannerPrimitives";

type Preview = {
  ready?: boolean;
  unchanged?: boolean;
  draftId?: string;
  token?: string;
  prompt?: string;
  completedWeeks?: number;
  totalWeeks?: number;
  completedDays?: number;
  totalDays?: number;
  updatedDays?: number;
  activities?: (Activity & { dateKey: string })[];
};
export default function ScheduleRegenerate({
  id,
  title,
  onApplied,
  compact = false,
  totalDays,
}: {
  id: string;
  title: string;
  onApplied: (count: number) => void;
  compact?: boolean;
  totalDays?: number;
}) {
  const { provider, ready } = useAIProvider();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");
  async function prepare() {
    setBusy(true);
    setError("");
    let draftId = preview?.draftId;
    let manualResponse = response;
    try {
      while (true) {
        const result = await post<Preview>(`/api/schedule/${id}/regenerate`, {
          mode: "preview",
          provider,
          draftId,
          ...(manualResponse ? { response: manualResponse } : {}),
        });
        setPreview(result);
        draftId = result.draftId;
        manualResponse = "";
        if (result.ready || provider === "manual") {
          setResponse("");
          break;
        }
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible de préparer les séances.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ updatedDays: number }>(
        `/api/schedule/${id}/regenerate`,
        { mode: "apply", draftId: preview?.draftId, token: preview?.token },
      );
      setOpen(false);
      setPreview(null);
      onApplied(result.updatedDays);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible d’appliquer cet aperçu.",
      );
    } finally {
      setBusy(false);
    }
  }
  const dates = [...new Set(preview?.activities?.map((a) => a.dateKey))];
  return formatQuotedNodes((
    <>
      <TooltipButton
        className={
          compact ? "pl-icon-button pl-history-regenerate" : "pl-icon-button"
        }
        tooltip="Régénérer avec les paramètres actuels"
        aria-label={`Régénérer ${title} avec les paramètres actuels`}
        onClick={() => {
          setOpen(true);
          setPreview(null);
          setError("");
          setResponse("");
        }}
      >
        <RefreshCw size={18} />
      </TooltipButton>
      {open && (
        <PlannerDialog
          title="Régénérer mon programme"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <p>
            Les paramètres de « {title} » sont conservés. Les séances passées,
            les activités terminées et vos notes restent enregistrées.
          </p>
          <p>
            Préparez les nouvelles activités, vérifiez l’aperçu, puis appliquez
            les changements.
          </p>
          {(busy || preview) && (
            <GenerationProgress
              busy={busy}
              paused={!!error}
              ready={!!preview?.ready}
              saving={busy && !!preview?.ready}
              completed={
                preview?.completedDays ?? (preview?.completedWeeks || 0) * 7
              }
              total={preview?.totalDays || totalDays}
            />
          )}
          {preview?.prompt && !preview.ready && (
            <ManualExchange
              prompt={preview.prompt}
              response={response}
              setResponse={setResponse}
              placeholder={'{"activities": [...]}'}
            />
          )}
          {preview?.ready && (
            <div aria-live="polite">
              <h3>{preview.updatedDays || 0} séances à remplacer</h3>
              <p>
                {preview.activities?.length || 0} activités ·{" "}
                {formatMinutes(
                  preview.activities?.reduce((n, a) => n + a.minutes, 0) || 0,
                )}
              </p>
              {preview.unchanged && (
                <p>Aucune séance future ne nécessite de remplacement.</p>
              )}
              {dates.map((date) => (
                <details key={date}>
                  <summary>
                    {formatDate(date)} ·{" "}
                    {
                      preview.activities!.filter((a) => a.dateKey === date)
                        .length
                    }{" "}
                    activités
                  </summary>
                  <ActivityCards
                    preview
                    activities={preview.activities!.filter(
                      (a) => a.dateKey === date,
                    )}
                  />
                </details>
              ))}
            </div>
          )}
          {error && (
            <div role="alert" className="pl-warning">
              {error}
              <button
                className="pl-text-button"
                disabled={busy}
                onClick={() => {
                  setPreview(null);
                  setResponse("");
                  setError("");
                }}
              >
                Préparer un nouvel aperçu
              </button>
            </div>
          )}
          <footer className="pl-dialog-actions">
            <button
              className="pl-secondary"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Annuler
            </button>
            {!preview?.unchanged && (
              <button
                className="pl-primary"
                disabled={
                  busy ||
                  !ready ||
                  (!!preview?.prompt && !response.trim() && !preview.ready)
                }
                onClick={() => void (preview?.ready ? apply() : prepare())}
              >
                {busy
                  ? "Préparation en cours…"
                  : preview?.ready
                    ? "Appliquer ces changements"
                    : preview?.prompt
                      ? "Valider ce lot"
                      : "Préparer l’aperçu"}
              </button>
            )}
          </footer>
        </PlannerDialog>
      )}
    </>
  ));
}
