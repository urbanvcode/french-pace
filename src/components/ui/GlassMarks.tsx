"use client";

import { useCallback, useContext, useId, useRef, useState, type SVGProps } from "react";
import { MarkLook } from "./mark-look-context";

/**
 * The shelf's own marks, in the look the user chose (U.9, A · Teinté): thick tinted glass in the
 * logo's flag colours, or the same drawings in the page's ink. MarkLook says which, as it does for
 * the queue, the sound and the tutor. No file to load: only tokens and the rules in motion.css.
 * Nothing moves at rest, and under reduced motion nothing moves at all.
 */
export type MarkKind = "bell" | "mail" | "user";
export type Gesture = "hover" | "open" | "close" | "arrive";

/** Each takes one colour of the logo's flag, in its place: on the French flag blue, white and red. */
const slot = (n: 1 | 2 | 3) => ({
  light: `var(--flag-${n}-bright)`,
  middle: `var(--flag-${n})`,
  deep: `var(--flag-${n}-deep)`,
});
type Colours = ReturnType<typeof slot>;
const colours: Record<MarkKind, Colours> = { mail: slot(1), user: slot(2), bell: slot(3) };

/* ---------------------------------------- Shapes, on a 48 grid ------------------------------------ */

type Shape = { d: string } | { cx: number; cy: number; r: number };
type Blob = { cx: number; cy: number; rx: number; ry: number };
type Part = { shape: Shape; glow: Blob; sheen: Blob; glint?: string };

const draw = (shape: Shape, props: SVGProps<SVGPathElement> & SVGProps<SVGCircleElement>) =>
  "d" in shape ? <path d={shape.d} {...props} /> : <circle {...shape} {...props} />;

/** A round bead of glass: its light is worked out from its size. */
const bead = (cx: number, cy: number, r: number): Part => ({
  shape: { cx, cy, r },
  glow: { cx, cy: cy + r * 0.86, rx: r * 0.6, ry: r * 0.24 },
  sheen: { cx: cx - r * 0.1, cy: cy - r * 0.68, rx: r * 0.56, ry: r * 0.26 },
});

const bellBody: Part = {
  shape: {
    d: "M24 5.5c7.6 0 12 5.6 12 12.6 0 3.5.2 6.4 1.1 8.9.9 2.4 2.5 4.2 4 5.7 1.5 1.5.6 4-1.7 4H8.6c-2.3 0-3.2-2.5-1.7-4 1.5-1.5 3.1-3.3 4-5.7.9-2.5 1.1-5.4 1.1-8.9 0-7 4.4-12.6 12-12.6Z",
  },
  glow: { cx: 24, cy: 35, rx: 15, ry: 5.5 },
  sheen: { cx: 21, cy: 10, rx: 9, ry: 5 },
  glint: "M16.4 18c.2-3.6 2.2-6.3 5.2-7.2",
};
const bellClapper = bead(24, 41.4, 4.3);

const mailBody: Part = {
  shape: { d: "M11 10h26a7 7 0 0 1 7 7v15a7 7 0 0 1-7 7H11a7 7 0 0 1-7-7V17a7 7 0 0 1 7-7Z" },
  glow: { cx: 24, cy: 38, rx: 17, ry: 5 },
  sheen: { cx: 24, cy: 12, rx: 18, ry: 5 },
};
const mailFlap: Part = {
  shape: {
    d: "M9 10h30c2.5 0 3.6 3.1 1.7 4.7L27.4 25.4a5.3 5.3 0 0 1-6.8 0L7.3 14.7C5.4 13.1 6.5 10 9 10Z",
  },
  glow: { cx: 24, cy: 27, rx: 6, ry: 1 },
  sheen: { cx: 22, cy: 10, rx: 14, ry: 2.2 },
};
const mailSeal = bead(24, 25.6, 3.9);
const mailFold = "M8.2 14.6 21 24.6a4.8 4.8 0 0 0 6 0l12.8-10";

const userHead: Part = { ...bead(24, 14.5, 9.4), glint: "M18.6 13.2c.3-2 1.4-3.3 3.1-3.9" };
const userBody: Part = {
  shape: {
    d: "M24 26.6c10 0 17 5.8 17.8 12.8.2 2-1.3 3.6-3.3 3.6H9.5c-2 0-3.5-1.6-3.3-3.6C7 32.4 14 26.6 24 26.6Z",
  },
  glow: { cx: 24, cy: 42, rx: 15, ry: 5 },
  sheen: { cx: 20, cy: 29, rx: 11, ry: 3.6 },
  glint: "M12.4 36.4c1.4-2.8 3.8-4.8 6.8-5.8",
};

const pill = (x: number): Part => ({
  shape: { d: `M${x + 4.5} 10a4.5 4.5 0 0 1 4.5 4.5v19a4.5 4.5 0 0 1-9 0v-19a4.5 4.5 0 0 1 4.5-4.5Z` },
  glow: { cx: x + 4.5, cy: 37, rx: 3.4, ry: 2 },
  sheen: { cx: x + 3.6, cy: 13, rx: 3, ry: 2 },
});
const triangle: Part = {
  shape: { d: "M14 13c0-3.1 3.4-5 6-3.4l17.4 10.9c2.5 1.6 2.5 5.3 0 6.9L20 38.4c-2.6 1.6-6-.3-6-3.4V13Z" },
  glow: { cx: 22, cy: 33, rx: 7, ry: 3 },
  sheen: { cx: 20, cy: 14, rx: 5, ry: 2.4 },
};
const square: Part = {
  shape: { d: "M18 11h12a7 7 0 0 1 7 7v12a7 7 0 0 1-7 7H18a7 7 0 0 1-7-7V18a7 7 0 0 1 7-7Z" },
  glow: { cx: 24, cy: 36, rx: 10, ry: 3 },
  sheen: { cx: 22, cy: 13, rx: 9, ry: 2.6 },
  glint: "M15.6 21c.2-2.4 1.5-4.2 3.8-5",
};

/* ------------------------------------------- The glass recipe ------------------------------------- */

/** One set of gradients and blurs, shared by every part of a mark. */
function Defs({ id, tint }: { id: string; tint: Colours }) {
  return (
    <defs>
      <linearGradient id={`${id}-body`} x1="0.2" y1="0" x2="0.72" y2="1">
        <stop offset="0" style={{ stopColor: tint.light }} />
        <stop offset="0.55" style={{ stopColor: tint.middle }} />
        <stop offset="1" style={{ stopColor: tint.deep }} />
      </linearGradient>
      <linearGradient id={`${id}-rim`} x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.98 }} />
        <stop offset="0.45" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.16 }} />
        <stop offset="1" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.72 }} />
      </linearGradient>
      <linearGradient id={`${id}-sweep`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0 }} />
        <stop offset="0.5" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.8 }} />
        <stop offset="1" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0 }} />
      </linearGradient>
      <filter id={`${id}-soft`} x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="1.3" />
      </filter>
    </defs>
  );
}

/** Thick glass: the colour in the shape, light gathered low inside, a sheen high up, a bright rim. */
function Glass({ id, part, name, shadow = true }: { id: string; part: Part; name: string; shadow?: boolean }) {
  const clip = `${id}-${name}`;
  return (
    <>
      {shadow &&
        draw(part.shape, {
          fill: `url(#${id}-body)`,
          filter: `url(#${id}-soft)`,
          className: "shelf-mark-cast",
        })}
      {draw(part.shape, { fill: `url(#${id}-body)` })}
      <clipPath id={clip}>{draw(part.shape, {})}</clipPath>
      <g clipPath={`url(#${clip})`}>
        <ellipse {...part.glow} className="shelf-mark-glow" filter={`url(#${id}-soft)`} />
        <ellipse {...part.sheen} className="shelf-mark-sheen" filter={`url(#${id}-soft)`} />
        <rect x="-20" y="0" width="14" height="48" fill={`url(#${id}-sweep)`} data-part="sweep" className="shelf-mark-sweep" />
      </g>
      {draw(part.shape, { fill: "none", stroke: `url(#${id}-rim)`, className: "shelf-mark-rim" })}
      {part.glint && <path d={part.glint} className="shelf-mark-glint" />}
    </>
  );
}

function GlassGlyph({ kind, id }: { kind: MarkKind; id: string }) {
  if (kind === "bell")
    return (
      <>
        <g data-part="bell-clapper">
          <Glass id={id} part={bellClapper} name="clapper" />
        </g>
        <g data-part="bell-body">
          <Glass id={id} part={bellBody} name="body" />
        </g>
      </>
    );
  if (kind === "mail")
    return (
      <>
        <Glass id={id} part={mailBody} name="body" />
        {/* The fold stays, and the flap lifts away from it: open, that's a roof over a fold. */}
        <path d={mailFold} className="shelf-mark-fold" />
        <g data-part="mail-flap">
          <Glass id={id} part={mailFlap} name="flap" shadow={false} />
          <path d={mailFold} className="shelf-mark-fold" />
        </g>
        <g data-part="mail-seal">
          <circle {...mailSeal.shape} className="shelf-mark-seal" />
        </g>
      </>
    );
  return (
    <>
      <g data-part="user-body">
        <Glass id={id} part={userBody} name="body" />
      </g>
      <g data-part="user-head">
        <Glass id={id} part={userHead} name="head" />
      </g>
    </>
  );
}

function Ripples({ stroke, r }: { stroke: string; r: number }) {
  return (
    <>
      <circle data-part="ripple" className="shelf-mark-ripple" cx={r + 3} cy={r + 3} r={r} stroke={stroke} />
      <circle data-part="ripple-late" className="shelf-mark-ripple" cx={r + 3} cy={r + 3} r={r} stroke={stroke} />
    </>
  );
}

/* --------------------------------------- The plain set, in ink ------------------------------------ */

const plainFold = "M3.8 7.6 10.7 13a2.1 2.1 0 0 0 2.6 0l6.9-5.4";

function PlainGlyph({ kind }: { kind: MarkKind }) {
  const line = { fill: "none", stroke: "currentColor" };
  if (kind === "bell")
    return (
      <>
        <Ripples stroke="currentColor" r={9} />
        <g data-part="bell-body">
          <path
            {...line}
            d="M12 3.2c3.5 0 5.6 2.6 5.6 6 0 1.6.1 3 .5 4.2.4 1.1 1.2 2 1.9 2.7.5.5.2 1.2-.5 1.2H4.5c-.7 0-1-.7-.5-1.2.7-.7 1.5-1.6 1.9-2.7.4-1.2.5-2.6.5-4.2 0-3.4 2.1-6 5.6-6Z"
          />
        </g>
        <g data-part="bell-clapper">
          <circle cx="12" cy="20.5" r="1.9" fill="currentColor" />
        </g>
      </>
    );
  if (kind === "mail")
    return (
      <>
        <rect {...line} x="2.8" y="6" width="18.4" height="13.4" rx="3.4" />
        <path {...line} d={plainFold} />
        <path {...line} data-part="mail-flap" d={plainFold} />
        <circle data-part="mail-seal" cx="12" cy="13.8" r="1.9" fill="currentColor" />
      </>
    );
  return (
    <>
      <circle data-part="user-head" cx="12" cy="7.8" r="3.9" fill="currentColor" />
      <path {...line} data-part="user-body" d="M4.4 20.2c.4-4.2 3.4-6.6 7.6-6.6s7.2 2.4 7.6 6.6" />
    </>
  );
}

/* ---------------------------------------------- One mark ----------------------------------------- */

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.dataset.reducedMotion === "true";

/**
 * When a mark moves: one gesture at a time, played through, so a pointer crossing it can't make it
 * stutter. A forced one (opening, something new) takes over. Under reduced motion none starts.
 */
export function useGesture() {
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const busy = useRef(false);
  const play = useCallback((next: Gesture, force = false) => {
    if (reduced() || (busy.current && !force)) return;
    busy.current = true;
    setGesture(next);
  }, []);
  const done = useCallback(() => {
    busy.current = false;
    setGesture(null);
  }, []);
  return { gesture, play, done };
}

export function ShelfMark({
  kind,
  gesture = null,
  open = false,
  onDone,
}: {
  kind: MarkKind;
  gesture?: Gesture | null;
  /** Its menu is open. Only the envelope rests differently: it stays open. */
  open?: boolean;
  onDone?: () => void;
}) {
  const look = useContext(MarkLook);
  const id = useId().replace(/\W/g, "");
  const glass = look === "lottie";
  return (
    <span
      className={`shelf-mark ${glass ? "shelf-mark-look-glass" : "shelf-mark-look-plain"}`}
      data-mark={kind}
      data-look={glass ? "glass" : "plain"}
      data-gesture={gesture ?? undefined}
      data-open={open || undefined}
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) onDone?.();
      }}
    >
      {glass ? (
        <svg viewBox="0 0 48 48" className="shelf-mark-glass">
          <Defs id={id} tint={colours[kind]} />
          {kind !== "user" && <Ripples stroke={colours[kind].middle} r={21} />}
          <g data-part="jelly">
            <GlassGlyph kind={kind} id={id} />
          </g>
        </svg>
      ) : (
        <svg viewBox="2 2 20 20" className="shelf-mark-glyph">
          <PlainGlyph kind={kind} />
        </svg>
      )}
    </span>
  );
}

/* ------------------------------------- The sound card's controls ---------------------------------- */

/**
 * Play, pause and stop, in the flag's blue and red, or solid ink in the plain look. They sit in round
 * buttons on the sound card. A caller's size is ignored, as the glass needs this room to read.
 */
function SoundMark({ parts, tint }: { parts: Part[]; tint: Colours }) {
  const look = useContext(MarkLook);
  const id = useId().replace(/\W/g, "");
  if (look !== "lottie")
    return (
      <svg viewBox="0 0 48 48" className="shelf-mark-sound-ink" aria-hidden="true">
        {parts.map((part, index) => (
          <path key={index} d={(part.shape as { d: string }).d} />
        ))}
      </svg>
    );
  return (
    <svg viewBox="0 0 48 48" className="shelf-mark-sound-glass" aria-hidden="true">
      <Defs id={id} tint={tint} />
      {parts.map((part, index) => (
        <Glass key={index} id={id} part={part} name={`part${index}`} />
      ))}
    </svg>
  );
}

const playParts = [triangle];
const pauseParts = [pill(13), pill(26)];
const stopParts = [square];
type SoundIconProps = { size?: number | string; fill?: string; className?: string };
export const SoundPlayIcon = (_: SoundIconProps) => <SoundMark parts={playParts} tint={slot(1)} />;
export const SoundPauseIcon = (_: SoundIconProps) => <SoundMark parts={pauseParts} tint={slot(1)} />;
export const SoundStopIcon = (_: SoundIconProps) => <SoundMark parts={stopParts} tint={slot(3)} />;
