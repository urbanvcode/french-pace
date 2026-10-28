"use client";
import { useState } from "react";
import { Loader2, ScanSearch } from "lucide-react";
import { hoverContextMeaning } from "@/lib/hover-context";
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
  async function check() {
    setBusy(true);
    setError("");
    try {
      const help = await hoverContextMeaning(
        word,
        sentence,
        provider,
        fetch,
        true,
      );
      invalidateHoverLookups();
      onResolved(help);
    } catch {
      setError("Vérification indisponible. Réessayez.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={s.contextAction}
        data-word-action="verify"
        disabled={!ready || busy}
        title="Demander à l’IA une nouvelle vérification du mot et de son sens dans cette phrase"
        onClick={() => void check()}
      >
        {busy ? (
          <Loader2 size={16} className="spin" />
        ) : (
          <ScanSearch size={16} />
        )}
        <span>
          {busy ? "Vérification…" : "Vérifier le sens dans cette phrase"}
        </span>
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
