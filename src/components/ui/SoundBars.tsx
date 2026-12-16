// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import s from "./SoundBars.module.css";

/** Sound is playing: small bars that move out of step. They stand still under reduced motion. */
export default function SoundBars() {
  return (
    <span className={s.bars} aria-hidden="true">
      {[0, 1, 2, 3].map((bar) => (
        <i
          key={bar}
          className="motion-level"
          style={{ "--motion-phase": `calc(${bar} * var(--motion-stagger) * 3)` } as CSSProperties}
        />
      ))}
    </span>
  );
}
