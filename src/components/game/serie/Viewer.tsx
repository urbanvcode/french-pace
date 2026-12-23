// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, NextIcon, PreviousIcon, iconSize } from "@/components/ui/icons";
import { motionMs } from "@/lib/motion";
import w from "../WonWhole.module.css";
import s from "./Viewer.module.css";

export type Seen = { key: string; family: string; name: string; /** Its picture, as wide as the room it is given. */ face: ReactNode };
/** Pictures drawn on each side of the one in view: what the window can show, and one more so a step never meets a gap. */
const NEAR = 3;
/** How far a finger or the mouse pulls before the next one comes. */
const PULL = 60;

/**
 * What was won, to look at (23 Dec 2026): the whole window in the collection's own colour, as when it was won.
 * The pictures stand side by side, very large, and the view glides along them: arrows, a pull, or a press on
 * a neighbour. The words are at the foot, with whatever the caller adds.
 */
export default function Viewer({ items, at, kind, onPick, onClose, children }: { items: Seen[]; at: number; /** « badge » or « timbre », for the two arrows. */ kind: string; onPick: (at: number) => void; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null), go = useRef<HTMLButtonElement>(null), from = useRef<number | null>(null), closing = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const item = items[at], count = items.length;
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setLeaving(true);
    setTimeout(onClose, motionMs("--motion-exit"));
  }, [onClose]);
  const step = useCallback((by: number) => onPick((at + by + count) % count), [at, count, onPick]);
  useEffect(() => {
    const box = dialog.current, opener = document.activeElement as HTMLElement | null;
    if (box && !box.open) box.showModal();
    go.current?.focus({ focusVisible: false } as FocusOptions);
    return () => opener?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (by) step(by);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [step]);
  const drop = (event: PointerEvent) => {
    const pulled = from.current === null ? 0 : event.clientX - from.current;
    from.current = null;
    if (Math.abs(pulled) > PULL) step(pulled < 0 ? 1 : -1);
  };
  // Outside the page: none of its lists or dark rules reach it.
  return createPortal(
    <dialog ref={dialog} className={`${w.layer} ${s.viewer}`} data-family={item.family} data-leaving={leaving || undefined} aria-label={item.name} onCancel={(event) => { event.preventDefault(); close(); }}>
      {[...new Set(items.map((one) => one.family))].map((family) => <span key={family} className={w.field} data-family={family} data-on={family === item.family || undefined} aria-hidden="true" />)}
      <div className={s.hall} onPointerDown={(event) => { from.current = event.clientX; }} onPointerUp={drop} onPointerCancel={() => { from.current = null; }}>
        <ul className={w.strip} style={{ "--at": at } as CSSProperties}>
          {items.map((one, index) => (
            <li key={one.key} data-now={index === at || undefined} aria-hidden={index !== at || undefined}>
              {Math.abs(index - at) <= NEAR && (index === at ? <span className={s.face}>{one.face}</span> : <SurfaceButton className={s.face} tabIndex={-1} aria-label={one.name} onClick={() => onPick(index)}>{one.face}</SurfaceButton>)}
            </li>
          ))}
        </ul>
      </div>
      <div key={item.key} className={`${s.foot} motion-enter`} aria-live="polite">{children}</div>
      <div className={s.close}><ControlButton variant="icon" size="comfortable" tooltip="Fermer" onClick={close}><CloseIcon size={iconSize.lg} aria-hidden="true" /></ControlButton></div>
      <div className={w.go}>
        <span className={s.where}>{at + 1} sur {count}</span>
        <ControlButton variant="icon" size="comfortable" tooltip={`${kind.charAt(0).toUpperCase()}${kind.slice(1)} précédent`} onClick={() => step(-1)}><PreviousIcon size={iconSize.lg} aria-hidden="true" /></ControlButton>
        <ControlButton ref={go} variant="icon" size="comfortable" className={w.next} tooltip={`${kind.charAt(0).toUpperCase()}${kind.slice(1)} suivant`} onClick={() => step(1)}><NextIcon size={iconSize.xl} aria-hidden="true" /></ControlButton>
      </div>
    </dialog>,
    document.body,
  );
}
/** The words at the foot: which collection, the name very large, then what it asks and when it was won. */
export const Told = ({ kicker, name, children, more }: { kicker: string; name: string; children: ReactNode; more?: ReactNode }) => <><div className={s.told}><small>{kicker}</small><h2>{name}</h2><p>{children}</p></div>{more}</>;
