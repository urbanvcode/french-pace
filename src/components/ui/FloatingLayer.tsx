// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { clearFor, NO_CLEAR, overlaps, type Box, type Clear } from "@/lib/floating-clear";
import s from "./FloatingLayer.module.css";

const CONTROLS = "button, a[href], input, select, textarea, [role='button'], [tabindex]";

/** A control's visible part: scrolled out of its popup, it can't be covered. */
function visibleBox(control: Element, popup: DOMRect): Box | null {
  const box = control.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const seen = {
    left: Math.max(box.left, popup.left),
    top: Math.max(box.top, popup.top),
    right: Math.min(box.right, popup.right),
    bottom: Math.min(box.bottom, popup.bottom),
  };
  return seen.left < seen.right && seen.top < seen.bottom ? seen : null;
}

/**
 * A popup that isn't a <dialog>, drawn with a fixed box and aria-modal. Nothing goes inert for it,
 * so the layer stays where it is, but it keeps its controls clear all the same: what moves is its
 * nearest fixed box, the backdrop that centres it.
 */
function fakePopup() {
  const fakes = [...document.querySelectorAll<HTMLElement>("[aria-modal='true']:not(dialog)")].filter(
    (fake) => !fake.closest("dialog") && fake.getBoundingClientRect().width > 0,
  );
  let box: HTMLElement | null = fakes.at(-1) ?? null;
  while (box && getComputedStyle(box).position !== "fixed") box = box.parentElement;
  return box;
}

/**
 * A <dialog> that only hosts a popup with its own fixed backdrop, as the word card's overlay does.
 * Moving the host would leave the backdrop where it is, cut off by the host, so the backdrop moves.
 */
function boxToMove(dialog: HTMLDialogElement): HTMLElement {
  let box = dialog.querySelector<HTMLElement>("[aria-modal='true']:not(dialog)");
  while (box && box !== dialog && getComputedStyle(box).position !== "fixed") box = box.parentElement;
  return box && box !== dialog ? box : dialog;
}

function setClear(dialog: HTMLElement, clear: Clear) {
  dialog.dataset.floatingClear = "";
  for (const side of ["top", "right", "bottom", "left"] as const)
    dialog.style.setProperty(`--floating-clear-${side}`, `${clear[side]}px`);
}

function dropClear(dialog: HTMLElement) {
  delete dialog.dataset.floatingClear;
  for (const side of ["top", "right", "bottom", "left"])
    dialog.style.removeProperty(`--floating-clear-${side}`);
}

/** The popup's own controls that can be seen. */
function ownControls(dialog: HTMLElement, host: HTMLElement, popup: DOMRect) {
  return [...dialog.querySelectorAll(CONTROLS)]
    .filter((control) => !host.contains(control))
    .map((control) => visibleBox(control, popup))
    .filter((box): box is Box => !!box);
}

/** A host that fills the screen, with its real popup inside it, such as the word card's. */
const fillsView = (popup: DOMRect) =>
  popup.width >= window.innerWidth * 0.9 && popup.height >= window.innerHeight * 0.9;

/** The size that has to fit. For a host that fills the screen, that of what's inside it. */
function sizeToFit(dialog: HTMLElement, host: HTMLElement) {
  const popup = dialog.getBoundingClientRect();
  if (!fillsView(popup)) return { width: dialog.offsetWidth, height: dialog.offsetHeight };
  const controls = ownControls(dialog, host, popup);
  if (!controls.length) return { width: dialog.offsetWidth, height: dialog.offsetHeight };
  return {
    width: Math.max(...controls.map((box) => box.right)) - Math.min(...controls.map((box) => box.left)),
    height: Math.max(...controls.map((box) => box.bottom)) - Math.min(...controls.map((box) => box.top)),
  };
}

/** The first piece sitting on one of the popup's own controls, if any. */
function pieceOnControl(dialog: HTMLElement, host: HTMLElement) {
  const popup = dialog.getBoundingClientRect();
  const controls = ownControls(dialog, host, popup);
  for (const piece of host.querySelectorAll("[data-floating-piece]")) {
    const box = piece.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (controls.some((control) => overlaps(box, control))) return box;
    if (piece.closest("[data-floating-whole]") && !fillsView(popup) && overlaps(box, popup)) return box;
  }
  return null;
}

function currentClear(dialog: HTMLElement): Clear {
  if (!("floatingClear" in dialog.dataset)) return NO_CLEAR;
  const read = (side: string) => parseFloat(dialog.style.getPropertyValue(`--floating-clear-${side}`)) || 0;
  return { top: read("top"), right: read("right"), bottom: read("bottom"), left: read("left") };
}

/**
 * Moves the popup only when a piece is on its controls, and only as far as it takes. `again` starts
 * over, so a popup comes back once a panel closes; a scroll doesn't, as that would move its content.
 */
function keepPopupClear(dialog: HTMLElement, host: HTMLElement, again: boolean) {
  // All of this happens before the next paint, so a popup's own transition mustn't play.
  const transition = dialog.style.transition;
  dialog.style.transition = "none";
  if (again) dropClear(dialog);
  let clear = currentClear(dialog);
  for (let pass = 0; pass < 4; pass++) {
    const piece = pieceOnControl(dialog, host);
    if (!piece) break;
    clear = clearFor(
      { width: window.innerWidth, height: window.innerHeight },
      sizeToFit(dialog, host),
      piece,
      clear,
    );
    setClear(dialog, clear);
  }
  void dialog.offsetWidth;
  dialog.style.transition = transition;
}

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

/** Creates the one layer and keeps it above the top modal, until nothing uses it. */
function startLayer() {
  const element = document.createElement("div");
  element.setAttribute("popover", "manual");
  element.dataset.floatingLayer = "";
  element.className = s.layer;
  let stack: HTMLDialogElement[] = [];
  let frame = 0;
  let moved: HTMLElement | null = null;
  let again = true;

  const keepClear = () => {
    frame = 0;
    const modal = stack.at(-1);
    const top = modal ? boxToMove(modal) : fakePopup();
    // A band passes over the row as it rises, and ends clear of it: looked at once it is still, never moved on its way.
    if (top?.dataset.look === "band" && top.getAnimations().some((one) => one.playState === "running")) {
      again = true;
      return;
    }
    if (moved && moved !== top) dropClear(moved);
    moved = top;
    if (top) keepPopupClear(top, element, again);
    again = false;
  };
  const soon = (fresh = true) => {
    again ||= fresh;
    if (!frame) frame = requestAnimationFrame(keepClear);
  };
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
    // Most changes in the page have nothing to do with this: start over only for a popup's own.
    const popupChanged = changes.length === 0 || changes.some((change) => change.attributeName === "open");
    if (stack.length || moved || document.querySelector("[aria-modal='true']")) soon(popupChanged);
  };
  place();

  const observer = new MutationObserver(place);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["open", "hidden"],
  });
  // A popup also moves when a click opens something, a panel finishes growing or the window changes.
  const anyPopup = () => stack.length > 0 || !!moved || !!document.querySelector("[aria-modal='true']");
  const resized = () => {
    if (anyPopup()) soon();
  };
  const scrolled = () => {
    if (anyPopup()) soon(false);
  };
  window.addEventListener("resize", resized);
  document.addEventListener("click", resized, true);
  document.addEventListener("scroll", scrolled, true);
  document.addEventListener("transitionend", resized, true);
  document.addEventListener("animationend", resized, true);

  return {
    element,
    stop() {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("resize", resized);
      document.removeEventListener("click", resized, true);
      document.removeEventListener("scroll", scrolled, true);
      document.removeEventListener("transitionend", resized, true);
      document.removeEventListener("animationend", resized, true);
      if (moved) dropClear(moved);
      element.remove();
    },
  };
}

let layer: ReturnType<typeof startLayer> | null = null;
let users = 0;

/**
 * The one way to stay above every popup, for what is on screen for hours: the job list, the sound
 * player and the tutor's entry. Whatever renders inside lands in one shared element in the
 * browser's top layer, so no z-index, clipping or backdrop can cover or grey it.
 *
 * A modal <dialog> makes everything outside it inert, so while one is open that element moves
 * inside it. React keeps portalling into the same element, so nothing inside remounts: state,
 * focus and a drag in progress all survive the move.
 *
 * The layer covers the viewport and lets clicks through. Each piece sets its own place and carries
 * `data-floating-piece`, which takes clicks back and makes an open popup keep its own controls
 * clear of it: the popup moves aside, only when a piece would otherwise sit on them. Inside
 * `data-floating-whole`, a piece keeps clear of the whole popup.
 */
export default function FloatingLayer({ children }: { children: ReactNode }) {
  // Once the layer exists, a new piece lands in it at once, so it can take focus on mounting.
  const [host, setHost] = useState<HTMLDivElement | null>(() => layer?.element ?? null);

  useEffect(() => {
    layer ??= startLayer();
    users += 1;
    setHost(layer.element);
    return () => {
      users -= 1;
      if (!users) {
        layer?.stop();
        layer = null;
      }
    };
  }, []);

  return host ? createPortal(children, host) : null;
}
