// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The quiz's keys: 1 to 4 pick an answer, left and right change question, Enter does the main action.
 *
 * Up and down stay with the page, so a long text still scrolls. A key is left alone whenever it
 * already means something where the focus is: typing in a field, a slider or tab row using its
 * arrows, Enter pressing the focused button. So a screen reader's or the browser's own keys keep
 * working, and a renderer that handles a key itself only has to call preventDefault.
 */

export type QuizKeyIntent =
  | { kind: "pick"; number: number }
  | { kind: "move"; by: -1 | 1 }
  | { kind: "primary" };

/** Anywhere keys type or choose text. No shortcut fires in these. */
const TEXT_ENTRY =
  "input,textarea,select,[contenteditable]:not([contenteditable='false']),[role=textbox],[role=searchbox],[role=combobox],[role=spinbutton]";
/** Another layer is on top, or the caller has opted a region out. */
const OTHER_LAYER = "dialog,[role=dialog],[role=alertdialog],[popover],[data-quiz-keys='off']";
/** These use the arrow keys themselves. */
const OWN_ARROWS =
  "[role=slider],[role=tablist],[role=tab],[role=menu],[role=menuitem],[role=listbox],[role=option],[role=tree],[role=grid],audio,video,[data-quiz-keys='arrows']";
/** Enter already presses these. */
const OWN_ENTER = "button,a[href],summary,[role=button],[role=link],[role=radio],[role=checkbox],[role=switch]";

type KeyTarget = {
  tagName?: string;
  closest?: (selector: string) => unknown;
};

export type QuizKeyEvent = {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  repeat?: boolean;
  defaultPrevented?: boolean;
  target: unknown;
};

const within = (target: KeyTarget, selector: string) => Boolean(target.closest?.(selector));

export function quizKeyIntent(
  event: QuizKeyEvent,
  isInsideQuiz: (target: unknown) => boolean,
  /** The quiz can live in a popup: that popup isn't another layer, it is the quiz's whole page. */
  holdsQuiz: (layer: unknown) => boolean = () => false,
): QuizKeyIntent | null {
  // A held key repeats; it must not pick or step again and again.
  if (event.defaultPrevented || event.repeat || event.isComposing) return null;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  const target = (event.target ?? {}) as KeyTarget;
  if (within(target, TEXT_ENTRY)) return null;
  const layer = target.closest?.(OTHER_LAYER);
  const inHolder = Boolean(layer) && holdsQuiz(layer);
  if (layer && !inHolder) return null;
  // With nothing focused the event comes from the page itself. A control elsewhere on the page,
  // such as the side menu, keeps its keys.
  const nothingFocused = target.tagName === "BODY" || target.tagName === "HTML";
  if (!nothingFocused && !inHolder && !isInsideQuiz(event.target)) return null;

  if (/^[1-4]$/.test(event.key)) return { kind: "pick", number: Number(event.key) };
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    if (within(target, OWN_ARROWS)) return null;
    return { kind: "move", by: event.key === "ArrowLeft" ? -1 : 1 };
  }
  // On the answer already chosen, Enter has nothing left to choose: it goes on, as the hint says.
  if (event.key === "Enter")
    return within(target, OWN_ENTER) && !within(target, "[role=radio][aria-checked='true']")
      ? null
      : { kind: "primary" };
  return null;
}
