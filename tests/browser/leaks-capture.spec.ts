// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";

const dir = process.env.FRENCHPREP_LEAKS_CAPTURE_DIR;
const phase = process.env.FRENCHPREP_LEAKS_PHASE || "after";
const failedQueue = {
  jobs: [
    { id: "j1", label: "Fiche de vocabulaire", status: "failed", createdAt: new Date().toISOString(), provider: "gemini", model: "gemini-2.5-pro", reasoning: "high",
      error: '{"error":{"code":503,"message":"The model is overloaded. Please try again later.","status":"UNAVAILABLE"}}' },
    { id: "j2", label: "Quiz de grammaire", status: "failed", createdAt: new Date().toISOString(), provider: "codex-cli", model: "gpt-5", reasoning: "medium",
      error: "Codex n’a pas pu terminer la demande: did not reply within 120 s" },
  ],
  words: [],
  settings: { paused: false, autoClose: false },
};

async function prep(page: Page, theme: string) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ colorScheme: theme as "light" | "dark", reducedMotion: "reduce" });
  await page.addInitScript((t) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: t, accent: "green" })), theme);
  await page.route("**/api/audio/hardware", (r) => r.fulfill({ json: { available: true, device: "cuda", name: "NVIDIA GeForce RTX 5090", memoryTotalMB: 32768, memoryUsedMB: 4096, utilization: 12 } }));
}

test.describe("leaks capture", () => {
  test.skip(!dir, "Set FRENCHPREP_LEAKS_CAPTURE_DIR");
  for (const theme of ["light", "dark"]) {
    test(`speaking landing ${theme}`, async ({ page }) => {
      await prep(page, theme);
      await page.route("**/api/ai/queue", (r) => r.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
      await page.goto("/speaking");
      await expect(page.locator("main h1").first()).toBeVisible();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${dir}/speaking-landing-${phase}-${theme}.png`, fullPage: true });
      await page.goto("/speaking?mode=lesson");
      await page.waitForTimeout(1500);
      const trigger = page.getByRole("button", { name: "Audio et voix" }).first();
      if (await trigger.count()) {
        await trigger.click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${dir}/speaking-audio-menu-${phase}-${theme}.png` });
      }
    });
    test(`job queue errors ${theme}`, async ({ page }) => {
      await prep(page, theme);
      await page.route("**/api/ai/queue", (r) => r.fulfill({ json: failedQueue }));
      await page.goto("/schedule");
      const bar = page.locator("[data-shelf-button='queue']");
      await expect(bar).toBeVisible();
      await bar.getByRole("button").first().click().catch(() => {});
      await page.waitForTimeout(800);
      await page.locator("[data-shelf-button='queue'] details > summary").first().click().catch(() => {});
      for (const summary of await page.locator("details > summary").all()) await summary.click().catch(() => {});
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${dir}/queue-error-message-${phase}-${theme}.png` });
    });
    test(`diagnostic ${theme}`, async ({ page }) => {
      await prep(page, theme);
      await page.route("**/api/ai/queue", (r) => r.fulfill({ json: failedQueue }));
      await page.addInitScript(() => localStorage.setItem("frenchprep_diagnostic_log", JSON.stringify([{ at: new Date().toISOString(), where: "/api/vocabulary/quick-add", detail: 'HTTP 503 · {"error":{"code":503,"status":"UNAVAILABLE"}}' }])));
      await page.goto("/settings?tab=diagnostic");
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${dir}/settings-diagnostic-${phase}-${theme}.png`, fullPage: true });
    });
  }
});
