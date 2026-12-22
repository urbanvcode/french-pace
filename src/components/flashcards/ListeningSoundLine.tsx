// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import Slider from "@/components/ui/Slider";
import type { ListeningAudio } from "@/lib/listening-audio";
import { clock, voiceTone } from "./listening-stage";
import s from "./ListeningScene.module.css";

const BARS = 180;

/** How loud a recording is along its length, from 0 to 1, for the line below. */
export function loudness(sound: Float32Array) {
  const size = Math.max(1, Math.floor(sound.length / BARS));
  const raw = Array.from({ length: BARS }, (_, bar) => {
    let sum = 0;
    for (let at = bar * size; at < Math.min(sound.length, (bar + 1) * size); at++) sum += sound[at] ** 2;
    return Math.sqrt(sum / size);
  });
  // The few loudest moments don't flatten the rest.
  const top = [...raw].sort((a, b) => b - a)[4] || 1;
  return raw.map((level) => Math.min(1, level / top));
}

/**
 * The whole recording on one fine line, as loud as it is and in the colour of whoever speaks. What has
 * been heard is drawn in full. A click, a drag or the arrow keys go anywhere.
 */
export default function ListeningSoundLine({
  speakerIds,
  audio,
  levels,
  time,
  proof,
  onSeek,
}: {
  speakerIds: string[];
  audio: ListeningAudio | null;
  /** Without them the bars keep one height, and still show who speaks. */
  levels: number[] | null;
  time: number;
  /** The reply that proves the answer being corrected. */
  proof: number | null;
  onSeek: (time: number) => void;
}) {
  const duration = audio?.duration || 0;
  const share = (at: number) => (duration ? Math.min(1, at / duration) : 0);
  const shown = proof === null ? undefined : audio?.segments.find((segment) => segment.turnIndex === proof);
  const toneAt = (moment: number) => {
    const segment = audio?.segments.findLast((part) => moment >= part.start) ?? audio?.segments[0];
    return voiceTone(segment ? speakerIds.indexOf(segment.speakerId) : 0);
  };
  const drawn = Array.from({ length: BARS }, (_, bar) => <i key={bar} style={{ "--tone": toneAt(((bar + 0.5) / BARS) * duration), "--level": levels?.[bar] ?? 0.12 } as CSSProperties} />);
  return (
    <div className={s.sound} style={{ "--at": share(time) } as CSSProperties} data-disabled={!duration || undefined}>
      <span className={s.drawn} aria-hidden="true">
        {drawn}
      </span>
      <span className={`${s.drawn} ${s.heard}`} aria-hidden="true">
        {drawn}
      </span>
      <span className={s.knob} aria-hidden="true" />
      {shown && (
        <span className={`${s.proof} motion-enter`} style={{ "--from": share(shown.start), "--long": share(shown.end - shown.start) } as CSSProperties} data-late={share(shown.start) > 0.8 || undefined}>
          <span>La réponse</span>
        </span>
      )}
      <span className={s.slide}>
        <Slider compact label="Position d’écoute" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration || 1)} valueText={`${clock(time)} sur ${clock(duration)}`} disabled={!duration} onChange={onSeek} />
      </span>
    </div>
  );
}
