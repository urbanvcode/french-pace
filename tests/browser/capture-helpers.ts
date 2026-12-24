// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import sharp from "sharp";
import type { Locator, Page } from "./fixtures";
import { expect } from "./fixtures";

/**
 * Shared evidence helpers for the 9.1c capture specs (batch 5 on). Contrast is read from rendered
 * pixels: the element is screenshotted, the most common colour is the background and the pixel
 * furthest from it in luminance is the ink, so it holds for anything a stylesheet or an SVG paints.
 */
export async function pixelContrast(locator: Locator) {
  const buffer = await locator.first().screenshot({ animations: "disabled" });
  const { data, info } = await sharp(buffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const counts = new Map<number, number>();
  for (let i = 0; i < data.length; i += info.channels) {
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const [bgKey] = [...counts].sort((a, b) => b[1] - a[1])[0];
  const bgL = lum((bgKey >> 16) & 255, (bgKey >> 8) & 255, bgKey & 255);
  let far = bgL;
  for (const [key, n] of counts) {
    if (n < 3) continue;
    const l = lum((key >> 16) & 255, (key >> 8) & 255, key & 255);
    if (Math.abs(l - bgL) > Math.abs(far - bgL)) far = l;
  }
  const [hi, lo] = [bgL, far].sort((a, b) => b - a);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/** Visible text whose colour and background differ by less than 3:1: the failures a theme swap hides. */
export async function lowContrast(page: Page) {
  return page.evaluate(() => {
    const parse = (value: string) => {
      const numbers = (value.match(/[\d.]+/g) ?? []).map(Number);
      return value.startsWith("color(srgb") ? numbers.map((n, i) => (i < 3 ? n * 255 : n)) : numbers;
    };
    const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const found: string[] = [];
    for (const el of document.querySelectorAll("main button, main a, main summary, main label, main span, main p, main h1, main h2, main h3, main strong, main small, main li, main b, main time, main em, [role=dialog] *")) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || Number(style.opacity) === 0) continue;
      let bg = [255, 255, 255];
      for (let node: Element | null = el; node; node = node.parentElement) {
        const c = parse(getComputedStyle(node).backgroundColor);
        if (c.length >= 3 && (c[3] ?? 1) > 0.9) { bg = c; break; }
      }
      let opacity = 1;
      for (let node: Element | null = el; node; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      const fg = parse(style.color);
      const a = (fg[3] ?? 1) * opacity;
      const mixed = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
      const [hi, lo] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (ratio < 3) found.push(`${ratio.toFixed(2)} ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} "${el.textContent!.trim().slice(0, 30)}"`);
    }
    return [...new Set(found)].slice(0, 40);
  });
}

/**
 * Colours written as attributes or inline styles, which a text-colour scan cannot see (the 9.1c
 * batch 4 ring gradient was one): SVG fill, stroke and stop-color attributes, plus any inline
 * style that carries a colour literal. A token reference (var(--x)), none and currentColor pass.
 */
export async function attributeColours(page: Page) {
  return page.evaluate(() => {
    const literal = /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i;
    const found = new Map<string, number>();
    for (const el of document.querySelectorAll("body *")) {
      for (const attr of ["fill", "stroke", "stop-color", "flood-color", "color"]) {
        const value = el.getAttribute(attr);
        if (value && literal.test(value)) {
          const key = `${el.tagName.toLowerCase()}[${attr}=${value}]`;
          found.set(key, (found.get(key) ?? 0) + 1);
        }
      }
      const inline = el.getAttribute("style");
      if (inline && literal.test(inline)) {
        const key = `${el.tagName.toLowerCase()}[style=${inline.slice(0, 80)}]`;
        found.set(key, (found.get(key) ?? 0) + 1);
      }
    }
    return [...found].map(([k, n]) => `${n}× ${k}`).slice(0, 40);
  });
}

export async function settle(page: Page, theme: string) {
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(900);
}

/** « Analyser mes réponses » opens on the first mistake: this shows the whole copy, every question unfolded. */
export async function unfoldCopy(page: Page) {
  const whole = page.getByRole("tab", { name: /Toute ma copie/ });
  if (await whole.count()) await whole.click();
  const folded = page.locator('[data-question] > button[aria-expanded="false"]');
  while (await folded.count()) await folded.first().click();
}
