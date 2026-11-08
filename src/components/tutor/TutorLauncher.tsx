"use client";

import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { TutorMark } from "@/components/ui/ActivityMarks";
import ControlButton from "@/components/ui/ControlButton";
import { useLiquidLens } from "@/components/ui/useLiquidLens";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ShelfPiece } from "@/components/shelf/ShelfProvider";
import { openTutor } from "@/lib/tutor/open";
import s from "./TutorPage.module.css";

const NAME = "Demander au tuteur";
/** After arriving somewhere, a moment before the mark moves, so it doesn't compete with the page. */
const ARRIVAL_WAIT = 1400;
/** Reading for hours, moving page after page: at most this often. */
const ARRIVAL_EVERY = 5 * 60_000;
let lastArrival = 0;

/**
 * When the tutor's mark moves. It never loops. It plays once for a pointer or the keyboard on it,
 * and once on arriving at a page, at most every five minutes and never in a hidden tab. Otherwise
 * it rests, using nothing, and under reduced motion it never moves.
 */
function useMarkPlay() {
  const pathname = usePathname();
  const [play, setPlay] = useState(0);
  useEffect(() => {
    if (Date.now() - lastArrival < ARRIVAL_EVERY) return;
    const timer = setTimeout(() => {
      if (document.hidden) return;
      lastArrival = Date.now();
      setPlay((count) => count + 1);
    }, ARRIVAL_WAIT);
    return () => clearTimeout(timer);
  }, [pathname]);
  return { play, again: () => setPlay((count) => count + 1) };
}

/** What the tutor would see here: the page's own title, shown on the wide entry. */
function usePageTitle() {
  const pathname = usePathname();
  const [title, setTitle] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const read = () =>
      setTitle(document.querySelector(".page h1")?.textContent?.trim() ?? "");
    timer.current = setTimeout(read, 400);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [pathname]);
  return title;
}

/**
 * The way into the tutor when no screen has asked for it. It stays on the shelf while the mini is
 * open, to say so and to close it. On the shelf it reads like a field that knows the page; where
 * there's only room for a mark, it's a round button.
 */
const TutorLauncher = forwardRef<
  HTMLButtonElement,
  { open: boolean; onClose: () => void }
>(function TutorLauncher({ open, onClose }, ref) {
  const { play, again } = useMarkPlay();
  const title = usePageTitle();
  const toggle = () => (open ? onClose() : openTutor());
  // Real liquid glass with the rest of the row (12.21): the row bends or holds as one surface.
  const lens = useLiquidLens({ guardReading: true, guardWithin: "[data-shelf]" });
  const setLensNode = lens.ref;
  const buttonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      setLensNode(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref, setLensNode],
  );
  const wake = {
    onPointerEnter: again,
    onFocus: again,
  };
  return (
    <ShelfPiece slot="tutor">
      <div className={s.launcher} data-tutor-launcher data-floating-piece>
        <ControlButton
          ref={buttonRef}
          {...lens.attrs}
          style={lens.style}
          className={lens.refract ? "material-refract" : undefined}
          variant="icon"
          size="row"
          tooltip={open ? "Fermer le tuteur" : NAME}
          aria-label={open ? "Fermer le tuteur" : NAME}
          aria-pressed={open}
          data-shelf-surface
          onClick={toggle}
          {...wake}
        >
          {lens.defs}
          <TutorMark play={play} />
        </ControlButton>
      </div>
    </ShelfPiece>
  );
});
export default TutorLauncher;
