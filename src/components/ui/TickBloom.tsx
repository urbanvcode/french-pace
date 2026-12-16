// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import s from "./TickBloom.module.css";

/**
 * Something was finished: two rings open from a tick, in the flag colours, and are gone. For work
 * marked done. A right answer has its own green mark (LottieMark "correct"), and green stays
 * theirs alone. Change `trigger` to play it (0 plays nothing); the parent needs position: relative.
 * Nothing shows under reduced motion, where the tick itself says it.
 */
export default function TickBloom({ trigger }: { trigger: number }) {
  const [playing, setPlaying] = useState(0);
  useEffect(() => {
    if (!trigger) return;
    const reduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    if (!reduced) setPlaying(trigger);
  }, [trigger]);
  if (!playing) return null;
  return (
    <span key={playing} className={s.bloom} data-moment="tick" aria-hidden="true">
      <i className="motion-bloom" />
      <i
        className="motion-bloom"
        style={{ "--motion-order": 1 } as CSSProperties}
        onAnimationEnd={() => setPlaying(0)}
      />
    </span>
  );
}
