// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import GenerationProgress from "./GenerationProgress";
import ControlButton from "@/components/ui/ControlButton";
import { useState } from "react";
import { CancelIcon, ConfirmIcon, RefreshIcon, RevealIcon, iconSize } from "@/components/ui/icons";
import { ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  formatDate,
  formatMinutes,
  type Activity,
} from "@/lib/schedule/planner";
import { ActivityCards, DialogActions, PlanifierDialog, PlannerProblem } from "./PlannerPrimitives";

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
      <ControlButton
        variant="icon"
        data-part={compact ? "history-regenerate" : undefined}
        tooltip="Régénérer avec les paramètres actuels"
        aria-label={`Régénérer ${title} avec les paramètres actuels`}
        onClick={() => {
          setOpen(true);
          setPreview(null);
          setError("");
          setResponse("");
        }}
      >
        <RefreshIcon size={iconSize.md} />
      </ControlButton>
      {open && (
        <PlanifierDialog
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
            Vos deux prochaines semaines sont écrites maintenant ; la suite
            s’écrira toute seule, quelques jours avant. Un jour déjà commencé ne
            change pas. Vous verrez l’aperçu avant d’appliquer.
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
            <PlannerProblem>
              {error}
              <ControlButton
                variant="quiet"
                size="row"
                icon={<RefreshIcon size={iconSize.md} />}
                disabled={busy}
                onClick={() => {
                  setPreview(null);
                  setResponse("");
                  setError("");
                }}
              >
                Préparer un nouvel aperçu
              </ControlButton>
            </PlannerProblem>
          )}
          <DialogActions>
            <ControlButton
              variant="secondary"
              size="row"
              icon={<CancelIcon size={iconSize.md} />}
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Annuler
            </ControlButton>
            {!preview?.unchanged && (
              <ControlButton
                variant="primary"
                size="row"
                icon={
                  preview?.ready ? (
                    <ConfirmIcon size={iconSize.md} />
                  ) : (
                    <RevealIcon size={iconSize.md} />
                  )
                }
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
              </ControlButton>
            )}
          </DialogActions>
        </PlanifierDialog>
      )}
    </>
  ));
}
