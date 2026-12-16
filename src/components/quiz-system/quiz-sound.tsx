// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { ListenIcon, LoadingIcon, StopIcon } from "@/components/ui/icons";
import { playFrenchAudio, stopFrenchAudio } from "@/lib/audioSettings";

/** One sound at a time, for a whole question. French only: sound stays on French text. */
export function useSound() {
  const [now, setNow] = useState<{ key: string; phase: "loading" | "playing" } | null>(null);
  const [failed, setFailed] = useState(false);
  const current = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (current.current) stopFrenchAudio();
    },
    [],
  );
  const toggle = async (key: string, text: string) => {
    if (current.current === key) {
      stopFrenchAudio();
      current.current = null;
      setNow(null);
      return;
    }
    const clear = () => {
      if (current.current !== key) return;
      current.current = null;
      setNow(null);
    };
    current.current = key;
    setFailed(false);
    setNow({ key, phase: "loading" });
    try {
      await playFrenchAudio(text, {
        source: { title: "Question", hideText: true },
        onStart: () => {
          if (current.current === key) setNow({ key, phase: "playing" });
        },
        onStop: clear,
        onEnded: clear,
      });
    } catch {
      if (current.current === key) setFailed(true);
      clear();
    }
  };
  return { now, failed, toggle };
}
export type Sound = ReturnType<typeof useSound>;

export function SoundIcon({ phase, children }: { phase?: "loading" | "playing"; children: ReactNode }) {
  if (phase === "loading") return <LoadingIcon size={16} className="motion-turn" />;
  if (phase === "playing") return <StopIcon size={14} />;
  return children;
}

/** The round sound button for one piece of French, named for the screen reader and the tooltip. */
export function SoundButton({ sound, id, text, name }: { sound: Sound; id: string; text: string; name: string }) {
  const phase = sound.now?.key === id ? sound.now.phase : undefined;
  return (
    <ControlButton
      variant="icon"
      tooltip={phase ? `Arrêter : ${name}` : `Écouter ${name}`}
      aria-busy={phase === "loading" ? true : undefined}
      onClick={() => void sound.toggle(id, text)}
    >
      <SoundIcon phase={phase}>
        <ListenIcon size={16} />
      </SoundIcon>
    </ControlButton>
  );
}

/** The labelled version, for a sentence to hear before the work starts. */
export function ListenPill({ sound, id, text, label = "Écouter la phrase" }: { sound: Sound; id: string; text: string; label?: string }) {
  const phase = sound.now?.key === id ? sound.now.phase : undefined;
  return (
    <ControlButton
      size="comfortable"
      icon={
        <SoundIcon phase={phase}>
          <ListenIcon size={16} />
        </SoundIcon>
      }
      aria-busy={phase === "loading" ? true : undefined}
      onClick={() => void sound.toggle(id, text)}
    >
      {phase ? "Arrêter" : label}
    </ControlButton>
  );
}

export function SoundError({ sound, className }: { sound: Sound; className?: string }) {
  return sound.failed ? (
    <div role="alert" className={className}>
      Audio indisponible. Réessayez.
    </div>
  ) : null;
}
