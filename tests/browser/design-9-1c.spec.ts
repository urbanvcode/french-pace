import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { generateFullCurriculum } from "../../src/lib/ai/curriculum-generator";
import { addDays, localDate } from "../../src/lib/schedule/planner";

/**
 * Evidence for the 9.1c batches. Runs only when FRENCHPREP_DESIGN_CAPTURE_DIR is set and writes
 * <dir>/<name>-<theme>.png plus <dir>/measures-<theme>.json (contrast of named pieces), outside
 * the repository. Run it through the isolated runner, once per version of the code:
 *   node scripts/run-isolated-tests.mjs browser tests/browser/design-9-1c.spec.ts
 */
const dir = process.env.FRENCHPREP_DESIGN_CAPTURE_DIR;

const screens = [
  ["dashboard", "/", ".home-dashboard"],
  ["planifier", "/schedule", "main h1"],
  ["lessons-library", "/lessons", "main h1"],
  ["activities", "/flashcards", "main h1"],
  ["speaking", "/speaking", "main h1"],
  ["audio-lab", "/settings/audio-lab", "main h1"],
] as const;

const job = {
  id: "shot-job",
  label: "Création de l’activité",
  status: "processing",
  createdAt: "2026-11-05T09:59:00.000Z",
};

async function setAppearance(page: Page, theme: string) {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
}

async function ready(page: Page, theme: string) {
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1200);
}

const measures: Record<string, unknown> = {};
const saveMeasures = (theme: string) =>
  fs.writeFileSync(path.join(dir!, `measures-${theme}.json`), JSON.stringify(measures, null, 2));

/** WCAG contrast of an element's text colour against the first opaque background above it. */
async function contrast(page: Page, selector: string) {
  return page.evaluate((selector) => {
    // color-mix() computes to color(srgb r g b / a) with channels from 0 to 1.
    const parse = (value: string) => {
      const numbers = (value.match(/[\d.]+/g) ?? []).map(Number);
      return value.startsWith("color(srgb")
        ? numbers.map((n, i) => (i < 3 ? n * 255 : n))
        : numbers;
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const el = document.querySelector(selector);
    if (!el) return null;
    const fgRaw = parse(getComputedStyle(el).color);
    // Opacity on the element (a subtitle at 0.75) and alpha in its colour both lighten the text.
    let opacity = 1;
    for (let node: Element | null = el; node; node = node.parentElement)
      opacity *= Number(getComputedStyle(node).opacity);
    const alpha = (fgRaw[3] ?? 1) * opacity;
    let bg: number[] = [255, 255, 255];
    for (let node: Element | null = el; node; node = node.parentElement) {
      const c = parse(getComputedStyle(node).backgroundColor);
      if (c.length >= 3 && (c[3] ?? 1) > 0.9) {
        bg = c;
        break;
      }
    }
    const fg = fgRaw.slice(0, 3).map((v, i) => v * alpha + bg[i] * (1 - alpha));
    const a = lum(fg);
    const b = lum(bg);
    return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
  }, selector);
}

test.describe("design 9.1c", () => {
  test.skip(!dir, "Set FRENCHPREP_DESIGN_CAPTURE_DIR to capture");

  test.beforeEach(async ({ page }) => {
    expect(process.env.FRENCHPREP_BLOCK_AI).toBe("1");
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.setFixedTime(new Date("2026-11-05T10:00:00"));
    fs.mkdirSync(dir!, { recursive: true });
  });

  for (const theme of ["light", "dark"] as const) {
    test.describe(theme, () => {
      test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await setAppearance(page, theme);
        await page.route("**/api/ai/queue", (route) =>
          route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
        );
      });

      for (const [name, url, readySelector] of screens) {
        test(`${name}`, async ({ page }) => {
          await page.goto(url);
          await expect(page.locator(readySelector).first()).toBeVisible();
          await ready(page, theme);
          if (name === "lessons-library")
            measures["library card text"] = await contrast(page, ".lesson-library-card-content h3");
          if (name === "planifier")
            measures["planner number badge"] = await contrast(page, "[class*=ActivityBoard_number]");
          saveMeasures(theme);
          await page.screenshot({ path: path.join(dir!, `${name}-${theme}.png`), fullPage: true, animations: "disabled" });
        });
      }

      test("planifier with a plan", async ({ page }) => {
        const today = localDate();
        await db.studySchedule.updateMany({ data: { active: false } });
        const config = {
          track: "exam" as const, examType: "tcf", currentLevel: "B1", targetLevel: "B2",
          hoursPerDay: 1, startDate: addDays(today, -1), totalDays: 18,
          selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
        };
        const days = generateFullCurriculum(config);
        await db.studySchedule.create({
          data: {
            title: "Plan de capture", track: "exam", examType: "tcf", currentLevel: "B1", targetLevel: "B2",
            hoursPerDay: 1, startDate: config.startDate, endDate: addDays(today, 17), planMode: "pace",
            profileJson: JSON.stringify({ ...config, version: 4 }), summaryJson: "{}", active: true,
            days: { create: days.map((d) => ({ ...d, notesJson: JSON.stringify({ text: "" }) })) },
          },
        });
        await page.goto("/schedule");
        await expect(page.locator("[class*=number]").first()).toBeVisible();
        await ready(page, theme);
        measures["planner number badge"] = await contrast(page, "[class*=number]");
        saveMeasures(theme);
        await page.screenshot({ path: path.join(dir!, `planifier-plan-${theme}.png`), fullPage: true, animations: "disabled" });
      });

      test("queue panel, frost clearest and most frosted, phone", async ({ page }) => {
        await page.route("**/api/ai/queue", (route) =>
          route.fulfill({ json: { jobs: [job], words: [], settings: { paused: false, autoClose: false } } }),
        );
        await page.goto("/schedule");
        const bar = page.locator(".ai-job-bar");
        await expect(bar).toBeVisible();
        await ready(page, theme);
        for (const frost of [0, 1]) {
          await page.evaluate((f) => document.documentElement.style.setProperty("--frost", String(f)), frost);
          measures[`queue backdrop at frost ${frost}`] = await bar.evaluate((el) => getComputedStyle(el).backdropFilter);
          await page.screenshot({ path: path.join(dir!, `queue-frost${frost}-${theme}.png`) });
        }
        saveMeasures(theme);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.evaluate(() => document.documentElement.style.removeProperty("--frost"));
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(dir!, `queue-phone-${theme}.png`) });
      });

      for (const skill of ["grammar", "listening", "speaking"]) {
        test(`scheduled activity, ${skill}`, async ({ page }) => {
          const activity = {
            id: "browser-mission", skill, title: "Introduction au subjonctif présent", minutes: 15,
            learningStage: "recall", cefrLevel: "B2", guidance: "Complétez les phrases.",
            focusItems: ["il faut que", "bien que"], steps: ["Identifier.", "Répondre."], deliverable: "Des phrases.",
          };
          const exercise = {
            format: "interactive", title: "Préparer une sortie", instructions: "Complétez les trois phrases.",
            hints: [], questions: [0, 1].map((i) => ({
              id: `q${i}`, question: `Quelle réponse convient (${i + 1}) ?`, practiceFormat: "choice",
              responseType: "choice", options: ["Il faut que tu sois prêt", "Il faut que tu es prêt", "Il faut que tu étais prêt", "Il faut tu sois prêt"],
            })),
          };
          await page.route("**/api/providers", (r) => r.fulfill({ json: [{ id: "gemini", configured: true }] }));
          await page.route("**/api/practice?**", (r) => r.fulfill({ json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } } }));
          await page.route("**/api/scheduled-activities**", (r) =>
            r.fulfill({ json: {
              task: { scheduleId: "browser-schedule", dateKey: "2026-10-13", activity }, resources: null, history: [],
              attempt: {
                id: "attempt-1", requestId: "0b1cc982-3a2f-44a0-a03d-b6897a10a402", scheduleId: "browser-schedule",
                activityId: activity.id, activity, status: "in_progress", provider: "gemini", exercise, responses: {},
                revision: 0, feedback: null, helpUsed: false, error: null, createdAt: "2026-10-13T06:00:00Z",
                completedAt: null, writingPrompt: null, submissions: [],
              },
            } }),
          );
          await page.goto("/flashcards?tab=activities&schedule=browser-schedule&activity=browser-mission");
          await expect(page.locator('[aria-label="Mission planifiée"]')).toBeVisible();
          await ready(page, theme);
          await page.screenshot({ path: path.join(dir!, `scheduled-${skill}-${theme}.png`), fullPage: true, animations: "disabled" });
        });
      }

      for (const width of [1440, 390]) {
        test(`word of the day: one line, readable, ${width}px`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 });
          await page.goto("/");
          await expect(page.locator('[aria-label="Le mot du jour"]')).toBeVisible();
          await ready(page, theme);
          const lines = (word: string) =>
            page.evaluate((word) => {
              const button = document.querySelector('[aria-label^="Ouvrir la fiche"]') as HTMLElement;
              const row = button.parentElement as HTMLElement;
              button.firstChild!.textContent = word;
              row.style.setProperty("--word-length", String(word.length));
              const style = getComputedStyle(button);
              const range = document.createRange();
              range.selectNodeContents(button.firstChild!);
              const rects = [...range.getClientRects()];
              return {
                lines: new Set(rects.map((r) => Math.round(r.top))).size,
                fits: row.scrollWidth <= row.clientWidth + 1,
                sameFontAsPage: style.fontFamily === getComputedStyle(document.body).fontFamily,
                size: style.fontSize,
              };
            }, word);
          for (const word of ["encombrement", "établissement", "indépendamment"]) {
            const result = await lines(word);
            expect(result.lines, `${word} at ${width}px`).toBe(1);
            expect(result.fits, `${word} fits at ${width}px`).toBe(true);
            expect(result.sameFontAsPage, "the page's sans font, no serif").toBe(true);
          }
          const panel = '[aria-label="Le mot du jour"]';
          measures[`word card title ${width}`] = await contrast(page, `${panel} [aria-label^="Ouvrir la fiche"]`);
          measures[`word card definition ${width}`] = await contrast(page, `${panel} p`);
          measures[`word card kicker ${width}`] = await contrast(page, `${panel} small`);
          saveMeasures(theme);
          for (const key of [`title ${width}`, `definition ${width}`, `kicker ${width}`])
            expect(measures[`word card ${key}`] as number).toBeGreaterThanOrEqual(4.5);
        });
      }

      test("shell: competences menu, creation menu, phone", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".home-dashboard")).toBeVisible();
        await ready(page, theme);
        await page.getByRole("button", { name: "Compétences", exact: true }).click();
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(dir!, `shell-competences-${theme}.png`) });
        await page.getByRole("button", { name: "Créer une activité ou une leçon" }).click();
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(dir!, `dashboard-create-menu-${theme}.png`) });
        await page.keyboard.press("Escape");
        await page.setViewportSize({ width: 390, height: 844 });
        await page.reload();
        await expect(page.locator(".home-dashboard")).toBeVisible();
        await ready(page, theme);
        await page.screenshot({ path: path.join(dir!, `dashboard-phone-${theme}.png`), fullPage: true, animations: "disabled" });
        const toggle = page.getByRole("button", { name: /barre latérale|Menu|navigation/i }).first();
        if (await toggle.count()) {
          await toggle.click();
          await page.waitForTimeout(600);
          await page.screenshot({ path: path.join(dir!, `shell-phone-menu-${theme}.png`) });
        }
      });

      test("tutor panel open", async ({ page }) => {
        // The old mini's own contrast. The docked form has its check in tutor-dock.spec.ts.
        test.skip(process.env.FRENCHPREP_TUTOR_V2 !== "0", "The old mini isn't live.");
        await page.goto("/");
        await expect(page.locator(".home-dashboard")).toBeVisible();
        await page.getByRole("button", { name: "Demander au tuteur" }).click();
        await expect(page.locator(".compact-create-actions")).toBeVisible();
        await ready(page, theme);
        const title = await contrast(page, ".tutor-window header > span span");
        const subtitle = await contrast(page, ".tutor-window header small");
        const close = await contrast(page, ".tutor-window header button");
        const ideas = await contrast(page, ".compact-ai-ideas-btn");
        measures["tutor header title"] = title;
        measures["tutor header subtitle"] = subtitle;
        measures["tutor header buttons"] = close;
        measures["tutor ideas pill"] = ideas;
        saveMeasures(theme);
        for (const value of [title, subtitle, close, ideas]) expect(value).toBeGreaterThanOrEqual(4.5);
        await page.screenshot({ path: path.join(dir!, `tutor-open-${theme}.png`) });
      });

      test("animations at real sizes", async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "no-preference" });
        await page.goto("/design/motion");
        const moment = page.locator('[data-moment="animations"]');
        await expect(moment).toBeVisible();
        await ready(page, theme);
        await moment.screenshot({ path: path.join(dir!, `animations-${theme}.png`) });
        // The same marks, scaled up by the screenshot so 28 px is readable.
        const marks = page.locator('[data-moment="animations"] [class*=sparkles]').first();
        if (await marks.count()) await marks.screenshot({ path: path.join(dir!, `fusion-28px-${theme}.png`) });
      });
    });
  }
});
