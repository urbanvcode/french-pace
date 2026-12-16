// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Page } from "./fixtures";

/** Shared by the 12.10 audit and spec: fakes for every network call Réglages makes, so nothing paid runs. */
export async function mockSettings(page: Page, theme: string) {
  await page.addInitScript((theme) => {
    if (!sessionStorage.getItem("settings-fixture")) {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      sessionStorage.setItem("settings-fixture", "1");
    }
  }, theme);
  await page.route("**/api/providers", (route) =>
    route.fulfill({
      json: [
        { id: "codex-cli", configured: true, model: "gpt-5.6-luna" },
        { id: "gemini-cli", configured: false },
        { id: "gemini", configured: true, model: "gemini-3.1-flash-lite" },
      ],
    }),
  );
  await page.route("**/api/ai/queue", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          json: {
            jobs: [{ id: "j1", label: "Leçon : un voyage", status: "failed", provider: "gemini", model: "flash", error: "Délai dépassé" }],
            words: [],
            settings: { maxConcurrent: 3, show: "always", cleanup: "1d", autoClose: false, notice: true, tabTitle: false },
          },
        })
      : route.fulfill({ json: { jobs: [], words: [], settings: { maxConcurrent: 3 } } }),
  );
  await page.route("**/api/settings/keys", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { gemini: { configured: true, modelConfigured: true } } })
      : route.fulfill({ json: { restartRequired: true } }),
  );
  await page.route("**/api/settings/ai-provider/test", (route) =>
    route.fulfill({ json: { provider: "codex-cli", ok: true, model: "gpt-5.6-luna", timingMs: 1200 } }),
  );
  await page.route("**/api/mcp-connections", (route) =>
    route.fulfill({
      json: [
        { id: "codex", name: "Codex", detected: true, connected: true, file: "x" },
        { id: "claude", name: "Claude Desktop", detected: true, connected: false, file: "y" },
      ],
    }),
  );
  await page.route("**/api/audio/cache", (route) =>
    route.fulfill({
      json: {
        stats: {
          totalBytes: 12_400_000, totalFiles: 84, vocabBytes: 4_000_000, vocabFiles: 40,
          dynamicBytes: 8_400_000, dynamicFiles: 44, quotaBytes: 500_000_000, quotaPercent: 2.5,
          byEngine: { browser: { bytes: 4_000_000, files: 40 } },
        },
      },
    }),
  );
  // No paid audio, ever: anything that would reach ElevenLabs is refused.
  await page.route("**/api/audio-lab/elevenlabs**", (route) =>
    route.request().method() === "GET" ? route.fallback() : route.fulfill({ status: 403, json: { error: "test" } }),
  );
  await page.route("**/api/settings/learner-address", (route) =>
    route.request().method() === "GET" ? route.fulfill({ json: { address: null } }) : route.fulfill({ json: { ok: true } }),
  );
}

export async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "[data-tutor-launcher], nextjs-portal { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
}

export const SETTINGS_TABS = ["appearance", "learning", "ai", "audio", "data", "guides", "experimental", "diagnostic"] as const;
