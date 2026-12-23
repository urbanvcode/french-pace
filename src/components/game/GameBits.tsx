// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ShieldIcon, iconSize } from "@/components/ui/icons";
import { WEEKDAYS } from "@/lib/schedule/planner";
import FlameMascot, { flameTier } from "./FlameMascot";
import s from "./GameBits.module.css";

const reducedMotion = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.dataset.reducedMotion === "true");

const PIECES = 36;
const CONFETTI_TONES = ["flag-1", "flag-3", "core", "ember", "violet", "flag-2"];
/**
 * A celebration: confetti in the flag colours bursts from the middle of the parent and falls, once.
 * The pieces are drawn on a fixed layer over the window, clipped to it, so they never add a scroll
 * bar or change any size. Change `trigger` to play; the parent needs position: relative.
 * Nothing under reduced motion.
 */
export function Confetti({ trigger, reach = 220 }: { trigger: number; reach?: number }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [burst, setBurst] = useState<{ n: number; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!trigger || reducedMotion() || !anchor.current) return;
    const box = anchor.current.getBoundingClientRect();
    setBurst({ n: trigger, x: box.left + box.width / 2, y: box.top + box.height * 0.4 });
  }, [trigger]);
  return (
    <>
      <span ref={anchor} className={s.anchor} aria-hidden="true" />
      {burst &&
        createPortal(
          <span key={burst.n} className={s.confetti} aria-hidden="true" data-moment="confetti">
            <span className={s.origin} style={{ left: burst.x, top: burst.y }}>
              {Array.from({ length: PIECES }, (_, i) => {
                // Spread round the circle, a little uneven, biased upward, then gravity pulls them down.
                const angle = (i / PIECES) * Math.PI * 2 + (i % 3) * 0.21;
                const distance = reach * (0.55 + ((i * 37) % 45) / 100);
                return (
                  <i
                    key={i}
                    className={s.piece}
                    data-tone={CONFETTI_TONES[i % CONFETTI_TONES.length]}
                    data-shape={i % 3 === 0 ? "dot" : "strip"}
                    style={
                      {
                        "--dx": `${Math.round(Math.cos(angle) * distance)}px`,
                        "--dy": `${Math.round(Math.sin(angle) * distance * 0.8 - reach * 0.35)}px`,
                        "--fall": `${Math.round(reach * 0.55)}px`,
                        "--spin": `${(i % 2 ? 1 : -1) * (180 + ((i * 53) % 360))}deg`,
                        "--delay": `${(i % 6) * 18}ms`,
                      } as CSSProperties
                    }
                    onAnimationEnd={i === PIECES - 1 ? () => setBurst(null) : undefined}
                  />
                );
              })}
            </span>
          </span>,
          document.body,
        )}
    </>
  );
}

export type WeekDay = "done" | "today-done" | "today" | "missed" | "rest" | "joker" | "later" | "booked";
/**
 * The week as seven flames, Monday to Sunday: lit for days that counted, a shield for a Bouclier
 * (used, or booked ahead),
 * a moon for rest, an empty ring for missed days and days to come. Today is ringed; when it counts,
 * its flame pops in.
 */
export function WeekFlames({ days, streak, compact = false }: { days: WeekDay[]; streak: number; compact?: boolean }) {
  const tier = flameTier(Math.max(1, streak));
  return (
    <ol className={s.week} data-compact={compact || undefined} aria-label="Votre semaine">
      {WEEKDAYS.map((label, i) => {
        const state = days[i] || "later";
        const lit = state === "done" || state === "today-done";
        return (
          <li
            key={label}
            className={s.day}
            data-state={state}
            data-tier={tier}
            aria-label={`${label} : ${{ done: "compté", "today-done": "aujourd’hui, compté", today: "aujourd’hui", missed: "manqué", rest: "repos", joker: "protégé par un Bouclier", booked: "Bouclier réservé", later: "à venir" }[state]}`}
          >
            <span className={`${s.dot} ${state === "today-done" ? s.pop : ""}`}>
              {lit ? (
                <FlameMascot days={{ none: 1, ember: 1, flame: 7, blue: 30, violet: 100 }[tier]} size={compact ? 14 : 22} />
              ) : state === "joker" || state === "booked" ? (
                <ShieldIcon size={compact ? iconSize.xs : iconSize.sm} aria-hidden="true" />
              ) : null}
            </span>
            {!compact && <span className={s.dayLabel}>{label.charAt(0)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** A figure with a small word under it and its icon in a soft tinted circle: « 3 h 30 · aujourd'hui ». */
export function StatTile({
  icon,
  value,
  label,
  tone = "flag-1",
  order = 0,
}: {
  icon: ReactNode;
  value: ReactNode;
  label: string;
  tone?: "flag-1" | "flag-3" | "ember" | "violet";
  order?: number;
}) {
  return (
    <div className={`${s.tile} motion-enter`} data-tone={tone} style={{ "--motion-order": order } as CSSProperties}>
      <span className={s.blob} aria-hidden="true">
        {icon}
      </span>
      <strong className={s.tileValue}>{value}</strong>
      <span className={s.tileLabel}>{label}</span>
    </div>
  );
}

/** What the mascot says: a rounded bubble with a tail toward it. */
export function SpeechBubble({ children }: { children: ReactNode }) {
  return (
    <div className={`${s.bubble} motion-enter`} style={{ "--motion-order": 2 } as CSSProperties}>
      {children}
    </div>
  );
}
