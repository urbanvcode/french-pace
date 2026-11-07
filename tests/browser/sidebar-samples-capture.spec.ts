import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { card } from "../fixtures/vocabulary-card";

/**
 * Review-gate evidence for the menu's three directions (Chunk 12.20). Runs only with
 * FRENCHPREP_SIDEBAR_SHOTS_DIR, and writes outside the repository:
 *   FRENCHPREP_SIDEBAR_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/sidebar-samples-capture.spec.ts
 * Each sits over the real home with the real shelf. Sound is the player's own state event, and the job
 * is a paused row: nothing here can spend anything.
 */
const dir = process.env.FRENCHPREP_SIDEBAR_SHOTS_DIR;
test.skip(!dir, "Set FRENCHPREP_SIDEBAR_SHOTS_DIR to capture the samples.");
test.describe.configure({ mode: "serial", timeout: 240_000 });

const directions = ["a", "b", "c"] as const;
const themes = ["light", "dark"] as const;

async function seed() {
  await db.scheduleDay.deleteMany({});
  await db.studySchedule.deleteMany({});
  await db.vocabularyItem.deleteMany({});
  const past = new Date(Date.now() - 86_400_000);
  for (const [index, french] of ["un échange", "la réussite", "s’épanouir", "un défi"].entries()) {
    const detail = card(french, "nom");
    await db.vocabularyItem.create({
      data: {
        french,
        english: ["an exchange", "success", "to flourish", "a challenge"][index],
        definitionFrench: detail.definitionFrench,
        partOfSpeech: "nom",
        cefrLevel: "B2",
        contextSentence: "Cette réussite change tout pour nous.",
        saved: true,
        normalizedKey: `sidebar-${index}`,
        detailsJson: JSON.stringify(detail),
        nextReviewDate: past,
      },
    });
  }
  const dateKey = localDate(new Date());
  const items = [
    ["reading", "Lire un article sur la mobilité", 20],
    ["listening", "Écouter une conversation au marché", 15],
    ["grammar", "Réviser le passé composé", 10],
    ["writing", "Écrire un message à un voisin", 25],
  ] as const;
  await db.studySchedule.create({
    data: {
      title: "Parcours de la semaine",
      track: "learning",
      currentLevel: "B1",
      targetLevel: "B2",
      planMode: "pace",
      hoursPerDay: 1,
      startDate: dateKey,
      endDate: dateKey,
      profileJson: "{}",
      summaryJson: "{}",
      active: true,
      days: {
        create: {
          dateKey,
          weekNumber: 1,
          dayLabel: "Séance",
          totalMinutes: 70,
          activitiesJson: JSON.stringify(
            items.map(([skill, title, minutes], index) => ({
              id: `sidebar-capture-${index}`,
              skill,
              title,
              minutes,
              cefrLevel: "B1",
              guidance: "Une courte séance pour garder le rythme.",
              checked: index < 2,
            })),
          ),
        },
      },
    },
  });
}

async function seedJob() {
  await db.generationJob.create({
    data: {
      id: `job-${randomUUID()}`,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status: "paused",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({
        input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json" },
        budgetMs: 86_400_000,
        label: "Le télétravail en France",
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
}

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

async function open(page: Page, query: string, theme: string, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green", pageGlass: true }));
    localStorage.removeItem("frenchprep:sidebar-hidden");
  }, theme);
  await page.goto(`/design/sidebar?bare=1&${query}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  const frame = page.frameLocator("iframe");
  await expect(frame.locator(".main").first()).toBeVisible({ timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
}

const shot = (page: Page, name: string) => page.screenshot({ path: path.join(dir!, `${name}.png`) });

test.beforeAll(async () => {
  fs.mkdirSync(dir!, { recursive: true });
  await seed();
});

for (const d of directions) {
  for (const theme of themes) {
    test(`${d} ${theme}: open, collapsed, competence, phone`, async ({ page }) => {
      await open(page, `d=${d}`, theme, 1440, 900);
      await shot(page, `${d}-home-${theme}-1440`);
      await open(page, `d=${d}&page=listening`, theme, 1440, 900);
      await expect(page.frameLocator("iframe").locator("[data-wash-sample]")).toBeVisible();
      await shot(page, `${d}-listening-${theme}-1440`);
      if (d === "c") {
        await open(page, `d=c&open=1`, theme, 1440, 900);
        await shot(page, `c-group-open-${theme}-1440`);
      } else {
        await open(page, `d=${d}&collapsed=1`, theme, 1440, 900);
        await shot(page, `${d}-collapsed-${theme}-1440`);
      }
      await open(page, `d=${d}`, theme, 390, 844);
      await shot(page, `${d}-home-${theme}-390`);
      await open(page, `d=${d}&open=1`, theme, 390, 844);
      await shot(page, `${d}-menu-open-${theme}-390`);
    });
  }
}

test("with a job and sound: the room at 1440 by 900, and a short window", async ({ page }) => {
  await seedJob();
  const report: Record<string, unknown> = {};
  for (const d of directions) {
    for (const [width, height] of [[1440, 900], [1440, 780], [1280, 640]] as const) {
      for (const query of d === "c" ? [`d=c`] : [`d=${d}`, `d=${d}&page=listening`]) {
        await open(page, query, "light", width, height);
        await expect(page.locator(".ai-job-bar")).toBeVisible();
        await showSound(page);
        await page.waitForTimeout(500);
        if (width === 1440 && height === 900) await shot(page, `${query.replace(/\W+/g, "-")}-busy-light-1440`);
        if (height !== 900) await shot(page, `${query.replace(/\W+/g, "-")}-busy-light-${width}x${height}`);
        report[`${query} ${width}x${height}`] = await page.evaluate(() => {
          const scroller = document.querySelector<HTMLElement>("[data-sidebar-stage] nav");
          const shelf = document.querySelector("[data-shelf]")!.getBoundingClientRect();
          const links = [...document.querySelectorAll("[data-sidebar-stage] nav a")];
          return {
            scrolls: scroller ? scroller.scrollHeight - scroller.clientHeight : null,
            navBottom: scroller?.getBoundingClientRect().bottom,
            lastLink: links.at(-1)?.getBoundingClientRect().bottom,
            shelfTop: shelf.top,
            shelfHeight: shelf.height,
            form: document.querySelector("[data-shelf]")!.getAttribute("data-form"),
          };
        });
      }
    }
  }
  fs.writeFileSync(path.join(dir!, "room.json"), JSON.stringify(report, null, 2));
});

test("short videos of what moves", async ({ browser, baseURL }) => {
  for (const d of directions) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 1440, height: 900 },
      recordVideo: { dir: path.join(dir!, `video-${d}`), size: { width: 1440, height: 900 } },
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green", pageGlass: true }));
    });
    await page.goto(`/design/sidebar?bare=1&d=${d}`);
    await expect(page.frameLocator("iframe").locator(".main").first()).toBeVisible({ timeout: 90_000 });
    await page.waitForTimeout(1500);
    const stage = page.locator("[data-sidebar-stage]");
    if (d === "c") {
      await stage.getByRole("button", { name: "Apprendre" }).hover();
      await page.waitForTimeout(700);
      await stage.getByRole("link", { name: "Actualités faciles" }).click();
      await page.waitForTimeout(800);
      await stage.getByRole("button", { name: "Compétences" }).click();
      await page.waitForTimeout(700);
      await stage.getByRole("link", { name: "Compréhension orale" }).click();
      await page.waitForTimeout(1500);
      await stage.getByRole("button", { name: "Votre espace" }).click();
      await page.waitForTimeout(700);
      await stage.getByRole("link", { name: "Planifier" }).click();
    } else {
      for (const name of ["Actualités faciles", "Planifier", "Tuteur IA"]) {
        await stage.getByRole("link", { name }).click();
        await page.waitForTimeout(800);
      }
      await stage.getByRole("button", { name: "Compétences" }).click();
      await page.waitForTimeout(600);
      await stage.getByRole("link", { name: "Compréhension orale" }).click();
      await page.waitForTimeout(1500);
      await stage.getByRole("link", { name: "Tableau de bord" }).click();
    }
    await page.waitForTimeout(1500);
    await context.close();
  }
});
