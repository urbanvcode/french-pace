// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { AnimationItem } from "lottie-web";
import { applyLottiePalette, readPageToken } from "@/lib/lottie-palette";
import {
  animationForSize,
  animations,
  LOTTIE_SUBFRAME,
  motionReduced,
  REDUCED_MOTION_WATCH,
  type AnimationName,
} from "./animations";

const files = new Map<string, Promise<unknown>>();
const loadFile = (path: string) => {
  let file = files.get(path);
  if (!file) {
    file = fetch(path).then((response) => {
      if (!response.ok) throw new Error(`Animation ${path} not found`);
      return response.json();
    });
    files.set(path, file);
    file.catch(() => files.delete(path));
  }
  return file;
};

/**
 * One Lottie animation from `animations.ts`, painted from the current theme tokens and painted
 * again when the theme or accent changes. Stops on its still frame under reduced motion or when
 * `active` is false. `fallback` shows until the file is ready, and stays if it cannot load.
 */
export default function LottieMark({
  name,
  active = true,
  className,
  fallback,
  frame,
  replay,
}: {
  name: AnimationName;
  active?: boolean;
  className?: string;
  fallback?: ReactNode;
  /** Hold one frame instead of playing, to show a moment of the animation in a sample. */
  frame?: number;
  /** Change this number to play it once from the start; it rests again afterwards. */
  replay?: number;
}) {
  const host = useRef<HTMLSpanElement>(null);
  // The mark's real width decides between Fusion and Perles (animationForSize).
  const [width, setWidth] = useState<number | null>(null);
  const art = animations[animationForSize(name, width ?? 0)];
  const item = useRef<AnimationItem | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const [loaded, setLoaded] = useState(false);

  const sync = () => {
    const animation = item.current;
    if (!animation) return;
    if (frameRef.current !== undefined) animation.goToAndStop(frameRef.current, true);
    else if (motionReduced() || !activeRef.current) animation.goToAndStop(art.still, true);
    // Out of sight it waits where it is: no frame is drawn for a page nobody is looking at.
    else if (document.hidden) animation.pause();
    else animation.play();
  };

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => setWidth(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (width === null) return;
    let disposed = false;
    let raw: unknown;
    let lottieLib: typeof import("lottie-web").default | undefined;

    const start = (resumeAt?: number) => {
      if (disposed || !host.current || !lottieLib || !raw) return;
      item.current?.destroy();
      const animation = lottieLib.loadAnimation({
        container: host.current,
        renderer: "svg",
        loop: !art.once,
        autoplay: false,
        animationData: applyLottiePalette(raw, readPageToken),
      });
      item.current = animation;
      animation.setSubframe(LOTTIE_SUBFRAME);
      animation.addEventListener("DOMLoaded", () => {
        if (disposed) return;
        setLoaded(true);
        if (resumeAt !== undefined && !motionReduced() && activeRef.current)
          animation.goToAndPlay(resumeAt, true);
        else sync();
      });
    };

    const repaint = () => start(item.current?.currentFrame);
    const motion = window.matchMedia(REDUCED_MOTION_WATCH.query);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    // Réglages' own switch sets an attribute on the page: stop or resume at once, not on a repaint.
    const preference = new MutationObserver(sync);
    preference.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [REDUCED_MOTION_WATCH.attribute],
    });
    const watcher = new MutationObserver(repaint);
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent"],
    });

    void Promise.all([import("lottie-web"), loadFile(art.path)])
      .then(([{ default: lottie }, data]) => {
        lottieLib = lottie;
        raw = data;
        start();
      })
      .catch(() => {
        /* The fallback stays visible if loading fails. */
      });

    return () => {
      disposed = true;
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      watcher.disconnect();
      preference.disconnect();
      item.current?.destroy();
      item.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, width === null]);

  useEffect(() => {
    if (!replay || frameRef.current !== undefined || motionReduced()) return;
    item.current?.goToAndPlay(0, true);
  }, [replay]);

  useEffect(sync, [active, art, frame]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <span ref={host} className={className} aria-hidden="true" />
      {!loaded && fallback}
    </>
  );
}
