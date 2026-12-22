// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, LoopEndIcon, LoopStartIcon, PlayIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { ListeningAudio } from "@/lib/listening-audio";
import type { ListeningExercise } from "@/lib/schedule/listening-content";
import Avatar from "./ListeningAvatar";
import { clock, voiceTone } from "./listening-stage";
import s from "./ListeningScene.module.css";

/**
 * Everything that is said, as a conversation: each person on their side, in their colour. While it
 * plays, the reply being spoken stands out and stays in view; a click on a reply goes there.
 */
export default function ListeningTranscript({
  speakers,
  turns,
  segments,
  face,
  talk,
  current,
  playing,
  moved,
  helpUsed,
  loop,
  onLoop,
  onGo,
  onClose,
}: {
  speakers: ListeningExercise["speakers"];
  turns: ListeningExercise["turns"];
  segments: ListeningAudio["segments"];
  face: (speakerId: string) => string;
  /** One person's talk (news, an explainer) rather than a conversation. */
  talk: boolean;
  current: number | null;
  playing: boolean;
  /** Changes when the learner moves in the recording, so the same reply comes back in view. */
  moved: number;
  /** Opened before the answers were corrected. */
  helpUsed: boolean;
  loop: { start: number; end: number } | null;
  onLoop: (range: { start: number; end: number }) => void;
  onGo: (turn: number) => void;
  onClose: () => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const host = list.current;
    const row = current === null ? null : host?.querySelector<HTMLElement>(`[data-turn="${current}"]`);
    // The list scrolls inside itself; the page stays where the learner left it.
    if (host && row)
      host.scrollTo({
        top: row.offsetTop - Math.max(0, (host.clientHeight - row.offsetHeight) / 2),
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true" ? "instant" : "smooth",
      });
  }, [current, moved]);
  return (
    <aside className={`${s.talk} motion-fade-in`} data-listening-talk>
      <header>
        <h3>{talk ? "Le document" : "La conversation"}</h3>
        {helpUsed && <span>Aide consultée</span>}
        <ControlButton variant="icon" size="row" tooltip="Fermer le texte" onClick={onClose}>
          <CloseIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
      </header>
      <ol ref={list} tabIndex={0} role="region" aria-label={talk ? "Transcription du document" : "Transcription de la conversation"} data-playing={playing || undefined}>
        {turns.map((turn, index) => {
          const at = Math.max(0, speakers.findIndex((speaker) => speaker.id === turn.speakerId));
          const speaker = speakers[at];
          const segment = segments.find((part) => part.turnIndex === index);
          const near = index > 0 && turns[index - 1].speakerId === turn.speakerId;
          return (
            <li key={index} data-turn={index} data-side={at % 2 ? "right" : "left"} data-near={near || undefined} data-looped={(loop && index >= loop.start && index <= loop.end) || undefined} aria-current={index === current ? "true" : undefined} style={{ "--tone": voiceTone(at) } as CSSProperties}>
              <span className={s.talkFace}>
                <Avatar seed={face(speaker.id)} gender={speaker.gender} speaking={playing && index === current} />
              </span>
              <div className={s.talkBody}>
                <span className={s.talkName}>
                  <b>{speaker.name}</b>
                  {segment && (
                    <SurfaceButton className={s.again} aria-label={`Écouter depuis ${speaker.name}, à ${clock(segment.start)}`} title="Écouter à partir d’ici" onClick={() => onGo(index)}>
                      <PlayIcon size={iconSize.xs} aria-hidden="true" />
                      {clock(segment.start)}
                    </SurfaceButton>
                  )}
                  {loop && (
                    <ControlGroup bare aria-label="Boucle">
                      <ControlButton variant="icon" size="inline" tooltip="Début de la boucle ici" onClick={() => onLoop({ start: index, end: Math.max(index, loop.end) })}>
                        <LoopStartIcon size={iconSize.sm} aria-hidden="true" />
                      </ControlButton>
                      <ControlButton variant="icon" size="inline" tooltip="Fin de la boucle ici" onClick={() => onLoop({ start: Math.min(loop.start, index), end: index })}>
                        <LoopEndIcon size={iconSize.sm} aria-hidden="true" />
                      </ControlButton>
                    </ControlGroup>
                  )}
                </span>
                {/* With a mouse a word shows its meaning on hover, so any click on the reply goes there.
                    By touch a word still opens its meaning, and the space around the words plays. The
                    time above does the same from the keyboard. */}
                <p
                  onClickCapture={(event) => {
                    if (!segment || window.getSelection()?.toString().trim()) return;
                    if ((event.target as Element).closest(".interactive-word") && !window.matchMedia("(hover: hover)").matches) return;
                    event.stopPropagation();
                    onGo(index);
                  }}
                >
                  <InteractiveText text={turn.text} />
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
