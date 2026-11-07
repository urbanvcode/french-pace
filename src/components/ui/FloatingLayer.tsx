"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import s from "./FloatingLayer.module.css";

/** Every open modal, the last opened at the end, since DOM order can differ from layer order. */
function trackModals(stack: HTMLDialogElement[], changes: MutationRecord[]) {
  const open = [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")];
  const next = stack.filter((dialog) => open.includes(dialog));
  for (const dialog of open) if (!next.includes(dialog)) next.push(dialog);
  for (const change of changes) {
    const dialog = change.target;
    if (
      change.attributeName === "open" &&
      dialog instanceof HTMLDialogElement &&
      open.includes(dialog)
    ) {
      next.splice(next.indexOf(dialog), 1);
      next.push(dialog);
    }
  }
  return next;
}

/**
 * The one way to stay above every popup, for what is on screen for hours: the sound player, the
 * job list and the tutor's entry. It lives in the browser's top layer, so no z-index, clipping or
 * backdrop can cover or grey it. A modal <dialog> makes everything outside it inert, so while one
 * is open the layer's element moves inside it. React keeps portalling into that one element, so
 * nothing inside remounts: state, focus and a drag in progress all survive the move.
 *
 * The layer covers the viewport and lets clicks through; its children set their own place and take
 * pointer events back. What floats sets --floating-clear-* for a modal with `.floating-clear`.
 */
export default function FloatingLayer({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = document.createElement("div");
    element.setAttribute("popover", "manual");
    element.dataset.floatingLayer = "";
    element.className = `${s.layer} ${className}`;
    let stack: HTMLDialogElement[] = [];
    const place = (changes: MutationRecord[] = []) => {
      stack = trackModals(stack, changes);
      const target = stack.at(-1) ?? document.body;
      if (element.parentElement !== target) {
        const focused = element.contains(document.activeElement)
          ? (document.activeElement as HTMLElement)
          : null;
        target.append(element);
        focused?.focus({ preventScroll: true });
      }
      if (!element.matches(":popover-open")) element.showPopover();
    };
    place();
    setHost(element);
    const observer = new MutationObserver(place);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => {
      observer.disconnect();
      element.remove();
    };
    // The class is read once: the element stays the same for the layer's whole life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return host ? createPortal(children, host) : null;
}
