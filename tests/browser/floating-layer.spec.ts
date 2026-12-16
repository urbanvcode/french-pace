// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * U.2: the job bar, the sound popup and the tutor's entry stay above real popups. Real screens, a
 * real job row and the real audio player; only the sound file is local, so nothing is paid for.
 * Shots only with FRENCHPREP_U2_SHOTS_DIR.
 */
const shots = process.env.FRENCHPREP_U2_SHOTS_DIR;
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

/** A second of silence as a real WAV file, played by the real player. */
function silence() {
  const rate = 8000;
  const samples = rate * 2;
  const buffer = Buffer.alloc(44 + samples);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate, 28);
  buffer.writeUInt16LE(1, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples, 40);
  buffer.fill(128, 44);
  return buffer;
}

const showSound = (page: Page) =>
  page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep_audio_state_changed", {
        detail: { playing: true, paused: false, text: "Bien que le télétravail séduise de nombreux salariés." },
      }),
    ),
  );

/** Every floating piece sitting on a control of the open popup, by what they are. */
const coveredControls = (page: Page) =>
  page.evaluate(() => {
    const modals = [...document.querySelectorAll("dialog:modal")];
    const modal = modals.at(-1);
    if (!modal) return ["no popup open"];
    const layer = document.querySelector("[data-floating-layer]")!;
    const popup = modal.getBoundingClientRect();
    const touching: string[] = [];
    const controls = [...modal.querySelectorAll("button, a[href], input, select, textarea")].filter(
      (control) => !layer.contains(control),
    );
    for (const piece of layer.querySelectorAll("[data-floating-piece]")) {
      const a = piece.getBoundingClientRect();
      if (!a.width || !a.height) continue;
      for (const control of controls) {
        const box = control.getBoundingClientRect();
        const b = {
          left: Math.max(box.left, popup.left),
          top: Math.max(box.top, popup.top),
          right: Math.min(box.right, popup.right),
          bottom: Math.min(box.bottom, popup.bottom),
        };
        if (b.left >= b.right || b.top >= b.bottom) continue;
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
          touching.push(`${piece.className.toString().slice(0, 30)} on ${(control.textContent || control.getAttribute("aria-label") || control.tagName).trim().slice(0, 24)}`);
      }
    }
    return touching;
  });

const reachable = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const element = [...document.querySelectorAll(selector)].find(
      (item) => item.getBoundingClientRect().width > 0,
    );
    if (!element) return `${selector} not found`;
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return !!hit && (element === hit || element.contains(hit)) ? "ok" : `${selector} under ${hit?.tagName}.${hit?.className}`;
  }, selector);

const summary = "section[aria-label='File des générations IA'] header button";

/** The whole check on one open popup. Leaves it open, and everything as it found it. */
async function allThreeAbove(page: Page) {
  await expect(page.locator("dialog:modal").last().locator("> [data-floating-layer]:popover-open")).toHaveCount(1);
  await expect(page.locator(".ai-job-bar")).toContainText(JOB);
  await expect(page.locator(".global-audio-pill")).toBeVisible();
  await expect(page.locator("[data-tutor-launcher]")).toBeVisible();
  await expect.poll(() => coveredControls(page)).toEqual([]);
  expect(await reachable(page, summary)).toBe("ok");
  expect(await reachable(page, "[data-tutor-launcher] button")).toBe("ok");
  expect(await reachable(page, ".global-audio-pill button")).toBe("ok");

  // The open list moves the popup aside instead of sitting on it, and it comes back afterwards.
  const place = () => page.locator("dialog:modal").last().evaluate((popup) => popup.getBoundingClientRect().top);
  await page.waitForTimeout(350);
  const before = await place();
  await page.locator(summary).first().click();
  await expect(page.getByRole("button", { name: "Réduire la file", exact: true })).toBeVisible();
  await expect.poll(() => coveredControls(page)).toEqual([]);
  await page.locator(summary).first().click();
  await expect(page.getByRole("button", { name: "Afficher la file", exact: true })).toBeVisible();
  await expect.poll(() => coveredControls(page)).toEqual([]);
  await expect.poll(place).toBeCloseTo(before, 0);
}

/** The shortcut only works once the page has loaded its scripts, so it may take a second try. */
const openSearch = (page: Page) =>
  expect(async () => {
    await page.keyboard.press("Control+k");
    await expect(page.locator("dialog:modal")).toBeVisible({ timeout: 1000 });
  }).toPass();

const openHistory = (page: Page) => page.getByRole("button", { name: /historique/i }).first().click();

const popups: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: "search",
    open: async (page) => {
      await page.goto("/");
      await openSearch(page);
    },
  },
  {
    name: "text history",
    open: async (page) => {
      await page.goto("/text-analysis");
      await openHistory(page);
    },
  },
  {
    name: "on-demand activity",
    open: async (page) => {
      await page.goto("/flashcards?tab=activities");
      await page.getByRole("button", { name: "Créer une activité pour aujourd’hui" }).click();
    },
  },
];

test.afterEach(async ({ request }) => {
  await request.patch("/api/ai/queue", { data: { action: "resume" } }).catch(() => {});
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
])
  test.describe(`${size.width} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(size);
      await seedJob();
    });

    for (const popup of popups)
      test(`${popup.name}: all three stay above it and off its buttons`, async ({ page }) => {
        await popup.open(page);
        await expect(page.locator("dialog:modal").last()).toBeVisible();
        await showSound(page);
        await allThreeAbove(page);
      });

    test("a popup's own buttons still work, and the bar comes back to the page when it closes", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator(".ai-job-bar")).toBeVisible();
      await openSearch(page);
      await expect(page.locator("dialog:modal .ai-job-bar")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog:modal")).toHaveCount(0);
      await expect(page.locator("body > [data-floating-layer]:popover-open .ai-job-bar")).toBeVisible();
    });

    test("the tutor opens above a popup, usable, and Escape closes only the tutor", async ({ page }) => {
      await page.goto("/text-analysis");
      await openHistory(page);
      const popup = page.locator("dialog:modal").last();
      await expect(popup).toBeVisible();
      await page.locator("[data-tutor-launcher] button").click();
      const dock = page.locator("[data-tutor-dock]");
      await expect(dock).toBeVisible();
      await expect.poll(() => coveredControls(page).then((list) => list.filter((item) => !item.startsWith("TutorPage")))).toEqual([]);
      await dock.getByRole("textbox").first().fill("Bonjour");
      await expect(dock.getByRole("textbox").first()).toHaveValue("Bonjour");
      await expect.poll(() => coveredControls(page)).toEqual([]);
      await dock.getByRole("textbox").first().press("Escape");
      await expect(dock).toHaveCount(0);
      await expect(popup).toBeVisible();
    });
  });

for (const size of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
])
  test(`${size.width} px: with the mini open and sound playing, none sits on another or on the writing area`, async ({ page }) => {
    await page.setViewportSize(size);
    await seedJob();
    await page.goto("/text-analysis");
    await expect(page.locator("[data-tutor-launcher] button")).toBeVisible();
    await page.locator("[data-tutor-launcher] button").click();
    const dock = page.locator("[data-tutor-dock]");
    await expect(dock.getByRole("textbox").first()).toBeVisible();
    await showSound(page);
    await expect(page.locator(".global-audio-pill")).toBeVisible();
    await page.waitForTimeout(400);
    const touching = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const meet = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const bar = box(".ai-job-bar");
      const pill = box(".global-audio-pill");
      const writing = box("[data-tutor-dock] textarea");
      return { barOnPill: meet(bar, pill), barOnWriting: meet(bar, writing), pillOnWriting: meet(pill, writing) };
    });
    expect(touching).toEqual({ barOnPill: false, barOnWriting: false, pillOnWriting: false });
  });

test("real sound from a word card: its popup stays open while the sound popup stops it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/api/vocabulary/audio**", (route) =>
    route.fulfill({ contentType: "audio/wav", body: silence() }),
  );
  const word = await db.vocabularyItem.create({
    data: { french: "bouleverser", english: "to upset", cefrLevel: "B2", definitionFrench: "Causer un grand changement." },
  });
  try {
    await page.goto("/");
    // Opened as the job bar's result link does, through the card overlay's own listener.
    await expect(async () => {
      await page.evaluate((id) => {
        const link = document.createElement("a");
        link.href = `/vocabulary?open=${id}`;
        document.body.append(link);
        link.click();
        link.remove();
      }, word.id);
      await expect(page.locator("dialog:modal").last()).toBeVisible({ timeout: 1000 });
    }).toPass();
    const popup = page.locator("dialog:modal").last();
    await expect(popup).toBeVisible();
    await popup.getByRole("button", { name: "Écouter la prononciation" }).first().click();
    const pill = page.locator("dialog:modal .global-audio-pill");
    await expect(pill).toBeVisible();
    expect(await reachable(page, ".global-audio-pill button")).toBe("ok");
    await expect.poll(() => coveredControls(page)).toEqual([]);
    // The row shows the sound as one mark; its stop is in the panel the mark opens.
    await pill.locator("[data-sound-entry]").click();
    await pill.getByRole("button", { name: /Arrêter/ }).first().click();
    await expect(page.locator(".global-audio-pill")).toHaveCount(0);
    await expect(popup).toBeVisible();
  } finally {
    await db.vocabularyItem.delete({ where: { id: word.id } }).catch(() => {});
  }
});

test("it never opens over the page by itself, and a job shows as the quiet pill", async ({ page }) => {
  await seedJob();
  await page.goto("/");
  await expect(page.locator(".ai-job-bar")).toContainText(JOB);
  await expect(page.getByRole("button", { name: "Afficher la file", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Réduire la file", exact: true })).toHaveCount(0);
});

test("shots", async ({ page }) => {
  test.skip(!shots, "only with FRENCHPREP_U2_SHOTS_DIR");
  test.setTimeout(600_000);
  fs.mkdirSync(shots!, { recursive: true });
  await seedJob();
  for (const size of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ])
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize(size);
      await page.addInitScript((theme) => {
        localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      }, theme);
      await page.goto("/text-analysis");
      await openHistory(page);
      await showSound(page);
      await settle(page, theme);
      const name = (moment: string) => path.join(shots!, `${moment}-${size.width}-${theme}.png`);
      await page.screenshot({ path: name("popup-all-three") });
      await page.locator(summary).first().click();
      await page.waitForTimeout(500);
      await page.screenshot({ path: name("popup-list-open") });
      await page.locator(summary).first().click();
      await page.locator("[data-tutor-launcher] button").click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: name("popup-tutor-open") });
    }
});
