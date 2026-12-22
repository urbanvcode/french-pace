// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { motionMs } from "@/lib/motion";
import type { DeckMove } from "@/lib/deck-move";

/** The card that has just left the deck: a still copy of it, and where it lay. */
export type LeftCard = { copy: HTMLElement; box: DOMRect; width: number; height: number; transform: string; opacity: string; scroller: Element | null; scrolled: number };

/** Copies a card about to be taken away. The copy is a picture: it can't be read, focused or answered. */
export function copyCard(deck: HTMLElement, card: HTMLElement): LeftCard {
  const copy = card.cloneNode(true) as HTMLElement;
  const typed = card.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
  copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea").forEach((field, index) => {
    field.value = typed[index]?.value ?? "";
  });
  // A copied name would take over the real radio group, a copied id the real label.
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>("[id], [name], [autofocus]")])
    for (const name of ["id", "name", "autofocus"]) element.removeAttribute(name);
  copy.querySelectorAll("audio, video, [popover]").forEach((element) => element.remove());
  // Left in the middle of its own move (a quick second press), it goes on from there.
  const { transform, opacity } = getComputedStyle(card);
  let scroller: Element | null = deck.parentElement;
  while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
  scroller ??= document.scrollingElement;
  return { scroller, scrolled: scroller?.scrollTop ?? 0, copy, box: deck.getBoundingClientRect(), width: card.offsetWidth, height: card.offsetHeight, transform, opacity };
}

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true";
const HOME = "none";
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** What was already arriving inside a card arrives with it: one movement at a time. */
function settleInside(card: HTMLElement) {
  for (const animation of card.getAnimations({ subtree: true }))
    if (Number.isFinite(Number(animation.effect?.getComputedTiming().endTime))) animation.finish();
}

/**
 * Lays the copy exactly where the card was on the screen. Going to another step can scroll the page
 * to its top in the next frame: the copy is laid again after that, so it never jumps with the page.
 */
function layCopy(host: HTMLElement, left: LeftCard, leaving: string, name: string) {
  const copy = document.createElement("div");
  copy.className = leaving;
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.dataset.deckLeaving = name;
  const lay = () => {
    const box = host.getBoundingClientRect();
    Object.assign(copy.style, { left: `${left.box.left - box.left}px`, top: `${left.box.top - box.top}px` });
  };
  Object.assign(copy.style, { width: `${left.width}px`, height: `${left.height}px` });
  lay();
  copy.append(left.copy);
  host.append(copy);
  requestAnimationFrame(lay);
  return copy;
}

/** Another kind of screen takes the card's place: the card fades out over it. */
export function fadeCard(host: HTMLElement, left: LeftCard, leaving: string) {
  if (reduced() || typeof host.animate !== "function") return;
  const copy = layCopy(host, left, leaving, "fade");
  copy.style.zIndex = "2";
  copy.animate([{ opacity: left.opacity }, { opacity: 0 }], { duration: motionMs("--motion-enter"), easing: token("--motion-ease") || "ease", fill: "both" }).onfinish = () => copy.remove();
}

/** Moves the deck from the card that left to the one now on it. `leaving` styles the copy. */
export function moveDeck(deck: HTMLElement, card: HTMLElement, left: LeftCard | null, way: "forward" | "back", move: DeckMove, leaving: string) {
  if (reduced() || typeof card.animate !== "function") return;
  const easing = token("--motion-ease") || "ease";
  const ms = motionMs("--motion-emphasis");
  const run = (element: Element, frames: Keyframe[], part = 1, extra: KeyframeAnimationOptions = {}) => element.animate(frames, { duration: ms * part, easing, fill: "backwards", ...extra });
  settleInside(card);
  if (!left) return void run(card, [{ opacity: 0 }, { opacity: 1 }], 0.6);
  // A card from elsewhere on the page (a narrower deck, one further down) is not this deck's top card.
  // Measured with the page's own scroll taken out: a shorter card may just have pulled the page up.
  const now = deck.getBoundingClientRect();
  const pulled = left.scrolled - (left.scroller?.scrollTop ?? 0);
  if (Math.abs(left.box.width - now.width) > 2 || Math.abs(left.box.left - now.left) > 2 || Math.abs(left.box.top - now.top + pulled) > 24) {
    run(card, [{ opacity: 0 }, { opacity: 1 }], 0.6);
    return fadeCard(deck, left, leaving);
  }

  // Cards of different lengths: the deck glides from one length to the other, and so does the page
  // under it. The text stays pinned to the top, never spread out or squeezed.
  const height = card.offsetHeight;
  const glide = { easing: token("--motion-ease-glide") || easing };
  // A long way takes a little longer.
  const span = Math.abs(left.height - height) > 400 ? 1.3 : 1;
  const resize = (element: Element, from: number, to: number, extra: KeyframeAnimationOptions = {}) => {
    if (Math.abs(from - to) > 2) run(element, [from, to].map((value) => ({ height: `${value}px`, overflow: "clip", alignContent: "start" })), span, { ...glide, ...extra });
  };
  // A card laid on top comes at its own length, or grows from the last one's when it is longer.
  const laid = way === "back" && move !== "still";
  resize(card, laid ? Math.min(left.height, height) : left.height, height);
  if (laid && left.height > height) {
    const foot = deck.offsetHeight - height;
    run(deck, [{ height: `${left.height + foot}px` }, { height: `${height + foot}px` }], span, glide);
  }
  // The deck has its old length again, so the page goes back to where the learner had it.
  if (left.scroller && pulled) left.scroller.scrollTop = left.scrolled;
  if (move === "still") {
    for (const child of card.children) run(child, [{ opacity: 0 }, { opacity: 1 }], 0.7);
    return;
  }

  // Where the two cards waiting behind lie, as DeckCard.module.css draws them.
  const width = card.offsetWidth;
  const foot = parseFloat(getComputedStyle(deck).paddingBottom) || 0;
  const place = (part: string) => {
    const look = getComputedStyle(deck, part);
    const side = parseFloat(look.left) || 0;
    return { scale: (width - side * 2) / width, down: foot - (parseFloat(look.bottom) || 0), opacity: Number(look.opacity) || 1 };
  };
  const [second, third] = [place("::before"), place("::after")];
  const waiting = `translateY(${second.down}px) scale(${second.scale})`;
  const last = `translateY(${third.down}px) scale(${third.scale})`;

  const copy = layCopy(deck, left, leaving, move);
  // A longer card shortens as it goes to wait under a shorter one: nothing sticks out below.
  if (left.height > height && (way === "back" || move === "under")) resize(copy, left.height, height, { fill: "both" });
  const from = { transform: left.transform, opacity: left.opacity };
  const gone = () => copy.remove();
  const over = "translate(-26%, -10px) rotate(-3deg)", away = "translate(-78%, 6px) rotate(-8deg)";
  const lift = `translateY(-${Math.min(left.height * 0.62, 380)}px) scale(0.96)`;

  if (way === "forward") {
    copy.style.zIndex = "2";
    const wait = { delay: ms * (move === "off" ? 0.2 : 0.4) };
    // The next card was lying there: it steps forward, and each one behind moves up a place.
    run(card, [{ transform: waiting, transformOrigin: "50% 100%" }, { transform: HOME, transformOrigin: "50% 100%" }], 0.85, wait);
    run(deck, [{ transform: `translateY(${third.down - second.down}px) scale(${third.scale / second.scale})`, opacity: third.opacity }, { transform: HOME, opacity: second.opacity }], 0.85, { ...wait, pseudoElement: "::before" });
    run(deck, [{ transform: `translateY(4px) scale(${third.scale / second.scale})`, opacity: 0 }, { transform: HOME, opacity: third.opacity }], 0.85, { ...wait, pseudoElement: "::after" });
    if (move === "off") run(copy, [from, { transform: over, opacity: 1, offset: 0.45 }, { transform: away, opacity: 0 }], 1.1, { fill: "both" }).onfinish = gone;
    else
      // Up, then down behind the others: it changes places at the top of its way, where nothing overlaps.
      run(copy, [
        { ...from, zIndex: 2, easing },
        { transform: lift, opacity: 1, zIndex: 2, offset: 0.45, easing },
        { transform: lift, opacity: 1, zIndex: 0, offset: 0.45, easing },
        { transform: last, opacity: third.opacity, zIndex: 0 },
      ], 1.25, { easing: "linear", fill: "both" }).onfinish = gone;
    return;
  }

  // Back: the last card returns on top, and the one that was there goes to wait under it.
  copy.style.zIndex = move === "off" ? "0" : "1";
  const arrive = move === "off" ? 1.1 : 1.25;
  // Solid until it is covered: two texts never show through each other.
  run(copy, [{ ...from, easing }, { transform: waiting, opacity: 1, offset: 0.8 }, { transform: waiting, opacity: second.opacity }], arrive, { easing: "linear", fill: "both" }).onfinish = gone;
  run(deck, [{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: second.opacity }], arrive, { pseudoElement: "::before" });
  run(deck, [{ transform: `translateY(${second.down - third.down}px) scale(${second.scale / third.scale})`, opacity: second.opacity }, { transform: HOME, opacity: third.opacity }], 0.85, { pseudoElement: "::after" });
  if (move === "off") run(card, [{ transform: away, opacity: 0 }, { transform: over, opacity: 1, offset: 0.5 }, { transform: HOME, opacity: 1 }], arrive);
  else {
    // Out from behind the deck, then down on top of it: the same way, backwards.
    const pose = { transformOrigin: "50% 100%" };
    run(card, [
      { ...pose, transform: last, opacity: third.opacity, zIndex: 0, easing },
      { ...pose, transform: lift, opacity: 1, zIndex: 0, offset: 0.5, easing },
      { ...pose, transform: lift, opacity: 1, zIndex: 3, offset: 0.5, easing },
      { ...pose, transform: HOME, opacity: 1, zIndex: 3 },
    ], arrive, { easing: "linear" });
  }
}
