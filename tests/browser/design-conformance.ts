// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, type Page } from "./fixtures";

/**
 * The design language as a check, for any screen (12.13, so the Planifier's lessons carry over).
 * Call it on a page and its states; each state can open a tab or a dialog first, and the same checks
 * run inside. Every rule here is one the user had to point out on the Planifier:
 *  - every button-like element is a shared control (ControlButton, ControlGroup, TooltipButton through
 *    ControlButton, Tabs, Chip, ChoiceCards or SurfaceButton for a row) at a shared size step;
 *  - text uses only the token type scale;
 *  - no native date inputs or selects, and no bare checkbox, radio, range, file or number input;
 *  - no glass panel inside another one (rows and dividers inside a card, not cards in cards);
 *  - no uppercase eyebrows;
 *  - no painted inner box: a field's input or a table cell's content drawn in a fill of its own;
 *  - no generic filter glyph on a filter's pill or options (12.15).
 * A spec can leave out a part another chunk owns by marking it `data-conformance-skip` (12.9).
 */
export type ConformanceState = {
  name: string;
  /** Opens the state (a tab, a dialog). The page is left as it is otherwise. */
  open?: (page: Page) => Promise<void>;
  /** Puts the page back, such as closing the dialog. */
  close?: (page: Page) => Promise<void>;
};

export type Violation = { state: string; rule: string; what: string };

// AnswerRow is the quiz's shared answer row (10.2), used by every quiz screen. VisualOptions (the
// choices of VisualSelect) and Popover's MenuItem are shared ui pieces too (12.8), and Rating's stars
// (12.10b).
const SHARED = /(ControlButton|Chip|Tabs|SurfaceButton|ChoiceCards|Dialog|AnswerRow|VisualOptions|Popover|Rating)-module__/;

/** Reads the page against the rules, inside `scope` and any open modal dialog. */
export async function readConformance(page: Page, scope: string[]): Promise<Omit<Violation, "state">[]> {
  return page.evaluate(
    ({ scope, shared }) => {
      const found: { rule: string; what: string }[] = [];
      const sharedClass = new RegExp(shared);
      const roots = [
        ...scope.flatMap((selector) => [...document.querySelectorAll(selector)]),
        ...document.querySelectorAll("dialog[open]"),
      ];
      const visible = (el: Element) => {
        // A part owned by another chunk, left out on purpose by the spec that marks it (12.9: the word
        // cards, chunk 12.19, inside the vocabulary lists).
        if (el.closest("[data-conformance-skip]")) return false;
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      };
      const name = (el: Element) =>
        `${el.tagName.toLowerCase()} « ${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40)} »`;
      const root = getComputedStyle(document.documentElement);
      const px = (value: string) => {
        const probe = document.createElement("i");
        probe.style.position = "absolute";
        probe.style.height = value;
        document.body.append(probe);
        const h = probe.getBoundingClientRect().height;
        probe.remove();
        return Math.round(h * 10) / 10;
      };
      // The shared size steps: the label sizes and round icons, and the capsule's row height.
      const steps = new Set([32, 34, 38, 40, 44, px("var(--control-row-h)"), px("var(--control-capsule-icon)"), px("var(--control-inline-icon)"), px("var(--control-hero-icon)")]);
      const typeScale = new Set(
        ["xxs", "xs", "sm", "base", "md", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl"]
          .map((step) => root.getPropertyValue(`--type-${step}`).trim())
          .filter(Boolean)
          .map((value) => {
            const probe = document.createElement("i");
            probe.style.fontSize = value;
            document.body.append(probe);
            const size = parseFloat(getComputedStyle(probe).fontSize);
            probe.remove();
            return Math.round(size * 10) / 10;
          }),
      );
      const seen = new Set<Element>();
      for (const rootEl of roots)
        for (const el of rootEl.querySelectorAll("button, [role=button], [role=tab], a[href][class*=Control]")) {
          if (seen.has(el) || !visible(el)) continue;
          seen.add(el);
          // Words in text have their own shared menu; they aren't controls of the screen.
          // A highlighted target phrase that opens its word card is a word too (12.6).
          // The row at the foot is a screen of its own, moved inside whatever popup is open.
          if (el.closest("[data-shelf]")) continue;
          // A panel's own edge, which folds it: a shared TooltipButton, but not a button in a row (23 Dec 2026).
          if (el.matches("[data-grip]")) continue;
          // The shared TooltipButton on its own: the round marks of a path, a player or a line (24 Dec 2026).
          if (el.matches("[data-tip]")) continue;
          if (el.closest(".interactive-word, .word-highlight, .global-word-menu, .tutor-word-menu")) continue;
          const own = `${el.className} ${el.parentElement?.className || ""}`;
          if (!sharedClass.test(own)) {
            found.push({ rule: "shared control", what: name(el) });
            continue;
          }
          // Rows and choice cards take their content's height; compact choices are pills and are checked.
          if (/(SurfaceButton|AnswerRow|VisualOptions|Popover)-module__/.test(String(el.className))) continue;
          // The remove « × » inside an attached chip is part of that pill, sized to it (12.15).
          if (el.parentElement && /Chip-module__[^ ]*attached/.test(String(el.parentElement.className))) continue;
          if (/ChoiceCards-module__/.test(String(el.className)) && !el.closest("[class*=ChoiceCards-module__chips]")) continue;
          // The large yes and no of a question in the band or without a box, as the user chose them (23 Dec 2026).
          if (el.closest('[role=alertdialog]:is([data-look="band"], [data-look="open"])') && /ControlButton-module__/.test(String(el.className))) continue;
          const h = Math.round(el.getBoundingClientRect().height * 10) / 10;
          if (![...steps].some((step) => Math.abs(step - h) <= 1))
            found.push({ rule: "size step", what: `${name(el)} is ${h}px` });
        }
      for (const rootEl of roots) {
        for (const el of rootEl.querySelectorAll("input[type=date], input[type=datetime-local], select"))
          if (visible(el)) found.push({ rule: "native input", what: name(el) });
        // A filter says what it filters and what each option is (12.15): the generic filter glyph
        // belongs only to a control that opens all the filters, never to a filter's pill or option.
        for (const el of rootEl.querySelectorAll('[aria-label^="Filtrer :"] svg.lucide-list-filter, [role=radiogroup] svg.lucide-list-filter, [data-filter-option] svg.lucide-list-filter'))
          if (visible(el)) found.push({ rule: "generic filter icon", what: name(el.closest("button") || el) });
        // 12.10: switches, sliders and file choices only through Toggle, Slider and FilePicker.
        for (const el of rootEl.querySelectorAll("input[type=checkbox], input[type=radio], input[type=range], input[type=file], input[type=number]"))
          if (visible(el) && !el.closest("[class*=Toggle-module__], [class*=Slider-module__], [class*=FilePicker-module__]"))
            found.push({ rule: "native input", what: `${name(el)} (${el.getAttribute("type")})` });
        for (const el of rootEl.querySelectorAll(".material-panel .material-panel"))
          if (visible(el)) found.push({ rule: "card in a card", what: name(el) });
        const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const parent = node.parentElement;
          if (!parent || !node.textContent?.trim() || !visible(parent)) continue;
          const style = getComputedStyle(parent);
          const size = Math.round(parseFloat(style.fontSize) * 10) / 10;
          // A display word sized to fit its line (home's word of the day) opts out with data-fitted-type.
          if (!typeScale.has(size) && !parent.closest("[data-fitted-type]"))
            found.push({ rule: "type scale", what: `« ${node.textContent.trim().slice(0, 30)} » at ${size}px` });
          if (style.textTransform === "uppercase" && /[a-zà-ÿ]{3}/i.test(node.textContent))
            found.push({ rule: "uppercase", what: `« ${node.textContent.trim().slice(0, 30)} »` });
        }
      }
      // A painted inner box: a text field's input, or a control or label in a table cell, drawn in a
      // fill of its own inside its field or row (12.13: legacy dark rules painted these).
      const painted = (el: Element) => {
        const bg = getComputedStyle(el).backgroundColor;
        return !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(bg) ? bg : "";
      };
      for (const rootEl of roots)
        for (const el of rootEl.querySelectorAll(
          "input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, td button, td a, td span, td strong",
        )) {
          if (!visible(el)) continue;
          // Marks, badges and shared controls (their pressed state) are meant to be filled.
          if (el.closest("[class*=SkillMark-module__], [class*=Badge-module__], [class*=ControlButton-module__]")) continue;
          const own = painted(el);
          if (!own) continue;
          // An element with its own visible border is the field itself, not a box inside one.
          const style = getComputedStyle(el);
          if (parseFloat(style.borderTopWidth) > 0 && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(style.borderTopColor)) continue;
          let holder = el.parentElement;
          while (holder && !painted(holder) && holder !== rootEl) holder = holder.parentElement;
          const outer = holder ? painted(holder) : "";
          // A field painted like the field around it is one surface, not a box inside it.
          if (own !== outer && el.closest("label, [class*=search], [class*=field], td"))
            found.push({ rule: "painted inner box", what: `${name(el)} in ${own}` });
        }
      // One height per row (12.13c, the user: "are these all different sizes?"): a Tabs bar, a
      // capsule and the pills and round buttons laid out beside them in the same flex row share one
      // outer height. A capsule's own buttons are inside it and aren't compared.
      const rowItems = new Map<Element, Element[]>();
      for (const rootEl of roots)
        for (const el of rootEl.querySelectorAll(
          "[role=tablist][class*=Tabs-module__][class*=__segmented], [class*=ControlButton-module__][class*=__group], [class*=ControlButton-module__][class*=__control]",
        )) {
          if (!visible(el)) continue;
          const isGroup = (node: Element | null) => !!node && /ControlButton-module__[^ ]*__group\b/.test(String(node.className));
          if (!isGroup(el) && /ControlButton-module__[^ ]*__control\b/.test(String(el.className))) {
            let up = el.parentElement;
            while (up && !isGroup(up)) up = up.parentElement;
            if (up) continue;
          }
          // Climb through single-child wrappers (a tooltip's span, a scroller) to the row's own child.
          let item: Element = el;
          while (item.parentElement && item.parentElement.children.length === 1 && getComputedStyle(item.parentElement).display !== "flex")
            item = item.parentElement;
          const row = item.parentElement;
          if (!row) continue;
          const style = getComputedStyle(row);
          if (!/flex/.test(style.display) || !/^row/.test(style.flexDirection)) continue;
          rowItems.set(row, [...(rowItems.get(row) || []), el]);
        }
      for (const items of rowItems.values()) {
        const boxes = items.map((el) => ({ el, r: el.getBoundingClientRect() }));
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const [a, b] = [boxes[i], boxes[j]];
            const overlap = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            if (overlap <= 0) continue;
            if (Math.abs(a.r.height - b.r.height) > 1)
              found.push({
                rule: "row height",
                what: `${name(a.el)} is ${Math.round(a.r.height)}px beside ${name(b.el)} at ${Math.round(b.r.height)}px`,
              });
          }
      }
      // One finding per rule and element is enough to act on.
      return [...new Map(found.map((f) => [`${f.rule}|${f.what}`, f])).values()];
    },
    { scope, shared: SHARED.source },
  );
}

/** Only the « painted inner box » findings, for a screen not yet remade as a whole. */
export async function readPaintedBoxes(page: Page, scope: string[]) {
  return (await readConformance(page, scope)).filter((v) => v.rule === "painted inner box");
}

/** Runs every state and fails with the full list, so one run shows everything left to fix. */
export async function expectConformance(page: Page, scope: string[], states: ConformanceState[]) {
  const all: Violation[] = [];
  for (const state of states) {
    if (state.open) await state.open(page);
    await page.waitForTimeout(400);
    for (const v of await readConformance(page, scope)) all.push({ state: state.name, ...v });
    if (state.close) await state.close(page);
  }
  expect(all, all.map((v) => `${v.state} · ${v.rule}: ${v.what}`).join("\n")).toEqual([]);
}
