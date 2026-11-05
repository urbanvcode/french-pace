"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
} from "react";
import { lensMapUrl, refractionSupported } from "@/lib/liquid-glass-map";

type Lens = { width: number; height: number; url: string };

/**
 * Level 2 material: a clear centre, a background that really bends along the edges and corners,
 * and a thin bright rim. For a few small floating pieces with icons or very short labels; never
 * for long text. Chromium gets the bending; everything else, and the first paint, gets blur and
 * the rim from .material-liquid.
 *
 * Bending must never sit over reading text, only over page edges, images and colour (the user's
 * rule, 2026-11-05). A piece that can float over text, such as a selection toolbar or an audio
 * pill, passes overReading and keeps blur and rim. No large bending panels on real screens.
 */
export default function LiquidGlass({
  mode = "auto",
  bend = 26,
  band = 20,
  carriesText = false,
  overReading = false,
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
}) {
  const element = useRef<HTMLDivElement>(null);
  const id = `liquid-${useId().replace(/\W/g, "")}`;
  const [lens, setLens] = useState<Lens | null>(null);

  useEffect(() => {
    const node = element.current;
    if (!node || mode === "fallback" || overReading || !refractionSupported()) {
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
  }, [mode, band, overReading]);

  return (
    <div
      {...props}
      ref={element}
      data-liquid={lens ? "refract" : "fallback"}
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
