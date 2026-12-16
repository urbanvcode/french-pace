// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import LottieMark from "@/components/ui/LottieMark";
import styles from "./GlobalAudioControl.module.css";

/** The voice mark: waves while speaking, a listening wave while the microphone is open. */
export default function VoiceOrb({
  paused = false,
  mode = "speaking",
}: {
  paused?: boolean;
  mode?: "speaking" | "listening";
}) {
  return (
    <div className={styles.orb} aria-hidden="true">
      <LottieMark
        name={mode === "listening" ? "listening" : "voice"}
        active={!paused}
        className={styles.orbArt}
      />
    </div>
  );
}
