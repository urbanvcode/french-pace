// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { LoadingIcon, ListenIcon, StopIcon } from "@/components/ui/icons";
import { playFrenchAudio, stopFrenchAudio } from "@/lib/audioSettings";
import s from "./PracticeAudioButton.module.css";

export default function PracticeAudioButton({
  text,
  label = "Écouter",
  language = "fr",
  accessibleLabel,
  large = false,
  buttonClassName,
  showText = false,
}: {
  /** The sound is read along with text on screen, so the popup may show it too. Off by default, as a practice sound is often the question. */
  showText?: boolean;
  text: string;
  label?: string;
  language?: "fr" | "en";
  accessibleLabel?: string;
  large?: boolean;
  buttonClassName?: string;
}) {
  const [phase, setPhase] = useState<"idle" | "loading" | "playing">("idle");
  const [error, setError] = useState("");
  if (!text.trim() || /\{\{|___/.test(text)) return null;
  return (
    <span className={`${s.control} practice-audio-control`}>
      <SurfaceButton
        type="button"
        className={buttonClassName || `${s.button} ${large ? s.largeButton : ""}`}
        aria-label={
          phase === "playing"
            ? `Arrêter : ${text}`
            : accessibleLabel || `${label} : ${text}`
        }
        title={label}
        disabled={phase === "loading"}
        aria-busy={phase === "loading"}
        onClick={async (event) => {
          event.preventDefault();
          event.stopPropagation();
          if (phase === "playing") {
            stopFrenchAudio();
            return;
          }
          setError("");
          setPhase("loading");
          try {
            await playFrenchAudio(text, {
              source: { title: label, hideText: !showText },
              onStart: () => setPhase("playing"),
              onStop: () => setPhase("idle"),
              onEnded: () => setPhase("idle"),
              ...(language === "en"
                ? { customSettings: { language: "en" } }
                : {}),
            });
          } catch {
            setError("Audio indisponible. Réessayez.");
          } finally {
            setPhase("idle");
          }
        }}
      >
        {phase === "loading" ? (
          <LoadingIcon size={large ? 30 : 17} className={s.loading} />
        ) : phase === "playing" ? (
          <StopIcon size={large ? 28 : 15} />
        ) : (
          <ListenIcon size={large ? 32 : 17} />
        )}
      </SurfaceButton>
      {error && (
        <small className={s.error} role="alert">
          {error}
        </small>
      )}
    </span>
  );
}
