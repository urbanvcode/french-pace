"use client";

import { useCallback, useId, useRef, useState, type CSSProperties } from "react";
import ShelfLottie, { type Play } from "./ShelfLottie";
import s from "./marks.module.css";

export type MarkKind = "bell" | "mail" | "user";
/** The three colourful directions, and the one plain set that goes with whichever is picked. */
export type MarkFamily = "verre" | "galet" | "trait" | "plain";
export type Gesture = "hover" | "open" | "close" | "arrive";

/** Each takes one bead's colours from Perles, so the three together read as one set with it. */
const colours: Record<MarkKind, [string, string]> = {
  mail: ["var(--aura-sky)", "var(--aura-indigo)"],
  user: ["var(--aura-violet)", "var(--aura-rose)"],
  bell: ["var(--aura-peach)", "var(--aura-rose)"],
};
/** Under white lines a disc needs its deeper colours, or the lines fade into the light part. */
const discColours: Record<MarkKind, [string, string, string]> = {
  mail: ["var(--aura-sky)", "var(--aura-indigo)", "var(--aura-depth)"],
  user: ["var(--aura-rose)", "var(--aura-violet)", "var(--aura-depth)"],
  bell: ["var(--aura-peach)", "var(--aura-rose)", "var(--aura-violet)"],
};

/* ------------------------------------------- The Lottie set -------------------------------------- */

/** Frame ranges of the files made by scripts/animations/build-shelf-marks.mjs. Keep them together. */
const glass: Record<
  MarkKind,
  { path: string; hover: [number, number]; arrive?: [number, number]; opened?: number; close?: [number, number] }
> = {
  bell: { path: "/animations/shelf-cloche.json", hover: [0, 25], arrive: [25, 63] },
  mail: {
    path: "/animations/shelf-enveloppe.json",
    hover: [0, 25],
    arrive: [25, 63],
    opened: 9,
    close: [9, 25],
  },
  user: { path: "/animations/shelf-profil.json", hover: [0, 25] },
};

/** The frame shown for a moment in a gesture, for a frozen strip. */
function glassFrame(kind: MarkKind, gesture: Gesture | undefined, at: number) {
  const art = glass[kind];
  const range =
    gesture === "arrive" ? art.arrive : gesture === "open" && art.opened ? ([0, art.opened] as const) : art.hover;
  return range ? range[0] + (range[1] - range[0]) * at : 0;
}

function glassPlay(kind: MarkKind, gesture: Gesture | null, n: number): Play | null {
  const art = glass[kind];
  if (!gesture) return null;
  if (gesture === "arrive" && art.arrive) return { from: art.arrive[0], to: art.arrive[1], n };
  if (gesture === "open") return { from: 0, to: art.opened ?? art.hover[1], n };
  if (gesture === "close" && art.close) return { from: art.close[0], to: art.close[1], n };
  return { from: art.hover[0], to: art.hover[1], n };
}

/* --------------------------------------------- The drawn sets ------------------------------------ */

const fold = "M3.8 7.6 10.7 13a2.1 2.1 0 0 0 2.6 0l6.9-5.4";

/** One glyph on a 24 grid. Our own: a bead in each, which is the part that moves. */
function Glyph({ kind, line, bead }: { kind: MarkKind; line: string; bead: string }) {
  const stroke = { fill: "none", stroke: line };
  if (kind === "bell")
    return (
      <>
        <circle className={s.ripple} cx="12" cy="12" r="10" stroke={line} />
        <circle className={`${s.ripple} ${s.rippleLate}`} cx="12" cy="12" r="10" stroke={line} />
        <g className={s.bellBody}>
          <path
            {...stroke}
            d="M12 3.2c3.5 0 5.6 2.6 5.6 6 0 1.6.1 3 .5 4.2.4 1.1 1.2 2 1.9 2.7.5.5.2 1.2-.5 1.2H4.5c-.7 0-1-.7-.5-1.2.7-.7 1.5-1.6 1.9-2.7.4-1.2.5-2.6.5-4.2 0-3.4 2.1-6 5.6-6Z"
          />
        </g>
        <g className={s.bellClapper}>
          <circle cx="12" cy="20.5" r="1.9" fill={bead} />
        </g>
      </>
    );
  if (kind === "mail")
    return (
      <>
        <circle className={s.ripple} cx="12" cy="12" r="10" stroke={line} />
        <rect {...stroke} x="2.8" y="6" width="18.4" height="13.4" rx="3.4" />
        {/* The fold stays where it is, and its copy lifts: open, that's a roof over a fold. */}
        <path {...stroke} d={fold} />
        <path {...stroke} className={s.mailFlap} d={fold} />
        <circle className={s.mailSeal} cx="12" cy="13.8" r="1.9" fill={bead} />
      </>
    );
  return (
    <>
      <circle className={s.userHead} cx="12" cy="7.8" r="3.9" fill={bead} />
      <path {...stroke} className={s.userBody} d="M4.4 20.2c.4-4.2 3.4-6.6 7.6-6.6s7.2 2.4 7.6 6.6" />
    </>
  );
}

function DrawnMark({ kind, family }: { kind: MarkKind; family: "galet" | "trait" | "plain" }) {
  const id = useId();
  if (family === "plain")
    return (
      <svg viewBox="2 2 20 20" className={s.glyph} aria-hidden="true">
        <Glyph kind={kind} line="currentColor" bead="currentColor" />
      </svg>
    );
  if (family === "trait") {
    const [from, to] = colours[kind];
    return (
      <svg viewBox="2 2 20 20" className={s.glyph} aria-hidden="true">
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="3" y1="3" x2="21" y2="21">
            <stop offset="0" style={{ stopColor: from }} />
            <stop offset="1" style={{ stopColor: to }} />
          </linearGradient>
        </defs>
        <Glyph kind={kind} line={`url(#${id})`} bead={`url(#${id})`} />
      </svg>
    );
  }
  const [light, middle, deep] = discColours[kind];
  return (
    <svg viewBox="0 0 24 24" className={s.disc} aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="0.32" cy="0.26" r="0.92">
          <stop offset="0" style={{ stopColor: light }} />
          <stop offset="0.5" style={{ stopColor: middle }} />
          <stop offset="1" style={{ stopColor: deep }} />
        </radialGradient>
      </defs>
      <circle className={s.ripple} cx="12" cy="12" r="11.6" stroke={light} />
      <g className={s.discBack}>
        <circle cx="12" cy="12" r="11.6" fill={`url(#${id})`} />
        <circle cx="12" cy="12" r="11.2" fill="none" className={s.discRim} />
      </g>
      <g transform="translate(12 12) scale(0.62) translate(-12 -12)" className={s.discGlyph}>
        <Glyph kind={kind} line="var(--aura-glow)" bead="var(--aura-glow)" />
      </g>
    </svg>
  );
}

/* ---------------------------------------------- One mark ----------------------------------------- */

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.dataset.reducedMotion === "true";

/**
 * When a mark moves: one gesture at a time, played through, so a pointer crossing it can't make it
 * stutter. Nothing runs at rest, and under reduced motion nothing ever does.
 */
export function useGesture() {
  const [state, setState] = useState<{ gesture: Gesture | null; n: number }>({ gesture: null, n: 0 });
  const busy = useRef(false);
  const play = useCallback((gesture: Gesture, force = false) => {
    if (reduced() || (busy.current && !force)) return;
    busy.current = true;
    setState((now) => ({ gesture, n: now.n + 1 }));
  }, []);
  const done = useCallback(() => {
    busy.current = false;
    setState((now) => ({ gesture: null, n: now.n }));
  }, []);
  return { ...state, play, done };
}

export default function ShelfMark({
  kind,
  family,
  gesture = null,
  n = 0,
  open = false,
  onDone,
  frozenAt,
}: {
  kind: MarkKind;
  family: MarkFamily;
  gesture?: Gesture | null;
  n?: number;
  /** Its menu is open. Only the envelope rests differently: it stays open. */
  open?: boolean;
  onDone?: () => void;
  /** Hold this gesture at a point from 0 to 1, for a strip of frames. */
  frozenAt?: number;
}) {
  const frozen = frozenAt !== undefined;
  const style = frozen ? ({ "--mark-frozen-at": frozenAt } as CSSProperties) : undefined;
  if (family === "verre") {
    const art = glass[kind];
    const rest = frozen ? glassFrame(kind, gesture ?? undefined, frozenAt) : open ? (art.opened ?? 0) : 0;
    return (
      <span className={`${s.mark} ${s.verre}`} data-mark={kind} data-family={family} data-open={open || undefined}>
        <ShelfLottie
          path={art.path}
          className={s.art}
          rest={rest}
          play={frozen ? null : glassPlay(kind, gesture, n)}
          onDone={onDone}
          fallback={
            <span className={s.fallback}>
              <DrawnMark kind={kind} family="trait" />
            </span>
          }
        />
      </span>
    );
  }
  return (
    <span
      key={n}
      className={`${s.mark} ${s[family]}`}
      data-mark={kind}
      data-family={family}
      data-gesture={gesture ?? undefined}
      data-frozen={frozen || undefined}
      data-open={open || undefined}
      style={style}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) onDone?.();
      }}
    >
      <DrawnMark kind={kind} family={family} />
    </span>
  );
}
