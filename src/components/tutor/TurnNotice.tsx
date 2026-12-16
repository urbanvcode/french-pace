// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ControlButton from "@/components/ui/ControlButton";
import {
  OfflineIcon,
  RefreshIcon,
  SettingsIcon,
  StopIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { GeneratingLine } from "@/components/ui/Progress";
import { waitLabel, waitProgress, type TurnStage, type TutorFailure } from "@/lib/tutor/client";
import type { TurnPhase } from "./useTutorChat";
import s from "./TutorPage.module.css";

function WaitLine({ stage, writing, onCancel }: { stage: TurnStage | null; writing: boolean; onCancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className={`${s.notice} motion-fade-in`} data-wait>
      <GeneratingLine
        label={waitLabel(stage, seconds, writing)}
        elapsed={`${seconds} s`}
        progress={waitProgress(seconds)}
        action={
          <ControlButton size="comfortable" icon={<StopIcon size={iconSize.sm} />} onClick={onCancel}>
            Annuler
          </ControlButton>
        }
      />
    </div>
  );
}

function SettingsButton() {
  const router = useRouter();
  return (
    <ControlButton
      size="comfortable"
      variant="primary"
      icon={<SettingsIcon size={iconSize.md} />}
      onClick={() => router.push("/settings")}
    >
      Ouvrir Réglages
    </ControlButton>
  );
}

/** Beside the conversation, above the writing area. A failure is never a chat message. */
export function TurnNotice({
  phase,
  stage = null,
  writing = false,
  failure,
  offline,
  openFailed,
  onCancel,
  onRetry,
}: {
  phase: TurnPhase;
  stage?: TurnStage | null;
  /** The reply is on screen as it is written. */
  writing?: boolean;
  failure: TutorFailure | null;
  offline: boolean;
  openFailed: boolean;
  onCancel: () => void;
  onRetry: () => void;
}) {
  if (phase === "sending") return <WaitLine stage={stage} writing={writing} onCancel={onCancel} />;
  if (offline)
    return (
      <div className={`${s.notice} ${s.noticeRow} motion-fade-in`} data-offline>
        <OfflineIcon size={iconSize.lg} className={s.mutedIcon} />
        <div className={s.noticeText}>
          <strong>Aucune connexion pour le tuteur.</strong>
          <span>Choisissez-en une dans Réglages. Vos conversations restent ici.</span>
        </div>
        <SettingsButton />
      </div>
    );
  if (phase === "cancelled")
    return (
      <p className={`${s.quietNotice} motion-fade-in`} data-cancelled role="status">
        Réponse annulée. Votre question est de nouveau ci-dessous.
      </p>
    );
  if (phase === "failed" && failure)
    return (
      <div className={`${s.notice} ${s.noticeRow} motion-fade-in`} role="alert" data-failure={failure.code}>
        <WarningIcon size={iconSize.lg} className={s.warnIcon} />
        <div className={s.noticeText}>
          <strong>{failure.message}</strong>
          <span>Votre question est restée ci-dessous, vous n’avez rien à retaper.</span>
        </div>
        {failure.retryable && (
          <ControlButton
            size="comfortable"
            variant="primary"
            icon={<RefreshIcon size={iconSize.md} />}
            onClick={onRetry}
          >
            Réessayer
          </ControlButton>
        )}
      </div>
    );
  if (openFailed)
    return (
      <p className={`${s.quietNotice} motion-fade-in`} role="alert" data-open-failed>
        Cette conversation n’a pas pu s’ouvrir. Réessayez depuis l’historique.
      </p>
    );
  return null;
}
