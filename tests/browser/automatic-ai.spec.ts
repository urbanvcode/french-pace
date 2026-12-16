// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { preferredAutomaticProvider } from "../../src/lib/ai/automatic-providers";

test.beforeEach(async ({ page }) => {
  await db.practiceSession.deleteMany({ where: { id: "ai-provider-setting" } });
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: true },
      },
    }),
  );
});

test("saved-word restoration can miss the cache without generating or exporting a prompt", async ({
  request,
}) => {
  // The isolated database starts empty; the lookup needs its lesson.
  await db.lesson.upsert({
    where: { id: "sample-city" },
    update: {},
    create: {
      id: "sample-city",
      title: "Sample city",
      sourceType: "text",
      rawText:
        "Depuis septembre, une petite ville québécoise expérimente la gratuité des autobus le samedi.",
    },
  });
  const response = await request.post("/api/lookup", {
    data: {
      lessonId: "sample-city",
      french: "petite",
      context:
        "Depuis septembre, une petite ville québécoise expérimente la gratuité des autobus le samedi.",
      cacheOnly: true,
    },
  });
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ word: null, cached: false });
});

test("a retired manual choice migrates to a working account and survives refresh", async ({
  page,
}) => {
  const available = await (await page.request.get("/api/providers")).json();
  const expected = preferredAutomaticProvider(available, "manual");
  await page.addInitScript(() => {
    if (!localStorage.getItem("frenchprep:test-provider-migrated")) {
      localStorage.setItem("frenchprep:ai-provider", "manual");
      localStorage.setItem("frenchprep:test-provider-migrated", "1");
    }
  });
  await page.goto("/settings?tab=ai");
  const connections = page.getByRole("region", {
    name: "Connexion IA actuelle",
  });
  await expect(connections.getByTestId("current-ai-connection")).not.toHaveText(
    "Chargement…",
  );
  expect(
    await (await page.request.get("/api/settings/ai-provider")).json(),
  ).toEqual({ provider: expected });
  await connections
    .getByRole("button", { name: "Changer", exact: true })
    .click();
  const options = connections.getByRole("group", {
    name: "Connexion IA",
    exact: true,
  });
  await expect(options.getByRole("button")).toHaveCount(6);
  await expect(options.locator('button[aria-pressed="true"]')).toHaveCount(1);
  const confirmed = await connections
    .getByTestId("current-ai-connection")
    .textContent();
  await expect(page.getByText("Manual", { exact: true })).toHaveCount(0);
  await expect(
    connections.getByText(/Mon compte web|Échange manuel|Copier-coller/),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("frenchprep:ai-provider")),
  ).toBeNull();
  await page.reload();
  await expect(connections.getByTestId("current-ai-connection")).toHaveText(
    confirmed!,
  );
  expect(
    await (await page.request.get("/api/settings/ai-provider")).json(),
  ).toEqual({ provider: expected });
  await page.screenshot({
    path: test.info().outputPath("automatic-ai-connections.png"),
  });
});

test("an unusable provider response shows retry guidance without a JSON-entry workflow", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "codex-cli", configured: true }] }),
  );
  await page.route("**/api/writing/free", (route) =>
    route.fulfill({
      json:
        route.request().method() === "GET"
          ? { items: [] }
          : {
              prompt: "Private generation instructions must not be displayed.",
            },
    }),
  );
  await page.goto("/text-analysis?mode=writing");
  await page
    .getByRole("tab", { name: "Écriture libre", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Votre texte libre en français" })
    .fill("Je voudrais visiter ce quartier demain.");
  await page
    .getByRole("button", { name: "Évaluer mon texte", exact: true })
    .click();
  await expect(page.locator('.error[role="alert"]')).toContainText(
    "vérifiez votre connexion",
  );
  await expect(page.locator(".manual-box")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Copier la demande|Valider le bilan/ }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Private generation instructions must not be displayed.", {
      exact: true,
    }),
  ).toHaveCount(0);
});
