import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { shelfCovers } from "./shelf-helpers";

/**
 * U.3: the shelf, on real screens with a real job row and the real player. Shots only with
 * FRENCHPREP_U3_SHOTS_DIR. Sound uses a local silent file or the player's own state event; nothing
 * here can spend anything.
 */
const shots = process.env.FRENCHPREP_U3_SHOTS_DIR;
const JOB = "Le télétravail en France";

async function seedJob(status = "paused") {
  const id = `job-${randomUUID()}`;
  await db.generationJob.create({
    data: {
      id,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status,
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({
        input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json" },
        budgetMs: 86_400_000,
        label: JOB,
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  return id;
}

/** Says sound is playing, again until the player has loaded and heard it. */
const showSound = (page: Page) =>
  expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent("frenchprep_audio_state_changed", {
          detail: { playing: true, paused: false, text: "Bien que le télétravail séduise de nombreux salariés." },
        }),
      ),
    );
    await expect(page.locator(".global-audio-pill")).toBeVisible({ timeout: 800 });
  }).toPass();

const prepare = (page: Page, theme = "light", look?: string) =>
  page.addInitScript(
    ([theme, look]) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      sessionStorage.removeItem("frenchprep:job-bar-open");
      if (look) localStorage.setItem("frenchprep:mark-look", look);
    },
    [theme, look ?? ""],
  );

const entry = (page: Page) => page.locator("[data-tutor-launcher] button");
const shelf = (page: Page) => page.locator("[data-shelf]");

/** Controls of the three that spill out of the box they sit in. */
const controlsOutside = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const inside = (a: DOMRect, b: DOMRect) =>
      a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
    for (const box of document.querySelectorAll("[data-floating-piece]")) {
      const rect = box.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      for (const control of box.querySelectorAll("button, a[href]")) {
        const piece = control.closest("[data-floating-piece]");
        if (piece !== box || control.closest("[inert]")) continue;
        const own = control.getBoundingClientRect();
        if (own.width && own.height && !inside(own, rect))
          out.push(`${(control.getAttribute("aria-label") || control.textContent || "").trim().slice(0, 30)} in ${box.className.toString().slice(0, 30)}`);
      }
    }
    return out;
  });

/** Named page controls that the three sit on. */
const pageCovered = (page: Page, names: RegExp) =>
  page.evaluate((source) => {
    const names = new RegExp(source, "iu");
    const pieces = [...document.querySelectorAll("[data-floating-layer] [data-floating-piece]")].filter(
      (piece) => !piece.matches("[data-tutor-dock]"),
    );
    const out: string[] = [];
    const found: string[] = [];
    for (const control of document.querySelectorAll(".main button, .main a[href], .main textarea, [data-tutor-dock] textarea")) {
      const label = (control.getAttribute("aria-label") || control.textContent || control.getAttribute("placeholder") || "").trim();
      if (control.tagName !== "TEXTAREA" && !names.test(label)) continue;
      const b = control.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      found.push(label.slice(0, 24));
      for (const piece of pieces) {
        const a = piece.getBoundingClientRect();
        if (a.width && a.height && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
          out.push(`${piece.className.toString().slice(0, 24)} on ${label.slice(0, 24)}`);
      }
    }
    return { out, found };
  }, names.source);

const sizes = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

test.describe("the three in their place", () => {
  test("at the foot of the menu on a computer, clear of the page", async ({ page }) => {
    await page.setViewportSize(sizes[0]);
    await seedJob();
    await page.goto("/text-analysis");
    await expect(shelf(page)).toHaveAttribute("data-place", "menu");
    await expect(shelf(page)).toHaveAttribute("data-form", "wide");
    await showSound(page);
    await expect(page.locator(".global-audio-pill")).toBeVisible();
    const box = (await shelf(page).boundingBox())!;
    const main = (await page.locator("main.main").boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(main.x);
    expect(await controlsOutside(page)).toEqual([]);
  });

  test("the whole menu still shows above it at 1440 by 900, with job and sound", async ({ page }) => {
    await page.setViewportSize(sizes[0]);
    await seedJob();
    await page.goto("/text-analysis");
    await showSound(page);
    await expect(page.locator(".global-audio-pill")).toBeVisible();
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => {
      const links = [...document.querySelectorAll(".sidebar-modern nav a")];
      const nav = document.querySelector(".sidebar-modern nav")!;
      return {
        last: links.at(-1)!.getBoundingClientRect().bottom,
        navBottom: nav.getBoundingClientRect().bottom,
        scrolls: nav.scrollHeight - nav.clientHeight,
        foot: document.querySelector(".sidebar-bottom")!.getBoundingClientRect().bottom,
        shelf: document.querySelector("[data-shelf]")!.getBoundingClientRect().top,
      };
    });
    expect(seen.scrolls).toBeLessThanOrEqual(0);
    expect(seen.foot).toBeLessThanOrEqual(seen.shelf);
    expect(seen.last).toBeLessThanOrEqual(seen.navBottom);
  });

  test("a laptop's window keeps its words, and every link stays clear of the shelf", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 780 });
    await seedJob();
    await page.goto("/text-analysis");
    await expect(shelf(page)).toHaveAttribute("data-form", "wide");
    await showSound(page);
    await page.waitForTimeout(400);
    const top = (await shelf(page).boundingBox())!.y;
    const foot = (await page.locator(".sidebar-bottom").boundingBox())!;
    expect(foot.y + foot.height).toBeLessThanOrEqual(top);
    const link = page.locator(".sidebar-modern nav a").last();
    await link.scrollIntoViewIfNeeded();
    const box = (await link.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(foot.y + 1);
    const spilling = await page.locator(".sidebar-modern .nav-learning-links .nav-link").evaluateAll((tiles) =>
      tiles.filter((tile) => tile.scrollWidth > tile.clientWidth + 1).map((tile) => tile.textContent),
    );
    expect(spilling, "each tile's words stay inside it").toEqual([]);
  });

  test("a short window: one row of marks, and every link can still be reached", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 640 });
    await seedJob();
    await page.goto("/text-analysis");
    await expect(shelf(page)).toHaveAttribute("data-form", "icons");
    await showSound(page);
    await expect(page.locator(".global-audio-pill")).toBeVisible();
    await page.waitForTimeout(300);
    const row = (await shelf(page).boundingBox())!;
    expect(row.height).toBeLessThanOrEqual(60);
    const link = page.locator(".sidebar-modern nav a").last();
    await link.scrollIntoViewIfNeeded();
    const box = (await link.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(row.y);
    expect(await controlsOutside(page)).toEqual([]);
    await page.locator("[data-slot=sound] button").first().click();
    await expect(page.getByRole("button", { name: /Arrêter toute lecture/ })).toBeVisible();
    // The sound panel uses the shelf's one value too, so it keeps the same gap from the menu.
    const menu = (await page.locator(".sidebar-modern").boundingBox())!;
    const sound = (await page.locator(".global-audio-pill [data-floating-piece]").first().boundingBox())!;
    expect(sound.x - (menu.x + menu.width)).toBeGreaterThanOrEqual(8);
    await page.locator("section[aria-label='File des générations IA'] header button").first().click();
    await expect(page.getByRole("button", { name: "Réduire la file", exact: true })).toBeVisible();
  });

  test("the menu hidden: they gather in a corner, still reachable", async ({ page }) => {
    await page.setViewportSize(sizes[0]);
    await page.addInitScript(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
    await seedJob();
    await page.goto("/text-analysis");
    await expect(shelf(page)).toHaveAttribute("data-place", "corner");
    await showSound(page);
    const box = (await shelf(page).boundingBox())!;
    expect(box.x).toBeLessThan(40);
    expect(box.y + box.height).toBeGreaterThan(830);
    await entry(page).click();
    await expect(page.locator("[data-tutor-dock]")).toBeVisible();
    await page.getByRole("button", { name: /Fermer le tuteur/ }).click();
    await expect(page.locator("[data-tutor-dock]")).toHaveCount(0);
  });

  test("a phone: one strip at the top, and the page's menu takes it away while open", async ({ page }) => {
    await page.setViewportSize(sizes[1]);
    await seedJob();
    await page.goto("/text-analysis");
    await expect(shelf(page)).toHaveAttribute("data-place", "strip");
    await showSound(page);
    await expect(page.locator(".global-audio-pill")).toBeVisible();
    const box = (await page.locator("[data-slot=tutor]").boundingBox())!;
    expect(box.y).toBeLessThan(20);
    const heights = await page.evaluate(() => {
      const shelf = document.querySelector("[data-shelf]")!;
      return [...shelf.children].filter((child) => child.getBoundingClientRect().height > 0).map((child) => child.getBoundingClientRect().height);
    });
    expect(new Set(heights).size, "pills beside a capsule share one height").toBe(1);
    expect(await controlsOutside(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  for (const width of [1440, 1024, 781, 600, 390, 320])
    test(`${width} px: every control stays inside its box, in both looks`, async ({ page }) => {
      await page.setViewportSize({ width, height: 860 });
      await seedJob();
      for (const look of ["lottie", "drawn"]) {
        await prepare(page, "light", look);
        await page.goto("/text-analysis");
        await expect(entry(page)).toBeVisible();
        await showSound(page);
        await expect(page.locator(".global-audio-pill")).toBeVisible();
        expect(await controlsOutside(page), look).toEqual([]);
        await page.locator("section[aria-label='File des générations IA'] header button").first().click();
        await expect(page.getByRole("button", { name: "Réduire la file", exact: true })).toBeVisible();
        await page.waitForTimeout(500);
        expect(await controlsOutside(page), `${look}, list open`).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      }
    });
});

test.describe("sound is there only while it plays", () => {
  for (const size of sizes)
    test(`${size.width} px: no slot or gap without it, it comes and goes, and nothing else jumps`, async ({ page }) => {
      await page.setViewportSize(size);
      await seedJob();
      await page.goto("/text-analysis");
      await expect(page.locator(".ai-job-bar")).toBeVisible();
      await expect(entry(page)).toBeVisible();
      const slot = page.locator("[data-slot=sound]");
      await expect(slot).toBeEmpty();
      await expect(slot).toBeHidden();
      await page.waitForTimeout(300);
      const places = () =>
        page.evaluate(() => {
          const box = (selector: string) => {
            const r = document.querySelector(selector)!.getBoundingClientRect();
            return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
          };
          const shelf = box("[data-shelf]");
          return { shelf, job: box(".ai-job-bar"), tutor: box("[data-tutor-launcher]") };
        });
      const before = await places();
      const gap = await page.evaluate(() => {
        const shelf = document.querySelector("[data-shelf]")!.getBoundingClientRect();
        const pieces = [...document.querySelectorAll("[data-shelf] .ai-job-bar, [data-shelf] [data-tutor-launcher]")].map((piece) => piece.getBoundingClientRect());
        return { top: Math.min(...pieces.map((r) => r.top)) - shelf.top, left: Math.min(...pieces.map((r) => r.left)) - shelf.left };
      });
      expect(gap.top, "no empty room above them").toBeLessThanOrEqual(1);
      expect(gap.left, "no empty room beside them").toBeLessThanOrEqual(1);

      await showSound(page);
      const pill = page.locator(".global-audio-pill");
      await expect(pill).toHaveClass(/motion-enter/);
      await page.waitForTimeout(500);
      const during = await places();
      if (size.width > 780) {
        expect(during.job).toEqual(before.job);
        expect(during.tutor).toEqual(before.tutor);
      } else {
        // The strip stays centred, and everything in it keeps its size and line.
        expect(during.job.y).toBe(before.job.y);
        expect(during.tutor.w).toBe(before.tutor.w);
        expect(Math.abs(during.shelf.x + during.shelf.w / 2 - 195)).toBeLessThanOrEqual(1);
        expect(during.job.x - during.tutor.x, "the same distance apart").toBe(before.job.x - before.tutor.x);
      }

      const stayed = await page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const started = performance.now();
            window.dispatchEvent(new CustomEvent("frenchprep_audio_state_changed", { detail: { playing: false } }));
            const look = () =>
              document.querySelector(".global-audio-pill")
                ? requestAnimationFrame(look)
                : resolve(performance.now() - started);
            requestAnimationFrame(look);
          }),
      );
      expect(stayed, "it leaves with its exit, not at once").toBeGreaterThanOrEqual(100);
      await expect(pill).toHaveCount(0);
      await expect(slot).toBeHidden();
      await page.waitForTimeout(400);
      expect(await places()).toEqual(before);
    });

  test("reduced motion: it comes and goes with no movement", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/text-analysis");
    await expect(entry(page)).toBeVisible();
    await showSound(page);
    const shift = await page.locator(".global-audio-pill").evaluate((pill) => getComputedStyle(pill).getPropertyValue("--motion-shift").trim());
    expect(shift).toBe("0px");
  });

  test("the voice in use shows it too, with its answer in reach", async ({ page }) => {
    await page.setViewportSize(sizes[1]);
    await page.goto("/text-analysis");
    await expect(entry(page)).toBeVisible();
    await expect(page.locator(".global-audio-pill")).toHaveCount(0);
    await expect(async () => {
      await page.evaluate(() =>
        window.dispatchEvent(new CustomEvent("frenchprep_recording_state_changed", { detail: { recording: true } })),
      );
      await expect(page.getByRole("button", { name: "Terminer" })).toBeVisible({ timeout: 800 });
    }).toPass();
  });
});

test.describe("the frozen moments", () => {
  for (const width of [1440, 1024, 390])
    for (const look of ["lottie", "drawn"])
      test(`${width} px, ${look}: every control stays inside its frame`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/design/dock?bare=1&d=shelf&scene=moments&marks=${look}`);
        await expect(page.locator("[data-moments]")).toBeVisible();
        const out = await page.locator("[data-moment-frame]").evaluateAll((frames) =>
          frames.flatMap((frame) => {
            const box = frame.getBoundingClientRect();
            const cards = [...frame.querySelectorAll("button")].flatMap((button) => {
              const own = button.getBoundingClientRect();
              const card = button.parentElement!.closest("[class*=shelfSound]")?.getBoundingClientRect();
              return !own.width || !card
                ? own.right > box.right + 0.5 ? [button.outerHTML.slice(0, 50)] : []
                : own.right > card.right + 0.5 || own.left < card.left - 0.5
                  ? [`${button.getAttribute("aria-label")} outside its card`]
                  : [];
            });
            return cards;
          }),
        );
        expect(out).toEqual([]);
      });
});

test.describe("nothing covers what the page needs", () => {
  for (const size of sizes) {
    test(`${size.width} px: with the mini docked and sound playing, nothing on a real activity, composer or tutor`, async ({ page }) => {
      await page.setViewportSize(size);
      await seedJob();
      await page.goto("/flashcards?tab=activities");
      await expect(entry(page)).toBeVisible();
      await page.getByRole("button", { name: "Créer une activité pour aujourd’hui" }).click();
      await expect(page.locator("dialog:modal").last()).toBeVisible();
      await page.keyboard.press("Escape");

      await entry(page).click();
      const dock = page.locator("[data-tutor-dock]");
      await expect(dock.getByRole("textbox").first()).toBeVisible();
      await showSound(page);
      await expect(page.locator(".global-audio-pill")).toBeVisible();
      await page.waitForTimeout(400);
      const seen = await pageCovered(page, /annuler|continuer|envoyer|commencer|créer|valider|terminer|suivant/);
      expect(seen.found.length, "something to check").toBeGreaterThan(0);
      expect(seen.out).toEqual([]);
      if (size.width > 780) {
        // Docked beside the page, not over it.
        const covered = await shelfCovers(page, ".main button, .main a[href], .main textarea", { dock: true });
        expect(covered.seen).toBeGreaterThan(0);
        expect(covered.touching).toEqual([]);
      }
    });

    test(`${size.width} px: the full tutor page's composer and Cancel stay free`, async ({ page }) => {
      await page.setViewportSize(size);
      await seedJob();
      await page.goto("/tutor");
      await expect(page.getByRole("textbox").first()).toBeVisible();
      await showSound(page);
      await page.waitForTimeout(400);
      const seen = await pageCovered(page, /annuler|envoyer/);
      expect(seen.found.length).toBeGreaterThan(0);
      expect(seen.out).toEqual([]);
    });
  }

  test("the job bar never opens over the page by itself", async ({ page }) => {
    await seedJob();
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Afficher la file", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Réduire la file", exact: true })).toHaveCount(0);
  });
});

test.describe("the tutor's mark", () => {
  test("rests until asked, plays once on hover, and returns to rest", async ({ page }) => {
    await page.setViewportSize(sizes[0]);
    await page.goto("/text-analysis");
    const art = page.locator('[data-tutor-mark="lottie"] svg').first();
    await expect(art).toBeVisible();
    await page.waitForTimeout(3600); // past the arrival play, which is 1.4 s then 2.4 s long
    const rest = await art.innerHTML();
    await page.waitForTimeout(800);
    expect(await art.innerHTML(), "nothing moves at rest").toBe(rest);
    await entry(page).hover();
    await page.waitForTimeout(500);
    expect(await art.innerHTML(), "a hover plays it").not.toBe(rest);
    await page.mouse.move(800, 400);
    await page.waitForTimeout(2400);
    const after = await art.innerHTML();
    await page.waitForTimeout(800);
    expect(await art.innerHTML(), "and it rests again").toBe(after);
  });

  test("reduced motion: it never moves", async ({ page }) => {
    await page.setViewportSize(sizes[0]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/text-analysis");
    const art = page.locator('[data-tutor-mark="lottie"] svg').first();
    await expect(art).toBeVisible();
    // Until its file has loaded, the mark shows its drawn stand-in, which isn't the mark moving.
    await expect(art.locator("defs")).not.toHaveCount(0);
    const rest = await art.innerHTML();
    await entry(page).hover();
    await page.waitForTimeout(600);
    expect(await art.innerHTML()).toBe(rest);
  });

  test("the drawn look plays its dots only when asked", async ({ page }) => {
    await page.setViewportSize(sizes[0]);
    await prepare(page, "light", "drawn");
    await page.goto("/text-analysis");
    await expect(page.locator('[data-tutor-mark="drawn"]')).toBeVisible();
    await entry(page).hover();
    await expect(page.locator('[data-tutor-mark="drawn"] .motion-bulle')).toHaveCount(3);
    const running = await page.locator('[data-tutor-mark="drawn"] .motion-bulle').first().evaluate((dot) => getComputedStyle(dot).animationIterationCount);
    expect(running).toBe("1");
  });
});

test.describe("the look setting", () => {
  test("colourful by default, switched in Réglages, and kept after a reload", async ({ page }) => {
    await seedJob();
    await page.goto("/settings");
    const setting = page.locator("[data-mark-look-setting]");
    await expect(setting.getByRole("tab", { name: "Colorées" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('[data-tutor-mark="lottie"]')).toBeVisible();
    await setting.getByRole("tab", { name: "Anneau et barres" }).click();
    await expect(page.locator('[data-tutor-mark="drawn"]')).toBeVisible();
    await page.reload();
    await expect(page.locator("[data-shelf]")).toHaveAttribute("data-mark-look", "drawn");
    await expect(page.locator('[data-tutor-mark="drawn"]')).toBeVisible();
    await expect(page.locator("[data-mark-look-setting]").getByRole("tab", { name: "Anneau et barres" })).toHaveAttribute("aria-selected", "true");
  });
});

test.describe("the phone case with everything open above a popup", () => {
  test("mini, sound and job bar above a real popup leave it real room", async ({ page }) => {
    await page.setViewportSize(sizes[1]);
    await seedJob();
    await page.goto("/text-analysis");
    await page.getByRole("button", { name: /historique/i }).first().click();
    const popup = page.locator("dialog:modal").last();
    await expect(popup).toBeVisible();
    await showSound(page);
    await entry(page).click();
    await expect(page.locator("[data-tutor-dock]")).toBeVisible();
    await page.waitForTimeout(500);
    const box = (await popup.boundingBox())!;
    expect(box.height, "more than the 140 px strip it had").toBeGreaterThanOrEqual(280);
    const dock = (await page.locator("[data-tutor-dock]").boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(dock.y + 1);
    await expect(popup.getByRole("button", { name: /Fermer/ }).first()).toBeVisible();
  });
});

test("the planner's popup keeps all three above it and off its buttons", async ({ page }) => {
  await page.setViewportSize(sizes[0]);
  await seedJob();
  const plan = await db.studySchedule.create({
    data: {
      title: "Plan d’essai",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: "2026-11-01",
      endDate: "2026-12-01",
      profileJson: "{}",
      summaryJson: "{}",
    },
  });
  try {
    await page.goto("/schedule");
    await showSound(page);
    await page.getByRole("button", { name: "Historique", exact: true }).first().click();
    const popup = page.getByRole("dialog", { name: "Vos programmes" });
    await expect(popup).toBeVisible();
    await expect(page.locator("dialog:modal").last().locator("> [data-floating-layer]:popover-open")).toHaveCount(1);
    await expect(page.locator(".ai-job-bar")).toContainText(JOB);
    await expect(entry(page)).toBeVisible();
    await page.getByRole("button", { name: /Arrêter toute lecture/ }).click();
    await expect(page.locator(".global-audio-pill")).toHaveCount(0);
    await expect(popup).toBeVisible();
  } finally {
    await db.studySchedule.delete({ where: { id: plan.id } }).catch(() => {});
  }
});

test("names and contrast on the shelf in both themes and both looks", async ({ page }) => {
  await seedJob();
  for (const theme of ["light", "dark"])
    for (const look of ["lottie", "drawn"]) {
      await prepare(page, theme, look);
      await page.goto("/text-analysis");
      await expect(entry(page)).toBeVisible();
      await showSound(page);
      await expect(page.locator(".global-audio-pill")).toBeVisible();
      await page.waitForTimeout(400);
      const unnamed = await page.locator("[data-floating-layer] button").evaluateAll((buttons) =>
        buttons
          .filter((button) => !(button.textContent || "").trim() && !button.getAttribute("aria-label"))
          .map((button) => button.outerHTML.slice(0, 80)),
      );
      expect(unnamed).toEqual([]);
      const layerText = await page.locator("[data-floating-layer]").innerText();
      const low = (await lowContrast(page)).filter((item: string) => {
        const said = item.match(/"(.*)"/u)?.[1]?.replace(/\\"/gu, '"') ?? item;
        return layerText.includes(said.slice(0, 16));
      });
      expect(low, `${theme} ${look}`).toEqual([]);
    }
});

test("shots", async ({ page }) => {
  test.skip(!shots, "only with FRENCHPREP_U3_SHOTS_DIR");
  test.setTimeout(1_200_000);
  fs.mkdirSync(shots!, { recursive: true });
  await seedJob();
  const shoot = (moment: string, size: { width: number }, theme: string) =>
    page.screenshot({ path: path.join(shots!, `${moment}-${size.width}-${theme}.png`) });
  for (const size of sizes)
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize(size);
      await prepare(page, theme, "lottie");
      await page.goto("/text-analysis");
      await settle(page, theme);
      await shoot("no-sound", size, theme);
      await showSound(page);
      await page.waitForTimeout(500);
      await shoot("job-sound", size, theme);
      await page.locator("section[aria-label='File des générations IA'] header button").first().click();
      await page.waitForTimeout(600);
      await shoot("list-open", size, theme);
      await page.locator("section[aria-label='File des générations IA'] header button").first().click();
      await entry(page).click();
      await page.waitForTimeout(600);
      await shoot("mini", size, theme);
      await page.getByRole("button", { name: /Fermer/ }).first().click().catch(() => {});

      await page.goto("/text-analysis");
      await settle(page, theme);
      await page.getByRole("button", { name: /historique/i }).first().click();
      await showSound(page);
      await page.waitForTimeout(600);
      await shoot("popup", size, theme);
      await entry(page).click();
      await page.waitForTimeout(600);
      await shoot("popup-mini", size, theme);

      await prepare(page, theme, "drawn");
      await page.goto("/text-analysis");
      await settle(page, theme);
      await showSound(page);
      await page.waitForTimeout(500);
      await shoot("drawn-job-sound", size, theme);

      for (const look of ["lottie", "drawn"]) {
        await prepare(page, theme, look);
        await page.goto(`/design/dock?bare=1&d=shelf&scene=moments&marks=${look}`);
        await settle(page, theme);
        await page.evaluate(() => {
          const row = [...document.querySelectorAll("[data-moments] section")].at(-1)!;
          row.scrollIntoView({ block: "end" });
        });
        await page.waitForTimeout(200);
        await shoot(`moments-${look}`, size, theme);
      }
    }
  await prepare(page, "light", "lottie");
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto("/text-analysis");
  await settle(page, "light");
  await showSound(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(shots!, "short-1280x640-light.png") });
  await page.setViewportSize({ width: 1440, height: 780 });
  await page.goto("/text-analysis");
  await settle(page, "light");
  await showSound(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(shots!, "laptop-1440x780-light.png") });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
  await page.goto("/text-analysis");
  await settle(page, "light");
  await showSound(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(shots!, "menu-hidden-1440-light.png") });
});
