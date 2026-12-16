// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { settle } from "./capture-helpers";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { showJob, showSound } from "./shelf-helpers";

/**
 * U.8: the colourful set (Perles, Goutte, Onde, Bulle) by default, the ring and bars as the other
 * look, and the setting in the queue's Réglages. Shots only with FRENCHPREP_U8_SHOTS_DIR. Nothing
 * here calls an AI, plays real sound or spends anything: jobs are the queue route's own answer and
 * sound is the player's state event.
 */
const shots = process.env.FRENCHPREP_U8_SHOTS_DIR;
const desk = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

const prepare = (page: Page, theme = "light", look = "") =>
  page.addInitScript(
    ([theme, look]) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      sessionStorage.removeItem("frenchprep:job-bar-open");
      if (look) localStorage.setItem("frenchprep:mark-look", look);
    },
    [theme, look],
  );

/**
 * Counts the page's animation-frame requests, which is all a looping Lottie file ever costs. The
 * liquid glass's one-off check after the page changes (useTextBehind, at most one frame per change,
 * never a loop) is left out: it answers the page, not an animation (traced 11 Nov, icons pass).
 */
const countFrames = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __frames: number };
    w.__frames = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      if (!(new Error().stack ?? "").includes("useTextBehind")) w.__frames += 1;
      return raf(callback);
    };
  });
const frames = (page: Page) => page.evaluate(() => (window as unknown as { __frames: number }).__frames);

/** CSS animations and transitions running inside the shelf, and in its job, sound and tutor marks. */
const running = (page: Page) =>
  page.evaluate(
    () =>
      document
        .querySelector("[data-shelf]")!
        .getAnimations({ subtree: true })
        .filter((item) => item.playState === "running" && (item.effect?.getTiming().iterations ?? 1) === Infinity)
        .length,
  );

/** What the Lottie marks look like right now, as text: two reads that match mean nothing moved. */
const lottieArt = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-shelf] [data-job-mark] svg, [data-shelf] [data-sound-levels] svg, [data-shelf] [data-tutor-mark] svg")]
      .map((svg) => svg.innerHTML)
      .join("|"),
  );

const queueButton = (page: Page) => page.getByRole("button", { name: /Afficher la file|Réduire la file/ });

async function openQueueSettings(page: Page) {
  const panel = page.getByRole("region", { name: "File des générations IA" });
  await expect(panel).toBeVisible();
  if ((await queueButton(page).getAttribute("aria-expanded")) !== "true") await queueButton(page).click();
  await panel.getByRole("tab", { name: "Réglages" }).click();
  return panel.locator("[data-mark-look-setting]");
}

test.describe("the setting", () => {
  test("it sits in the queue's Réglages, starts on the colourful set, switches every mark and survives a reload", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await showJob(page);
    await showSound(page);
    const setting = await openQueueSettings(page);
    await expect(setting.getByRole("tab", { name: "Colorées" })).toHaveAttribute("aria-selected", "true");
    // The colourful set: Onde on the sound. Since the icons pass (11 Nov) the shelf's own circles are
    // always drawn, whatever this says: the job's ring, the tutor's bubble, bell, envelope and profile.
    await expect(page.locator('[data-sound-levels][data-look="lottie"]')).toHaveCount(1);
    await expect(page.locator('[data-shelf] [data-job-mark][data-look="drawn"]')).toHaveCount(1);
    await expect(page.locator('[data-tutor-mark="drawn"]')).toHaveCount(1);
    await expect(page.locator('[data-shelf-capsule] [data-look="plain"]')).toHaveCount(3);

    await setting.getByRole("tab", { name: "Anneau et barres" }).click();
    await expect(page.locator('[data-job-mark][data-look="drawn"]')).toHaveCount(1);
    await expect(page.locator('[data-sound-levels][data-look="drawn"]')).toHaveCount(1);
    await expect(page.locator('[data-tutor-mark="drawn"]')).toHaveCount(1);
    await expect(page.locator('[data-shelf-capsule] [data-look="plain"]')).toHaveCount(3);
    await expect(page.locator('[data-look="lottie"], [data-look="glass"], [data-tutor-mark="lottie"]')).toHaveCount(0);

    await page.reload();
    await showJob(page);
    await showSound(page);
    await expect(page.locator('[data-shelf-capsule] [data-look="plain"]')).toHaveCount(3);
    await expect(page.locator('[data-job-mark][data-look="drawn"]')).toHaveCount(1);
    await expect(page.locator('[data-sound-levels][data-look="drawn"]')).toHaveCount(1);
    await expect(page.locator('[data-tutor-mark="drawn"]')).toHaveCount(1);
    const again = await openQueueSettings(page);
    await expect(again.getByRole("tab", { name: "Anneau et barres" })).toHaveAttribute("aria-selected", "true");

    await again.getByRole("tab", { name: "Colorées" }).click();
    await expect(page.locator('[data-sound-levels][data-look="lottie"]')).toHaveCount(1);
    await expect(page.locator('[data-shelf-capsule] [data-look="plain"]')).toHaveCount(3);
  });

  test("Réglages shows the same setting once, in the queue's section, and agrees with the panel", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, "light", "drawn");
    await page.goto("/settings");
    const section = page.locator("[data-queue-settings-section]");
    await expect(section).toBeVisible();
    await expect(page.locator("[data-mark-look-setting]")).toHaveCount(1);
    await expect(section.locator("[data-mark-look-setting]")).toHaveCount(1);
    await expect(section.getByRole("tab", { name: "Anneau et barres" })).toHaveAttribute("aria-selected", "true");
    await section.getByRole("tab", { name: "Colorées" }).click();
    await expect(section.getByRole("tab", { name: "Colorées" })).toHaveAttribute("aria-selected", "true");
    expect(await page.evaluate(() => localStorage.getItem("frenchprep:mark-look"))).toBe("lottie");
  });

  test("a change in one tab reaches the marks of another open tab", async ({ page, context }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await whenHydrated(page.locator('[data-shelf-button="bell"]'));
    await showSound(page);
    await expect(page.locator('[data-sound-levels][data-look="lottie"]')).toHaveCount(1);
    const other = await context.newPage();
    await other.goto("/vocabulary");
    await whenHydrated(other.locator('[data-shelf-button="bell"]'));
    await other.evaluate(() => {
      localStorage.setItem("frenchprep:mark-look", "drawn");
    });
    await expect(page.locator('[data-sound-levels][data-look="drawn"]')).toHaveCount(1);
    await other.close();
  });
});

test.describe("nothing moves unless something changed", () => {
  for (const look of ["lottie", "drawn"]) {
    test(`${look}: with no job and no sound, nothing runs and no frame is asked for`, async ({ page }) => {
      await page.setViewportSize(desk);
      await countFrames(page);
      await prepare(page, "light", look);
      await page.goto("/vocabulary");
      await whenHydrated(page.locator('[data-shelf-button="bell"]'));
      await page.waitForTimeout(4500); // the logo's reveal and the tutor's arrival are over
      await expect.poll(() => running(page)).toBe(0);
      await expect(page.locator("[data-shelf] [data-job-mark], [data-shelf] [data-sound-levels]")).toHaveCount(0);
      const before = await frames(page);
      const art = await lottieArt(page);
      await page.waitForTimeout(3000);
      expect(await running(page)).toBe(0);
      expect(await frames(page)).toBe(before);
      expect(await lottieArt(page)).toBe(art);
    });

    test(`${look}: a running job and playing sound move, and stop when they end`, async ({ page }) => {
      await page.setViewportSize(desk);
      await countFrames(page);
      await prepare(page, "light", look);
      await page.goto("/vocabulary");
      await showJob(page);
      await showSound(page);
      await page.waitForTimeout(1200);
      const before = await frames(page);
      const art = await lottieArt(page);
      await page.waitForTimeout(1200);
      if (look === "lottie") {
        expect(await frames(page)).toBeGreaterThan(before);
        expect(await lottieArt(page)).not.toBe(art);
      } else {
        expect(await running(page)).toBeGreaterThan(0);
      }
      // The job ends and the sound stops: the marks go, and so does everything they ran.
      await page.unroute("**/api/ai/queue");
      await page.evaluate(() =>
        window.dispatchEvent(new CustomEvent("frenchprep_audio_state_changed", { detail: { playing: false, paused: false, text: "" } })),
      );
      await expect(page.locator("[data-shelf] [data-sound-levels]")).toHaveCount(0, { timeout: 8000 });
      await expect(page.locator("[data-shelf] [data-job-mark]")).toHaveCount(0, { timeout: 8000 });
      await page.waitForTimeout(2500);
      const rest = await frames(page);
      await page.waitForTimeout(2000);
      expect(await frames(page)).toBe(rest);
      expect(await running(page)).toBe(0);
    });

    test(`${look}: reduced motion from the system stops every loop`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize(desk);
      await countFrames(page);
      await prepare(page, "light", look);
      await page.goto("/vocabulary");
      await showJob(page);
      await showSound(page);
      await page.waitForTimeout(1500);
      const before = await frames(page);
      const art = await lottieArt(page);
      await page.waitForTimeout(2500);
      expect(await running(page)).toBe(0);
      expect(await frames(page)).toBe(before);
      expect(await lottieArt(page)).toBe(art);
    });

    test(`${look}: reduced motion from Réglages stops loops already running, at once`, async ({ page }) => {
      await page.setViewportSize(desk);
      await countFrames(page);
      await prepare(page, "light", look);
      await page.goto("/vocabulary");
      await showJob(page);
      await showSound(page);
      await page.waitForTimeout(1200);
      expect(await running(page)).toBeGreaterThanOrEqual(look === "drawn" ? 1 : 0);
      await page.evaluate(() => {
        document.documentElement.dataset.reducedMotion = "true";
      });
      await page.waitForTimeout(600);
      const before = await frames(page);
      const art = await lottieArt(page);
      await page.waitForTimeout(2000);
      expect(await running(page)).toBe(0);
      expect(await frames(page)).toBe(before);
      expect(await lottieArt(page)).toBe(art);
      // Switched back, they run again.
      await page.evaluate(() => {
        document.documentElement.dataset.reducedMotion = "false";
      });
      await page.waitForTimeout(1200);
      if (look === "lottie") expect(await frames(page)).toBeGreaterThan(before);
      else expect(await running(page)).toBeGreaterThan(0);
    });
  }
});

test.describe("the colourful set's cost while it runs", () => {
  test("it draws only the file's own frames, about 30 a second, not every display frame", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, "light", "lottie");
    await page.goto("/vocabulary");
    await showSound(page);
    await page.waitForTimeout(1500);
    // Distinct pictures of Onde over two seconds, read on every display frame (the shelf's job mark
    // is drawn since the icons pass; Onde is the colourful mark left there).
    const pictures = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const seen = new Set<string>();
          const start = performance.now();
          const read = () => {
            seen.add(document.querySelector("[data-sound-levels] svg")!.innerHTML);
            if (performance.now() - start < 2000) requestAnimationFrame(read);
            else resolve(seen.size);
          };
          requestAnimationFrame(read);
        }),
    );
    // Authored at 30 a second: about 60 pictures in two seconds at most, and well over 3 (it moves).
    expect(pictures).toBeGreaterThan(10);
    expect(pictures).toBeLessThanOrEqual(66);
  });

  test("a tab out of sight draws nothing, and carries on when it is seen again", async ({ page }) => {
    await page.setViewportSize(desk);
    await countFrames(page);
    await prepare(page, "light", "lottie");
    await page.goto("/vocabulary");
    await showJob(page);
    await showSound(page);
    await page.waitForTimeout(1500);
    const hide = (hidden: boolean) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await hide(true);
    await page.waitForTimeout(500);
    const art = await lottieArt(page);
    const before = await frames(page);
    await page.waitForTimeout(1500);
    expect(await lottieArt(page)).toBe(art);
    expect(await frames(page)).toBe(before);
    await hide(false);
    await page.waitForTimeout(1200);
    expect(await lottieArt(page)).not.toBe(art);
  });
});

test.describe("room to read", () => {
  test("each mark has room on the shelf, with a job and sound showing", async ({ page }) => {
    for (const size of [desk, phone]) {
      await page.setViewportSize(size);
      await prepare(page);
      await page.goto("/vocabulary");
      await showJob(page);
      await showSound(page);
      await page.waitForTimeout(800);
      const sizes = await page.evaluate(() => {
        const width = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().width ?? 0;
        return {
          // The queue's drawn ring and tick, in its circle (icons pass, 11 Nov).
          job: width("[data-shelf] [data-job-mark]"),
          sound: width("[data-sound-levels]"),
          tutor: width("[data-tutor-mark]"),
        };
      });
      expect(sizes.job, `${size.width}: job`).toBeGreaterThanOrEqual(16);
      expect(sizes.sound, `${size.width}: sound`).toBeGreaterThanOrEqual(28);
      expect(sizes.tutor, `${size.width}: tutor`).toBeGreaterThanOrEqual(28);
      // The count never sits on the mark.
      const crossing = await page.evaluate(() => {
        const count = document.querySelector("[data-shelf] i")?.getBoundingClientRect();
        const art = document.querySelector("[data-shelf] [data-job-mark]")?.getBoundingClientRect();
        if (!count || !art || !count.width) return false;
        return count.left < art.right && art.left < count.right && count.top < art.top + art.height * 0.62 && art.top + art.height * 0.3 < count.bottom;
      });
      expect(crossing, `${size.width}: count over the mark`).toBe(false);
    }
  });
});

test.describe("evidence", () => {
  test.skip(!shots, "Set FRENCHPREP_U8_SHOTS_DIR to take shots");
  test.setTimeout(600_000);

  test("shots on real screens", async ({ page }) => {
    fs.mkdirSync(shots!, { recursive: true });
    const out = (scene: string, size: { width: number }, theme: string, look: string) =>
      path.join(shots!, `${scene}-${look}-${size.width}-${theme}.png`);
    for (const look of ["lottie", "drawn"])
      for (const theme of ["light", "dark"])
        for (const size of [desk, phone]) {
          await page.setViewportSize(size);
          await prepare(page, theme, look);
          await page.goto("/vocabulary");
          await showJob(page);
          await showSound(page);
          await settle(page, theme);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: out("shelf", size, theme, look) });
          await page.locator("[data-shelf]").screenshot({ path: out("shelf-close", size, theme, look) });
          const setting = await openQueueSettings(page);
          await expect(setting).toBeVisible();
          await page.waitForTimeout(600);
          await page.screenshot({ path: out("setting", size, theme, look) });
          await page.unroute("**/api/ai/queue");
          // The last job ends: Goutte plays once, then rests.
          if ((await queueButton(page).getAttribute("aria-expanded")) === "true") await queueButton(page).click();
          await page.route("**/api/ai/queue", (route) =>
            route.fulfill({
              json: {
                jobs: [{ id: "shelf-job", label: "Le télétravail en France", status: "completed", createdAt: new Date().toISOString() }],
                words: [],
                settings: { paused: false, autoClose: false },
              },
            }),
          );
          await page.waitForTimeout(4500);
          await page.locator("[data-shelf]").screenshot({ path: out("goutte-close", size, theme, look) });
          await page.unroute("**/api/ai/queue");
        }
  });
});
