"use client";
import QuotedText from "@/components/ui/QuotedText";

import {
  forwardRef,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import s from "./TooltipButton.module.css";

/** Labels render in the browser's top layer, beyond card and scroll clipping. */
const TooltipButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { tooltip: string }
>(function TooltipButton(
  {
    tooltip,
    children,
    onPointerEnter,
    onPointerLeave,
    onFocus,
    onBlur,
    onClick,
    ...props
  },
  ref,
) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => {
    if (label.current?.matches(":popover-open")) label.current.hidePopover();
    setOpen(false);
  };
  const show = () => {
    document.dispatchEvent(new CustomEvent("app-tooltip-open", { detail: id }));
    setOpen(true);
  };
  useEffect(() => {
    const replace = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) close();
    };
    document.addEventListener("app-tooltip-open", replace);
    return () => document.removeEventListener("app-tooltip-open", replace);
  }, [id]);
  useLayoutEffect(() => {
    if (!open || !label.current || !button.current) return;
    label.current.showPopover();
    const rect = button.current.getBoundingClientRect();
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
  }, [open, tooltip]);
  return (
    <>
      <button
        {...props}
        type={props.type || "button"}
        ref={(element) => {
          button.current = element;
          if (typeof ref === "function") ref(element);
          else if (ref) ref.current = element;
        }}
        aria-describedby={
          [props["aria-describedby"], open ? id : ""]
            .filter(Boolean)
            .join(" ") || undefined
        }
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") show();
          onPointerEnter?.(event);
        }}
        onPointerLeave={(event) => {
          close();
          onPointerLeave?.(event);
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) show();
          onFocus?.(event);
        }}
        onBlur={(event) => {
          close();
          onBlur?.(event);
        }}
        onClick={(event) => {
          close();
          onClick?.(event);
        }}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div
            ref={label}
            id={id}
            role="tooltip"
            popover="manual"
            className={s.tooltip}
          >
            <QuotedText text={tooltip} />
          </div>,
          button.current?.closest("dialog[open]") || document.body,
        )}
    </>
  );
});
export default TooltipButton;
