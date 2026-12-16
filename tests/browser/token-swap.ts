// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Page } from "./fixtures";

/**
 * The token swap (14.0): every shared token of one kind is set to a sentinel value at the root,
 * then every visible element is read back. What still shows its own value didn't come from the
 * shared system, so it would be left behind by a redesign done from tokens.css, materials.css and
 * motion.css. Pictures, video and Lottie marks (`data-lottie`) are drawn content, not styling.
 */
export const SWAP_KINDS = ["colour", "radius", "type", "material", "motion"] as const;
export type SwapKind = (typeof SWAP_KINDS)[number];
export type Leftovers = Record<string, number>;

/** Swaps one kind of token, reads back what kept its own value, then removes the swap. */
export async function swapLeftovers(page: Page, kind: SwapKind): Promise<Leftovers> {
  return page.evaluate((kind) => {
    const COLOUR = "rgb(1, 2, 3)", RADIUS = "3.21px", TYPE = "13.37px", MOTION = "777ms", FROST = "0.123";
    const names = new Set<string>();
    const walk = (list: CSSRuleList) => {
      for (const rule of Array.from(list)) {
        const style = (rule as CSSStyleRule).style;
        const selector = (rule as CSSStyleRule).selectorText;
        if (!selector && (rule as CSSGroupingRule).cssRules) walk((rule as CSSGroupingRule).cssRules);
        if (selector && /(^|,)\s*(:root|html)\b/.test(selector))
          for (const name of Array.from(style)) if (name.startsWith("--")) names.add(name);
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        walk(sheet.cssRules);
      } catch {
        /* a stylesheet from another origin */
      }
    }
    const root = getComputedStyle(document.documentElement);
    const isColour = (v: string) =>
      /#[\da-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|oklab\(|color-mix\(|\btransparent\b|\b(white|black)\b/i.test(v) &&
      !/\d(px|rem|em|ms|s)\b/.test(v.replace(/color-mix\([^)]*\)/g, ""));
    const decl: string[] = [];
    for (const name of names) {
      const value = root.getPropertyValue(name).trim();
      if (kind === "colour") {
        if (/shadow/.test(name)) decl.push(`${name}: 0 0 0 1px ${COLOUR}`);
        else if (isColour(value)) decl.push(`${name}: ${COLOUR}`);
      }
      if (kind === "radius" && /^--r-/.test(name)) decl.push(`${name}: ${RADIUS}`);
      if (kind === "type" && /^--type-/.test(name)) decl.push(`${name}: ${TYPE}`);
      if (kind === "material" && name === "--frost") decl.push(`${name}: ${FROST}`);
      if (kind === "motion" && /^--motion-/.test(name) && /^\d*\.?\d+m?s$/.test(value) && parseFloat(value) > 0)
        decl.push(`${name}: ${MOTION}`);
    }
    const elements = Array.from(document.querySelectorAll("body *"));
    const filtersBefore = new Map(elements.map((el) => [el, getComputedStyle(el).backdropFilter]));
    const swap = document.createElement("style");
    swap.textContent =
      (kind === "motion" ? "" : "*, *::before, *::after { transition: none !important; animation-play-state: paused !important; } ") +
      `html:root, html:root[data-theme], html:root[data-theme][data-flag-set], html:root[data-text-size] { ${decl.map((d) => `${d} !important;`).join(" ")} }`;
    document.head.append(swap);

    const sentinelColour = (c: string) => {
      if (!c || c === "transparent" || c === "none" || c.startsWith("url(")) return true;
      if (/^rgba?\(1, 2, 3\b/.test(c) || /, 0\)$|\/ 0\)$/.test(c)) return true;
      const srgb = c.match(/^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)/);
      if (srgb) return [1, 2, 3].every((v, i) => Math.abs(Number(srgb[i + 1]) * 255 - v) < 0.6);
      const ok = c.match(/^okl(?:ab|ch)\(([\d.e-]+)/);
      if (ok) return Number(ok[1]) > 0.06 && Number(ok[1]) < 0.09;
      return false;
    };
    const label = (el: Element) => {
      const cls = (el.getAttribute("class") || "").split(/\s+/).filter(Boolean).slice(0, 2).join(".");
      return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}`;
    };
    const left: Record<string, number> = {};
    const add = (el: Element, what: string) => {
      const key = `${label(el)} ${what}`;
      left[key] = (left[key] || 0) + 1;
    };
    for (const el of elements) {
      if (el.closest("img, picture, video, canvas, iframe, [data-lottie], .sr-only")) continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const s = getComputedStyle(el);
      if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) continue;
      const svgPart = el instanceof SVGElement && el.tagName !== "svg";
      const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (kind === "colour") {
        if (hasText && !sentinelColour(s.color)) add(el, `color ${s.color}`);
        if (!svgPart && !sentinelColour(s.backgroundColor)) add(el, `background ${s.backgroundColor}`);
        for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
          const width = parseFloat(s.getPropertyValue(`border-${side.toLowerCase()}-width`));
          const colour = s.getPropertyValue(`border-${side.toLowerCase()}-color`);
          if (width > 0 && s.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "none" && !sentinelColour(colour)) {
            add(el, `border ${colour}`);
            break;
          }
        }
        const gradient = s.backgroundImage;
        if (gradient !== "none" && !gradient.startsWith("url(")) {
          const stop = (gradient.match(/(?:rgba?|color|okl(?:ab|ch))\([^)]*\)/g) || []).find((c) => !sentinelColour(c));
          if (stop) add(el, `gradient ${stop}`);
        }
        if (svgPart && el.tagName !== "g") {
          if (s.fill !== "none" && !sentinelColour(s.fill)) add(el, `fill ${s.fill}`);
          if (s.stroke !== "none" && !sentinelColour(s.stroke)) add(el, `stroke ${s.stroke}`);
        }
        if (el.tagName === "stop" && !sentinelColour(s.stopColor)) add(el, `stop ${s.stopColor}`);
      }
      if (svgPart) continue;
      if (kind === "radius") {
        const radius = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].find(
          (v) => parseFloat(v) > 0 && v !== RADIUS,
        );
        if (radius) add(el, `radius ${radius}`);
      }
      if (kind === "type" && hasText && s.fontSize !== TYPE) add(el, `font-size ${s.fontSize}`);
      if (kind === "material") {
        // A material's blur follows --frost, so a filter that didn't move with it is the element's own.
        const filter = s.backdropFilter;
        if (filter && filter !== "none" && filter === filtersBefore.get(el)) add(el, `backdrop ${filter.slice(0, 48)}`);
      }
      if (kind === "motion") {
        const own = [...s.transitionDuration.split(", "), ...s.animationDuration.split(", ")].find(
          (v) => parseFloat(v) > 0 && v !== "0.777s",
        );
        if (own) add(el, `duration ${own}`);
      }
    }
    swap.remove();
    return left;
  }, kind);
}

export const total = (left: Leftovers) => Object.values(left).reduce((a, b) => a + b, 0);
