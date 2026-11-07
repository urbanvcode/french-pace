"use client";

import { useCallback, useId, useRef, useState, type CSSProperties, type ReactNode, type SVGProps } from "react";
import s from "./marks.module.css";

export type MarkKind = "bell" | "mail" | "user";
/** The three liquid glass directions, and the one plain set that goes with whichever is picked. */
export type MarkFamily = "teinte" | "givre" | "lentille" | "plain";
export type Gesture = "hover" | "open" | "close" | "arrive";

/** Each takes one colour of the logo's flag, in its place: on the French flag blue, white and red. */
const slot = (n: 1 | 2 | 3) => ({
  light: `var(--flag-${n}-bright)`,
  middle: `var(--flag-${n})`,
  deep: `var(--flag-${n}-deep)`,
});
const colours: Record<MarkKind, ReturnType<typeof slot>> = {
  mail: slot(1),
  user: slot(2),
  bell: slot(3),
};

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
  shape: {
    d: "M11 10h26a7 7 0 0 1 7 7v15a7 7 0 0 1-7 7H11a7 7 0 0 1-7-7V17a7 7 0 0 1 7-7Z",
  },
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

const userHead: Part = {
  ...bead(24, 14.5, 9.4),
  glint: "M18.6 13.2c.3-2 1.4-3.3 3.1-3.9",
};
const userBody: Part = {
  shape: {
    d: "M24 26.6c10 0 17 5.8 17.8 12.8.2 2-1.3 3.6-3.3 3.6H9.5c-2 0-3.5-1.6-3.3-3.6C7 32.4 14 26.6 24 26.6Z",
  },
  glow: { cx: 24, cy: 42, rx: 15, ry: 5 },
  sheen: { cx: 20, cy: 29, rx: 11, ry: 3.6 },
  glint: "M12.4 36.4c1.4-2.8 3.8-4.8 6.8-5.8",
};

/** One set of gradients and blurs, shared by every part of a mark. */
function Defs({ id, kind }: { id: string; kind: MarkKind }) {
  const { light, middle, deep } = colours[kind];
  return (
    <defs>
      <linearGradient id={`${id}-body`} x1="0.2" y1="0" x2="0.72" y2="1">
        <stop offset="0" style={{ stopColor: light }} />
        <stop offset="0.55" style={{ stopColor: middle }} />
        <stop offset="1" style={{ stopColor: deep }} />
      </linearGradient>
      <linearGradient id={`${id}-tint`} x1="0.2" y1="0" x2="0.72" y2="1">
        <stop offset="0" style={{ stopColor: light, stopOpacity: 0.34 }} />
        <stop offset="1" style={{ stopColor: middle, stopOpacity: 0.62 }} />
      </linearGradient>
      <linearGradient id={`${id}-rim`} x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.98 }} />
        <stop offset="0.45" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.16 }} />
        <stop offset="1" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.72 }} />
      </linearGradient>
      <linearGradient id={`${id}-edge`} x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" style={{ stopColor: light, stopOpacity: 0.9 }} />
        <stop offset="1" style={{ stopColor: middle, stopOpacity: 0.9 }} />
      </linearGradient>
      <radialGradient id={`${id}-dome`} cx="0.5" cy="0.42" r="0.62">
        <stop offset="0.45" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.3 }} />
        <stop offset="1" style={{ stopColor: middle, stopOpacity: 0.34 }} />
      </radialGradient>
      <linearGradient id={`${id}-sweep`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0 }} />
        <stop offset="0.5" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0.8 }} />
        <stop offset="1" style={{ stopColor: "var(--aura-glow)", stopOpacity: 0 }} />
      </linearGradient>
      <filter id={`${id}-soft`} x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="1.3" />
      </filter>
      <filter id={`${id}-wide`} x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="2.8" />
      </filter>
    </defs>
  );
}

/** What makes it read as glass: light gathered low inside, a sheen high up, a sweep on a gesture. */
function Light({ id, part, clip }: { id: string; part: Part; clip: string }) {
  return (
    <>
      <clipPath id={clip}>{draw(part.shape, {})}</clipPath>
      <g clipPath={`url(#${clip})`}>
        <ellipse {...part.glow} className={s.glow} filter={`url(#${id}-soft)`} />
        <ellipse {...part.sheen} className={s.sheen} filter={`url(#${id}-soft)`} />
        <rect x="-20" y="0" width="14" height="48" fill={`url(#${id}-sweep)`} className={s.sweep} />
      </g>
    </>
  );
}

function Rim({ id, part, on = "rim" }: { id: string; part: Part; on?: "rim" | "edge" }) {
  return (
    <>
      {draw(part.shape, { fill: "none", stroke: `url(#${id}-${on})`, className: s.rim })}
      {part.glint && <path d={part.glint} className={s.glint} />}
    </>
  );
}

/** Thick tinted glass: the colour is in the shape, and the light passes through it. */
function Tinted({ id, part, name, shadow = true }: { id: string; part: Part; name: string; shadow?: boolean }) {
  return (
    <>
      {shadow &&
        draw(part.shape, {
          fill: `url(#${id}-body)`,
          filter: `url(#${id}-soft)`,
          className: s.cast,
        })}
      {draw(part.shape, { fill: `url(#${id}-body)` })}
      <Light id={id} part={part} clip={`${id}-${name}`} />
      <Rim id={id} part={part} />
    </>
  );
}

/** Pale glass over a coloured piece behind it, which shows through as a blur. */
function Frosted({
  id,
  part,
  behind,
  name,
}: {
  id: string;
  part: Part;
  /** Drawn once sharp and once blurred, so the front really seems to be glass over it. */
  behind: ReactNode;
  name: string;
}) {
  const clip = `${id}-${name}`;
  return (
    <>
      {draw(part.shape, { fill: `url(#${id}-body)`, filter: `url(#${id}-wide)`, className: s.castFaint })}
      {draw(part.shape, { className: s.frost })}
      <clipPath id={clip}>{draw(part.shape, {})}</clipPath>
      <g clipPath={`url(#${clip})`}>
        <g filter={`url(#${id}-wide)`}>{behind}</g>
        {draw(part.shape, { fill: `url(#${id}-tint)` })}
        <ellipse {...part.sheen} className={s.sheen} filter={`url(#${id}-soft)`} />
        <rect x="-20" y="0" width="14" height="48" fill={`url(#${id}-sweep)`} className={s.sweep} />
      </g>
      <Rim id={id} part={part} on="edge" />
    </>
  );
}

function Ripples({ kind }: { kind: MarkKind }) {
  if (kind === "user") return null;
  const stroke = colours[kind].middle;
  return (
    <>
      <circle className={s.ripple} cx="24" cy="24" r="21" stroke={stroke} />
      <circle className={`${s.ripple} ${s.rippleLate}`} cx="24" cy="24" r="21" stroke={stroke} />
    </>
  );
}

/** The silhouette, solid, for Teinté and for what's inside La lentille. */
function TintedGlyph({ kind, id, shadow = true }: { kind: MarkKind; id: string; shadow?: boolean }) {
  if (kind === "bell")
    return (
      <>
        <g className={s.bellClapper}>
          <Tinted id={id} part={bellClapper} name="clapper" shadow={shadow} />
        </g>
        <g className={s.bellBody}>
          <Tinted id={id} part={bellBody} name="body" shadow={shadow} />
        </g>
      </>
    );
  if (kind === "mail")
    return (
      <>
        <Tinted id={id} part={mailBody} name="body" shadow={shadow} />
        {/* The fold stays, and the flap lifts away from it: open, that's a roof over a fold. */}
        <path d={mailFold} className={s.fold} />
        <g className={s.mailFlap}>
          <Tinted id={id} part={mailFlap} name="flap" shadow={false} />
          <path d={mailFold} className={s.fold} />
        </g>
        <g className={s.mailSeal}>
          <circle {...mailSeal.shape} className={s.seal} />
          <Rim id={id} part={mailSeal} />
        </g>
      </>
    );
  return (
    <>
      <g className={s.userBody}>
        <Tinted id={id} part={userBody} name="body" shadow={shadow} />
      </g>
      <g className={s.userHead}>
        <Tinted id={id} part={userHead} name="head" shadow={shadow} />
      </g>
    </>
  );
}

function FrostedGlyph({ kind, id }: { kind: MarkKind; id: string }) {
  const solid = `url(#${id}-body)`;
  if (kind === "bell") {
    const disc = <circle cx="33" cy="13.5" r="10.5" fill={solid} />;
    return (
      <>
        <g className={s.backPiece}>{disc}</g>
        <g className={s.bellClapper}>
          <Tinted id={id} part={bellClapper} name="clapper" />
        </g>
        <g className={s.bellBody}>
          <Frosted id={id} part={bellBody} behind={disc} name="body" />
        </g>
      </>
    );
  }
  if (kind === "mail") {
    const letter = <rect x="12" y="2.5" width="24" height="27" rx="5" fill={solid} />;
    return (
      <>
        <g className={s.mailLetter}>{letter}</g>
        <Frosted id={id} part={mailBody} behind={letter} name="body" />
        <path d="M6.5 12.6 21 24.4a4.8 4.8 0 0 0 6 0l14.5-11.8" className={s.fold} />
      </>
    );
  }
  const disc = <circle cx="24" cy="34" r="12.5" fill={solid} />;
  return (
    <>
      <g className={s.backPiece}>{disc}</g>
      <g className={s.userBody}>
        <Frosted id={id} part={userBody} behind={disc} name="body" />
      </g>
      <g className={s.userHead}>
        <Tinted id={id} part={userHead} name="head" />
      </g>
    </>
  );
}

function GlassMark({ kind, family }: { kind: MarkKind; family: "teinte" | "givre" | "lentille" }) {
  const id = useId().replace(/\W/g, "");
  return (
    <svg viewBox="0 0 48 48" className={s.glass} aria-hidden="true">
      <Defs id={id} kind={kind} />
      <Ripples kind={kind} />
      <g className={s.jelly}>
        {family === "teinte" && <TintedGlyph kind={kind} id={id} />}
        {family === "givre" && <FrostedGlyph kind={kind} id={id} />}
        {family === "lentille" && (
          <>
            <circle cx="24" cy="24" r="23" fill={`url(#${id}-dome)`} />
            <g transform="translate(24 24.6) scale(0.8) translate(-24 -24)">
              <TintedGlyph kind={kind} id={id} shadow={false} />
            </g>
            <clipPath id={`${id}-lens`}>
              <circle cx="24" cy="24" r="23" />
            </clipPath>
            <g clipPath={`url(#${id}-lens)`}>
              <ellipse cx="24" cy="6" rx="16" ry="5" className={s.sheen} filter={`url(#${id}-soft)`} />
              <ellipse cx="24" cy="45" rx="15" ry="4.5" className={s.glow} filter={`url(#${id}-soft)`} />
              <rect x="-20" y="0" width="14" height="48" fill={`url(#${id}-sweep)`} className={s.sweep} />
            </g>
            <circle cx="24" cy="24" r="23" fill="none" stroke={`url(#${id}-edge)`} className={s.rimThin} />
            <circle cx="24" cy="24" r="22.2" fill="none" stroke={`url(#${id}-rim)`} className={s.rim} />
          </>
        )}
      </g>
    </svg>
  );
}

/* --------------------------------------- The plain set, in ink ------------------------------------ */

const fold = "M3.8 7.6 10.7 13a2.1 2.1 0 0 0 2.6 0l6.9-5.4";

function PlainMark({ kind }: { kind: MarkKind }) {
  const line = { fill: "none", stroke: "currentColor" };
  return (
    <svg viewBox="2 2 20 20" className={s.glyph} aria-hidden="true">
      {kind === "bell" && (
        <>
          <circle className={s.ripple} cx="12" cy="12" r="10" stroke="currentColor" />
          <circle className={`${s.ripple} ${s.rippleLate}`} cx="12" cy="12" r="10" stroke="currentColor" />
          <g className={s.bellBody}>
            <path
              {...line}
              d="M12 3.2c3.5 0 5.6 2.6 5.6 6 0 1.6.1 3 .5 4.2.4 1.1 1.2 2 1.9 2.7.5.5.2 1.2-.5 1.2H4.5c-.7 0-1-.7-.5-1.2.7-.7 1.5-1.6 1.9-2.7.4-1.2.5-2.6.5-4.2 0-3.4 2.1-6 5.6-6Z"
            />
          </g>
          <g className={s.bellClapper}>
            <circle cx="12" cy="20.5" r="1.9" fill="currentColor" />
          </g>
        </>
      )}
      {kind === "mail" && (
        <>
          <circle className={s.ripple} cx="12" cy="12" r="10" stroke="currentColor" />
          <rect {...line} x="2.8" y="6" width="18.4" height="13.4" rx="3.4" />
          {/* The fold stays where it is, and its copy lifts: open, that's a roof over a fold. */}
          <path {...line} d={fold} />
          <path {...line} className={s.mailFlap} d={fold} />
          <circle className={s.mailSeal} cx="12" cy="13.8" r="1.9" fill="currentColor" />
        </>
      )}
      {kind === "user" && (
        <>
          <circle className={s.userHead} cx="12" cy="7.8" r="3.9" fill="currentColor" />
          <path {...line} className={s.userBody} d="M4.4 20.2c.4-4.2 3.4-6.6 7.6-6.6s7.2 2.4 7.6 6.6" />
        </>
      )}
    </svg>
  );
}

/* ------------------------------------- The sound card's controls ---------------------------------- */

const pill = (x: number): Part => ({
  shape: { d: `M${x + 4.5} 10a4.5 4.5 0 0 1 4.5 4.5v19a4.5 4.5 0 0 1-9 0v-19a4.5 4.5 0 0 1 4.5-4.5Z` },
  glow: { cx: x + 4.5, cy: 37, rx: 3.4, ry: 2 },
  sheen: { cx: x + 3.6, cy: 13, rx: 3, ry: 2 },
});
const square: Part = {
  shape: { d: "M18 11h12a7 7 0 0 1 7 7v12a7 7 0 0 1-7 7H18a7 7 0 0 1-7-7V18a7 7 0 0 1 7-7Z" },
  glow: { cx: 24, cy: 36, rx: 10, ry: 3 },
  sheen: { cx: 22, cy: 13, rx: 9, ry: 2.6 },
  glint: "M15.6 21c.2-2.4 1.5-4.2 3.8-5",
};

/** Pause and stop, the same glass in the flag's blue and red, or solid ink in the plain look. */
export function SoundMark({ kind, family }: { kind: "pause" | "stop"; family: MarkFamily }) {
  const id = useId().replace(/\W/g, "");
  if (family === "plain")
    return (
      <span className={`${s.mark} ${s.plain}`}>
        <svg viewBox="0 0 48 48" className={s.soundInk} aria-hidden="true">
          {kind === "pause" ? (
            <>
              <path d={(pill(13).shape as { d: string }).d} />
              <path d={(pill(26).shape as { d: string }).d} />
            </>
          ) : (
            <path d={(square.shape as { d: string }).d} />
          )}
        </svg>
      </span>
    );
  return (
    <span className={`${s.mark} ${s.liquid}`}>
      <svg viewBox="0 0 48 48" className={s.soundGlass} aria-hidden="true">
        <Defs id={id} kind={kind === "pause" ? "mail" : "bell"} />
        {kind === "pause" ? (
          <>
            <Tinted id={id} part={pill(13)} name="left" />
            <Tinted id={id} part={pill(26)} name="right" />
          </>
        ) : (
          <Tinted id={id} part={square} name="stop" />
        )}
      </svg>
    </span>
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
  return (
    <span
      key={n}
      className={`${s.mark} ${s[family === "plain" ? "plain" : "liquid"]}`}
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
      {family === "plain" ? <PlainMark kind={kind} /> : <GlassMark kind={kind} family={family} />}
    </span>
  );
}
