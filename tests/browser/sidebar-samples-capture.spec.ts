import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { localDate } from "../../src/lib/schedule/planner";
import { card } from "../fixtures/vocabulary-card";

/**
 * Review-gate evidence for the menu the user chose, full and compact (Chunk 12.20). Runs only with
 * FRENCHPREP_SIDEBAR_SHOTS_DIR, and writes outside the repository:
 *   FRENCHPREP_SIDEBAR_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/sidebar-samples-capture.spec.ts
 * It sits over the real home with the real shelf. Sound is the player's own state event, and the job
 * is a paused row: nothing here can spend anything.
 */
const dir = process.env.FRENCHPREP_SIDEBAR_SHOTS_DIR;
test.skip(!dir, "Set FRENCHPREP_SIDEBAR_SHOTS_DIR to capture the samples.");
test.describe.configure({ mode: "serial", timeout: 240_000 });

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

async function open(page: Page, query: string, theme: string, width: number, height: number, compact = false) {
  await page.setViewportSize({ width, height });
  await page.addInitScript(
    ([theme, compact]) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green", pageGlass: true }));
      localStorage.removeItem("frenchprep:sample-shelf-side");
      if (compact === "yes") localStorage.setItem("frenchprep:sidebar-hidden", "true");
      else localStorage.removeItem("frenchprep:sidebar-hidden");
    },
    [theme, compact ? "yes" : "no"],
  );
  await page.goto(`/design/sidebar?${query}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.frameLocator("iframe").locator(".main").first()).toBeVisible({ timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
}

const shot = (page: Page, name: string) => page.screenshot({ path: path.join(dir!, `${name}.png`) });

test.beforeAll(async () => {
  fs.mkdirSync(dir!, { recursive: true });
  await seed();
});

for (const theme of themes) {
  test(`${theme}: full, compact, tabs, phone`, async ({ page }) => {
    await open(page, "", theme, 1440, 900);
    await shot(page, `full-home-${theme}-1440`);
    await open(page, "page=listening", theme, 1440, 900);
    await shot(page, `full-listening-${theme}-1440`);
    // The setting goes from full to compact, and back; no tab on the side.
    await expect(page.locator(".sidebar-edge-close")).toBeHidden();
    await page.locator("[data-settings-button]").click();
    await page.waitForTimeout(400);
    await shot(page, `settings-open-${theme}-1440`);
    await page.locator("[data-menu-setting]").getByRole("button", { name: "Compact" }).click();
    await expect(page.locator("[data-menu-circle]")).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, `settings-compact-${theme}-1440`);
    await page.locator("[data-menu-setting]").getByRole("button", { name: "Complet" }).click();
    await expect(page.locator("[data-menu-circle]")).toBeHidden();
    await page.locator("[data-settings-button]").click();

    await open(page, "", theme, 1440, 900, true);
    await shot(page, `compact-closed-${theme}-1440`);
    // Centred: as much room on each side of the page.
    const sides = await page.frameLocator("iframe").locator(".home-dashboard").evaluate((home) => {
      const box = home.getBoundingClientRect();
      return { left: box.left, right: document.documentElement.clientWidth - box.right };
    });
    fs.writeFileSync(path.join(dir!, `centred-${theme}.json`), JSON.stringify(sides));
    // The circle covers nothing on the page's top line, at any width it can be on.
    for (const [width, height, name] of [[1440, 900, "1440"], [2000, 1100, "2000"], [1024, 768, "1024"]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(600);
      const clear = await page.locator("[data-menu-circle]").evaluate((button) => button.getBoundingClientRect().right);
      const line = await page.frameLocator("iframe").locator(".main > .topbar span").first().evaluate((text) => text.getBoundingClientRect().left);
      expect(line, `the top line at ${width}`).toBeGreaterThan(clear);
      await page.screenshot({ path: path.join(dir!, `compact-top-line-${theme}-${name}.png`), clip: { x: 0, y: 0, width: 520, height: 100 } });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    // The corner's mark and the tutor's, at their real size, side by side.
    const circle = await page.locator("[data-menu-circle]").screenshot();
    const tutor = await page.locator("[data-tutor-launcher] button").screenshot();
    const canvas = await page.context().newPage();
    await canvas.setViewportSize({ width: 220, height: 90 });
    const img = (png: Buffer) => `<img style="display:block" src="data:image/png;base64,${png.toString("base64")}">`;
    await canvas.setContent(`<body style="margin:0;height:90px;display:flex;gap:32px;align-items:center;justify-content:center;background:${theme === "dark" ? "#19191d" : "#f5f5f7"}">${img(circle)}${img(tutor)}</body>`);
    await canvas.screenshot({ path: path.join(dir!, `marks-side-by-side-${theme}.png`) });
    await canvas.close();
    await page.locator("[data-menu-circle]").click();
    await page.waitForTimeout(160);
    await shot(page, `compact-coming-down-${theme}-1440`);
    await page.waitForTimeout(900);
    await shot(page, `compact-open-${theme}-1440`);
    await page.locator('[data-drop="reading"]').hover();
    await page.waitForTimeout(400);
    await shot(page, `compact-hover-${theme}-1440`);
    await page.locator('[data-drop="reading"]').click();
    await expect(page.frameLocator("iframe").locator("[data-wash-sample]")).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(700);
    await shot(page, `compact-after-click-${theme}-1440`);

    for (const side of ["center", "right"]) {
      await open(page, `shelf=${side}`, theme, 1440, 900);
      await shot(page, `full-shelf-${side}-${theme}-1440`);
      await open(page, `shelf=${side}`, theme, 1440, 900, true);
      await shot(page, `compact-shelf-${side}-${theme}-1440`);
    }

    await open(page, "", theme, 390, 844);
    await shot(page, `phone-closed-${theme}-390`);
    await page.locator(".sidebar-reopen").click();
    await page.waitForTimeout(500);
    await shot(page, `phone-open-${theme}-390`);
  });
}

test("with a job and sound: the room, and where every icon lands", async ({ page }) => {
  await seedJob();
  const report: Record<string, unknown> = {};
  for (const [width, height] of [[1440, 900], [1440, 780], [1280, 640]] as const) {
    for (const query of ["", "page=listening"]) {
      await open(page, query, "light", width, height);
      await expect(page.locator(".ai-job-bar")).toBeVisible();
      await showSound(page);
      await page.waitForTimeout(500);
      await shot(page, `full-${query ? "listening" : "home"}-busy-light-${width}x${height}`);
      if (width === 1440 && height === 900 && !query) {
        await page.locator("[data-settings-button]").click();
        for (const name of ["Centre", "Droite"]) {
          await page.locator("[data-shelf-setting]").getByRole("button", { name }).click();
          await page.waitForTimeout(300);
          await shot(page, `full-busy-${name}-light-1440`);
        }
        await page.locator("[data-shelf-setting]").getByRole("button", { name: "Gauche" }).click();
        await page.locator("[data-settings-button]").click();
        await page.waitForTimeout(300);
        // The theme: the page in the frame follows Profil's switch at once, both ways, with no reload.
        const frameTheme = () => page.frameLocator("iframe").locator("html").getAttribute("data-theme");
        await page.locator("[data-shelf-button=user]").click();
        await page.getByText("Mode sombre").first().click();
        await expect.poll(frameTheme).toBe("dark");
        await page.waitForTimeout(400);
        await shot(page, "row-dark-1440");
        await page.locator("[data-shelf] [data-shelf-surface]").first().screenshot({ path: path.join(dir!, "row-piece-dark.png") });
        await page.getByText("Mode sombre").first().click();
        await expect.poll(frameTheme).toBe("light");
        await page.keyboard.press("Escape");
        // Everything in the row answers.
        for (const button of ["bell", "mail", "user"]) {
          await page.locator(`[data-shelf-button=${button}]`).click();
          await expect(page.getByRole("dialog", { name: { bell: "Notifications", mail: "Messages", user: "Profil" }[button] })).toBeVisible();
          await shot(page, `row-${button}-light-1440`);
          await page.keyboard.press("Escape");
        }
        await page.locator("[data-slot=job] button").first().click();
        await page.waitForTimeout(500);
        await shot(page, "row-job-light-1440");
        await page.keyboard.press("Escape");
        await page.mouse.click(800, 500);
        await page.locator("[data-sound-entry]:visible").click();
        await page.waitForTimeout(500);
        await shot(page, "row-sound-light-1440");
        await page.keyboard.press("Escape");
        await page.mouse.click(800, 500);
        await page.locator("[data-tutor-launcher] button").click();
        await expect(page.locator("[data-tutor-dock]")).toBeVisible();
        await shot(page, "row-tutor-light-1440");
        await page.keyboard.press("Escape");
        await page.locator("[data-tutor-launcher] button").click().catch(() => {});
        await page.waitForTimeout(300);
      }
      await expect(page.locator("[data-shelf]")).toHaveAttribute("data-place", "corner");
      report[`full ${query} ${width}x${height}`] = await page.evaluate(() => {
        const scroller = document.querySelector<HTMLElement>("[data-sidebar-stage] nav")!;
        const shelf = document.querySelector("[data-shelf]")!.getBoundingClientRect();
        const menu = document.querySelector("[data-sidebar-stage] aside")!.getBoundingClientRect();
        return { scrolls: scroller.scrollHeight - scroller.clientHeight, shelfWidth: shelf.width, menuBottom: menu.bottom, shelfTop: shelf.top, menuRight: menu.right, shelfRight: shelf.right };
      });
    }
    await open(page, "open=1", "light", width, height, true);
    await showSound(page);
    await page.waitForTimeout(900);
    await shot(page, `compact-open-busy-light-${width}x${height}`);
    report[`compact ${width}x${height}`] = await page.evaluate(() => {
      const last = [...document.querySelectorAll("[data-drop]")].at(-1)!.getBoundingClientRect();
      const shelf = document.querySelector("[data-shelf]")!.getBoundingClientRect();
      return { lastIconBottom: last.bottom, shelfTop: shelf.top, clear: last.bottom <= shelf.top };
    });
  }
  fs.writeFileSync(path.join(dir!, "room.json"), JSON.stringify(report, null, 2));
});

test("a short video of what moves", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: path.join(dir!, "video"), size: { width: 1440, height: 900 } },
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: "light", accent: "green", pageGlass: true }));
  });
  await page.goto("/design/sidebar");
  await expect(page.frameLocator("iframe").locator(".main").first()).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(1500);
  const stage = page.locator("[data-sidebar-stage]");
  for (const name of ["Actualités faciles", "Planifier", "Tableau de bord"]) {
    await stage.getByRole("link", { name }).click();
    await page.waitForTimeout(800);
  }
  await page.locator("[data-settings-button]").click();
  await page.waitForTimeout(500);
  await page.locator("[data-menu-setting]").getByRole("button", { name: "Compact" }).click();
  await page.waitForTimeout(600);
  await page.locator("[data-settings-button]").click();
  await page.waitForTimeout(400);
  await page.locator("[data-menu-circle]").click();
  await page.waitForTimeout(1200);
  for (const id of ["tutor", "grammar", "reading", "plan"]) {
    await page.locator(`[data-drop="${id}"]`).hover();
    await page.waitForTimeout(600);
  }
  await page.locator('[data-drop="plan"]').click();
  await page.waitForTimeout(1000);
  await page.locator("[data-menu-circle]").click();
  await page.waitForTimeout(1000);
  await page.locator("[data-menu-circle]").click();
  await page.waitForTimeout(800);
  await context.close();
});
