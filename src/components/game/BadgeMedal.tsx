// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, type CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import s from "./BadgeMedal.module.css";

export type MedalLevel = 0 | 1 | 2 | 3;
export type MedalLook = "medal" | "crest";
const METALS = ["locked", "bronze", "silver", "gold"] as const;
const LEVEL_WORDS = ["à débloquer", "bronze", "argent", "or"];

/** A five-point star centred on (x, y). */
function star(x: number, y: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${(x + Math.cos(a) * rr).toFixed(2)},${(y + Math.sin(a) * rr).toFixed(2)}`);
  }
  return pts.join(" ");
}

/**
 * A badge as something worth earning (8 Dec 2026): struck metal in bronze, silver or gold, with the
 * badge's icon embossed, its level as stars and a ribbon in the flag's colours. Two looks: a round
 * medal, or a crest (a shield with a banner). Locked, it is a grey blank with a progress arc around
 * it. `arrive` plays the unlock: it flips in and a shine crosses it, once; nothing under reduced motion.
 */
export default function BadgeMedal({
  icon: Icon,
  level,
  look = "medal",
  size = "md",
  progress,
  value,
  arrive = false,
  label,
}: {
  icon: LucideIcon;
  level: MedalLevel;
  look?: MedalLook;
  size?: "sm" | "md" | "lg" | "xl";
  /** 0 to 1 toward the next level, drawn as an arc around the medal. */
  progress?: number;
  /** A short figure struck on the crest's banner, such as « 100 ». */
  value?: string;
  arrive?: boolean;
  /** The badge's name, for assistive technology. */
  label: string;
}) {
  const id = useId().replace(/:/g, "");
  const metal = METALS[level];
  const arc = progress === undefined ? null : Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const name = `${label}, ${LEVEL_WORDS[level]}${arc !== null && level < 3 ? `, ${arc} % vers le niveau suivant` : ""}`;
  return (
    <span className={`${s.medal} ${s[size]} ${arrive ? s.arrive : ""}`} data-metal={metal} data-look={look} role="img" aria-label={name}>
      <svg viewBox="0 0 100 120" aria-hidden="true" className={s.art}>
        <defs>
          <linearGradient id={`${id}-m`} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0" className={s.stopLight} />
            <stop offset="0.45" className={s.stopBody} />
            <stop offset="1" className={s.stopDeep} />
          </linearGradient>
          <linearGradient id={`${id}-f`} x1="0.2" y1="1" x2="0.8" y2="0">
            <stop offset="0" className={s.stopLight} />
            <stop offset="0.6" className={s.stopBody} />
            <stop offset="1" className={s.stopBody} />
          </linearGradient>
          <clipPath id={`${id}-c`}>
            {look === "medal" ? <circle cx="50" cy="50" r="38" /> : <path d="M50 10 L84 21 V54 C84 78 68 94 50 103 C32 94 16 78 16 54 V21 Z" />}
          </clipPath>
        </defs>

        {/* Ribbon tails in the flag's colours, behind the medal */}
        {look === "medal" && level > 0 && (
          <g className={s.ribbon}>
            <path d="M34 74 L24 114 L34 107 L42 116 L48 80 Z" className={s.ribbonA} />
            <path d="M66 74 L76 114 L66 107 L58 116 L52 80 Z" className={s.ribbonB} />
          </g>
        )}

        {arc !== null && level < 3 && look === "medal" && (
          <g className={s.progress}>
            <circle cx="50" cy={look === "medal" ? 50 : 57} r="47" pathLength={100} className={s.track} />
            <circle
              cx="50"
              cy={look === "medal" ? 50 : 57}
              r="47"
              pathLength={100}
              className={s.arc}
              style={{ "--arc": arc } as CSSProperties}
            />
          </g>
        )}

        {look === "medal" ? (
          <>
            <circle cx="50" cy="50" r="40" fill={`url(#${id}-m)`} className={s.body} />
            <circle cx="50" cy="50" r="38.5" className={s.milled} />
            <circle cx="50" cy="50" r="31" fill={`url(#${id}-f)`} className={s.face} />
            <circle cx="50" cy="50" r="31" className={s.faceRim} />
          </>
        ) : (
          <>
            <path d="M50 6 L88 18 V54 C88 81 70 98 50 108 C30 98 12 81 12 54 V18 Z" fill={`url(#${id}-m)`} className={s.body} />
            <path d="M50 14 L80 24 V54 C80 75 66 89 50 97 C34 89 20 75 20 54 V24 Z" fill={`url(#${id}-f)`} className={s.face} />
            <path d="M50 14 L80 24 V54 C80 75 66 89 50 97 C34 89 20 75 20 54 V24 Z" className={s.faceRim} />
            {level > 0 && (
              <g className={s.banner}>
                <path d="M6 78 H94 L88 86 L94 94 H6 L12 86 Z" className={s.bannerBack} />
                <rect x="12" y="76" width="76" height="16" rx="2" className={s.bannerFront} />
                {value && (
                  <text x="50" y="87.6" textAnchor="middle" className={s.bannerText}>
                    {value}
                  </text>
                )}
              </g>
            )}
          </>
        )}

        {/* Level stars */}
        {level > 0 && (
          <g className={s.stars}>
            {Array.from({ length: level }, (_, i) => {
              const spread = (i - (level - 1) / 2) * 11;
              const y = look === "medal" ? 70 : 31;
              return <polygon key={i} points={star(50 + spread, y, 4.2)} />;
            })}
          </g>
        )}

        {/* The shine that crosses the metal */}
        {level > 0 && (
          <g clipPath={`url(#${id}-c)`}>
            <rect x="-60" y="-10" width="26" height="140" className={s.shine} />
          </g>
        )}
      </svg>
      <span className={s.icon} data-look={look} aria-hidden="true">
        <Icon strokeWidth={2.2} />
      </span>
    </span>
  );
}
