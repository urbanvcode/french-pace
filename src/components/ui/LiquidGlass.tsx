"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type HTMLAttributes,
  type RefObject,
} from "react";
import { lensMapUrl, readingTextUnder, refractionSupported } from "@/lib/liquid-glass-map";

type Lens = { width: number; height: number; url: string };

/** Réglages, Apparence can turn bending off for the whole app (lib/frost.ts, set before first paint). */
function subscribeBend(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-liquid-bend"] });
  return () => observer.disconnect();
}
const bendAllowed = () => document.documentElement.dataset.liquidBend !== "off";

/**
 * True while reading text lies behind the piece. Checked again on scrolling, resizing, the page
 * changing under it and the row moving to another side, at most once a frame.
 */
function useTextBehind(node: RefObject<HTMLDivElement | null>, watch: boolean) {
  const [behind, setBehind] = useState(false);
  useEffect(() => {
    const element = node.current;
    if (!watch || !element) {
      setBehind(false);
      return;
    }
    let frame = 0;
    const check = () => {
      frame = 0;
      setBehind(readingTextUnder(element));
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
    return () => {
      cancelAnimationFrame(frame);
      page.disconnect();
      root.disconnect();
      size.disconnect();
      removeEventListener("scroll", soon, { capture: true });
      removeEventListener("resize", soon);
    };
  }, [node, watch]);
  return behind;
}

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
  mode = "auto",
  bend = 26,
  band = 20,
  carriesText = false,
  overReading = false,
  guardReading = false,
  className = "",
  style,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  /** "fallback" forces the non-Chromium look, for comparing the two. */
  mode?: "auto" | "fallback";
  /** Largest shift at the very edge, in pixels. */
  bend?: number;
  /** How far in from the edge the bending reaches, in pixels. */
  band?: number;
  /** The piece has a text label, not only icons: the centre gets more fill behind the words. */
  carriesText?: boolean;
  /** The piece can float over reading text, so it mustn't bend what's behind it. */
  overReading?: boolean;
  /** The piece floats over the page: bend only while no reading text is behind it. */
  guardReading?: boolean;
}) {
  const element = useRef<HTMLDivElement>(null);
  const id = `liquid-${useId().replace(/\W/g, "")}`;
  const [lens, setLens] = useState<Lens | null>(null);
  const bendOn = useSyncExternalStore(subscribeBend, bendAllowed, () => false);
  const textBehind = useTextBehind(element, guardReading && bendOn && !overReading);
  const still = !bendOn || overReading || textBehind;

  useEffect(() => {
    const node = element.current;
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
        url && (known?.url !== url || known.width !== width)
          ? { width, height, url }
          : known,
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
  }, [mode, band, still]);

  return (
    <div
      {...props}
      ref={element}
      data-liquid={lens ? "refract" : "fallback"}
      data-liquid-held={textBehind ? "text" : !bendOn ? "setting" : undefined}
      className={`material-liquid ${lens ? "material-refract" : ""} ${carriesText ? "material-refract-text" : ""} ${className}`}
      style={
        lens
          ? ({ ...style, "--liquid-filter": `url(#${id})` } as CSSProperties)
          : style
      }
    >
      {lens && (
        <svg
          aria-hidden="true"
          className="material-lens-defs"
        >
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
      )}
      {children}
    </div>
  );
}
