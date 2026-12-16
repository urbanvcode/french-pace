// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import s from "./TextAnalysisWorkspace.module.css";

export default function AnchoredPopover({
  anchor,
  label,
  onClose,
  children,
}: {
  anchor: RefObject<HTMLButtonElement | null>;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    element.showPopover();
    function position() {
      if (!anchor.current || !element) return;
      const rect = anchor.current.getBoundingClientRect(),
        box = element.getBoundingClientRect();
      element.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - box.width - 8))}px`;
      element.style.top = `${Math.max(8, rect.bottom + box.height + 8 <= innerHeight ? rect.bottom + 8 : Math.min(rect.top - box.height - 8, innerHeight - box.height - 8))}px`;
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(element);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    (
      element.querySelector<HTMLElement>("input") ||
      element.querySelector<HTMLElement>("button")
    )?.focus();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      if (element.matches(":popover-open")) element.hidePopover();
    };
  }, [anchor]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (
        panel.current?.contains(target) ||
        anchor.current?.contains(target) ||
        target.closest?.(
          ".global-word-menu, .tutor-word-menu, .interactive-word-hover-tooltip, dialog[role=alertdialog], [role=tooltip]",
        )
      )
        return;
      close.current();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close.current();
        anchor.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [anchor]);
  return createPortal(
    <div
      ref={panel}
      popover="manual"
      role="dialog"
      aria-label={label}
      className={s.anchoredPopover}
    >
      {children}
    </div>,
    document.body,
  );
}
