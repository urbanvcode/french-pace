// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { defineConfig, type Project } from "@playwright/test";
import { isolatedBrowserURL } from "./scripts/test-environment.mjs";
const baseURL = isolatedBrowserURL();

/**
 * Playwright's own headless Chromium by default, never installed Chrome: on Windows every Chrome start
 * with a fresh profile counts as one failed sign-in on the Windows account, and ten within ten minutes
 * lock it, so the PIN is refused. `chrome` is still there for the odd check that needs the real one.
 * Firefox and Playwright's WebKit build (not Safari, which doesn't run on
 * Windows) are opt-in, as their builds aren't always installed:
 * `FRENCHPREP_E2E_BROWSERS=firefox,webkit npm run test:e2e -- <specs>` (14.2b).
 */
const BROWSERS: Record<string, Project> = {
  chromium: { name: "chromium", use: { browserName: "chromium" } },
  chrome: { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
  // Firefox has no microphone permission to grant: a fake device, allowed without asking, instead.
  firefox: {
    name: "firefox",
    use: {
      browserName: "firefox",
      launchOptions: {
        firefoxUserPrefs: { "media.navigator.streams.fake": true, "media.navigator.permission.disabled": true },
      },
    },
  },
  // Playwright's WebKit for Windows has no microphone at all (no MediaRecorder, no mediaDevices).
  webkit: { name: "webkit", use: { browserName: "webkit" } },
};
const chosen = (process.env.FRENCHPREP_E2E_BROWSERS || "chromium")
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);
for (const name of chosen)
  if (!BROWSERS[name]) throw new Error(`Unknown browser "${name}": use chromium, chrome, firefox or webkit.`);

export default defineConfig({
  testDir: "./tests/browser",
  use: {
    baseURL,
    headless: true,
  },
  projects: chosen.map((name) => BROWSERS[name]),
  workers: 1,
  // The dev server compiles pages on first visit; one retry absorbs that timing,
  // while a real failure still fails twice and flaky tests are reported as such.
  retries: 1,
  reporter: "list",
  timeout: 60000,
  webServer: {
    command: `node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port ${new URL(baseURL).port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      NODE_ENV: "development",
      // Turns on the model-free fake generation recipes; see src/lib/generation/api/recipes.ts.
      FRENCHPREP_GENERATION_TEST_RECIPES: "1",
      FRENCHPREP_TEST_RECIPE_PART_MS: "2500",
    },
  },
});
