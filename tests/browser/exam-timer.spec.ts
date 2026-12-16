// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// One timer (13.3), in the browser: the time shown comes from the server, a hidden tab pauses practice
// and not a simulation, a reload keeps the time, a simulation ends when the server says so, the
// pause button's name follows its state, and the old browser clock is copied once.
import { db } from "../../src/lib/db";
import { test, expect, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import {
  competencyConfig,
  createCompetencySet,
  createReadingSet,
  expressionUnits,
  readingConfig,
  readingUnits,
} from "../fixtures/exam-session";

const shortReading = readingConfig();
const TIMER = "[data-exam-timer]";
const PAUSE = "Mettre le chronomètre en pause";
const RESUME = "Reprendre le chronomètre";

const isSession = (action: string) => (r: { url(): string; request(): { postDataJSON(): any } }) =>
  /\/api\/(reading\/)?exams?\/(exam\/)?session/.test(r.url()) && r.request().postDataJSON()?.action === action;

async function meta(id: string) {
  return JSON.parse((await db.practiceSession.findUniqueOrThrow({ where: { id } })).metaJson!);
}

/** The page as the browser sees it when the tab is hidden or shown again. */
async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

async function startReading(page: Page, mode: "practice" | "simulation") {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  await page.goto(`/study/${lessonId}?mode=reading`);
  if (mode === "simulation")
    await page.getByRole("radio", { name: /Simulation chronométrée/ }).or(page.getByRole("button", { name: /Simulation chronométrée/ })).first().click();
  const started = page.waitForResponse(isSession("start"));
  await page.getByRole("button", { name: "Commencer ou reprendre" }).click();
  const sessionId = (await (await started).json()).sessionId as string;
  await expect(page.getByRole("radiogroup").first()).toBeVisible();
  return { lessonId, sessionId };
}

const shown = (page: Page, name = "Temps de pratique") => page.getByRole("timer", { name });

test("practice: pause and resume, with the button's name following its state, kept over a reload", async ({ page }) => {
  const { sessionId } = await startReading(page, "practice");
  await expect(shown(page)).toHaveText(/^0:0\d$/);
  const paused = page.waitForResponse(isSession("pause"));
  await page.getByRole("button", { name: PAUSE }).click();
  await paused;
  // The fixed stale label: the accessible name changes with the state, on the same render.
  await expect(page.getByRole("button", { name: RESUME })).toBeVisible();
  await expect(page.getByRole("button", { name: PAUSE })).toHaveCount(0);
  expect((await meta(sessionId)).timer).toMatchObject({ runningSince: null, pauseReason: "manual" });
  const frozen = await shown(page).textContent();
  await page.waitForTimeout(2200);
  await expect(shown(page)).toHaveText(frozen!);
  await expect(page.locator(TIMER)).toContainText("En pause");

  await page.reload();
  await expect(page.getByRole("button", { name: RESUME })).toBeVisible();
  await expect(shown(page)).toHaveText(frozen!);
  expect((await meta(sessionId)).timer.runningSince).toBeNull();

  const resumed = page.waitForResponse(isSession("resume"));
  await page.getByRole("button", { name: RESUME }).click();
  expect((await resumed).request().postDataJSON().pauseReason).toBe("manual");
  await expect(page.getByRole("button", { name: PAUSE })).toBeVisible();
  expect((await meta(sessionId)).timer.runningSince).toEqual(expect.any(Number));
});

test("practice: a hidden tab pauses the clock, and coming back resumes it", async ({ page }) => {
  const { sessionId } = await startReading(page, "practice");
  await expect(page.getByRole("button", { name: PAUSE })).toBeVisible();
  const paused = page.waitForResponse(isSession("pause"));
  await setHidden(page, true);
  expect((await paused).request().postDataJSON().pauseReason).toBe("hidden");
  expect((await meta(sessionId)).timer).toMatchObject({ runningSince: null, pauseReason: "hidden" });
  const frozen = await shown(page).textContent();
  await page.waitForTimeout(2200);
  await expect(shown(page)).toHaveText(frozen!);

  const resumed = page.waitForResponse(isSession("resume"));
  await setHidden(page, false);
  expect((await resumed).request().postDataJSON().pauseReason).toBe("hidden");
  expect((await meta(sessionId)).timer.runningSince).toEqual(expect.any(Number));
  // Coming back after a pause of the learner's own doesn't lift it.
  await page.getByRole("button", { name: PAUSE }).click();
  await expect(page.getByRole("button", { name: RESUME })).toBeVisible();
  await setHidden(page, true);
  await setHidden(page, false);
  await page.waitForTimeout(800);
  expect((await meta(sessionId)).timer).toMatchObject({ runningSince: null, pauseReason: "manual" });
  await expect(page.getByRole("button", { name: RESUME })).toBeVisible();
});

test("reload mid-run: the time shown is the server's, not a count kept in the page", async ({ page }) => {
  const { sessionId } = await startReading(page, "practice");
  const stored = await meta(sessionId);
  // 2 minutes 5 seconds already counted, still running.
  stored.timer = { activeMs: 125_000, runningSince: Date.now() };
  await db.practiceSession.update({ where: { id: sessionId }, data: { metaJson: JSON.stringify(stored) } });
  await page.reload();
  await expect(shown(page)).toHaveText(/^2:0[5-9]$/);
  await page.waitForTimeout(2100);
  await expect(shown(page)).toHaveText(/^2:(0[7-9]|1\d)$/);
});

test("old attempts: the old browser clock is copied once, then forgotten by the browser", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  const attempt = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference: lessonId,
      questionsJson: JSON.stringify({ u1q1: "C" }),
      metaJson: JSON.stringify({ mode: "practice", startedAt: Date.now() - 900_000, deadlineAt: null, flags: [], index: 0, activePracticeSeconds: 30 }),
      questionCount: 12,
    },
  });
  const key = `frenchprep:practice-clock:${attempt.id}`;
  await page.addInitScript((key) => {
    // Only on the first visit: a second load must find it gone.
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(key, JSON.stringify({ elapsed: 200_000, paused: false }));
      sessionStorage.setItem("seeded", "1");
    }
  }, key);
  await page.goto(`/study/${lessonId}?attempt=${attempt.id}`);
  await expect(page.getByRole("radiogroup").first().getByRole("radio").nth(2)).toHaveAttribute("aria-checked", "true");
  await expect(shown(page)).toHaveText(/^3:2\d$/);
  await expect.poll(async () => (await meta(attempt.id)).timer?.activeMs).toBe(200_000);
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), key)).toBeNull();
  await page.reload();
  await expect(shown(page)).toHaveText(/^3:2\d$/);
  // Not copied again: the reload's pause only adds the moments it ran, and the browser has no copy.
  const after = (await meta(attempt.id)).timer.activeMs;
  expect(after).toBeGreaterThanOrEqual(200_000);
  expect(after).toBeLessThan(215_000);
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBeNull();
});

test("simulation: no pause, a hidden tab changes nothing, and the server ends it at its deadline", async ({ page }) => {
  const { sessionId } = await startReading(page, "simulation");
  await expect(shown(page, "Temps restant")).toBeVisible();
  await expect(page.getByRole("button", { name: PAUSE })).toHaveCount(0);
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/session")) requests.push(r.postDataJSON()?.action);
  });
  await setHidden(page, true);
  await page.waitForTimeout(600);
  await setHidden(page, false);
  await page.waitForTimeout(600);
  expect(requests.filter((a) => a === "pause" || a === "resume")).toEqual([]);
  const refused = await page.request.post("/api/reading/exam/session", {
    data: { lessonId: (await db.practiceSession.findUniqueOrThrow({ where: { id: sessionId } })).reference, sessionId, action: "pause" },
  });
  expect(refused.status()).toBe(400);
  expect((await refused.json()).error).toBe("Une simulation ne se met pas en pause.");

  // Bring the deadline close, as if most of the time had gone, and let it run out.
  const stored = await meta(sessionId);
  stored.deadlineAt = Date.now() + 4000;
  await db.practiceSession.update({ where: { id: sessionId }, data: { metaJson: JSON.stringify(stored) } });
  await page.reload();
  await expect(shown(page, "Temps restant")).toHaveText(/^0:0[0-4]$/);
  await expect(page.locator(TIMER)).toHaveAttribute("data-tone", "soon");
  await expect(page.getByRole("heading", { name: "Votre résultat", exact: true })).toBeVisible({ timeout: 15_000 });
  expect((await db.practiceSession.findUniqueOrThrow({ where: { id: sessionId } })).status).toBe("completed");
});

test("writing practice: the same timer pauses an expression exam", async ({ page }) => {
  const config = competencyConfig({ exam: "tcf", skill: "writing" });
  const set = await createCompetencySet(db, config, expressionUnits(config));
  await page.goto(`/exams/${set.id}`);
  const started = page.waitForResponse(isSession("start"));
  await page.getByRole("button", { name: /Commencer ou reprendre/ }).click();
  const sessionId = (await (await started).json()).sessionId as string;
  await expect(shown(page)).toBeVisible();
  await page.getByRole("button", { name: PAUSE }).click();
  await expect(page.getByRole("button", { name: RESUME })).toBeVisible();
  expect((await meta(sessionId)).timer).toMatchObject({ runningSince: null, pauseReason: "manual" });
  // A draft typed while paused is still saved.
  const saved = page.waitForResponse((r) => r.url().includes("/api/exams/session") && r.request().postDataJSON().draft === "Pendant la pause");
  await page.locator("textarea").first().fill("Pendant la pause");
  await saved;
  expect(Object.values((await meta(sessionId)).drafts)).toContain("Pendant la pause");
});

for (const theme of ["light", "dark"] as const)
  test(`design: the timer's states follow the shared language, in ${theme}`, async ({ page }) => {
    await page.addInitScript((theme) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
    }, theme);
    const { sessionId } = await startReading(page, "practice");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const setTimer = async (timer: object) => {
      const stored = await meta(sessionId);
      stored.timer = timer;
      await db.practiceSession.update({ where: { id: sessionId }, data: { metaJson: JSON.stringify(stored) } });
      await page.reload();
      await expect(shown(page)).toBeVisible();
    };
    const contrast = async () => {
      const low = (await measureTextContrast(page, [TIMER])).filter((r) => r.ratio < r.needs);
      expect(low, JSON.stringify(low)).toEqual([]);
    };
    await expectConformance(page, [TIMER], [{ name: "running" }]);
    await contrast();
    await setTimer({ activeMs: 1000_000, runningSince: Date.now() });
    await expect(page.locator(TIMER)).toHaveAttribute("data-tone", "soon");
    await expectConformance(page, [TIMER], [{ name: "near the recommended time" }]);
    await contrast();
    await setTimer({ activeMs: 1200_000, runningSince: null, pauseReason: "manual" });
    await expect(page.locator(TIMER)).toHaveAttribute("data-tone", "over");
    await expect(page.locator(TIMER)).toContainText("En pause");
    await expectConformance(page, [TIMER], [{ name: "paused, past the recommended time" }]);
    await contrast();
  });

test("design: a simulation's timer follows the shared language too", async ({ page }) => {
  await startReading(page, "simulation");
  await expectConformance(page, [TIMER], [{ name: "simulation" }]);
});

test("reduced motion: the tone changes without a transition", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startReading(page, "practice");
  const duration = await page.locator(TIMER).evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
});
