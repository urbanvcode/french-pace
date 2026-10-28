import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

test.beforeEach(async ({ page }) => {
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
    create: { id: "sample-city", title: "Sample city", sourceType: "text", rawText: "Depuis septembre, une petite ville québécoise expérimente la gratuité des autobus le samedi." },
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
  await page.addInitScript(() => {
    if (!localStorage.getItem("frenchprep:test-provider-migrated")) {
      localStorage.setItem("frenchprep:ai-provider", "manual");
      localStorage.setItem("frenchprep:test-provider-migrated", "1");
    }
  });
  await page.route("**/api/providers", (route) =>
    route.fulfill({
      json: [
        { id: "manual", configured: true },
        { id: "codex-cli", configured: true },
      ],
    }),
  );
  await page.goto("/settings?tab=ai");
  const connections = page.getByRole("region", {
    name: "Connexion IA par défaut",
  });
  const account = connections.getByRole("button", {
    name: "Compte ChatGPT · Codex CLI",
    exact: true,
  });
  await expect(account).toHaveAttribute("aria-pressed", "true");
  await expect(connections.getByRole("button")).toHaveCount(6);
  await expect(page.getByText("Manual", { exact: true })).toHaveCount(0);
  await expect(
    connections.getByText(/Mon compte web|Échange manuel|Copier-coller/),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("frenchprep:ai-provider")),
  ).toBe("codex-cli");
  await page.reload();
  await expect(account).toHaveAttribute("aria-pressed", "true");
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
    .getByRole("button", { name: "Écriture libre", exact: true })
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
