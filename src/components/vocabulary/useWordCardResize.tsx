// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";

type Frame = { left: number; top: number; width: number; height: number };
type Corner = "nw" | "ne" | "sw" | "se";
export function useWordCardResize(open: boolean) {
  const ref = useRef<HTMLElement>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const drag = useRef<{
    corner: Corner;
    x: number;
    y: number;
    frame: Frame;
  } | null>(null);
  const fit = (value: Frame): Frame => {
    const width = Math.min(value.width, window.innerWidth - 24);
    const height = Math.min(value.height, window.innerHeight - 24);
    return {
      width,
      height,
      left: Math.max(12, Math.min(value.left, window.innerWidth - width - 12)),
      top: Math.max(12, Math.min(value.top, window.innerHeight - height - 12)),
    };
  };
  useEffect(() => {
    if (!open) {
      setFrame(null);
      drag.current = null;
    }
  }, [open]);
  useEffect(() => {
    const resize = () => setFrame((value) => (value ? fit(value) : null));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function minimumHeight() {
    const fixed = ref.current
      ? [...ref.current.children]
          .filter((element) =>
            element.matches(
              ".lexical-head,.lexical-control-toolbar,.lexical-tabs,.lexical-footer",
            ),
          )
          .reduce(
            (sum, element) => sum + element.getBoundingClientRect().height,
            0,
          )
      : 300;
    return Math.min(Math.max(420, fixed + 100), window.innerHeight - 24);
  }
  function begin(event: PointerEvent<HTMLButtonElement>, corner: Corner) {
    if (event.button !== 0 || !ref.current) return;
    event.preventDefault();
    event.stopPropagation();
    const box = ref.current.getBoundingClientRect();
    drag.current = {
      corner,
      x: event.clientX,
      y: event.clientY,
      frame: {
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
      },
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const start = drag.current;
    if (!start) return;
    const west = start.corner.includes("w"),
      north = start.corner.includes("n");
    const dx = event.clientX - start.x,
      dy = event.clientY - start.y;
    const { left, top, width, height } = start.frame;
    const minWidth = Math.min(560, window.innerWidth - 24),
      minHeight = minimumHeight();
    const w = Math.max(
      minWidth,
      Math.min(
        width + (west ? -dx : dx),
        west ? left + width - 12 : window.innerWidth - left - 12,
      ),
    );
    const h = Math.max(
      minHeight,
      Math.min(
        height + (north ? -dy : dy),
        north ? top + height - 12 : window.innerHeight - top - 12,
      ),
    );
    setFrame(
      fit({
        left: west ? left + width - w : left,
        top: north ? top + height - h : top,
        width: w,
        height: h,
      }),
    );
  }
  const style: CSSProperties | undefined = frame
    ? {
        position: "fixed",
        left: frame.left,
        top: frame.top,
        width: frame.width,
        height: frame.height,
        maxWidth: "calc(100vw - 24px)",
        maxHeight: "calc(100dvh - 24px)",
        margin: 0,
      }
    : undefined;
  const corners: Corner[] = ["nw", "ne", "sw", "se"];
  const handles = corners.map((corner) => (
    <SurfaceButton
      key={corner}
      className={`word-card-resize-corner corner-${corner}`}
      aria-label={`Redimensionner la fiche · ${{ nw: "haut gauche", ne: "haut droite", sw: "bas gauche", se: "bas droite" }[corner]}`}
      title="Glisser pour redimensionner · flèches au clavier"
      onPointerDown={(event) => begin(event, corner)}
      onPointerMove={move}
      onPointerUp={(event) => {
        drag.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onKeyDown={(event) => {
        if (
          !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
            event.key,
          ) ||
          !ref.current
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        const box = ref.current.getBoundingClientRect();
        setFrame(
          fit({
            left: box.left,
            top: box.top,
            width: Math.max(
              Math.min(560, window.innerWidth - 24),
              box.width +
                (event.key === "ArrowRight"
                  ? 24
                  : event.key === "ArrowLeft"
                    ? -24
                    : 0),
            ),
            height: Math.max(
              minimumHeight(),
              box.height +
                (event.key === "ArrowDown"
                  ? 24
                  : event.key === "ArrowUp"
                    ? -24
                    : 0),
            ),
          }),
        );
      }}
    >
      <span aria-hidden="true" />
    </SurfaceButton>
  ));
  return { ref, style, handles, reset: () => setFrame(null) };
}
