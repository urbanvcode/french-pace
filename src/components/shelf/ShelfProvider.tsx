"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { MarkLook } from "@/components/ui/ActivityMarks";
import { ControlGroup } from "@/components/ui/ControlButton";
import FloatingLayer from "@/components/ui/FloatingLayer";
import { useLiquidLens } from "@/components/ui/useLiquidLens";
import { readMarkLook, subscribeMarkLook, type MarkLookName } from "@/lib/mark-look";
import s from "./Shelf.module.css";

/** Where they go: one row at the window's foot on a computer, or a phone's top strip. */
export type ShelfPlace = "strip" | "corner";
type Slot = "tools" | "sound" | "job" | "tutor";

const PHONE = "(max-width: 780px)";
type Shelf = {
  place: ShelfPlace;
  slots: Partial<Record<Slot, HTMLElement | null>>;
};

const Context = createContext<Shelf>({ place: "corner", slots: {} });
export const useShelf = () => useContext(Context);

/** Puts a piece in its place on the shelf, wherever in the app it's rendered from. */
export function ShelfPiece({ slot, children }: { slot: Slot; children: ReactNode }) {
  const host = useShelf().slots[slot];
  return host ? createPortal(children, host) : null;
}

function usePlace() {
  const [place, setPlace] = useState<ShelfPlace>("corner");
  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    const read = () => setPlace(phone.matches ? "strip" : "corner");
    read();
    phone.addEventListener("change", read);
    return () => phone.removeEventListener("change", read);
  }, []);
  return place;
}

/**
 * The job list, the sound player, the tutor's entry and the three buttons, in one place above every popup.
 * Each stays its own component and asks for its slot with ShelfPiece. The shelf says its width in
 * --shelf-w on <html>, to be centred by.
 */
export default function ShelfProvider({ children }: { children: ReactNode }) {
  const place = usePlace();
  const [slots, setSlots] = useState<Shelf["slots"]>({});
  const [look, setLook] = useState<MarkLookName>("lottie");
  const shelf = useRef<HTMLDivElement | null>(null);
  // Real liquid glass with the rest of the row (12.21): the row bends or holds as one surface.
  const capsule = useRef<HTMLDivElement | null>(null);
  const capsuleLens = useLiquidLens(capsule, { guardReading: true, guardWithin: "[data-shelf]" });

  useEffect(() => {
    setLook(readMarkLook());
    return subscribeMarkLook(setLook);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.shelfPlace = place;
    return () => {
      delete root.dataset.shelfPlace;
    };
  }, [place]);

  useEffect(() => {
    const root = document.documentElement;
    const element = shelf.current;
    if (!element) return;
    const measure = () => {
      root.style.setProperty("--shelf-w", `${element.offsetWidth}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--shelf-w");
    };
  }, [place, slots.tutor]);

  // Stable, or each render would hand a slot back and forth and never settle.
  const slot = useMemo(() => {
    const keep = (name: Slot) => (element: HTMLDivElement | null) =>
      setSlots((now) => (now[name] === element ? now : { ...now, [name]: element }));
    return { tools: keep("tools"), sound: keep("sound"), job: keep("job"), tutor: keep("tutor") };
  }, []);

  return (
    <Context.Provider value={{ place, slots }}>
      <MarkLook.Provider value={look}>
        {children}
        <FloatingLayer>
          <div
            ref={shelf}
            className={s.shelf}
            data-shelf
            data-mark-look={look}
            data-floating-whole
            data-place={place}
            data-form="icons"
          >
            <div ref={slot.tools} className={s.slot} data-slot="tools" />
            <ControlGroup
              ref={capsule}
              aria-label="Travaux et lecture"
              data-shelf-surface
              {...capsuleLens.attrs}
              style={capsuleLens.style}
              className={`${s.capsule} ${capsuleLens.refract ? "material-refract" : ""}`}
            >
              {capsuleLens.defs}
              <div ref={slot.sound} className={s.slot} data-slot="sound" />
              <div ref={slot.job} className={s.slot} data-slot="job" />
            </ControlGroup>
            <div ref={slot.tutor} className={s.slot} data-slot="tutor" />
          </div>
        </FloatingLayer>
      </MarkLook.Provider>
    </Context.Provider>
  );
}
