"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { TutorMark } from "@/components/ui/ActivityMarks";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ShelfPiece, useShelf } from "@/components/shelf/ShelfProvider";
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
  const { form } = useShelf();
  const { play, again } = useMarkPlay();
  const title = usePageTitle();
  const toggle = () => (open ? onClose() : openTutor());
  const wake = {
    onPointerEnter: again,
    onFocus: again,
  };
  return (
    <ShelfPiece slot="tutor">
      <div className={s.launcher} data-tutor-launcher data-floating-piece data-form={form}>
        {form === "wide" ? (
          <SurfaceButton
            ref={ref}
            className={`${s.launcherField} material-surface`}
            aria-pressed={open}
            aria-label={open ? "Fermer le tuteur" : NAME}
            aria-description={title ? `Sur cette page : ${title}` : undefined}
            onClick={toggle}
            {...wake}
          >
            <TutorMark play={play} />
            <span className={s.launcherWords}>
              <span className={s.launcherName}>{open ? "Tuteur ouvert" : `${NAME}…`}</span>
              {title && <span className={s.launcherPage}>Sur cette page : {title}</span>}
            </span>
          </SurfaceButton>
        ) : (
          <ControlButton
            ref={ref}
            variant="icon"
            size="row"
            tooltip={open ? "Fermer le tuteur" : NAME}
            aria-label={open ? "Fermer le tuteur" : NAME}
            aria-pressed={open}
            data-shelf-surface
            onClick={toggle}
            {...wake}
          >
            <TutorMark play={play} />
          </ControlButton>
        )}
      </div>
    </ShelfPiece>
  );
});
export default TutorLauncher;
