"use client";

import { useEffect, useRef } from "react";
import type { AnimationItem } from "lottie-web";
import styles from "./GlobalAudioControl.module.css";

export default function VoiceOrb({ paused = false }: { paused?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const animation = useRef<AnimationItem | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    let disposed = false;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (motion.matches || pausedRef.current) animation.current?.pause();
      else animation.current?.play();
    };
    motion.addEventListener("change", sync);
    void import("lottie-web")
      .then(({ default: lottie }) => {
        if (disposed || !container.current) return;
        animation.current = lottie.loadAnimation({
          container: container.current,
          renderer: "svg",
          loop: true,
          autoplay: false,
          path: "/animations/voice-orb.json",
          rendererSettings: { progressiveLoad: true },
        });
        animation.current.addEventListener("DOMLoaded", sync);
        sync();
      })
      .catch(() => {
        /* The CSS orb remains visible if animation cannot load. */
      });
    return () => {
      disposed = true;
      motion.removeEventListener("change", sync);
      animation.current?.destroy();
      animation.current = null;
    };
  }, []);

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      animation.current?.pause();
    else animation.current?.play();
  }, [paused]);

  return <div ref={container} className={styles.orb} aria-hidden="true" />;
}
