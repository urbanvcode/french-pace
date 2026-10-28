"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import s from "./WordQueuePanel.module.css";

export default function GenerationSparkles({
  variant = "task",
  active = true,
}: {
  variant?: "queue" | "task";
  active?: boolean;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const animationRef = useRef<import("lottie-web").AnimationItem | undefined>(
    undefined,
  );
  const activeRef = useRef(active);
  activeRef.current = active;
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let disposed = false;
    let animation: import("lottie-web").AnimationItem | undefined;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (motion.matches || !activeRef.current)
        animation?.goToAndStop(60, true);
      else animation?.play();
    };
    motion.addEventListener("change", sync);
    void import("lottie-web")
      .then(({ default: lottie }) => {
        if (disposed || !host.current) return;
        animation = lottie.loadAnimation({
          container: host.current,
          renderer: "svg",
          loop: true,
          autoplay: false,
          path:
            variant === "queue"
              ? "/animations/queue-loading.json"
              : "/animations/generation-gradient.json",
        });
        animationRef.current = animation;
        animation.addEventListener("DOMLoaded", () => {
          if (disposed) return;
          setLoaded(true);
          sync();
        });
      })
      .catch(() => {
        /* Keep the static sparkle if loading fails. */
      });
    return () => {
      disposed = true;
      motion.removeEventListener("change", sync);
      animation?.destroy();
      animationRef.current = undefined;
    };
  }, [variant]);
  useEffect(() => {
    if (
      !active ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      animationRef.current?.goToAndStop(60, true);
    else animationRef.current?.play();
  }, [active]);
  return (
    <span className={s.sparkles} data-variant={variant} aria-hidden="true">
      <span ref={host} className={s.animation} />
      {!loaded && <Sparkles size={22} />}
    </span>
  );
}
