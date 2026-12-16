// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import IconMark from "@/components/ui/IconMark";
import { wordActionTone } from "@/lib/word-action-tones";
import { CheckMeaningIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import { ContextCheckError, hoverContextMeaning } from "@/lib/hover-context";
import { invalidateHoverLookups } from "@/lib/hover-lookup-cache";
import type { WordContextResult } from "@/lib/word-context-result";
import s from "./WordContextHelp.module.css";

export default function WordMeaningCheck({
  word,
  sentence,
  provider,
  ready,
  onResolved,
}: {
  word: string;
  sentence: string;
  provider: string;
  ready: boolean;
  onResolved: (help: WordContextResult["help"]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recheck, setRecheck] = useState("");
  async function check() {
    setBusy(true);
    setError("");
    setRecheck("");
    try {
      const { help, recheck: outcome, previous } = await hoverContextMeaning(
        word,
        sentence,
        provider,
        fetch,
        true,
      );
      invalidateHoverLookups();
      onResolved(help);
      // A recheck says whether the meaning moved, so a change is never silent.
      if (outcome === "same") setRecheck("Même sens que la vérification précédente.");
      else if (outcome === "changed")
        setRecheck(
          previous
            ? `Sens différent de la vérification précédente (avant : « ${previous.meaning} »).`
            : "Sens différent de la vérification précédente.",
        );
    } catch (failure) {
      setError(
        failure instanceof ContextCheckError
          ? failure.message
          : "Vérification indisponible. Réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <SurfaceButton
        className={s.contextAction}
        data-word-action="verify"
        disabled={!ready || busy}
        title="Demander à l’IA une nouvelle vérification du mot et de son sens dans cette phrase"
        onClick={() => void check()}
      >
        <IconMark tint={wordActionTone.verify}>
          {busy ? (
            <LoadingIcon size={iconSize.md} className="spin" />
          ) : (
            <CheckMeaningIcon size={iconSize.md} />
          )}
        </IconMark>
        <span>
          {busy ? "Vérification…" : "Vérifier le sens dans cette phrase"}
        </span>
      </SurfaceButton>
      {error && (
        <p role="alert" className={s.message}>
          {error}
        </p>
      )}
      {recheck && (
        <p role="status" data-context-recheck className={s.message}>
          {recheck}
        </p>
      )}
    </>
  );
}
