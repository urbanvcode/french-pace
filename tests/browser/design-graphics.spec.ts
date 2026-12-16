// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";

/**
 * Evidence for the 9.3 graphics. Runs only when FRENCHPREP_DESIGN_GRAPHICS_DIR is set:
 *   FRENCHPREP_DESIGN_GRAPHICS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-graphics.spec.ts
 */
const dir = process.env.FRENCHPREP_DESIGN_GRAPHICS_DIR;
const themes = ["light", "dark"] as const;
const competences = ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"];
const states = ["empty", "success", "error"];

async function open(page: Page, theme: string, url = "/design/graphics") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.waitForTimeout(600);
}

/** Puts every animation on the art at one moment, so frames are exact and repeatable. */
const seek = (page: Page, selector: string, ms: number) =>
  page.evaluate(
    ([selector, ms]) => {
      for (const svg of document.querySelectorAll(selector as string))
        for (const animation of svg.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = ms as number;
        }
    },
    [selector, ms] as const,
  );

async function join(page: Page, frames: Buffer[], file: string) {
  const data = await page.evaluate(async (sources) => {
    const images = await Promise.all(
      sources.map(
        (source) =>
          new Promise<HTMLImageElement>((resolve) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.src = `data:image/png;base64,${source}`;
          }),
      ),
    );
    const canvas = document.createElement("canvas");
    canvas.width = images.reduce((sum, image) => sum + image.width + 8, -8);
    canvas.height = images[0].height;
    const context = canvas.getContext("2d")!;
    let x = 0;
    for (const image of images) {
      context.drawImage(image, x, 0);
      x += image.width + 8;
    }
    return canvas.toDataURL("image/png").split(",")[1];
  }, frames.map((frame) => frame.toString("base64")));
  fs.writeFileSync(file, Buffer.from(data, "base64"));
}

test.describe("9.3 graphics", () => {
  test.skip(!dir, "Set FRENCHPREP_DESIGN_GRAPHICS_DIR to capture");
  test.setTimeout(300_000);

  test.beforeEach(async ({ page }) => {
    fs.mkdirSync(dir!, { recursive: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({
        json: { jobs: [], words: [], settings: { paused: false, autoClose: true } },
      }),
    );
  });

  for (const theme of themes) {
    test(`stills ${theme}`, async ({ page }) => {
      await open(page, theme);
      const shot = (selector: string, name: string) =>
        page.locator(selector).screenshot({
          path: path.join(dir!, `${name}-${theme}.png`),
          animations: "disabled",
        });
      for (const skill of competences) await shot(`[data-hero="${skill}"]`, skill);
      for (const state of states) await shot(`[data-state="${state}"]`, `state-${state}`);
      await shot("[data-sizes]", "small-sizes");
      await page.screenshot({
        path: path.join(dir!, `all-${theme}.png`),
        fullPage: true,
        animations: "disabled",
      });
    });

    test(`real tones ${theme}`, async ({ page }) => {
      await open(page, theme);
      // The browser's own mix, read from a probe in each art's real place.
      const measured = await page.evaluate(() => {
        const parse = (value: string) => {
          const srgb = value.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/);
          if (srgb) return srgb.slice(1, 4).map((n) => Number(n) * 255);
          return value.match(/[\d.]+/g)!.slice(0, 3).map(Number);
        };
        const luminance = (c: number[]) => {
          const [r, g, b] = c.map((v) => {
            const x = v / 255;
            return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const contrast = (a: number[], b: number[]) => {
          const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
          return Number(((hi + 0.05) / (lo + 0.05)).toFixed(2));
        };
        return [...document.querySelectorAll("[data-hero] [data-art], [data-state] [data-art]")].map((svg) => {
          const tone = (name: string) => {
            const probe = document.createElementNS("http://www.w3.org/2000/svg", "rect");
            // `color` resolves a mix that holds currentColor; `fill` would keep it unresolved.
            probe.style.color = `var(${name})`;
            svg.append(probe);
            const value = getComputedStyle(probe).color;
            probe.remove();
            return parse(value);
          };
          const [paper, t1, t2, t3, t4, t5] = ["--art-paper", "--t1", "--t2", "--t3", "--t4", "--t5"].map(tone);
          return {
            art: svg.getAttribute("data-art"),
            inkOnGround: contrast(t5, paper),
            inkOnNiche: contrast(t5, t1),
            inkOnMid: contrast(t5, t3),
            nicheOnGround: contrast(t1, paper),
            nicheVsLight: contrast(t1, t2),
            lightVsMid: contrast(t2, t3),
            midVsStrong: contrast(t3, t4),
          };
        });
      });
      fs.writeFileSync(path.join(dir!, `tones-${theme}.json`), JSON.stringify(measured, null, 1));
      expect(measured).toHaveLength(9);
      for (const row of measured) {
        expect.soft(row.inkOnGround, `${row.art} ink on ground`).toBeGreaterThanOrEqual(3);
        expect.soft(row.inkOnNiche, `${row.art} ink on niche`).toBeGreaterThanOrEqual(2.5);
      }
    });

    test(`phone width ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, theme);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      for (const name of ["reading", "listening"]) {
        await page.locator(`[data-hero="${name}"]`).screenshot({
          path: path.join(dir!, `phone-${name}-${theme}.png`),
          animations: "disabled",
        });
      }
      await page.locator('[data-state="error"]').screenshot({
        path: path.join(dir!, `phone-state-error-${theme}.png`),
        animations: "disabled",
      });
    });

    test(`reduced motion ${theme}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, theme);
      const moving = await page.evaluate(() =>
        [...document.querySelectorAll("[data-art]")].flatMap((svg) =>
          svg.getAnimations({ subtree: true }).map((a) => (a as CSSAnimation).animationName),
        ),
      );
      expect(moving).toEqual([]);
      await page.screenshot({ path: path.join(dir!, `reduced-${theme}.png`), fullPage: true });
    });
  }

  test("reduced motion from Réglages also stops the art", async ({ page }) => {
    await open(page, "light");
    await page.evaluate(() => document.documentElement.setAttribute("data-reduced-motion", "true"));
    await page.waitForTimeout(100);
    const moving = await page.evaluate(() =>
      [...document.querySelectorAll("[data-art]")].flatMap((svg) =>
        svg.getAnimations({ subtree: true }).map((a) => (a as CSSAnimation).animationName),
      ),
    );
    expect(moving).toEqual([]);
  });

  test("motion strips", async ({ page }) => {
    await open(page, "light");
    for (const name of [...competences, ...states]) {
      const selector = `[data-hero="${name}"] [data-art], [data-state="${name}"] [data-art]`;
      const frames: Buffer[] = [];
      for (const ms of [0, 120, 300, 600, 1200, 6600]) {
        await seek(page, selector, ms);
        frames.push(
          await page.locator(selector).first().locator("xpath=..").screenshot({ animations: "allow" }),
        );
      }
      await join(page, frames, path.join(dir!, `motion-${name}-light.png`));
    }
  });

  test("frame time and layout shift with everything moving", async ({ page }) => {
    await open(page, "light");
    const result = await page.evaluate(
      () =>
        new Promise<{
          arts: number;
          worst: number;
          over33: number;
          frames: number;
          shift: number;
        }>((resolve) => {
          let shift = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              shift += (entry as unknown as { value: number }).value;
          }).observe({ type: "layout-shift", buffered: true });
          let last = performance.now();
          const start = last;
          let worst = 0;
          let over33 = 0;
          let frames = 0;
          const tick = (now: number) => {
            const gap = now - last;
            last = now;
            worst = Math.max(worst, gap);
            if (gap > 33.4) over33++;
            frames++;
            if (now - start < 8000) requestAnimationFrame(tick);
            else
              resolve({
                arts: document.querySelectorAll("[data-art]").length,
                worst,
                over33,
                frames,
                shift,
              });
          };
          requestAnimationFrame(tick);
        }),
    );
    fs.writeFileSync(path.join(dir!, "metrics.json"), JSON.stringify(result, null, 2));
    expect(result.shift).toBeLessThan(0.01);
  });

  test("motion recording", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 820 },
      recordVideo: { dir: path.join(dir!, "video"), size: { width: 1280, height: 820 } },
    });
    const page = await context.newPage();
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({
        json: { jobs: [], words: [], settings: { paused: false, autoClose: true } },
      }),
    );
    for (const skill of competences) {
      await open(page, "light", `/design/landing?skill=${skill}`);
      await page.waitForTimeout(4000);
    }
    await context.close();
  });
});
