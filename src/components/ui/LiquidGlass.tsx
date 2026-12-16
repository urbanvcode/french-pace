// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { HTMLAttributes } from "react";
import { useLiquidLens, type LensOptions } from "./useLiquidLens";

/**
 * Level 2 material: a clear centre, a background that really bends along the edges and corners,
 * and a thin bright rim. For a few small floating pieces with icons or very short labels; never
 * for long text. Chromium gets the bending; everything else, and the first paint, gets blur and
 * the rim from .material-liquid.
 *
 * Bending must never sit over reading text, only over page edges, images and colour (the user's
 * rule, 2026-11-05). A piece that can float over text, such as a selection toolbar or an audio
 * pill, passes overReading and keeps blur and rim. One that floats over the page and may or may not
 * have text behind it, such as the menu's circle or the row of marks, passes guardReading: it bends
 * only while no reading text is under it. No large bending panels on real screens.
 */
export default function LiquidGlass({
  mode,
  bend,
  band,
  carriesText = false,
  overReading,
  guardReading,
  guardWithin,
  className = "",
  style,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> &
  LensOptions & {
    /** The piece has a text label, not only icons: the centre gets more fill behind the words. */
    carriesText?: boolean;
  }) {
  const lens = useLiquidLens({ mode, bend, band, overReading, guardReading, guardWithin });
  return (
    <div
      {...props}
      {...lens.attrs}
      ref={lens.ref}
      className={`material-liquid ${lens.refract ? "material-refract" : ""} ${carriesText ? "material-refract-text" : ""} ${className}`}
      style={lens.style ? { ...style, ...lens.style } : style}
    >
      {lens.defs}
      {children}
    </div>
  );
}
