// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Page } from "./fixtures";

/**
 * Text on glass and on the wash, measured from real pixels. Glass blurs what is behind it, so the
 * colour under a word can't be worked out from styles: the text is hidden, the page is shot, and
 * each piece of text is compared with the worst pixel behind it.
 */
const AA = 4.5;
const AA_LARGE = 3;

export type Reading = {
  text: string;
  ratio: number;
  needs: number;
  size: number;
};

/** Reads every piece of text in the page against the pixels actually behind it. */
export async function measureTextContrast(
  page: Page,
  scope = [".home-dashboard", ".topbar", ".footer"],
): Promise<Reading[]> {
  await page.evaluate(() => {
    document.querySelectorAll("details").forEach((el) => (el.open = true));
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(250);
  const items = await page.evaluate((scope) => {
    const found: Array<{
      text: string;
      rect: number[];
      color: string;
      size: number;
      weight: number;
      opacity: number;
    }> = [];
    for (const root of scope.flatMap((selector) => [
      ...document.querySelectorAll(selector),
    ])) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.trim();
        const parent = node.parentElement;
        if (!text || !parent) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const rect = range.getBoundingClientRect();
        if (
          !rect.width ||
          !rect.height ||
          rect.top >= innerHeight ||
          rect.bottom <= 0
        )
          continue;
        const style = getComputedStyle(parent);
        if (style.visibility === "hidden") continue;
        // Inactive controls are exempt from the contrast minimum (WCAG 1.4.3); they read as disabled (12.8).
        if (parent.closest("button:disabled, [aria-disabled='true']")) continue;
        let opacity = 1;
        for (let el: Element | null = parent; el; el = el.parentElement)
          opacity *= Number(getComputedStyle(el).opacity);
        if (opacity === 0) continue;
        // Text kept for screen readers only (clipped to nothing, as a seek bar's label) isn't seen.
        let clipped = false;
        for (
          let el: Element | null = parent;
          el && !clipped;
          el = el.parentElement
        ) {
          const box = el.getBoundingClientRect();
          clipped =
            getComputedStyle(el).clipPath === "inset(50%)" &&
            box.width <= 1 &&
            box.height <= 1;
        }
        if (clipped) continue;
        // Text scrolled out of a scrolling box (a dialog's body) isn't seen there: what is drawn at
        // its place is something else, such as the dialog's foot (12.1).
        let hidden = false;
        for (
          let el: Element | null = parent.parentElement;
          el && !hidden;
          el = el.parentElement
        ) {
          const overflow = getComputedStyle(el).overflowY;
          if (overflow === "visible") continue;
          const box = el.getBoundingClientRect();
          hidden = rect.bottom > box.bottom + 1 || rect.top < box.top - 1;
        }
        if (hidden) continue;
        // The same sideways (12.22): text in a row that scrolls across (a tab bar on a phone) is not
        // seen past its edge, and the fade at a cut edge (a mask) is the « more this way » cue, not text.
        let cut = false;
        for (
          let el: Element | null = parent.parentElement;
          el && !cut;
          el = el.parentElement
        ) {
          const style = getComputedStyle(el);
          if (style.overflowX === "visible") continue;
          const box = el.getBoundingClientRect();
          const fade = style.maskImage && style.maskImage !== "none" ? 32 : 0;
          cut =
            rect.right > box.right - fade + 1 ||
            rect.left < box.left + fade - 1;
        }
        if (cut) continue;
        // Text under the row that floats over the page scrolls clear of it: what is drawn there is the row.
        const covered = [...document.querySelectorAll("[data-floating-piece]")].some((piece) => {
          const box = piece.getBoundingClientRect();
          return !piece.contains(parent) && box.width > 0 && rect.left < box.right && rect.right > box.left && rect.top < box.bottom && rect.bottom > box.top;
        });
        if (covered) continue;
        found.push({
          text: text.slice(0, 44),
          rect: [rect.left, rect.top, rect.width, rect.height],
          color: style.color,
          size: parseFloat(style.fontSize),
          weight: Number(style.fontWeight),
          opacity,
        });
      }
    }
    return found;
  }, scope);
  const hide = await page.addStyleTag({
    content:
      "*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; animation: none !important; transition: none !important; } svg { visibility: hidden !important; } ::selection { background: none !important; }",
  });
  await page.waitForTimeout(120);
  const shot = (await page.screenshot({ animations: "disabled" })).toString(
    "base64",
  );
  await hide.evaluate((element) => (element as Element).remove());
  return page.evaluate(
    async ({ shot, items, AA, AA_LARGE }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(image, 0, 0);
      // Reads any CSS colour through the canvas, including color(srgb ...) and alpha.
      const parse = (css: string) => {
        const probe = document.createElement("canvas");
        probe.width = probe.height = 1;
        const ink = probe.getContext("2d")!;
        ink.fillStyle = css;
        ink.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
      };
      const light = ([r, g, b]: number[]) => {
        const channel = (value: number) => {
          const unit = value / 255;
          return unit <= 0.04045
            ? unit / 12.92
            : ((unit + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };
      const ratio = (a: number[], b: number[]) => {
        const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
        return (high + 0.05) / (low + 0.05);
      };
      return items.map((item) => {
        const [red, green, blue, alpha] = parse(item.color);
        const coverage = alpha * item.opacity;
        const x = Math.max(0, Math.floor(item.rect[0]));
        const y = Math.max(0, Math.floor(item.rect[1]));
        const width = Math.max(
          1,
          Math.min(canvas.width - x, Math.ceil(item.rect[2])),
        );
        const height = Math.max(
          1,
          Math.min(canvas.height - y, Math.ceil(item.rect[3])),
        );
        const data = context.getImageData(x, y, width, height).data;
        let worst = Infinity;
        for (let index = 0; index < data.length; index += 4) {
          const ground = [data[index], data[index + 1], data[index + 2]];
          const ink = [
            red * coverage + ground[0] * (1 - coverage),
            green * coverage + ground[1] * (1 - coverage),
            blue * coverage + ground[2] * (1 - coverage),
          ];
          worst = Math.min(worst, ratio(ink, ground));
        }
        const large =
          item.size >= 24 || (item.size >= 18.66 && item.weight >= 700);
        return {
          text: item.text,
          ratio: +worst.toFixed(2),
          needs: large ? AA_LARGE : AA,
          size: item.size,
        };
      });
    },
    { shot, items, AA, AA_LARGE },
  );
}
