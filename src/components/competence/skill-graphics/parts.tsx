// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { useId, type CSSProperties, type ReactNode } from "react";
import s from "./skill-graphics.module.css";

/** The pieces every Papier scene shares: the frame, the arched niche, the layers and the sparrow. */
export const depth = (order: number, shift = 1) =>
  ({ "--motion-order": order, "--art-depth": shift }) as CSSProperties;

export function Frame({
  name,
  quiet,
  children,
}: {
  name: string;
  quiet?: boolean;
  children: ReactNode;
}) {
  return (
    <svg
      viewBox="0 0 360 360"
      className={`${s.art} ${quiet ? s.quiet : ""}`}
      aria-hidden="true"
      focusable="false"
      data-art={name}
    >
      {children}
    </svg>
  );
}

/** The arched niche. What's inside is cut to its shape; a scene's foreground stands in front of it. */
export function Niche({ children, floor = 340 }: { children?: ReactNode; floor?: number }) {
  const id = `niche${useId().replace(/\W/g, "")}`;
  const arch = `M48 ${floor}V164A132 132 0 0 1 312 164V${floor}Z`;
  return (
    <>
      <clipPath id={id}>
        <path d={arch} />
      </clipPath>
      <path d={arch} className={s.f1} />
      <g clipPath={`url(#${id})`}>{children}</g>
    </>
  );
}

/** A layer that rises into place. `shade` gives it the soft shadow of cut paper. */
export function Layer({
  order,
  shift = 1.6,
  shade = true,
  children,
}: {
  order: number;
  shift?: number;
  shade?: boolean;
  children: ReactNode;
}) {
  return (
    <g className={`${s.layer} ${shade ? s.shade : ""}`} style={depth(order, shift)}>
      {children}
    </g>
  );
}

/** The sparrow. Same bird in every scene; `glance` staggers its small head movement. */
export function Sparrow({
  x,
  y,
  flip = false,
  scale = 1,
  order = 6,
  glance = 0,
}: {
  x: number;
  y: number;
  flip?: boolean;
  scale?: number;
  order?: number;
  glance?: number;
}) {
  return (
    <Layer order={order} shift={2}>
      <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
        <path d="M-2-6V0M7-7V0" strokeWidth="2.6" className={s.s4} />
        <path
          d="M-42-14-14-24C-12-40-2-48 10-48 24-48 31-38 29-27 27-14 14-6 0-6-8-6-14-8-18-11Z"
          className={s.f5}
        />
        <path d="M-24-19C-16-35 3-37 10-25 4-12-13-10-24-19Z" className={s.f3} />
        <g className={s.head} style={{ "--art-wait": glance } as CSSProperties}>
          <circle cx="14" cy="-47" r="14" className={s.f5} />
          <path d="M1-52A14 14 0 0 1 27-52C19-46 9-46 1-52Z" className={s.f3} />
          <path d="M26-52 39-46 26-41Z" className={s.f4} />
          <circle cx="19" cy="-47" r="2.4" className={s.fg} />
        </g>
      </g>
    </Layer>
  );
}
