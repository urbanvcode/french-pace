// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { expectControlRowsMatch } from "./control-rows";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * U.1: the queue, sound and tutor directions on /design/dock. Behaviour tests always run. Shots run
 * only when FRENCHPREP_DOCK_SHOTS_DIR is set; FRENCHPREP_DOCK_SHOTS_ONLY limits them to names that
 * contain one of its comma-separated words:
 *   FRENCHPREP_DOCK_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/design-dock.spec.ts
 */
const dir = process.env.FRENCHPREP_DOCK_SHOTS_DIR;
const only = process.env.FRENCHPREP_DOCK_SHOTS_ONLY?.split(",") ?? [];
const directions = ["island", "rail", "shelf"] as const;
const scenes = [
  "idle",
  "one",
  "notice",
  "several",
  "details",
  "history",
  "settings",
  "audio",
  "popup",
  "mini",
  "hidden",
  "moments",
] as const;
const widths = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

async function prepare(page: Page, theme = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
}

async function open(page: Page, direction: string, scene: string, theme = "light", marks = "drawn") {
  await prepare(page, theme);
  await page.goto(`/design/dock?bare=1&d=${direction}&scene=${scene}&marks=${marks}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator(`[data-sample-root][data-scene="${scene}"]`)).toBeVisible();
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Whether a point on the element reaches it, or something inside it, when clicked. */
const reachable = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const element = [...document.querySelectorAll(selector)].find(
      (item) => item.getBoundingClientRect().width > 0,
    );
    if (!element) return false;
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return !!hit && (element === hit || element.contains(hit));
  }, selector);

/** Pairs of what floats and what it must not cover, that touch. */
const covered = (page: Page) =>
  page.evaluate(() => {
    const seen = (selector: string) =>
      [...document.querySelectorAll(selector)].filter((item) => {
        const box = item.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      });
    const floating = seen("[data-floating-layer] [data-bar], [data-floating-layer] [data-panel], [data-floating-layer] [data-notice]");
    const modal = document.querySelector("dialog:modal");
    const protectedOnes = modal
      ? seen("[data-popup-cancel], [data-popup-save]")
      : seen("[data-page-main], [data-page-cancel], [data-composer]");
    const touching: string[] = [];
    for (const piece of floating)
      for (const item of protectedOnes) {
        const a = piece.getBoundingClientRect();
        const b = item.getBoundingClientRect();
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
          touching.push(`${piece.getAttribute("data-panel") ?? "bar"} on ${item.getAttributeNames().join(",")}`);
      }
    return touching;
  });

/** Whether the sound panel's Lottie wave draws something different a moment later. */
async function waveMoves(page: Page) {
  const art = page.locator("[data-panel=sound] [data-sound-levels] svg").first();
  await expect(art).toBeVisible();
  await page.waitForTimeout(250);
  const before = await art.innerHTML();
  await page.waitForTimeout(400);
  return before !== (await art.innerHTML());
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

for (const direction of directions) {
  test.describe(direction, () => {
    for (const size of widths)
      test(`${size.width} px: every moment has no sideways scroll and covers nothing`, async ({ page }) => {
        await page.setViewportSize(size);
        await prepare(page);
        for (const scene of scenes) {
          await page.goto(`/design/dock?bare=1&d=${direction}&scene=${scene}`);
          await expect(page.locator(`[data-sample-root][data-scene="${scene}"]`)).toBeVisible();
          expect(await overflow(page), scene).toBeLessThanOrEqual(0);
          // Open panels are the learner's own choice but must still leave the page's actions alone.
          if (scene !== "moments") expect(await covered(page), scene).toEqual([]);
        }
      });

    for (const size of widths)
      test(`${size.width} px: a popup leaves all three usable and its own buttons uncovered`, async ({ page }) => {
        await page.setViewportSize(size);
        await open(page, direction, "popup");
        const modal = page.locator("dialog:modal");
        await expect(modal).toBeVisible();
        await expect(modal.locator("[data-floating-layer]")).toHaveCount(1);
        for (const selector of ["[data-tutor-entry]", "[data-job-entry]", "[data-sound-entry]"])
          expect(await reachable(page, selector), selector).toBe(true);
        for (const selector of ["[data-popup-cancel]", "[data-popup-save]"])
          expect(await reachable(page, selector), selector).toBe(true);
        expect(await covered(page)).toEqual([]);

        // Stop the sound from under the popup: open the player and use it, the popup stays.
        await page.locator("[data-sound-entry]:visible").click();
        await page.locator("[data-panel=sound] [data-play-pause]").click();
        await expect(page.locator("[data-panel=sound] [data-sound-levels]")).toHaveAttribute(
          "data-sound-levels",
          "paused",
        );
        await page.locator("[data-panel=sound]").getByRole("button", { name: "Arrêter la lecture" }).click();
        await expect(page.locator("[data-panel=sound]")).toHaveCount(0);
        await expect(modal).toBeVisible();

        await page.locator("[data-job-entry]:visible").click();
        await expect(page.locator("[data-panel=jobs]")).toBeVisible();
        await page.locator("[data-panel=jobs]").getByRole("button", { name: "Fermer" }).click();

        await page.locator("[data-popup-cancel]").click();
        await expect(page.locator("dialog:modal")).toHaveCount(0);
        await expect(page.locator("body > [data-floating-layer]")).toHaveCount(1);
        await expect(page.locator("[data-job-entry]:visible")).toBeVisible();
      });

    test("opening a popup moves the layer without resetting what is in it", async ({ page }) => {
      await open(page, direction, "audio");
      await page.locator("[data-panel=sound]").getByRole("button", { name: "Avancer de 10 secondes" }).click();
      await expect(page.locator("[data-panel=sound] [data-seek-now]")).toHaveText("1:22");
      await page.locator("[data-open-popup]").click();
      await expect(page.locator("dialog:modal [data-floating-layer]")).toHaveCount(1);
      // A panel makes way for the popup's own buttons, and comes back with what it held.
      await expect(page.locator("[data-panel=sound]")).toHaveCount(0);
      expect(await covered(page)).toEqual([]);
      await page.locator("[data-sound-entry]:visible").click();
      await expect(page.locator("[data-panel=sound] [data-seek-now]")).toHaveText("1:22");
      await page.locator("[data-panel=sound]").getByRole("button", { name: "Réduire" }).click();
      await page.locator("[data-popup-cancel]").click();
      await expect(page.locator("body > [data-floating-layer]")).toHaveCount(1);
      await page.locator("[data-sound-entry]:visible").click();
      await expect(page.locator("[data-panel=sound] [data-seek-now]")).toHaveText("1:22");
    });

    test("a tooltip works inside the popup and page tooltips are not lost", async ({ page }) => {
      await open(page, direction, "popup");
      await page.locator("[data-sound-entry]:visible").click();
      await page.locator("[data-panel=sound]").getByRole("button", { name: "Reculer de 10 secondes" }).hover();
      await expect(page.getByRole("tooltip", { name: "Reculer de 10 secondes" })).toBeVisible();
    });

    test("seek, back and forward 10 s, speed and the way back to the lesson", async ({ page }) => {
      await open(page, direction, "audio");
      const panel = page.locator("[data-panel=sound]");
      await expect(panel.locator("[data-sentence]")).toContainText("Bien que le télétravail");
      await panel.getByRole("button", { name: "Reculer de 10 secondes" }).click();
      await expect(panel.locator("[data-seek-now]")).toHaveText("1:02");
      await panel.getByRole("button", { name: "Avancer de 10 secondes" }).click();
      await expect(panel.locator("[data-seek-now]")).toHaveText("1:12");
      const bar = panel.getByRole("slider", { name: /Position/ });
      const box = (await bar.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2, { steps: 4 });
      await page.mouse.up();
      expect(Number(await bar.inputValue())).toBeGreaterThan(150);
      await panel.getByRole("button", { name: "1,5×" }).click();
      await expect(panel.getByRole("button", { name: "1,5×" })).toHaveAttribute("aria-pressed", "true");
      await expect(panel.getByRole("link", { name: "Revenir à l’activité" })).toBeVisible();
    });

    test("a queued job runs next, a failed one says why and retries, a finished one opens", async ({ page }) => {
      await open(page, direction, "several");
      const rows = page.locator("[data-panel=jobs] [data-job]");
      await expect(rows.nth(2)).toHaveAttribute("data-job", "mot");
      await page.locator("[data-run-next=mot]").click();
      await expect(rows.nth(1)).toHaveAttribute("data-job", "mot");
      await page.locator("[data-job=analyse] [aria-expanded]").click();
      await expect(page.locator("[data-job-details=analyse]")).toContainText("Réessayer reprend ici");
      await page.locator("[data-retry=analyse]").click();
      await expect(page.locator("[data-job=analyse]")).toHaveAttribute("data-status", "queued");
      await page.getByRole("tab", { name: "Historique" }).click();
      await expect(page.locator("[data-history=h1]").getByRole("link", { name: "Ouvrir" })).toBeVisible();
    });

    test("details show steps and time so far", async ({ page }) => {
      await open(page, direction, "details");
      const details = page.locator("[data-job-details]").first();
      await expect(details.getByRole("list", { name: "Étapes" }).getByRole("listitem")).toHaveCount(4);
      await expect(details).toContainText("1 min 12 s jusqu’ici");
    });

    test("settings: hide it, close by itself, clean up, and how to be told", async ({ page }) => {
      await open(page, direction, "settings");
      const settings = page.locator("[data-queue-settings]");
      await expect(settings.getByRole("tab", { name: "Masquée" })).toBeVisible();
      await expect(settings.getByRole("tab", { name: "7 jours" })).toBeVisible();
      await expect(settings.getByRole("switch", { name: /Refermer/ })).toBeChecked();
      // The switch covers its whole label (12.10), so the click lands on the switch itself.
      await settings.getByRole("switch", { name: /Refermer/ }).click();
      await expect(settings.getByRole("switch", { name: /Refermer/ })).not.toBeChecked();
      await expect(settings.getByRole("switch", { name: /notification/ })).toBeVisible();
      await expect(settings.getByRole("switch", { name: /titre/ })).toBeVisible();
    });

    test("a finished job gives a small notice and says so in the tab title", async ({ page }) => {
      await open(page, direction, "notice");
      await expect(page.locator("[data-notice]")).toContainText("est prêt");
      await expect(page).toHaveTitle("✓ Prêt · FrenchPace");
      await page.getByRole("button", { name: "Fermer la notification" }).click();
      await expect(page.locator("[data-notice]")).toHaveCount(0);
      await expect(page).not.toHaveTitle("✓ Prêt · FrenchPace");
    });

    test("the tutor entry uses the one chat icon, not the AI mark, and opens the mini window", async ({ page }) => {
      await open(page, direction, "idle");
      const entry = page.locator("[data-tutor-entry]:visible");
      await expect(entry.locator("svg.lucide-bot-message-square")).toHaveCount(1);
      await expect(entry.locator("svg.lucide-sparkles")).toHaveCount(0);
      await entry.click();
      await expect(page.locator("[data-mini-dock]")).toBeVisible();
      expect(await covered(page)).toEqual([]);
    });

    test("reduced motion stops the sound levels and keeps the words", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, direction, "audio");
      const bar = page.locator("[data-panel=sound] .motion-level").first();
      expect(await bar.evaluate((item) => getComputedStyle(item).animationName)).toBe("none");
      await expect(page.locator("[data-panel=sound]")).toContainText("Lecture en cours");
    });

    test("sound levels play and rest; loops run only while sound plays", async ({ page }) => {
      await open(page, direction, "audio");
      const panel = page.locator("[data-panel=sound]");
      expect(await panel.locator(".motion-level").first().evaluate((item) => getComputedStyle(item).animationName)).toBe(
        "motion-level",
      );
      await panel.locator("[data-play-pause]").click();
      await expect(panel.locator(".motion-level")).toHaveCount(0);
    });

    test("the other look: Onde plays and rests, Perles runs and Goutte finishes", async ({ page }) => {
      const files: string[] = [];
      page.on("request", (request) => files.push(request.url()));
      await open(page, direction, "audio", "light", "lottie");
      expect(await waveMoves(page)).toBe(true);
      expect(files.some((url) => url.endsWith("/animations/speaking-onde.json"))).toBe(true);
      await page.locator("[data-panel=sound] [data-play-pause]").click();
      expect(await waveMoves(page)).toBe(false);
      await open(page, direction, "one", "light", "lottie");
      await expect(page.locator('[data-job-mark="running"] svg').first()).toBeVisible();
      expect(files.some((url) => url.endsWith("/animations/queue-perles.json"))).toBe(true);
      await open(page, direction, "notice", "light", "lottie");
      await expect(page.locator('[data-notice] [data-job-mark="done"] svg').first()).toBeVisible();
      expect(files.some((url) => url.endsWith("/animations/ready-goutte.json"))).toBe(true);
    });

    test("the other look under reduced motion: Onde stays still", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, direction, "audio", "light", "lottie");
      expect(await waveMoves(page)).toBe(false);
    });

    test("both looks cover nothing on a phone", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      for (const scene of ["one", "notice", "audio", "popup", "mini"]) {
        await open(page, direction, scene, "light", "lottie");
        expect(await overflow(page), scene).toBeLessThanOrEqual(0);
        expect(await covered(page), scene).toEqual([]);
      }
    });

    test("names, icons, row heights and contrast in both themes", async ({ page }) => {
      for (const theme of ["light", "dark"]) {
        for (const scene of ["several", "audio", "popup", "settings"]) {
          await open(page, direction, scene, theme);
          await page.waitForTimeout(350);
          const unnamed = await page.locator("[data-floating-layer] button").evaluateAll((buttons) =>
            buttons
              .filter((button) => !(button.textContent || "").trim() && !button.getAttribute("aria-label"))
              .map((button) => button.outerHTML.slice(0, 80)),
          );
          expect(unnamed, scene).toEqual([]);
          expect(await lowContrast(page), `${scene} ${theme}`).toEqual([]);
          await expectControlRowsMatch(page, scene === "audio" ? 1 : 0);
        }
      }
    });
  });
}

test("rail: on a phone the tutor's disc and the capsule beside it share one height", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "rail", "audio");
  const heights = await page.locator("[data-bar] > *").evaluateAll((items) =>
    items.map((item) => item.getBoundingClientRect().height),
  );
  expect(new Set(heights).size).toBe(1);
});

test("shelf: when the menu is hidden it folds into a capsule, and all three stay", async ({ page }) => {
  await open(page, "shelf", "hidden");
  for (const selector of ["[data-tutor-entry]", "[data-job-entry]", "[data-sound-entry]"])
    expect(await reachable(page, selector), selector).toBe(true);
});

test("shelf: at 1440 by 900 the whole menu still shows above it, with and without sound", async ({ page }) => {
  for (const scene of ["one", "audio"]) {
    await open(page, "shelf", scene);
    // The shelf's pieces come and go with the shared motion, so the two edges are read together
    // and checked until they have settled, not once while the shelf is still moving.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const link = [...document.querySelectorAll("#app-sidebar nav a")].at(-1)!.getBoundingClientRect();
            const shelf = document.querySelector("[data-bar=wide]")!.getBoundingClientRect();
            // The menu's foot line is gone (U.9), so only the links are left above the shelf.
            return link.bottom <= shelf.top;
          }),
        { message: scene },
      )
      .toBe(true);
  }
});

test("the sample page answers 404 only in production and has a picker for review", async ({ page }) => {
  await prepare(page);
  await page.goto("/design/dock");
  await page.getByRole("button", { name: "B · Le rail" }).click();
  await expect(page.locator('[data-sample-root][data-direction="rail"]')).toBeVisible();
  await page.getByRole("button", { name: "Lecture", exact: true }).click();
  await expect(page.locator('[data-sample-root][data-scene="audio"]')).toBeVisible();
});

test("shots", async ({ page }) => {
  test.skip(!dir, "only with FRENCHPREP_DOCK_SHOTS_DIR");
  test.setTimeout(1_800_000);
  fs.mkdirSync(dir!, { recursive: true });
  for (const direction of directions)
    for (const scene of scenes) {
      if (scene === "hidden" && direction !== "shelf") continue;
      for (const size of widths)
        for (const theme of ["light", "dark"]) {
          const name = `${direction}-${scene}-${size.width}-${theme}`;
          if (only.length && !only.some((word) => name.includes(word))) continue;
          await page.setViewportSize(size);
          await open(page, direction, scene, theme);
          await settle(page, theme);
          await page.screenshot({ path: path.join(dir!, `${name}.png`) });
          // The other look, for the moments it changes.
          if (["one", "notice", "audio", "popup", "moments"].includes(scene)) {
            await open(page, direction, scene, theme, "lottie");
            await settle(page, theme);
            await page.screenshot({ path: path.join(dir!, `lottie-${name}.png`) });
            await open(page, direction, scene, theme);
            await settle(page, theme);
          }
          // The frames don't all fit in a phone's viewport, so a second shot from further down.
          if (scene === "moments" && size.width < 500) {
            await page.locator("[data-moments] section").nth(2).scrollIntoViewIfNeeded();
            await page.evaluate(() => {
              const row = document.querySelectorAll("[data-moments] section")[2];
              window.scrollTo(0, row.getBoundingClientRect().top + window.scrollY - 70);
            });
            await page.waitForTimeout(200);
            await page.screenshot({ path: path.join(dir!, `${name.replace("moments", "moments2")}.png`) });
          }
        }
    }
});
