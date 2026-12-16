// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  cloneElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type HTMLAttributes,
  type PointerEvent,
  type ReactElement,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import QuotedText from "./QuotedText";
import s from "./Tooltip.module.css";

/** Hovering waits a moment; moving on to a neighbour within the grace time doesn't wait again. */
const HOVER_DELAY = 300;
const GRACE = 400;
let lastClosedAt = 0;

/**
 * The one tooltip. TooltipButton and Tooltip both use it, so there is one look and one timing.
 * The label renders in the browser's top layer, so a scrolling row, a capsule or a card can't
 * clip it, and it also works inside an open dialog.
 */
export function useTooltip(text: string) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const label = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();

  const stopTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const close = useCallback(() => {
    stopTimer();
    if (label.current?.matches(":popover-open")) {
      label.current.hidePopover();
      lastClosedAt = Date.now();
    }
    setOpen(false);
  }, []);
  const show = useCallback(() => {
    stopTimer();
    document.dispatchEvent(new CustomEvent("app-tooltip-open", { detail: id }));
    setOpen(true);
  }, [id]);
  const showAfterDelay = useCallback(() => {
    stopTimer();
    if (Date.now() - lastClosedAt < GRACE) show();
    else timer.current = setTimeout(show, HOVER_DELAY);
  }, [show]);

  useEffect(() => {
    const replace = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) close();
    };
    document.addEventListener("app-tooltip-open", replace);
    return () => {
      document.removeEventListener("app-tooltip-open", replace);
      stopTimer();
    };
  }, [id, close]);

  useLayoutEffect(() => {
    if (!open || !label.current || !trigger.current) return;
    label.current.showPopover();
    const rect = trigger.current.getBoundingClientRect();
    const box = label.current.getBoundingClientRect();
    label.current.style.left = `${Math.max(8, Math.min(rect.left + (rect.width - box.width) / 2, window.innerWidth - box.width - 8))}px`;
    label.current.style.top = `${Math.max(8, Math.min(rect.top >= box.height + 16 ? rect.top - box.height - 8 : rect.bottom + 8, window.innerHeight - box.height - 8))}px`;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open, text, close]);

  const handlers = {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "touch") showAfterDelay();
    },
    onPointerLeave: () => close(),
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.currentTarget.matches(":focus-visible")) show();
    },
    onBlur: () => close(),
    onClick: () => close(),
  };

  const node =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={label}
            id={id}
            role="tooltip"
            popover="manual"
            className={`motion-fade-in-quick ${s.tooltip}`}
          >
            <QuotedText text={text} />
          </div>,
          trigger.current?.closest("dialog[open]") || document.body,
        )
      : null;

  return { trigger, describedBy: open ? id : undefined, handlers, node };
}

type Handlers = Pick<
  HTMLAttributes<HTMLElement>,
  "onPointerEnter" | "onPointerLeave" | "onFocus" | "onBlur" | "onClick"
>;

/**
 * A tooltip on anything that isn't a button, such as a link, an icon or truncated text. Buttons
 * use TooltipButton or ControlButton's tooltip prop. Give a non-interactive child tabIndex={0}.
 */
export default function Tooltip({
  text,
  children,
}: {
  text: string;
  children: ReactElement<
    Handlers & { ref?: Ref<HTMLElement>; "aria-describedby"?: string }
  >;
}) {
  const { trigger, describedBy, handlers, node } = useTooltip(text);
  const child = children.props;
  const chain =
    (name: keyof Handlers) =>
    (event: never) => {
      (handlers[name] as (event: never) => void)(event);
      (child[name] as ((event: never) => void) | undefined)?.(event);
    };
  return (
    <>
      {cloneElement(children, {
        ref: trigger,
        "aria-describedby":
          [child["aria-describedby"], describedBy].filter(Boolean).join(" ") ||
          undefined,
        onPointerEnter: chain("onPointerEnter"),
        onPointerLeave: chain("onPointerLeave"),
        onFocus: chain("onFocus"),
        onBlur: chain("onBlur"),
        onClick: chain("onClick"),
      })}
      {node}
    </>
  );
}
