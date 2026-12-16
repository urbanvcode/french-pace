// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./EasyNews.module.css";

/** Native modal containment keeps reading tools and keyboard focus above the page. */
export default function NewsDialog({
  open,
  onClose,
  labelledBy,
  describedBy,
  children,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  describedBy?: string;
  children: ReactNode | ((dismiss: () => void) => ReactNode);
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    setClosing(false);
    document.body.style.overflow = "hidden";
    ref.current?.showModal();
    ref.current
      ?.querySelector<HTMLElement>("[data-autofocus]")
      ?.focus({ preventScroll: true });
    return () => {
      if (timer.current) clearTimeout(timer.current);
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, [open]);
  function dismiss() {
    if (closing) return;
    setClosing(true);
    const reduced =
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    timer.current = setTimeout(onClose, reduced ? 0 : 160);
  }
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      className={`material-dialog ${s.dialog} ${className}`}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-closing={closing || undefined}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          dismiss();
      }}
    >
      {typeof children === "function" ? children(dismiss) : children}
    </dialog>
  );
}
