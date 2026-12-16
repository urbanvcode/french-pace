// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { lensMapUrl, readingTextUnder, refractionSupported } from "@/lib/liquid-glass-map";

type Lens = { width: number; height: number; url: string };

export type LensOptions = {
  /** "fallback" forces the non-Chromium look, for comparing the two. */
  mode?: "auto" | "fallback";
  /** Largest shift at the very edge, in pixels. */
  bend?: number;
  /** How far in from the edge the bending reaches, in pixels. */
  band?: number;
  /** The piece can float over reading text, so it mustn't bend what's behind it. */
  overReading?: boolean;
  /** The piece floats over the page: bend only while no reading text is behind it. */
  guardReading?: boolean;
  /**
   * With guardReading: the closest ancestor whose whole box is checked, so pieces that make one
   * surface, such as the row of marks, bend or hold together.
   */
  guardWithin?: string;
};

/** Réglages, Apparence can turn bending off for the whole app (lib/frost.ts, set before first paint). */
function subscribeBend(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-liquid-bend"] });
  return () => observer.disconnect();
}
const bendAllowed = () => document.documentElement.dataset.liquidBend !== "off";

/**
 * True while reading text lies behind the piece. Checked again on scrolling, resizing, the page
 * changing under it, an animation or transition ending (a card sliding in under it) and the row moving
 * to another side, at most once a frame. As a backstop for motion no event reports, each real change
 * is checked again a second later, and again while the answer keeps changing; once two checks agree
 * it stops, so nothing runs while the page is idle (no frame loop, no interval).
 */
function useTextBehind(element: HTMLElement | null, watch: boolean, within?: string) {
  const [behind, setBehind] = useState(false);
  useEffect(() => {
    if (!watch || !element) {
      setBehind(false);
      return;
    }
    let frame = 0;
    let backstop = 0;
    let last: boolean | undefined;
    const read = () => readingTextUnder((within && element.closest(within)) || element);
    // A second later, once more; again only while the answer is still changing.
    const settle = () => {
      backstop = 0;
      const now = read();
      setBehind(now);
      if (now !== last) {
        last = now;
        backstop = window.setTimeout(settle, 1000);
      }
    };
    const check = () => {
      frame = 0;
      last = read();
      setBehind(last);
      clearTimeout(backstop);
      backstop = window.setTimeout(settle, 1000);
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    const page = new MutationObserver(soon);
    page.observe(document.body, { childList: true, subtree: true, characterData: true });
    const root = new MutationObserver(soon);
    root.observe(document.documentElement, { attributes: true });
    const size = new ResizeObserver(soon);
    size.observe(element);
    addEventListener("scroll", soon, { capture: true, passive: true });
    addEventListener("resize", soon);
    const settled = ["animationend", "transitionend", "load"] as const;
    for (const name of settled) document.addEventListener(name, soon, true);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(backstop);
      for (const name of settled) document.removeEventListener(name, soon, true);
      page.disconnect();
      root.disconnect();
      size.disconnect();
      removeEventListener("scroll", soon, { capture: true });
      removeEventListener("resize", soon);
    };
  }, [element, watch, within]);
  return behind;
}

/**
 * The bending of real liquid glass, for any element: LiquidGlass uses it, and so do pieces that must
 * keep their own element, such as the row's buttons. Pass `ref` to the element, spread `attrs` on it,
 * put `defs` inside it and add .material-refract while `refract` is true. The ref follows the element
 * itself, so a piece a portal moves and remounts is still the one measured.
 */
export function useLiquidLens(
  { mode = "auto", bend = 26, band = 20, overReading = false, guardReading = false, guardWithin }: LensOptions = {},
) {
  const id = `liquid-${useId().replace(/\W/g, "")}`;
  const [lens, setLens] = useState<Lens | null>(null);
  const [node, ref] = useState<HTMLElement | null>(null);
  const bendOn = useSyncExternalStore(subscribeBend, bendAllowed, () => false);
  const textBehind = useTextBehind(node, guardReading && bendOn && !overReading, guardWithin);
  const still = !bendOn || overReading || textBehind;

  useEffect(() => {
    if (!node || mode === "fallback" || still || !refractionSupported()) {
      setLens(null);
      return;
    }
    const lessGlass = matchMedia("(prefers-reduced-transparency: reduce)");
    const measure = () => {
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      if (!width || !height || lessGlass.matches) {
        setLens(null);
        return;
      }
      const corner = getComputedStyle(node).borderTopLeftRadius;
      const radius = corner.endsWith("%")
        ? (parseFloat(corner) / 100) * Math.min(width, height)
        : parseFloat(corner) || 0;
      const url = lensMapUrl({ width, height, radius, band });
      setLens((known) =>
        url && (known?.url !== url || known.width !== width) ? { width, height, url } : known,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    lessGlass.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      lessGlass.removeEventListener("change", measure);
    };
  }, [node, mode, band, still]);

  const attrs = {
    "data-liquid": lens ? "refract" : "fallback",
    "data-liquid-held": textBehind ? "text" : !bendOn ? "setting" : undefined,
  };
  const style = lens ? ({ "--liquid-filter": `url(#${id})` } as CSSProperties) : undefined;
  const defs: ReactNode = lens && (
    <svg aria-hidden="true" className="material-lens-defs">
      <filter
        id={id}
        x="0"
        y="0"
        width={lens.width}
        height={lens.height}
        filterUnits="userSpaceOnUse"
        primitiveUnits="userSpaceOnUse"
        colorInterpolationFilters="sRGB"
      >
        <feImage
          href={lens.url}
          x="0"
          y="0"
          width={lens.width}
          height={lens.height}
          preserveAspectRatio="none"
          result="map"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="map"
          scale={bend * 2}
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </svg>
  );
  return { ref, refract: !!lens, attrs, style, defs };
}
