// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import {
  brandMotionReduced,
  brandRevealSettled,
  markBrandRevealPlayed,
} from "./brand-session";
import s from "./Brand.module.css";

/**
 * The one place the FrenchPace logo appears. The artwork is in public/brand (docs/brand holds the
 * other languages for later) and keeps its own colours; this component only chooses which file to
 * show and how big. Light or dark follows the app's own theme (`html[data-theme]`), not the device's.
 *
 *   logo    the wordmark. With `reveal` it plays its reveal once per browser session where it first
 *           appears, then settles on the still logo drawn in the same place, so nothing jumps.
 *   mark    the app mark: the black tile with the P and no text.
 *   loader  the typing loader, for plain waits. Use LoadingRow in Progress.tsx rather than this.
 *
 * Reduced motion (the device setting or Réglages) shows the finished logo, and the loader at rest.
 * Lottie stays the AI generating animation; nothing here replaces it.
 */
/** `initial`: the word's first letter and the logo's flag stop, for one small round place. */
export type BrandVariant = "logo" | "mark" | "initial" | "loader";
export type BrandSize = "sm" | "md" | "lg";
/** `auto` follows the app theme. A surface with its own fixed look, such as the news stage, sets one. */
export type BrandTone = "auto" | "light" | "dark";

/** pending: waiting to be shown or started. playing: the reveal runs. settling: the still logo is under
 * the reveal's last frame, which fades out. still: the logo as it stays. */
type RevealState = "pending" | "playing" | "settling" | "still";

export default function Brand({
  variant = "logo",
  size = "md",
  tone = "auto",
  reveal = false,
  active = true,
  label,
  className = "",
}: {
  variant?: BrandVariant;
  size?: BrandSize;
  /** For the logo and the mark. */
  tone?: BrandTone;
  /** Only for the logo: play the reveal once per session. */
  reveal?: boolean;
  /**
   * Only with `reveal`. False while the logo cannot be seen, such as a closed sidebar, so the reveal
   * waits and plays when the logo first shows instead of running unseen.
   */
  active?: boolean;
  /** Accessible name. Defaults to FrenchPace; the loader is decorative unless it has one. */
  label?: string;
  className?: string;
}) {
  const revealing = variant === "logo" && reveal;
  const [state, setState] = useState<RevealState>(revealing ? "pending" : "still");
  const root = useRef<HTMLSpanElement>(null);
  const started = useRef(false);
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = () => {
    if (!running.current) return;
    running.current = false;
    if (timer.current) clearTimeout(timer.current);
    // The reveal's last frame is the still logo. The two are drawn in the same place but not on
    // the same pixels, so the reveal fades out over the still logo instead of cutting to it.
    setState("settling");
    timer.current = setTimeout(() => setState("still"), motionLength(root.current, "--motion-exit", 150));
  };

  useEffect(() => {
    if (!revealing || !active || started.current) return;
    started.current = true;
    if (brandRevealSettled() || brandMotionReduced()) {
      setState("still");
      return;
    }
    markBrandRevealPlayed();
    running.current = true;
    setState("playing");
    // If the file never loads or never reports, the still logo still arrives.
    timer.current = setTimeout(finish, revealLength(root.current) * 3);
  }, [revealing, active]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  /** The artwork is on screen: from here the reveal runs for its own length, plus a little slack. */
  const loaded = () => {
    if (!running.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(finish, revealLength(root.current, true));
  };

  const named = variant !== "loader" || Boolean(label);
  return (
    <span
      ref={root}
      className={`${s.root} ${className}`}
      data-brand={variant}
      data-size={size}
      data-tone={tone === "auto" ? undefined : tone}
      data-state={revealing ? state : undefined}
      role={variant === "loader" ? (label ? "status" : undefined) : "img"}
      aria-label={named ? (label ?? "FrenchPace") : undefined}
      aria-hidden={named ? undefined : true}
    >
      <span className={`${s.layer} ${s[variant]}`} />
      {(state === "playing" || state === "settling") && (
        <>
          {/* Both themes load; the stylesheet shows the one that matches the app. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={`${s.reveal} ${s.revealLight}`}
            src="/brand/logo-reveal-light.svg"
            alt=""
            aria-hidden="true"
            onLoad={loaded}
            onError={finish}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={`${s.reveal} ${s.revealDark}`}
            src="/brand/logo-reveal-dark.svg"
            alt=""
            aria-hidden="true"
            onLoad={loaded}
            onError={finish}
          />
        </>
      )}
    </span>
  );
}

/** A duration token in milliseconds. The fallback only matters if the stylesheet is missing. */
function motionLength(element: HTMLElement | null, name: string, fallback: number) {
  const value = getComputedStyle(element ?? document.documentElement).getPropertyValue(name).trim();
  const number = parseFloat(value);
  if (Number.isNaN(number)) return fallback;
  return value.endsWith("ms") ? number : number * 1000;
}

/** The reveal's length from the --brand-reveal token, plus slack when asked. */
function revealLength(element: HTMLElement | null, withSlack = false) {
  return (
    motionLength(element, "--brand-reveal", 3320) +
    (withSlack ? motionLength(element, "--brand-reveal-slack", 300) : 0)
  );
}
