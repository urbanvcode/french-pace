// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";
import { TONGUES, life, tonguePath } from "./fire-shape";
import s from "./FlameMascot.module.css";

export type FlameMood = "asleep" | "happy" | "cheer" | "worried";
export type FlameTier = "none" | "ember" | "flame" | "blue" | "violet";

/** The streak's stage by length: étincelle (1–6), flamme (7–29), brasier (30–99), grand feu (100+). */
export function flameTier(days: number): FlameTier {
  if (days <= 0) return "none";
  if (days < 7) return "ember";
  if (days < 30) return "flame";
  if (days < 100) return "blue";
  return "violet";
}
export const TIER_NAMES: Record<FlameTier, string> = {
  none: "Éteinte",
  ember: "Étincelle",
  flame: "Flamme",
  blue: "Brasier",
  violet: "Grand feu",
};

const EYES: Record<FlameMood, string[]> = {
  happy: [],
  worried: [],
  cheer: ["M41 104Q47 95 53 104", "M67 104Q73 95 79 104"],
  asleep: ["M41 101Q47 106 53 101", "M67 101Q73 106 79 101"],
};

/** How hard it burns, how fast, and how tall, by mood. */
const BURN: Record<FlameMood, { lick: number; speed: number; tall: number }> = {
  happy: { lick: 1, speed: 1, tall: 1 },
  cheer: { lick: 1.35, speed: 1.3, tall: 1.08 },
  worried: { lick: 1.5, speed: 1.7, tall: 0.72 },
  asleep: { lick: 0.35, speed: 0.35, tall: 0.6 },
};
const SPARKS = [22, 98, 44, 80, 62];

/**
 * The streak's mascot (redrawn 22 Dec 2026): a flame that burns. Asleep and grey until today counts, happy
 * when lit, cheering at a milestone, worried when the streak is at risk; its colour follows the tier.
 * Its tongues are drawn again at every frame, with waves that climb and lick, small flames that leave the
 * tip, sparks and a flickering glow; the face sits on its heart, which stays still. It burns at every size
 * (the user, 23 Dec 2026); a small one leaves out the sparks and the glow. Under reduced motion it is drawn
 * once, and it rests when it is off the screen.
 */
export default function FlameMascot({
  days,
  mood = days > 0 ? "happy" : "asleep",
  size = 96,
  play = 0,
  className = "",
}: {
  days: number;
  mood?: FlameMood;
  /** Its height in pixels; the width follows. */
  size?: number;
  /** Change it to replay its arrival. */
  play?: number;
  className?: string;
}) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const tier = mood === "asleep" ? "none" : flameTier(Math.max(1, days));
  const small = size < 44;
  /** Room for the sparks, the loose flames and the glow. */
  const whole = size >= 80;
  const burn = BURN[mood];
  const shape = (index: number, time: number) => tonguePath({ ...TONGUES[index], lick: TONGUES[index].lick * burn.lick * (small ? 1.35 : 1), height: TONGUES[index].height * burn.tall }, time);
  useEffect(() => {
    const element = root.current;
    if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true") return;
    const tongues = [...element.querySelectorAll<SVGPathElement>("[data-tongue]")];
    const loose = [...element.querySelectorAll<SVGPathElement>("[data-loose]")];
    const sparks = [...element.querySelectorAll<SVGCircleElement>("[data-spark]")];
    const glow = element.querySelector<HTMLElement>("[data-glow]");
    let frame = 0;
    let time = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const passed = now - last;
      // Thirty times a second is enough for fire, twenty for a small one.
      if (passed < (small ? 48 : 30)) return;
      last = now;
      time += (Math.min(passed, 100) / 1000) * burn.speed;
      tongues.forEach((path, index) => path.setAttribute("d", shape(index, time)));
      const top = 136 - 126 * burn.tall;
      loose.forEach((path, index) => {
        const age = life(time, index, 0.62);
        const sway = 6 * Math.sin(time * 3 + index * 4);
        path.setAttribute("d", tonguePath({ x: 60 + sway + (index ? 12 : -5), y: top + 26 - age * 44, width: 7 * (1 - age), height: 22 * (1 - age * 0.6), seed: index * 3, lick: 1.4 }, time));
        path.style.opacity = String(Math.min(1, age * 5) * (1 - age));
      });
      sparks.forEach((spark, index) => {
        const age = life(time, index, 0.4);
        spark.setAttribute("cx", String(SPARKS[index] + 9 * Math.sin(time * 2.4 + index * 2)));
        spark.setAttribute("cy", String(92 - age * 104));
        spark.style.opacity = String(Math.min(1, age * 6) * (1 - age));
      });
      if (glow) glow.style.opacity = String(0.55 + 0.16 * Math.sin(time * 6.3) + 0.12 * Math.sin(time * 10.7 + 1));
    };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = performance.now();
      if (entry.isIntersecting) frame = requestAnimationFrame(draw);
    });
    seen.observe(element);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
    };
    // The mood and the size set how it burns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mood, small, whole, play]);
  return (
    <span key={play} ref={root} className={`${s.flame} ${className}`} data-part="flame-mascot" data-played={play ? "" : undefined} data-tier={tier} data-mood={mood} style={{ "--flame-size": `${size}px` } as CSSProperties} aria-hidden="true">
      {whole && mood !== "asleep" && <span className={s.halo} data-glow />}
      <svg viewBox="0 0 120 140">
        <defs>
          <linearGradient id={`${id}outer`} x1="0" y1="0" x2="0" y2="1">
            <stop className={s.hot} offset="0" />
            <stop className={s.deep} offset="1" />
          </linearGradient>
          <linearGradient id={`${id}middle`} x1="0" y1="0" x2="0" y2="1">
            <stop className={s.tip} offset="0" />
            <stop className={s.warm} offset="1" />
          </linearGradient>
          <linearGradient id={`${id}core`} x1="0" y1="0" x2="0" y2="1">
            <stop className={s.edge} offset="0" />
            <stop className={s.heart} offset="0.75" />
          </linearGradient>
        </defs>
        {whole && mood !== "asleep" && SPARKS.map((x, index) => <circle key={x} data-spark className={s.spark} cx={x} cy="60" r={index % 2 ? 1.7 : 2.5} opacity="0" />)}
        <g className={s.body}>
          {whole && mood !== "asleep" && [0, 1].map((index) => <path key={index} data-loose fill={`url(#${id}outer)`} opacity="0" />)}
          {TONGUES.map((tongue, index) => (
            <path key={index} data-tongue fill={`url(#${id}${tongue.part})`} d={shape(index, 0.6)} />
          ))}
          <g className={s.face}>
            {EYES[mood].length ? (
              EYES[mood].map((path) => <path key={path} d={path} />)
            ) : (
              <g className={s.eyes}>
                {[47, 73].map((x) => (
                  <g key={x}>
                    <ellipse cx={x} cy="101" rx="5.4" ry="6.8" />
                    <circle className={s.glint} cx={x + 1.8} cy="98.2" r="2" />
                  </g>
                ))}
              </g>
            )}
            {mood === "worried" && (
              <>
                <path d="M39 91L50 88" />
                <path d="M81 91L70 88" />
              </>
            )}
            {mood === "cheer" ? <path className={s.laugh} d="M50 110Q60 114 70 110Q68 125 60 125Q52 125 50 110Z" /> : mood === "worried" ? <path d="M55 117Q60 113 65 117" /> : mood === "asleep" ? <path d="M56 115Q60 117 64 115" /> : <path d="M53 112Q60 119 67 112" />}
            {mood !== "asleep" && !small && (
              <g className={s.cheeks}>
                <ellipse cx="38" cy="111" rx="4.6" ry="2.9" />
                <ellipse cx="82" cy="111" rx="4.6" ry="2.9" />
              </g>
            )}
          </g>
        </g>
      </svg>
    </span>
  );
}
