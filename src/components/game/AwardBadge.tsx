// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, type ReactNode } from "react";
import s from "./AwardBadge.module.css";

/**
 * The frame families: a wall of awards reads at a glance by shape. The art inside is each award's own.
 * coin: streaks and totals · scallop: a perfect month · rosette: a themed week
 * night: a first time (dark enamel) · gold: a record (gold all through)
 */
export type AwardShape = "coin" | "scallop" | "rosette" | "night" | "gold";
export type AwardHue = "blue" | "red" | "sky" | "teal" | "sun" | "orange" | "rose" | "plum" | "violet" | "cream";

function star(n: number, outer: number, inner: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI / n) * i - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    pts.push(`${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(" ");
}
/** A scalloped edge: many small bumps round a circle. */
function scallop(r: number, bumps = 16, depth = 2.6) {
  const steps = bumps * 12;
  const pts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps;
    const rr = r - depth + depth * Math.abs(Math.cos((a * bumps) / 2));
    pts.push(`${(50 + Math.cos(a) * rr).toFixed(1)},${(50 + Math.sin(a) * rr).toFixed(1)}`);
  }
  return pts.join(" ");
}
function Frame({ shape, k }: { shape: AwardShape; k: number }) {
  if (shape === "scallop") return <polygon points={scallop(47 * k)} />;
  if (shape === "rosette") return <polygon points={star(12, 47 * k, 42 * k)} strokeLinejoin="round" />;
  return <circle cx="50" cy="50" r={47 * k} />;
}

/**
 * One award (8 Dec 2026): its own small illustration on enamel, in a metal rim, with a tag for its
 * figure. Not yet earned, the same art shows as a faint line drawing, so the empty place still
 * says what there is to win. `art` is drawn on a 100 × 100 face, using the classes of
 * AwardBadge.module.css through BadgeArt.
 */
export default function AwardBadge({
  shape,
  hue = "blue",
  art,
  tag,
  earned,
  rim = "gold",
  size = "md",
  label,
}: {
  shape: AwardShape;
  hue?: AwardHue;
  art: ReactNode;
  tag?: string;
  earned: boolean;
  rim?: "gold" | "silver" | "bronze";
  size?: "sm" | "md" | "lg";
  label: string;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <span className={`${s.award} ${s[size]}`} data-shape={shape} data-hue={hue} data-earned={earned || undefined} data-rim={rim} role="img" aria-label={`${label}${earned ? "" : ", pas encore gagné"}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className={s.art}>
        <defs>
          <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className={s.rimLight} />
            <stop offset="0.5" className={s.rimBody} />
            <stop offset="1" className={s.rimDeep} />
          </linearGradient>
          <radialGradient id={`${id}-face`} cx="0.35" cy="0.3" r="0.85">
            <stop offset="0" className={s.faceLight} />
            <stop offset="1" className={s.faceBody} />
          </radialGradient>
          <clipPath id={`${id}-clip`}>
            <Frame shape={shape} k={0.84} />
          </clipPath>
        </defs>
        <g className={s.rim} fill={earned ? `url(#${id}-rim)` : undefined}>
          <Frame shape={shape} k={1} />
        </g>
        <g className={s.face} fill={earned ? `url(#${id}-face)` : undefined}>
          <Frame shape={shape} k={0.84} />
        </g>
        <g clipPath={`url(#${id}-clip)`} className={s.drawing}>
          {art}
          {earned && <ellipse cx="32" cy="18" rx="30" ry="11" className={s.gloss} />}
        </g>
        {tag && (
          <g className={s.tag}>
            <rect x={50 - tag.length * 3.4 - 6} y="82" width={tag.length * 6.8 + 12} height="14" rx="7" />
            <text x="50" y="92.2" textAnchor="middle">
              {tag}
            </text>
          </g>
        )}
      </svg>
    </span>
  );
}
