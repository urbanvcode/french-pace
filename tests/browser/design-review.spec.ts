// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { test, expect, type Page } from "./fixtures";

/**
 * Review-gate evidence for design chunks. Runs only when FRENCHPREP_DESIGN_REVIEW_DIR is set, and
 * writes screenshots and measured numbers outside the repository:
 *   FRENCHPREP_DESIGN_REVIEW_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-review.spec.ts
 */
const dir = process.env.FRENCHPREP_DESIGN_REVIEW_DIR;
const themes = ["light", "dark"] as const;
type Theme = (typeof themes)[number];

const metrics: Record<string, unknown> = {};
function record(name: string, value: unknown) {
  const file = path.join(dir!, "metrics.json");
  const known = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : metrics;
  known[name] = value;
  fs.writeFileSync(file, JSON.stringify(known, null, 2));
}

async function prepare(page: Page, theme: Theme, frost?: number) {
  await page.addInitScript(
    ([theme, frost]) => {
      localStorage.setItem(
        "frenchprep:appearance",
        JSON.stringify({
          theme,
          accent: "green",
          ...(frost === null ? {} : { frost }),
        }),
      );
    },
    [theme, frost ?? null] as const,
  );
}

async function open(page: Page, theme: Theme, url: string, frost?: number) {
  await prepare(page, theme, frost);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await hideTutor(page);
  await page.waitForTimeout(700);
}

/** The floating tutor button covers samples in full-page shots; it isn't part of them. */
const hideTutor = (page: Page) =>
  page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });

const shot = (page: Page, name: string, fullPage = true) =>
  page.screenshot({
    path: path.join(dir!, `${name}.png`),
    fullPage,
    animations: "disabled",
  });

/**
 * Real contrast of text on glass: hide the text, photograph the pixels behind it, and compare
 * with the text's colour. Reports the worst pixel and the 5th percentile, so one stray pixel
 * doesn't decide the answer.
 */
async function textContrast(page: Page, selector: string) {
  const targets = page.locator(selector);
  const count = await targets.count();
  const results: { text: string; worst: number; p5: number; median: number }[] =
    [];
  for (let index = 0; index < count; index++) {
    const target = targets.nth(index);
    const colour = await target.evaluate((el) => {
      const value = getComputedStyle(el).color;
      (el as HTMLElement).dataset.savedColor = (el as HTMLElement).style.color;
      (el as HTMLElement).style.setProperty("color", "transparent", "important");
      return value;
    });
    await target.evaluate((el) => {
      for (const icon of el.querySelectorAll("svg"))
        (icon as unknown as HTMLElement).style.visibility = "hidden";
    });
    const image = await target.screenshot({ animations: "disabled" });
    await target.evaluate((el) => {
      (el as HTMLElement).style.removeProperty("color");
      for (const icon of el.querySelectorAll("svg"))
        (icon as unknown as HTMLElement).style.visibility = "";
    });
    const measured = await page.evaluate(
      async ({ data, colour }) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${data}`)).blob(),
        );
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(bitmap, 0, 0);
        const { data: pixels } = context.getImageData(
          0,
          0,
          bitmap.width,
          bitmap.height,
        );
        // Computed colours come back as rgb(...) or color(srgb ...).
        const parts = colour.match(/[\d.]+/g)!.map(Number);
        const rgb = colour.startsWith("color(")
          ? parts.slice(0, 3).map((part) => part * 255)
          : parts.slice(0, 3);
        const linear = (v: number) => {
          const c = v / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        const luminance = (r: number, g: number, b: number) =>
          0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
        const ink = luminance(rgb[0], rgb[1], rgb[2]);
        const ratios: number[] = [];
        for (let at = 0; at < pixels.length; at += 4) {
          const back = luminance(pixels[at], pixels[at + 1], pixels[at + 2]);
          ratios.push(
            (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05),
          );
        }
        ratios.sort((a, b) => a - b);
        return {
          worst: ratios[0],
          p5: ratios[Math.floor(ratios.length * 0.05)],
          median: ratios[Math.floor(ratios.length * 0.5)],
        };
      },
      { data: image.toString("base64"), colour },
    );
    results.push({
      text: ((await target.textContent()) || "").trim().slice(0, 28),
      ...measured,
    });
  }
  return results;
}

/** Scrolls for a fixed time and records how long each frame took. */
async function scrollFrames(page: Page, ms = 3500) {
  return page.evaluate(async (ms) => {
    const scroller = document.scrollingElement!;
    const limit = scroller.scrollHeight - innerHeight;
    const frames: number[] = [];
    let last = performance.now();
    const start = last;
    let direction = 1;
    await new Promise<void>((resolve) => {
      const tick = (now: number) => {
        frames.push(now - last);
        last = now;
        let next = scroller.scrollTop + direction * 7;
        if (next >= limit || next <= 0) {
          direction *= -1;
          next = Math.max(0, Math.min(limit, next));
        }
        scroller.scrollTop = next;
        if (now - start < ms) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    frames.shift();
    const sorted = [...frames].sort((a, b) => a - b);
    return {
      frames: frames.length,
      fps: Math.round((frames.length / ms) * 1000),
      medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(1)),
      p95Ms: Number(sorted[Math.floor(sorted.length * 0.95)].toFixed(1)),
      worstMs: Number(sorted[sorted.length - 1].toFixed(1)),
      over20ms: frames.filter((frame) => frame > 20).length,
      over33ms: frames.filter((frame) => frame > 33.4).length,
      limit,
    };
  }, ms);
}

test.describe("design review gate", () => {
  test.skip(!dir, "Set FRENCHPREP_DESIGN_REVIEW_DIR to capture");
  test.setTimeout(240000);

  test.beforeEach(async ({ page }) => {
    expect(process.env.FRENCHPREP_TEST_DATABASE_URL).toBeTruthy();
    expect(process.env.FRENCHPREP_BLOCK_AI).toBe("1");
    fs.mkdirSync(dir!, { recursive: true });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({
        json: {
          jobs: [],
          words: [],
          settings: { paused: false, autoClose: true },
        },
      }),
    );
  });

  for (const theme of themes) {
    test(`samples ${theme}`, async ({ page }) => {
      for (const [name, url] of [
        ["sample-question", "/design/question"],
        ["sample-question-wrong", "/design/question?state=wrong"],
        ["sample-question-right", "/design/question?state=right"],
        ["sample-results", "/design/results"],
        ["landing", "/design/landing"],
        ["landing-listening", "/design/landing?skill=listening"],
        ["components", "/design/kit"],
      ]) {
        await open(page, theme, url);
        await shot(page, `${name}-${theme}`);
      }
    });

    test(`competences ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1600, height: 1000 });
      await open(page, theme, "/design/competences");
      await shot(page, `competences-atelier-${theme}`);
      const set = page.locator("[data-option-set][data-measured]");
      await expect(set).toHaveCount(1);
      record(`competences-${theme}`, JSON.parse((await set.getAttribute("data-measured"))!));
    });

    test(`liquid glass ${theme}`, async ({ page }) => {
      await open(page, theme, "/design/glass");
      await expect(page.locator('[data-liquid="refract"]').first()).toBeVisible();
      await shot(page, `glass-chromium-top-${theme}`, false);
      await page.evaluate(() => scrollTo(0, 560));
      await page.waitForTimeout(250);
      await shot(page, `glass-chromium-scrolled-${theme}`, false);

      await open(page, theme, "/design/glass?mode=fallback");
      await expect(page.locator('[data-liquid="refract"]')).toHaveCount(0);
      await shot(page, `glass-fallback-top-${theme}`, false);
      await page.evaluate(() => scrollTo(0, 560));
      await page.waitForTimeout(250);
      await shot(page, `glass-fallback-scrolled-${theme}`, false);

      await open(page, theme, "/design/glass/compare");
      await shot(page, `glass-compare-${theme}`, false);

      // The two ends of the slider, over the content that tests the glass hardest.
      for (const [label, frost] of [
        ["clearest", 0],
        ["most-frosted", 1],
      ] as const) {
        await open(page, theme, "/design/glass", frost);
        await page.evaluate(() => scrollTo(0, 560));
        await page.waitForTimeout(250);
        await shot(page, `glass-frost-${label}-over-page-${theme}`, false);
        await page.evaluate(() => scrollTo(0, 240));
        await page.waitForTimeout(250);
        await shot(page, `glass-frost-${label}-over-photo-${theme}`, false);
        await open(page, theme, "/design/glass/compare", frost);
        await shot(page, `glass-compare-frost-${label}-${theme}`, false);
      }
    });

    test(`glass close-up at 2x ${theme}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        deviceScaleFactor: 2,
      });
      const page = await context.newPage();
      await open(page, theme, "/design/glass/compare");
      await expect(page.locator('[data-liquid="refract"]').first()).toBeVisible();
      await page
        .locator('[data-compare="auto"] > div')
        .screenshot({ path: path.join(dir!, `glass-closeup-chromium-2x-${theme}.png`) });
      await page
        .locator('[data-compare="fallback"] > div')
        .screenshot({ path: path.join(dir!, `glass-closeup-fallback-2x-${theme}.png`) });
      await context.close();
    });

    for (const [label, frost] of [
      ["min", 0],
      ["default", 0.6],
      ["max", 1],
    ] as const) {
      test(`frost ${label} ${theme}`, async ({ page }) => {
        await open(page, theme, "/settings", frost);
        const setting = page.locator("[data-frost-setting]");
        await expect(setting).toBeVisible();
        await setting.scrollIntoViewIfNeeded();
        await setting.screenshot({
          path: path.join(dir!, `slider-reglages-frost-${label}-${theme}.png`),
          animations: "disabled",
        });

        await open(page, theme, "/design/frost", frost);
        await shot(page, `frost-${label}-${theme}`, false);
        record(`frost-${label}-${theme}-top`, await textContrast(page, "[data-contrast-text]"));
        // Over the darkest and busiest stretches of the page.
        const worstCases: Record<string, unknown> = {};
        for (const y of [0, 240, 340, 560, 900, 1032]) {
          await page.evaluate((y) => scrollTo(0, y), y);
          await page.waitForTimeout(150);
          worstCases[y] = await textContrast(page, "[data-contrast-text]");
        }
        record(`frost-${label}-${theme}-scrolled`, worstCases);
      });
    }

    test(`dialogs, popups and tooltips ${theme}`, async ({ page }) => {
      await open(page, theme, "/design/motion");
      await shot(page, `motion-page-${theme}`);
      const opener = (name: string) => page.getByRole("button", { name, exact: true });

      await opener("Ouvrir un dialogue").click();
      await page.waitForTimeout(400);
      await shot(page, `dialog-${theme}`, false);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);

      await opener("Supprimer").click();
      await page.waitForTimeout(400);
      await shot(page, `dialog-confirmation-${theme}`, false);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);

      await opener("Créer une lecture").click();
      await page.waitForTimeout(1900);
      await shot(page, `loading-creating-dialog-${theme}`, false);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);

      await page.getByRole("button", { name: "Plus d’actions" }).click();
      await page.waitForTimeout(350);
      await shot(page, `popup-menu-${theme}`, false);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);

      await opener("Indice").click();
      await page.waitForTimeout(350);
      await shot(page, `popup-note-${theme}`, false);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);

      await page.locator("[data-scroll-row]").getByRole("button", { name: "Copier" }).hover();
      await expect(page.getByRole("tooltip")).toBeVisible();
      await page.waitForTimeout(200);
      await shot(page, `tooltip-in-scrolling-row-${theme}`, false);
      await page.mouse.move(0, 0);

      // Each loading state, as an element shot.
      await page.reload();
      await hideTutor(page);
      await page.waitForTimeout(1000);
      const generating = page.locator('[data-moment="generating"]');
      await generating.screenshot({ path: path.join(dir!, `loading-generating-writing-${theme}.png`) });
      await expect(generating.getByText("Votre lecture est prête")).toBeVisible({ timeout: 8000 });
      await page.waitForTimeout(800);
      await generating.screenshot({ path: path.join(dir!, `loading-generating-ready-${theme}.png`) });
      await page.getByRole("button", { name: "Rejouer le chargement" }).click();
      await page.mouse.move(0, 0);
      await page.locator('[data-moment="skeleton"]').screenshot({ path: path.join(dir!, `loading-skeleton-${theme}.png`) });
      await opener("Enregistrer").click();
      await page.waitForTimeout(300);
      await page.locator('[data-moment="saving"]').screenshot({ path: path.join(dir!, `loading-saving-${theme}.png`) });
    });

    test(`motion frame strips ${theme}`, async ({ page }) => {
      await open(page, theme, "/design/question");
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Animation.enable");
      // Slowed down tenfold, so a screenshot lands on each stage of the movement.
      const slow = (rate: number) => cdp.send("Animation.setPlaybackRate", { playbackRate: rate });
      const strip = async (name: string, target: () => ReturnType<Page["locator"]>, act: () => Promise<unknown>, count = 5, gap = 550) => {
        await slow(0.1);
        await act();
        const frames: string[] = [];
        for (let frame = 0; frame < count; frame++) {
          const box = (await target().boundingBox())!;
          const image = await page.screenshot({
            clip: { x: Math.max(0, box.x - 12), y: Math.max(0, box.y - 12), width: box.width + 24, height: box.height + 24 },
            animations: "allow",
          });
          frames.push(image.toString("base64"));
          await page.waitForTimeout(gap);
        }
        await slow(1);
        const joined = await page.evaluate(async (frames) => {
          const images = await Promise.all(
            frames.map(async (data) => createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())),
          );
          const canvas = document.createElement("canvas");
          const width = Math.min(...images.map((image) => image.width));
          canvas.width = width;
          canvas.height = images.reduce((sum, image) => sum + image.height + 8, -8);
          const context = canvas.getContext("2d")!;
          let y = 0;
          for (const image of images) {
            context.drawImage(image, 0, y);
            y += image.height + 8;
          }
          return canvas.toDataURL("image/png").split(",")[1];
        }, frames);
        fs.writeFileSync(path.join(dir!, `motion-strip-${name}-${theme}.png`), Buffer.from(joined, "base64"));
      };

      await page.keyboard.press("1");
      await strip("wrong-answer", () => page.locator('[role="radiogroup"]'), () => page.keyboard.press("Enter"));
      await strip("step-change", () => page.locator("[data-question]"), () => page.getByRole("button", { name: "Question suivante" }).click());
      await page.keyboard.press("3");
      await strip("right-answer", () => page.locator('[role="radiogroup"]'), () => page.keyboard.press("Enter"));

      await open(page, theme, "/design/motion");
      await strip("dialog-opening", () => page.locator("dialog[open]"), () => page.getByRole("button", { name: "Ouvrir un dialogue" }).click(), 4, 400);
      // The closing frames are in the recording: the dialog leaves on a real-time timer.
      await slow(1);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);

      await slow(0.15);
      await page.goto("/design/results");
      await hideTutor(page);
      const frames = page.locator("main .page");
      for (let frame = 0; frame < 4; frame++) {
        await frames.screenshot({ path: path.join(dir!, `motion-strip-results-${frame + 1}-${theme}.png`), animations: "allow" });
        await page.waitForTimeout(450);
      }
      await slow(1);
    });

    test(`reduced motion final states ${theme}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, theme, "/design/question?state=wrong");
      await shot(page, `reduced-motion-wrong-answer-${theme}`, false);
      await open(page, theme, "/design/results");
      await shot(page, `reduced-motion-results-${theme}`, false);
    });

    test(`real screens with the new competence colours ${theme}`, async ({ page }) => {
      const issues: Record<string, unknown> = {};
      for (const [name, url] of [
        ["dashboard", "/"],
        ["planifier", "/schedule"],
        ["activities", "/flashcards"],
        ["vocabulary", "/vocabulary"],
        ["speaking", "/speaking"],
        ["library", "/lessons"],
        ["reading", "/reading"],
        ["listening", "/listening"],
        ["grammar", "/grammar"],
      ]) {
        await open(page, theme, url);
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(800);
        await shot(page, `real-${name}-${theme}`);
        // Text whose colour sits too close to its own painted background.
        issues[name] = await page.evaluate(() => {
          const parse = (value: string) => {
            const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
            if (value.startsWith("color(")) return [parts[0] * 255, parts[1] * 255, parts[2] * 255, parts[3] ?? 1];
            return [parts[0], parts[1], parts[2], parts[3] ?? 1];
          };
          const lum = ([r, g, b]: number[]) => {
            const l = (v: number) => {
              const c = v / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            };
            return 0.2126 * l(r) + 0.7152 * l(g) + 0.0722 * l(b);
          };
          const backdrop = (el: Element | null): number[] => {
            for (let node = el; node; node = node.parentElement) {
              const bg = parse(getComputedStyle(node).backgroundColor);
              if (bg[3] > 0.85) return bg;
            }
            return [255, 255, 255, 1];
          };
          const out: string[] = [];
          for (const el of document.querySelectorAll("main .page *")) {
            const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent?.trim()).join("");
            if (!text) continue;
            const style = getComputedStyle(el);
            if (style.visibility === "hidden" || style.display === "none") continue;
            const ink = parse(style.color);
            if (ink[3] < 0.5) continue;
            const a = lum(ink), b = lum(backdrop(el));
            const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            if (ratio < 3) out.push(`${ratio.toFixed(1)}: ${text.slice(0, 40)}`);
          }
          return out.slice(0, 15);
        });
      }
      record(`real-screen-low-contrast-${theme}`, issues);
    });

    test(`liquid label contrast ${theme}`, async ({ page }) => {
      for (const [label, frost] of [
        ["min", 0],
        ["default", 0.6],
        ["max", 1],
      ] as const) {
        await open(page, theme, "/design/glass?mode=stress", frost);
        const byScroll: Record<string, unknown> = {};
        for (const y of [0, 240, 340, 560, 900, 1032]) {
          await page.evaluate((y) => scrollTo(0, y), y);
          await page.waitForTimeout(150);
          byScroll[y] = {
            label: await textContrast(page, "[data-liquid] [class*='pill']"),
            // Measured without the halo, so these are the pessimistic numbers.
            icons: await textContrast(page, "[data-liquid] [role=group] button"),
          };
        }
        record(`liquid-${label}-${theme}`, byScroll);
      }
    });
  }

  test("reduced transparency", async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await open(page, "light", "/settings", 0);
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
    });
    const setting = page.locator("[data-frost-setting]");
    await expect(setting.getByRole("slider", { name: /Dépoli/ })).toBeDisabled();
    await setting.screenshot({
      path: path.join(dir!, "slider-reglages-reduced-transparency-light.png"),
    });
    await page.goto("/design/glass");
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
    });
    await page.waitForTimeout(500);
    await shot(page, "glass-reduced-transparency-light", false);
  });

  test("motion tour video", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 820 },
      recordVideo: { dir: path.join(dir!, "video"), size: { width: 1280, height: 820 } },
    });
    const page = await context.newPage();
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
    );
    await prepare(page, "light");
    await page.goto("/design/question");
    await hideTutor(page);
    await page.waitForTimeout(1000);
    await page.keyboard.press("1");
    await page.waitForTimeout(400);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1400);
    await page.getByRole("button", { name: "Question suivante" }).click();
    await page.waitForTimeout(900);
    await page.keyboard.press("3");
    await page.waitForTimeout(400);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1400);
    await page.goto("/design/results");
    await hideTutor(page);
    await page.waitForTimeout(1800);
    await page.goto("/design/landing");
    await hideTutor(page);
    await page.waitForTimeout(1200);
    await page.goto("/design/motion");
    await hideTutor(page);
    await page.locator('[data-moment="generating"]').scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Rejouer la création" }).click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(5400);
    await page.getByRole("button", { name: "Ouvrir un dialogue" }).click();
    await page.waitForTimeout(900);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Plus d’actions" }).click();
    await page.waitForTimeout(800);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    const video = page.video();
    await context.close();
    if (video) fs.renameSync(await video.path(), path.join(dir!, "motion-tour-light.webm"));
  });

  for (const [gpu, launchArgs] of [
    ["with-gpu", []],
    ["software-only", ["--disable-gpu"]],
  ] as const) {
    test(`animation frames ${gpu}`, async () => {
      const browser = await chromium.launch({
        channel: "chrome",
        headless: true,
        args: [...launchArgs],
      });
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      });
      const page = await context.newPage();
      await page.route("**/api/ai/queue", (route) =>
        route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
      );
      await prepare(page, "light");
      const out: Record<string, unknown> = {
        renderer: await (async () => {
          await page.goto("/design/kit");
          return page.evaluate(() => {
            const gl = document.createElement("canvas").getContext("webgl");
            const info = gl?.getExtension("WEBGL_debug_renderer_info");
            return info && gl ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "no WebGL";
          });
        })(),
      };
      const watch = () =>
        page.evaluate(() => {
          (window as unknown as { __frames: number[] }).__frames = [];
          let last = performance.now();
          let running = true;
          const tick = (now: number) => {
            (window as unknown as { __frames: number[] }).__frames.push(now - last);
            last = now;
            if (running) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
          (window as unknown as { __stop: () => void }).__stop = () => {
            running = false;
          };
        });
      const read = (settle: number) =>
        page.waitForTimeout(settle).then(() =>
          page.evaluate(() => {
            const w = window as unknown as { __frames: number[]; __stop: () => void };
            w.__stop();
            const frames = w.__frames.slice(1);
            const sorted = [...frames].sort((a, b) => a - b);
            return {
              frames: frames.length,
              medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(1)),
              worstMs: Number(sorted[sorted.length - 1].toFixed(1)),
              over17ms: frames.filter((f) => f > 17.5).length,
              over33ms: frames.filter((f) => f > 33.4).length,
            };
          }),
        );
      const moment = async (name: string, url: string, act: () => Promise<unknown>, settle: number) => {
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(600);
        await watch();
        await act();
        out[name] = await read(settle);
      };
      await moment("wrong answer", "/design/question", async () => {
        await page.keyboard.press("1");
        await page.keyboard.press("Enter");
      }, 800);
      await moment("step change", "/design/question?state=right", () => page.getByRole("button", { name: "Question suivante" }).click(), 800);
      await moment("dialog open and close", "/design/motion", async () => {
        await page.getByRole("button", { name: "Ouvrir un dialogue" }).click();
        await page.waitForTimeout(500);
        await page.keyboard.press("Escape");
      }, 500);
      await moment("generating with Lottie", "/design/motion", async () => {
        await page.getByRole("button", { name: "Rejouer la création" }).click();
      }, 4600);
      await moment("menu open", "/design/motion", () => page.getByRole("button", { name: "Plus d’actions" }).click(), 500);
      // Results animate on load, so the watcher goes in before the page does.
      await page.addInitScript(() => {
        const w = window as unknown as { __frames: number[]; __stop: () => void };
        w.__frames = [];
        let last = performance.now();
        let running = true;
        const tick = (now: number) => {
          w.__frames.push(now - last);
          last = now;
          if (running) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        w.__stop = () => {
          running = false;
        };
        setTimeout(() => {
          running = false;
        }, 3000);
      });
      await page.goto("/design/results");
      out["results appearing"] = await read(1600);
      for (const [name, url] of [
        ["scroll solid", "/design/glass?mode=none"],
        ["scroll fallback", "/design/glass?mode=fallback"],
        ["scroll bending", "/design/glass?mode=stress"],
      ]) {
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(800);
        out[name] = await scrollFrames(page);
      }
      record(`animation-frames-${gpu}`, out);
      await browser.close();
    });
  }

  test("scroll performance", async ({ browser }) => {
    const out: Record<string, unknown> = {};
    for (const scale of [1, 2]) {
      for (const throttle of [1, 4]) {
        const context = await browser.newContext({
          viewport: { width: 1440, height: 1000 },
          deviceScaleFactor: scale,
        });
        const page = await context.newPage();
        await page.route("**/api/ai/queue", (route) =>
          route.fulfill({
            json: {
              jobs: [],
              words: [],
              settings: { paused: false, autoClose: true },
            },
          }),
        );
        await prepare(page, "light");
        const cdp = await context.newCDPSession(page);
        for (const [name, url] of [
          ["solid", "/design/glass?mode=none"],
          ["fallback", "/design/glass?mode=fallback"],
          ["bending", "/design/glass?mode=stress"],
        ]) {
          await page.goto(url);
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(800);
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
          out[`${scale}x-cpu${throttle}-${name}`] = await scrollFrames(page);
          await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        }
        if (scale === 1 && throttle === 1) {
          out.renderer = await page.evaluate(() => {
            const gl = document.createElement("canvas").getContext("webgl");
            const info = gl?.getExtension("WEBGL_debug_renderer_info");
            return info && gl
              ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
              : "no WebGL";
          });
        }
        await context.close();
      }
    }
    record("scroll", out);
  });
});
