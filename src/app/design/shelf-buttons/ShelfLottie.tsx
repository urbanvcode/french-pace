"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AnimationItem } from "lottie-web";
import { applyLottiePalette, readPageToken } from "@/lib/lottie-palette";

/**
 * Stage 1 only. `LottieMark` can only load the names in `animations.ts`, which U.3 is changing, so
 * this plays any file from a given range and rests on one frame. At stage 2 the picked marks join
 * `animations.ts`, `LottieMark` gets a range, and this file goes.
 */
const files = new Map<string, Promise<unknown>>();
const load = (path: string) => {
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

export type Play = { from: number; to: number; n: number };

export default function ShelfLottie({
  path,
  className,
  rest = 0,
  play,
  onDone,
  fallback,
}: {
  path: string;
  className?: string;
  /** The frame it stands on. A frozen frame in a strip is just a rest. */
  rest?: number;
  /** A new `n` plays this range once. */
  play?: Play | null;
  onDone?: () => void;
  fallback?: ReactNode;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const item = useRef<AnimationItem | null>(null);
  const [loaded, setLoaded] = useState(false);
  const restRef = useRef(rest);
  restRef.current = rest;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let disposed = false;
    let raw: unknown;
    let lottie: typeof import("lottie-web").default | undefined;
    const start = (frame: number) => {
      if (disposed || !host.current || !lottie || !raw) return;
      item.current?.destroy();
      const animation = lottie.loadAnimation({
        container: host.current,
        renderer: "svg",
        loop: false,
        autoplay: false,
        animationData: applyLottiePalette(raw, readPageToken),
      });
      item.current = animation;
      animation.addEventListener("DOMLoaded", () => {
        if (disposed) return;
        setLoaded(true);
        animation.goToAndStop(frame, true);
      });
      animation.addEventListener("complete", () => done.current?.());
    };
    const watcher = new MutationObserver(() => start(restRef.current));
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent"],
    });
    void Promise.all([import("lottie-web"), load(path)])
      .then(([{ default: library }, data]) => {
        lottie = library;
        raw = data;
        start(restRef.current);
      })
      .catch(() => {
        /* The fallback stays if the file can't load. */
      });
    return () => {
      disposed = true;
      watcher.disconnect();
      item.current?.destroy();
      item.current = null;
    };
  }, [path]);

  useEffect(() => {
    if (!play) item.current?.goToAndStop(rest, true);
  }, [rest, play]);

  const n = play?.n;
  useEffect(() => {
    if (!play || !item.current) return;
    item.current.playSegments([play.from, play.to], true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, loaded]);

  return (
    <>
      <span ref={host} className={className} aria-hidden="true" />
      {!loaded && fallback}
    </>
  );
}
