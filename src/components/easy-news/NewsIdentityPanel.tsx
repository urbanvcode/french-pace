// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import {
  AudioLines,
  Coins,
} from "lucide-react";
import { CorrectIcon, LoadingIcon } from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { premiumSpend } from "@/lib/audio/premium-flow";
import { post } from "@/components/ui";
import type { NewsAudioVersion } from "@/lib/news-audio";
import { NEWS_WELCOME, NEWS_SIGNOFF } from "@/lib/news-programme";
import s from "./NewsAudioStudio.module.css";

export default function NewsIdentityPanel({
  voiceId,
  dateKey,
  sourceScript,
  onBalance,
}: {
  voiceId: string;
  dateKey: string;
  sourceScript: string;
  onBalance?: (remaining: number) => void;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [pack, setPack] = useState<NewsAudioVersion | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const working = !!pack && ["queued", "running"].includes(pack.status);
  useEffect(() => {
    let alive = true;
    setPack(null);
    setError("");
    void fetch(
      `/api/easy-news/identity?voiceId=${encodeURIComponent(voiceId)}`,
      { cache: "no-store" },
    )
      .then((r) => r.json())
      .then((data) => {
        if (alive) setPack(data.pack || null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [voiceId]);
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => {
      void fetch(
        `/api/easy-news/identity?voiceId=${encodeURIComponent(voiceId)}`,
        { cache: "no-store" },
      )
        .then((r) => r.json())
        .then((data) => {
          setPack(data.pack);
          if (
            data.pack?.status === "ready" &&
            typeof data.pack.balanceAfter === "number"
          )
            onBalance?.(data.pack.balanceAfter);
        })
        .catch(() =>
          setError(
            "Vérification interrompue. Rouvrez ce panneau pour retrouver la signature.",
          ),
        );
    }, 1200);
    return () => clearInterval(timer);
  }, [working, voiceId]);
  async function action(kind: "quote" | "generate") {
    setError("");
    // The signature is paid: the cost is asked first, and the same amount goes to the server.
    if (kind === "generate" && pack) {
      const spend = premiumSpend({
        credits: pack.estimatedCredits,
        remaining: pack.remaining,
        subject: "la signature du journal",
      });
      if ("blocked" in spend) return setError(spend.blocked);
      if (!(await confirm(spend.request))) return;
    }
    setBusy(true);
    try {
      const data = await post<{ pack: NewsAudioVersion }>(
        "/api/easy-news/identity",
        kind === "quote"
          ? { action: kind, voiceId, dateKey, sourceScript, maxCredits: 500 }
          : {
              action: kind,
              voiceId,
              dateKey: pack!.dateKey,
              id: pack!.id,
              confirmedCredits: pack!.estimatedCredits,
            },
      );
      setPack(data.pack);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Cette préparation n’a pas abouti.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className={s.identity}>
      <summary>
        <AudioLines size={15} />
        <span>Accueil et conclusion</span>
        {pack?.status === "ready" && <CorrectIcon size={13} />}
      </summary>
      <p>
        Une seule préparation pour cette voix. La signature est conservée et
        réutilisée dans toutes les éditions.
      </p>
      <div className={s.identityScripts}>
        <p lang="fr">{NEWS_WELCOME}</p>
        <p lang="fr">{NEWS_SIGNOFF}</p>
      </div>
      {pack?.status === "ready" ? (
        <p className={s.identityReady}>
          <CorrectIcon size={14} /> Signature enregistrée · prête à réutiliser
        </p>
      ) : working ? (
        <p role="status">
          <LoadingIcon size={13} className="spin" /> Préparation de la
          signature…
        </p>
      ) : (
        <>
          {pack?.status === "quoted" && (
            <div className={s.identityQuote}>
              <Coins size={15} />
              <span>
                <b>{pack.estimatedCredits.toLocaleString("fr-FR")} crédits</b>{" "}
                pour les deux clips
                <small>
                  {pack.remaining.toLocaleString("fr-FR")} disponibles · plafond
                  500
                </small>
              </span>
            </div>
          )}
          <ControlButton disabled={busy} onClick={() => void action("quote")}>
            <Coins size={13} /> Vérifier le coût de la signature
          </ControlButton>
          {pack?.status === "quoted" && (
            <ControlButton
              variant="primary"
              disabled={busy || !pack.canGenerate}
              onClick={() => void action("generate")}
            >
              <AudioLines size={13} /> Créer une seule fois
            </ControlButton>
          )}
          {pack?.blocker && <p>{pack.blocker}</p>}
        </>
      )}
      {(error || pack?.error) && <p role="alert">{error || pack?.error}</p>}
      {confirmDialog}
    </details>
  );
}
