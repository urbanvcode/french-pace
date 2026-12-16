// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

test.beforeEach(async ({ page }) => {
  await db.practiceSession.deleteMany({ where: { id: "ai-provider-setting" } });
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: {} } }),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({
      json: [
        { id: "codex-cli", configured: true, model: "configured-model" },
        { id: "gemini-cli", configured: true },
        { id: "gemini", configured: true },
      ],
    }),
  );
});

test("an old browser choice imports once and the current connection is visible across browsers", async ({
  page,
  browser,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "codex-cli"),
  );
  await page.goto("/settings?tab=ai");
  const section = page.getByRole("region", { name: "Connexion IA actuelle" });
  await expect(section.getByTestId("current-ai-connection")).toHaveText(
    "Compte ChatGPT",
  );
  expect(
    await page.evaluate(() => localStorage.getItem("frenchprep:ai-provider")),
  ).toBeNull();
  await expect(
    section.getByRole("button", {
      name: "Compte ChatGPT · Codex CLI",
      exact: true,
    }),
  ).toHaveCount(0);
  await section.getByRole("button", { name: "Changer", exact: true }).click();
  await section
    .getByRole("button", { name: "Compte Google · Gemini CLI", exact: true })
    .click();
  await expect(section.getByTestId("current-ai-connection")).toHaveText(
    "Compte Google",
  );
  await page.reload();
  await expect(section.getByTestId("current-ai-connection")).toHaveText(
    "Compte Google",
  );

  const context = await browser.newContext();
  try {
    const other = await context.newPage();
    await other.addInitScript(() =>
      localStorage.setItem("frenchprep:ai-provider", "codex-cli"),
    );
    await other.goto(new URL("/settings?tab=ai", page.url()).href);
    await expect(other.getByTestId("current-ai-connection")).toHaveText(
      "Compte Google",
    );
  } finally {
    await context.close();
  }

  await page.evaluate(() => {
    localStorage.setItem("frenchprep:sidebar-hidden", "true");
    window.dispatchEvent(new Event("frenchprep:menu-layout"));
  });
  await expect(page.locator("html")).toHaveAttribute(
    "data-sidebar-hidden",
    "true",
  );
  await section.screenshot({
    path: "private/docs/overhaul/REVIEW/2.5-connection-desktop.png",
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await section.screenshot({
    path: "private/docs/overhaul/REVIEW/2.5-connection-mobile.png",
    animations: "disabled",
  });
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await section.screenshot({
    path: "private/docs/overhaul/REVIEW/2.5-connection-dark.png",
    animations: "disabled",
  });
});

test("a connection change synchronizes to another open tab and survives unavailability", async ({
  page,
  context,
}) => {
  await page.goto("/settings?tab=ai");
  const other = await context.newPage();
  await other.goto("/settings?tab=ai");
  for (const tab of [page, other])
    await tab.getByRole("button", { name: "Changer", exact: true }).click();
  await page
    .getByRole("button", { name: "Compte ChatGPT · Codex CLI", exact: true })
    .click();
  await expect(other.getByTestId("current-ai-connection")).toHaveText(
    "Compte ChatGPT",
  );
  await other
    .getByRole("button", { name: "Compte Google · Gemini CLI", exact: true })
    .click();
  await expect(page.getByTestId("current-ai-connection")).toHaveText(
    "Compte Google",
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini-cli", configured: false }] }),
  );
  await page.reload();
  await expect(page.getByTestId("current-ai-connection")).toHaveText(
    "Compte Google",
  );
  await expect(
    page.getByRole("region", { name: "Connexion IA actuelle" }),
  ).toContainText("À configurer");
});

test("connection test reports success, keeps model and timing in Diagnostic, and shows failure", async ({
  page,
}) => {
  await page.request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "codex-cli" },
  });
  await page.goto("/settings?tab=ai");
  const section = page.getByRole("region", { name: "Connexion IA actuelle" });
  await page.route("**/api/settings/ai-provider/test", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.fulfill({
      json: {
        provider: "codex-cli",
        ok: true,
        model: "actual-model",
        timingMs: 1250,
      },
    });
  });
  await section
    .getByRole("button", { name: "Tester la connexion", exact: true })
    .click();
  await expect(
    section.getByRole("button", { name: "Test en cours…", exact: true }),
  ).toBeDisabled();
  await expect(section.getByRole("status")).toHaveText("Connexion confirmée.");
  await expect(section.getByText(/Connexion confirmée/)).toHaveCount(1);
  await expect(
    section.getByText("actual-model", { exact: true }),
  ).not.toBeVisible();
  await section.getByText("Diagnostic", { exact: true }).click();
  await expect(
    section.getByText("actual-model", { exact: true }),
  ).toBeVisible();
  await expect(section.getByText("1.3 s", { exact: true })).toBeVisible();
  await page.route("**/api/settings/ai-provider/test", (route) =>
    route.fulfill({
      status: 400,
      json: { error: "Reconnectez votre compte." },
    }),
  );
  await section
    .getByRole("button", { name: "Tester la connexion", exact: true })
    .click();
  await expect(section.getByRole("status")).toContainText(
    "Reconnectez votre compte.",
  );
});

test("a failed settings write keeps the confirmed connection and shows the error", async ({
  page,
}) => {
  await page.request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "codex-cli" },
  });
  await page.goto("/settings?tab=ai");
  const section = page.getByRole("region", { name: "Connexion IA actuelle" });
  await section.getByRole("button", { name: "Changer", exact: true }).click();
  await page.route("**/api/settings/ai-provider", (route) =>
    route.request().postDataJSON()?.action === "change"
      ? route.fulfill({ status: 500, json: { error: "offline" } })
      : route.continue(),
  );
  await section
    .getByRole("button", { name: "Compte Google · Gemini CLI", exact: true })
    .click();
  await expect(section.getByRole("status")).toContainText(
    "Impossible de lire ou d’enregistrer",
  );
  await expect(section).not.toContainText("Enregistré sur le serveur");
  await expect(section.getByTestId("current-ai-connection")).toHaveText(
    "Compte ChatGPT",
  );
});

test("a failed settings read can be retried without a reload or window focus", async ({
  page,
}) => {
  await page.request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "codex-cli" },
  });
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "gemini-cli"),
  );
  let offline = true;
  let reads = 0;
  await page.route("**/api/settings/ai-provider", (route) => {
    reads++;
    return offline
      ? route.fulfill({ status: 500, json: { error: "offline" } })
      : route.continue();
  });
  await page.goto("/settings?tab=ai");
  const section = page.getByRole("region", { name: "Connexion IA actuelle" });
  await expect(section.getByTestId("current-ai-connection")).toHaveText(
    "Connexion indisponible",
  );
  await expect(section.getByRole("status")).toContainText(
    "Impossible de lire ou d’enregistrer",
  );
  const testConnection = section.getByRole("button", {
    name: "Tester la connexion",
    exact: true,
  });
  await expect(testConnection).toBeDisabled();
  expect(
    await page.evaluate(() => localStorage.getItem("frenchprep:ai-provider")),
  ).toBe("gemini-cli");
  offline = false;
  const failedReads = reads;
  await section.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(section.getByTestId("current-ai-connection")).toHaveText(
    "Compte ChatGPT",
  );
  expect(reads).toBeGreaterThan(failedReads);
  await expect(testConnection).toBeEnabled();
  await expect(section.getByRole("status")).toBeEmpty();
  await expect(
    section.getByRole("button", { name: "Réessayer", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("frenchprep:ai-provider")),
  ).toBeNull();
  expect(
    await (await page.request.get("/api/settings/ai-provider")).json(),
  ).toEqual({
    provider: "codex-cli",
  });
});

test("desktop review captures show test results, failed tests and failed reads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await page.request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "codex-cli" },
  });
  await page.route("**/api/settings/ai-provider/test", (route) =>
    route.fulfill({
      json: {
        provider: "codex-cli",
        ok: true,
        model: "review-model",
        timingMs: 1250,
      },
    }),
  );
  await page.goto("/settings?tab=ai");
  await page.evaluate(() => {
    localStorage.setItem("frenchprep:sidebar-hidden", "true");
    window.dispatchEvent(new Event("frenchprep:menu-layout"));
  });
  await expect(page.locator("html")).toHaveAttribute(
    "data-sidebar-hidden",
    "true",
  );
  const section = page.getByRole("region", { name: "Connexion IA actuelle" });
  async function capture(state: "test-result" | "failed-test" | "failed-read") {
    for (const theme of ["light", "dark"] as const) {
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value;
      }, theme);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(700);
      // The message must be at least as readable as the help text above it.
      const colours = await section.evaluate((element) => {
        const result = element.querySelector('[role="status"]')!;
        const help = result.previousElementSibling!;
        return {
          result: getComputedStyle(result).color,
          help: getComputedStyle(help).color,
        };
      });
      const luminance = (colour: string) => {
        const channels = colour
          .match(/[\d.]+/g)!
          .slice(0, 3)
          .map(Number)
          .map((value) => {
            const s = value / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
        return (
          channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
        );
      };
      if (theme === "dark")
        expect(luminance(colours.result)).toBeGreaterThanOrEqual(
          luminance(colours.help),
        );
      await section.screenshot({
        path: `private/docs/overhaul/REVIEW/fixes-connection-${state}-${theme}.png`,
        animations: "disabled",
      });
    }
  }

  await section
    .getByRole("button", { name: "Tester la connexion", exact: true })
    .click();
  await expect(section.getByRole("status")).toHaveText("Connexion confirmée.");
  await expect(section.getByText(/Connexion confirmée/)).toHaveCount(1);
  await capture("test-result");

  const change = section.getByRole("button", { name: "Changer", exact: true });
  await change.click();
  const choices = section.getByRole("group", {
    name: "Connexion IA",
    exact: true,
  });
  await expect(choices.getByRole("button")).toHaveCount(6);
  await expect(
    choices.getByRole("button", {
      name: "Compte ChatGPT · Codex CLI",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await change.click();

  await section.getByText("Diagnostic", { exact: true }).click();
  await expect(
    section.getByText("review-model", { exact: true }),
  ).toBeVisible();
  await expect(section.getByText("1.3 s", { exact: true })).toBeVisible();
  await section.getByText("Diagnostic", { exact: true }).click();
  await page.route("**/api/settings/ai-provider/test", (route) =>
    route.fulfill({
      status: 400,
      json: { error: "Reconnectez votre compte, puis réessayez le test." },
    }),
  );
  await section
    .getByRole("button", { name: "Tester la connexion", exact: true })
    .click();
  await expect(section.getByRole("status")).toHaveText(
    "Échec du test de connexion : Reconnectez votre compte, puis réessayez le test.",
  );
  await expect(section.getByTestId("current-ai-connection")).toHaveText(
    "Compte ChatGPT",
  );
  await capture("failed-test");

  await page.route("**/api/settings/ai-provider", (route) =>
    route.fulfill({ status: 500, json: { error: "offline" } }),
  );
  await page.reload();
  await expect(section.getByTestId("current-ai-connection")).toHaveText(
    "Connexion indisponible",
  );
  await expect(section.getByRole("status")).toContainText(
    "Impossible de lire ou d’enregistrer",
  );
  await expect(
    section.getByRole("button", { name: "Réessayer", exact: true }),
  ).toBeEnabled();
  await expect(
    section.getByRole("button", { name: "Tester la connexion", exact: true }),
  ).toBeDisabled();
  await expect(section).not.toContainText("Enregistré sur le serveur");
  await capture("failed-read");
});
