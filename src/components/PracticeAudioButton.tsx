"use client";
import { useState } from "react";
import { Loader2, Volume2 } from "lucide-react";
import { playFrenchAudio } from "@/lib/audioSettings";
import s from "./PracticeAudioButton.module.css";

export default function PracticeAudioButton({
  text,
  label = "Écouter",
  language = "fr",
  accessibleLabel,
  large = false,
}: {
  text: string;
  label?: string;
  language?: "fr" | "en";
  accessibleLabel?: string;
  large?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!text.trim() || /\{\{|___/.test(text)) return null;
  return (
    <span className={`${s.control} practice-audio-control`}>
      <button
        type="button"
        className={`${s.button} ${large ? s.largeButton : ""}`}
        aria-label={accessibleLabel || `${label} : ${text}`}
        title={label}
        disabled={busy}
        onClick={async (event) => {
          event.preventDefault();
          event.stopPropagation();
          setError("");
          setBusy(true);
          try {
            await playFrenchAudio(
              text,
              language === "en"
                ? { customSettings: { language: "en" } }
                : undefined,
            );
          } catch {
            setError("Audio indisponible. Réessayez.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? (
          <Loader2 size={large ? 30 : 17} className={s.loading} />
        ) : (
          <Volume2 size={large ? 32 : 17} />
        )}
      </button>
      {error && (
        <small className={s.error} role="alert">
          {error}
        </small>
      )}
    </span>
  );
}
