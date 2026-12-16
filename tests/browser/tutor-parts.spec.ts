// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";

/**
 * T.3c: the tutor's reply parts on /design/tutor-parts. Shots only with FRENCHPREP_TUTOR_SHOTS_DIR:
 *   FRENCHPREP_TUTOR_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/tutor-parts.spec.ts
 */
const dir = process.env.FRENCHPREP_TUTOR_SHOTS_DIR;
const themes = ["light", "dark"] as const;
const kinds = ["text", "correction", "word", "example", "rule", "trap", "tip", "quiz", "exercise", "actions"];

async function open(page: Page, query = "", theme = "light") {
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
  }, theme);
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }),
  );
  await page.goto(`/design/tutor-parts${query ? `?${query}` : ""}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("[data-parts-sample]")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test("every kind of part shows, with no markers, and no sideways scroll on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  for (const kind of kinds) await expect(page.locator(`[data-part="${kind}"]`).first(), kind).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const text = await page.locator("[data-parts-sample]").innerText();
  expect(text).not.toMatch(/[«»]/u);
  await expect(page.locator(".inline-quoted-term").first()).toBeVisible();
});

test("each labelled button has one icon and each icon button a name", async ({ page }) => {
  await open(page);
  const buttons = page.locator("[data-action]");
  expect(await buttons.count()).toBe(6);
  for (const button of await buttons.all()) await expect(button.locator("svg")).toHaveCount(1);
  const unnamed = await page.locator("[data-reply-parts] button").evaluateAll((items) =>
    items.filter((item) => !item.textContent?.trim() && !item.getAttribute("aria-label")).length,
  );
  expect(unnamed).toBe(0);
});

test("nothing acts until a click, and a click shows its result", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/tutor/actions", (route) => {
    calls.push(route.request().postData() ?? "");
    return route.fulfill({ json: { result: { status: "done", message: "Note gardée" } } });
  });
  await open(page, "live=1");
  await settle(page, "light");
  expect(calls).toEqual([]);
  const save = page.locator('[data-sample="actions"] [data-action="save-note"]');
  await save.click();
  await expect(save).toHaveText("Note gardée");
  await expect(save).toBeDisabled();
  expect(calls).toHaveLength(1);
  expect(JSON.parse(calls[0]!).action.text).toContain("Bien que");
});

test("with no plan it refuses; a real note and a real activity, and a second click adds nothing", async ({ page }) => {
  // « No plan » means no active programme: an earlier spec may have left one active.
  await db.studySchedule.updateMany({ data: { active: false } });
  await open(page, "live=1");
  const noPlan = page.locator('[data-sample="actions"] [data-action="add-to-plan"]');
  await noPlan.click();
  await expect(page.locator("[data-action-note]")).toContainText("pas encore de plan");
  await expect(noPlan).toBeEnabled();
  await expect(page.getByRole("button", { name: "Ouvrir Planifier" })).toBeVisible();

  const note = page.locator('[data-sample="actions"] [data-action="save-note"]');
  await note.click();
  await expect(note).toHaveText("Note gardée");
  await page.reload();
  await note.click();
  await expect(note).toHaveText("Déjà dans vos notes");

  await page.locator('[data-sample="actions"] [data-action="start-activity"]').click();
  await page.waitForURL(/\/flashcards\?tab=activities&schedule=on-demand-.*&activity=/u);
});

test("opening a lesson goes where the server's link says", async ({ page }) => {
  await open(page, "live=1");
  await page.locator('[data-action="open-lesson"]').click();
  await page.waitForURL(/\/grammar$/u);
});

test("a refused action says why and offers the way on", async ({ page }) => {
  await open(page, "blocked=1");
  const add = page.locator('[data-sample="actions"] [data-action="add-to-plan"]');
  await add.click();
  await expect(add).toHaveAttribute("data-result", "blocked");
  await expect(page.locator("[data-action-note]")).toContainText("Planifier");
  await page.getByRole("button", { name: "Ouvrir Planifier" }).click();
  await page.waitForURL(/\/schedule$/u);
});

test("the quiz marks locally and only once, with no call", async ({ page }) => {
  const calls: string[] = [];
  await open(page);
  page.on("request", (request) => {
    // The app itself saves a setting as it loads; only the tutor would be marking here.
    if (request.method() === "POST" && request.url().includes("/api/tutor")) calls.push(request.url());
  });
  const quiz = page.locator('[data-part="quiz"]');
  await expect(quiz.locator("[data-quiz-why]")).toHaveCount(0);
  await expect(quiz.locator("input, textarea")).toHaveCount(0);
  await quiz.getByRole("radio").nth(1).click();
  await expect(quiz.getByRole("radio").nth(0)).toHaveAttribute("data-state", "right");
  await expect(quiz.getByRole("radio").nth(1)).toHaveAttribute("data-state", "wrong");
  await expect(quiz.locator("[data-quiz-why]")).toBeVisible();
  await quiz.getByRole("radio").nth(2).click({ force: true });
  await expect(quiz.getByRole("radio").nth(1)).toHaveAttribute("aria-checked", "true");
  await expect(quiz.getByRole("radio").nth(2)).toHaveAttribute("data-state", "idle");
  expect(calls).toEqual([]);
});

test("a word in a reply opens the shared word menu", async ({ page }) => {
  await page.route("**/api/vocabulary/**", (route) => route.fulfill({ json: { word: null, matches: [] } }));
  await open(page);
  await page.locator('[data-part="example"] .interactive-word').first().click();
  await expect(page.locator(".tutor-word-actions, .tutor-word-menu").first()).toBeVisible();
});

test("listening asks for that text, and a failed voice says so and can be tried again", async ({ page }) => {
  const asked: string[] = [];
  await page.route("**/api/vocabulary/audio**", (route) => {
    asked.push(route.request().url());
    return route.fulfill({ status: 500, json: { error: "non" } });
  });
  await open(page);
  const card = page.locator('[data-part="word"]');
  const listen = card.getByRole("button", { name: "Écouter le mot" });
  await listen.click();
  await expect(card.getByText("Audio indisponible")).toBeVisible();
  expect(asked.some((url) => decodeURIComponent(url).includes("néanmoins"))).toBe(true);
  await expect(listen).toBeEnabled();
});

test("saving a word card goes through the shared action and shows its result", async ({ page }) => {
  const queued: string[] = [];
  await page.route("**/api/vocabulary/queue", async (route) => {
    queued.push(route.request().postData() ?? "");
    await route.fulfill({ json: { job: { id: "w1", status: "queued", query: "néanmoins" } } });
  });
  await open(page);
  const card = page.locator('[data-part="word"]');
  await card.locator("[data-word-save]").click();
  await expect(card.getByRole("status")).toHaveText("Fiche en préparation");
  expect(queued).toHaveLength(1);
});

test("readable text in both themes", async ({ page }) => {
  for (const theme of themes) {
    await open(page, "", theme);
    await page.locator('[data-part="quiz"]').getByRole("radio").first().click();
    for (const type of ["add-to-plan", "save-note"])
      await page.locator(`[data-sample="actions"] [data-action="${type}"]`).click();
    await settle(page, theme);
    const faults = await lowContrast(page);
    expect(faults, theme).toEqual([]);
  }
});

test.describe("shots", () => {
  test.skip(!dir, "only when asked");
  for (const theme of themes)
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ] as const)
      test(`every part ${theme} ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, "blocked=1", theme);
        await page.locator('[data-part="quiz"]').getByRole("radio").nth(1).click();
        for (const button of await page.locator('[data-sample="actions"] [data-action]').all()) await button.click();
        await page.mouse.move(0, 0);
        await settle(page, theme);
        fs.mkdirSync(dir!, { recursive: true });
        for (const id of ["text", "word", "rule", "quiz", "exercise", "actions"]) {
          await page.locator(`[data-sample="${id}"]`).scrollIntoViewIfNeeded();
          await page.evaluate((name) => {
            document.querySelector(`[data-sample="${name}"]`)?.scrollIntoView({ block: "start" });
          }, id);
          await settle(page, theme);
          await page.screenshot({ path: path.join(dir!, `${id}-${width}-${theme}.png`) });
        }
      });
});
