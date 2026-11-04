import { defineConfig } from "@playwright/test";
import { isolatedBrowserURL } from "./scripts/test-environment.mjs";
const baseURL = isolatedBrowserURL();
export default defineConfig({
  testDir: "./tests/browser",
  use: {
    baseURL,
    browserName: "chromium",
    channel: "chrome",
    headless: true,
  },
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
