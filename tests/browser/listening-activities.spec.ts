// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
});

test("on-demand creation offers six listening tasks and submits the chosen type", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) =>
    route.fulfill({ json: { tasks: [] } }),
  );
  let submitted: Record<string, unknown> | undefined;
  await page.route("**/api/scheduled-activities/on-demand", (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({
      status: 400,
      json: { error: "Test de soumission" },
    });
  });
  await page.goto("/flashcards?tab=activities");
  await page
    .getByRole("button", {
      name: "Créer une activité pour aujourd’hui",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: /Écoute Écouter et comprendre/ })
    .click();
  await expect(
    dialog.getByRole("button", { name: /Reconstruire la chronologie/ }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: /Annonces et consignes/ }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: /Dictée courte/ }).click();
  await dialog
    .getByRole("button", { name: /Repérer les informations/ })
    .click();
  // Step 1 chooses the activity, step 2 sets the pace, then it is created.
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.locator('button[type="submit"]').click();
  await expect.poll(() => submitted?.listeningType).toBe("dictation");
  expect(submitted?.skill).toBe("listening");
  expect(submitted?.format).toBe("listening");
});

test("listening generator shows six objectives and document formats without a response-mode selector", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) =>
    route.fulfill({ json: { tasks: [] } }),
  );
  let submitted: Record<string, unknown> | undefined;
  await page.route("**/api/scheduled-activities/on-demand", (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({
      status: 400,
      json: { error: "Soumission vérifiée" },
    });
  });
  await page.goto("/flashcards?tab=activities");
  await page
    .getByRole("button", {
      name: "Créer une activité pour aujourd’hui",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Une activité pour aujourd’hui",
    exact: true,
  });
  await dialog
    .getByRole("button", { name: /Écoute Écouter et comprendre/ })
    .click();
  const objectives = dialog.getByRole("group", {
    name: "Type d’activité",
    exact: true,
  });
  await expect(objectives.getByRole("button")).toHaveCount(6);
  const buttons = await objectives.getByRole("button").evaluateAll((nodes) =>
    nodes.map((node) => ({
      width: node.getBoundingClientRect().width,
      top: node.getBoundingClientRect().top,
    })),
  );
  expect(buttons.every((button) => button.width > 200)).toBe(true);
  // Two objectives per row.
  expect(buttons[0].top).toBe(buttons[1].top);
  expect(buttons[2].top).toBeGreaterThan(buttons[0].top);
  const body = dialog.getByRole("region", {
    name: "Contenu de la fenêtre",
    exact: true,
  });
  expect(
    await body.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);
  await expect(
    dialog.getByRole("group", { name: "Format des réponses", exact: true }),
  ).toHaveCount(0);
  await dialog
    .getByRole("button", { name: /Reconstruire la chronologie/ })
    .click();
  await dialog
    .getByRole("button", { name: /Repérer les informations/ })
    .click();
  await dialog.screenshot({
    path: info.outputPath("listening-generator-roomy-desktop.png"),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await body.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);
  await dialog.screenshot({
    path: info.outputPath("listening-generator-roomy-mobile.png"),
  });
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Créer et commencer", exact: true })
    .click();
  await expect.poll(() => submitted?.skill).toBe("listening");
  expect(submitted?.listeningType).toBe("chronology");
});

test("listening objectives select independently, retain one choice and submit their complete combination", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) =>
    route.fulfill({ json: { tasks: [] } }),
  );
  let submitted: Record<string, unknown> | undefined;
  await page.route("**/api/scheduled-activities/on-demand", (route) => {
    submitted = route.request().postDataJSON();
    return route.fulfill({
      status: 400,
      json: { error: "Soumission vérifiée" },
    });
  });
  await page.goto("/flashcards?tab=activities");
  await page
    .getByRole("button", {
      name: "Créer une activité pour aujourd’hui",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: /Écoute Écouter et comprendre/ })
    .click();
  const details = dialog.getByRole("button", {
    name: /Repérer les informations/,
  });
  const comparison = dialog.getByRole("button", {
    name: /Comparer deux options/,
  });
  const inference = dialog.getByRole("button", {
    name: /Comprendre les intentions/,
  });
  await details.click();
  await expect(details).toHaveAttribute("aria-pressed", "true");
  await comparison.click();
  await inference.click();
  await expect(details).toHaveAttribute("aria-pressed", "true");
  await expect(comparison).toHaveAttribute("aria-pressed", "true");
  await expect(inference).toHaveAttribute("aria-pressed", "true");
  await inference.click();
  await expect(inference).toHaveAttribute("aria-pressed", "false");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Créer et commencer", exact: true })
    .click();
  await expect
    .poll(() => submitted?.listeningObjectives)
    .toEqual(["details", "comparison"]);
  expect(submitted?.listeningQuestionMode).toBe("mixed");
});
