// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { motionMs } from "@/lib/motion";
import s from "./Popover.module.css";

type TriggerProps = {
  ref: RefObject<HTMLButtonElement | null>;
  onClick: () => void;
  "aria-expanded": boolean;
  "aria-haspopup": "dialog" | "menu";
  "aria-controls": string | undefined;
};

/**
 * The one non-modal popup, on frost, in the browser's top layer so nothing clips it. Escape, a
 * click outside or Tab closes it; focus moves in on opening and back to the trigger on closing.
 * `kind="menu"` adds menu roles and arrow-key movement; use MenuItem inside it.
 */
export default function Popover({
  trigger,
  children,
  label,
  kind = "dialog",
  align = "end",
  className = "",
}: {
  trigger: (props: TriggerProps) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  label: string;
  kind?: "dialog" | "menu";
  align?: "start" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();

  const close = useCallback((returnFocus = true) => {
    setClosing(true);
    if (returnFocus) button.current?.focus({ preventScroll: true });
    timer.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, motionMs("--motion-exit"));
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  useLayoutEffect(() => {
    const element = panel.current;
    const anchor = button.current;
    if (!open || !element || !anchor) return;
    element.showPopover();
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      const left = align === "end" ? rect.right - box.width : rect.left;
      const below = rect.bottom + 8;
      const top =
        below + box.height > innerHeight - 8 && rect.top > box.height + 16
          ? rect.top - box.height - 8
          : below;
      element.style.left = `${Math.max(8, Math.min(left, innerWidth - box.width - 8))}px`;
      element.style.top = `${Math.max(8, top)}px`;
    };
    place();
    const first = element.querySelector<HTMLElement>(
      "[role=menuitem]:not(:disabled), button:not(:disabled), a[href], input:not(:disabled), select, textarea, [tabindex='0']",
    );
    (first ?? element).focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!element.contains(target) && !anchor.contains(target)) close(false);
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [open, align, close]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      // Stops the keypress here, so a dialog underneath stays open.
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Tab" && kind === "menu") {
      close();
      return;
    }
    if (kind !== "menu") return;
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        "[role=menuitem]:not(:disabled)",
      ),
    ];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = {
      ArrowDown: at === items.length - 1 ? 0 : at + 1,
      ArrowUp: at <= 0 ? items.length - 1 : at - 1,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    items[next]?.focus();
  }

  return (
    <>
      {trigger({
        ref: button,
        onClick: () => {
          // Clicked again while it fades out: it stays, rather than closing a second time.
          if (closing) {
            if (timer.current) clearTimeout(timer.current);
            setClosing(false);
            return;
          }
          if (open) close();
          else setOpen(true);
        },
        "aria-expanded": open && !closing,
        "aria-haspopup": kind,
        "aria-controls": open ? id : undefined,
      })}
      {open && (
        <div
          ref={panel}
          id={id}
          popover="manual"
          role={kind}
          aria-label={label}
          tabIndex={-1}
          data-closing={closing || undefined}
          onKeyDown={onKeyDown}
          onBlur={(event) => {
            const next = event.relatedTarget as Node | null;
            if (
              next &&
              !event.currentTarget.contains(next) &&
              !button.current?.contains(next)
            )
              close(false);
          }}
          className={`material-frost ${closing ? "motion-exit" : "motion-enter"} ${s.popover} ${kind === "menu" ? s.menu : ""} ${className}`}
        >
          {typeof children === "function"
            ? children(() => close())
            : children}
        </div>
      )}
    </>
  );
}

export function MenuItem({
  icon,
  danger = false,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      {...props}
      type="button"
      role="menuitem"
      className={`${s.item} ${danger ? s.danger : ""} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}
