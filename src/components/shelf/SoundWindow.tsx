// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname } from "next/navigation";
import { useState, type RefObject } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Slider from "@/components/ui/Slider";
import { SoundIcon } from "@/components/ui/SoundIcon";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { useTooltip } from "@/components/ui/Tooltip";
import TooltipButton from "@/components/ui/TooltipButton";
import { DismissIcon, GoIcon, TranscriptIcon, iconSize } from "@/components/ui/icons";
import { SEEK_STEP_SECONDS, formatClock, formatSpeed, speedChoices, wayBackFrom, type NowPlaying } from "@/lib/now-playing";
import type { Playback, SoundNow } from "./useSound";
import v from "./Windows.module.css";

/** The bar over the whole sound. It follows the sound until the learner takes the thumb. */
function Seek({ view }: { view: NowPlaying }) {
  const [held, setHeld] = useState<number | null>(null);
  const { trigger, describedBy, handlers, node } = useTooltip(view.seekBlocked ?? "");
  const shown = held ?? view.position;
  const total = view.duration > 0 ? view.duration : 1;
  return (
    <div ref={trigger as RefObject<HTMLDivElement>} data-seek-blocked={view.seekBlocked ? "" : undefined} {...(view.seekBlocked ? { ...handlers, "aria-describedby": describedBy } : { onPointerCancel: () => setHeld(null), onBlur: () => setHeld(null) })}>
      <Slider
        compact
        label="Position dans la lecture"
        valueText={`${formatClock(shown)} sur ${view.estimated ? "environ " : ""}${formatClock(Math.ceil(view.duration))}`}
        value={Math.min(shown, total)}
        min={0}
        max={total}
        step={0.1}
        disabled={!!view.seekBlocked}
        onChange={setHeld}
        onCommit={(next) => {
          setHeld(null);
          view.seek(next);
        }}
      />
      {view.seekBlocked && node}
    </div>
  );
}

function Jump({ by, view }: { by: number; view: NowPlaying }) {
  const label = `${by < 0 ? "Reculer" : "Avancer"} de ${SEEK_STEP_SECONDS} secondes`;
  const off = !!view.seekBlocked;
  return (
    <TooltipButton className={v.jump} tooltip={view.seekBlocked ?? label} aria-label={label} aria-disabled={off || undefined} onClick={() => !off && view.seek(view.position + by)}>
      <SoundIcon shape={by < 0 ? "back" : "forward"} size={iconSize.lg} />
    </TooltipButton>
  );
}

function Playing({ sound: { view, model, karaoke, follow } }: { sound: Playback }) {
  const back = wayBackFrom(view.href, usePathname());
  const paused = view.status === "paused";
  const speeds = speedChoices(view.speeds, view.speed);
  const next = speeds[(speeds.indexOf(view.speed) + 1) % speeds.length];
  const reasons = [...new Set([view.seekBlocked, view.speedBlocked].filter(Boolean))];
  const play = paused ? "Reprendre la lecture audio" : "Mettre en pause la lecture audio";
  return (
    <div className={v.small}>
      <TooltipButton className={v.play} data-big tooltip={paused ? "Reprendre" : "Pause"} aria-label={play} data-sound-play onClick={paused ? view.play : view.pause}>
        <SoundIcon shape={paused ? "play" : "pause"} size={iconSize.xl} />
      </TooltipButton>
      <div>
        <p>
          {back ? (
            <SurfaceButton href={back} aria-label={`Revenir à la page : ${view.title}`} data-sound-back>
              <b data-sound-title>{view.title}</b> <GoIcon size={iconSize.sm} aria-hidden="true" />
            </SurfaceButton>
          ) : (
            <b data-sound-title>{view.title}</b>
          )}
          <span aria-live="off">
            {view.status === "loading" ? (
              "Chargement…"
            ) : (
              <>
                <span data-seek-now>{formatClock(view.position)}</span>
                {view.duration > 0 && (
                  <span data-seek-total>
                    {" "}
                    / {view.estimated ? "≈ " : ""}
                    {formatClock(Math.ceil(view.duration))}
                  </span>
                )}
              </>
            )}
          </span>
        </p>
        {model && <small data-voice>{model}</small>}
        {view.fallbackMessage && <small aria-live="polite">{view.fallbackMessage}</small>}
        <Seek view={view} />
      </div>
      <div role="group" aria-label="Commandes de lecture">
        <Jump by={-SEEK_STEP_SECONDS} view={view} />
        <Jump by={SEEK_STEP_SECONDS} view={view} />
        <TooltipButton className={v.speed} tooltip={view.speedBlocked ?? "Changer la vitesse"} aria-label={`Vitesse : ${formatSpeed(view.speed)}. Passer à ${formatSpeed(next)}`} aria-disabled={!!view.speedBlocked || undefined} data-sound-speed onClick={() => !view.speedBlocked && view.setSpeed(next)}>
          {formatSpeed(view.speed)}
        </TooltipButton>
        <TooltipButton className={v.jump} tooltip="Suivre les mots" aria-label={karaoke ? "Désactiver le karaoké" : "Activer le karaoké"} aria-pressed={karaoke} onClick={follow}>
          <TranscriptIcon size={iconSize.md} aria-hidden="true" />
        </TooltipButton>
        <TooltipButton className={v.jump} tooltip="Tout arrêter" aria-label="Arrêter toute lecture audio" onClick={view.stop}>
          <SoundIcon shape="stop" size={iconSize.md} />
        </TooltipButton>
      </div>
      {view.sentence && karaoke && view.sentence !== view.title && (
        <blockquote key={view.sentence} lang="fr" data-sentence data-long={view.sentence.length > 90 || undefined}>
          {view.sentence}
        </blockquote>
      )}
      {reasons.map((reason) => (
        <p key={reason} className={v.why} data-sound-reason>
          {reason}
        </p>
      ))}
    </div>
  );
}

/** The small player: what you hear and which voice reads it, so the page stays in view; or your own voice, being heard. */
export default function SoundWindow({ sound }: { sound: SoundNow }) {
  if (sound.kind === "playback") return <Playing sound={sound} />;
  const recording = sound.kind === "recording";
  return (
    <div className={v.small} data-recording>
      <TooltipButton className={v.play} data-big tooltip={recording ? "J’ai fini" : "Transcription en cours"} aria-label={recording ? "Terminer l’enregistrement" : "Transcription en cours"} aria-disabled={!recording || undefined} onClick={() => recording && sound.finish()}>
        <SoundIcon shape={recording ? "stop" : "mic"} size={iconSize.xl} />
      </TooltipButton>
      <div>
        <p>
          <b>{recording ? "On vous écoute" : "Transcription de votre voix…"}</b>
          {recording && <span>{formatClock(sound.seconds)}</span>}
        </p>
        {sound.model && <small data-voice>{`Votre voix · ${sound.model}`}</small>}
      </div>
      <div>
        <ControlButton size="row" icon={<DismissIcon size={iconSize.md} aria-hidden="true" />} onClick={sound.cancel}>
          {recording ? "Abandonner" : "Annuler l’analyse"}
        </ControlButton>
      </div>
    </div>
  );
}
