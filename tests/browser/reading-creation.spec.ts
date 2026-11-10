import { test, expect } from "./fixtures";

test("changing a planner reading activity to exam format keeps its objective and makes theme opt-in", async ({
  page,
}) => {
  let config: any;
  await page.route("**/api/reading/exam/generate", (route) => {
    config = route.request().postDataJSON().config;
    return route.fulfill({
      json: {
        draftId: "optional-theme-draft",
        completed: 0,
        total: 15,
        prompt: "Test prompt",
      },
    });
  });
  await page.goto("/reading");
  // A click before the page has hydrated does nothing, so it is tried again, as the other creator specs do.
  await expect(async () => {
    await page.getByRole("button", { name: "Créer une lecture", exact: true }).first().click();
    await expect(page.locator(".lesson-creator")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:create-lesson", {
        detail: {
          skill: "reading",
          exam: "tef",
          step: 2,
          theme: "L’intelligence artificielle à l’école",
          instructions:
            "Lisez un dossier de Courrier International. Relevez les craintes formulées par les enseignants.",
        },
      }),
    ),
  );
  await expect(page.getByLabel("Consigne de votre programme")).toHaveValue(
    /Courrier International/,
  );
  await page.getByRole("button", { name: /^Format examen/ }).click();
  await page.getByRole("button", { name: /^Série mixte/ }).click();
  await expect(page.getByLabel(/Objectif de votre programme/)).toHaveValue(
    /Relevez les craintes/,
  );
  await expect(
    page.getByText(/Cet objectif sera adapté au format choisi/),
  ).toBeVisible();
  await expect(page.getByLabel(/Choisir un thème/)).toBeChecked();
  await page
    .getByText("Choisir un thème · facultatif", { exact: true })
    .click();
  await expect(page.getByLabel("Thème ou objectif personnalisé")).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(
    page.getByText("Sujet surprise · inventé librement à chaque création", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Créer la leçon", exact: true })
    .click();
  await expect(page.getByText(/Questions vérifiées : 0\/20/)).toBeVisible();
  expect(config.theme).toBe("");
  expect(config.scope).toBe("medium");
  expect(config.instructions).toContain("Relevez les craintes");
});

test("planner reading subject reaches generation and progress separates questions from units", async ({
  page,
}) => {
  const configs: any[] = [];
  await page.route("**/api/reading/exam/generate", async (route) => {
    const body = route.request().postDataJSON();
    configs.push(body);
    if (configs.length === 1)
      return route.fulfill({
        json: {
          draftId: "test-reading-draft",
          completed: 0,
          total: 15,
          next: true,
        },
      });
    if (configs.length === 2)
      return route.fulfill({
        status: 400,
        json: {
          error:
            "La réponse IA reste invalide après trois essais. Réessayez ce lot ; les unités déjà vérifiées sont conservées.",
        },
      });
    if (configs.length === 3)
      return route.fulfill({
        json: { draftId: "test-reading-draft", completed: 3, total: 15, next: true },
      });
    // Keep the following batch in progress so its counters stay on screen.
    await new Promise(() => {});
  });
  await page.goto("/reading");
  // A click before the page has hydrated does nothing, so it is tried again, as the other creator specs do.
  await expect(async () => {
    await page.getByRole("button", { name: "Créer une lecture", exact: true }).first().click();
    await expect(page.locator(".lesson-creator")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:create-lesson", {
        detail: {
          skill: "reading",
          exam: "tef",
          level: "B1",
          readingFormat: "exam",
          readingScope: "medium",
          step: 2,
          theme: "L’intelligence artificielle à l’école",
          instructions: "Comparer les usages pédagogiques.",
        },
      }),
    ),
  );
  await expect(page.getByLabel(/Choisir un thème/)).toBeChecked();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page
    .getByRole("button", { name: "Créer la leçon", exact: true })
    .click();
  await expect(
    page.getByText(/Questions vérifiées : 0\/20 · unités de lecture : 0\/15/),
  ).toBeVisible();
  await expect(
    page.getByText(/La réponse IA reste invalide après trois essais/),
  ).toBeVisible();
  expect(configs[0].config.theme).toBe("L’intelligence artificielle à l’école");
  expect(configs[0].config.instructions).toBe(
    "Comparer les usages pédagogiques.",
  );
  await page
    .getByRole("button", { name: "Créer la leçon", exact: true })
    .click();
  await expect(
    page.getByText(/Questions vérifiées : 3\/20 · unités de lecture : 3\/15/),
  ).toBeVisible();
  expect(configs[2].draftId).toBe("test-reading-draft");
});
