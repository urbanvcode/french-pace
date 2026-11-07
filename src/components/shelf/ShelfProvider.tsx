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
import { readMarkLook, subscribeMarkLook, type MarkLookName } from "@/lib/mark-look";
import s from "./Shelf.module.css";

/** Where they go: the menu's foot, a phone's top strip, or a corner when the menu is hidden. */
export type ShelfPlace = "menu" | "strip" | "corner";
/** "wide" has words. "icons" is one row of round marks, and what they hold opens as a panel. */
export type ShelfForm = "wide" | "icons";
type Slot = "tools" | "sound" | "job" | "tutor";

const PHONE = "(max-width: 780px)";
/**
 * Under this height the menu's links need the room: the shelf becomes one row of marks. A laptop's
 * browser window is often about 780 px tall, so that keeps its words; the menu tightens instead.
 */
const SHORT = "(max-height: 679px)";

type Shelf = {
  place: ShelfPlace;
  form: ShelfForm;
  slots: Partial<Record<Slot, HTMLElement | null>>;
};

const Context = createContext<Shelf>({ place: "menu", form: "wide", slots: {} });
export const useShelf = () => useContext(Context);

/** Puts a piece in its place on the shelf, wherever in the app it's rendered from. */
export function ShelfPiece({ slot, children }: { slot: Slot; children: ReactNode }) {
  const host = useShelf().slots[slot];
  return host ? createPortal(children, host) : null;
}

function usePlace() {
  const [state, setState] = useState<{ place: ShelfPlace; form: ShelfForm }>({
    place: "menu",
    form: "wide",
  });
  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    const short = window.matchMedia(SHORT);
    const read = () => {
      const hidden = document.documentElement.dataset.sidebarHidden === "true";
      const place: ShelfPlace = phone.matches ? "strip" : hidden ? "corner" : "menu";
      const form: ShelfForm = place === "menu" && !short.matches ? "wide" : "icons";
      setState((now) => (now.place === place && now.form === form ? now : { place, form }));
    };
    read();
    phone.addEventListener("change", read);
    short.addEventListener("change", read);
    const menu = new MutationObserver(read);
    menu.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-sidebar-hidden"],
    });
    return () => {
      phone.removeEventListener("change", read);
      short.removeEventListener("change", read);
      menu.disconnect();
    };
  }, []);
  return state;
}

/**
 * The job list, the sound player, the tutor's entry and the three buttons, in one place above every popup.
 * Each stays its own component and asks for its slot with ShelfPiece. The menu's links scroll in
 * what the shelf leaves them: the shelf says its height in --shelf-h on <html>.
 */
export default function ShelfProvider({ children }: { children: ReactNode }) {
  const { place, form } = usePlace();
  const [slots, setSlots] = useState<Shelf["slots"]>({});
  const [look, setLook] = useState<MarkLookName>("lottie");
  const shelf = useRef<HTMLDivElement | null>(null);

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
      if (place === "menu") root.style.setProperty("--shelf-h", `${element.offsetHeight}px`);
      else root.style.removeProperty("--shelf-h");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--shelf-h");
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
    <Context.Provider value={{ place, form, slots }}>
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
            data-form={form}
          >
            <div ref={slot.tools} className={s.slot} data-slot="tools" />
            <ControlGroup
              bare={form === "wide"}
              aria-label="Travaux et lecture"
              data-shelf-surface
              className={s.capsule}
            >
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
