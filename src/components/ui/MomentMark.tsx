// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import type { AnimationName } from "./animations";
import LottieMark from "./LottieMark";
import { motionMs } from "@/lib/motion";
import s from "./MomentMark.module.css";

/**
 * One of the app's Lottie moments, played once over its parent and then gone, so it never sits on
 * top of what it celebrated. Change `trigger` to play it (0 plays nothing). The parent needs
 * position: relative. Nothing shows under reduced motion, where the change itself is enough.
 */
export default function MomentMark({
  name,
  trigger,
  size = "md",
}: {
  name: AnimationName;
  trigger: number;
  size?: "md" | "lg";
}) {
  const [playing, setPlaying] = useState(0);
  useEffect(() => {
    if (!trigger) return;
    const reduced =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    if (reduced) return;
    setPlaying(trigger);
    const timer = setTimeout(() => setPlaying(0), motionMs("--motion-moment"));
    return () => clearTimeout(timer);
  }, [trigger]);
  if (!playing) return null;
  return (
    <span key={playing} className={`${s.moment} ${s[size]}`} data-moment={name} aria-hidden="true">
      <LottieMark name={name} className={s.art} />
    </span>
  );
}
