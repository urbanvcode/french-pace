// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";

/** 12.1: the creator asks one question at a time; Continuer keeps each default up to the recap. */
async function toRecap(page: Page) {
  const recap = page.getByRole("list", { name: "Résumé de vos choix" });
  for (let i = 0; i < 9 && !(await recap.isVisible()); i++) {
    await page.getByRole("button", { name: "Continuer", exact: true }).click();
    await page.waitForTimeout(450);
  }
  await expect(recap).toBeVisible();
  return recap;
}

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
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "reading" } })));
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
  const question = page.locator("[data-question] h3").last();
  await expect(question).toHaveText("D’où part la séance ?");
  await page.getByRole("button", { name: /^Créé pour vous/ }).click();
  await page.getByRole("button", { name: /^Format examen/ }).click();
  await page.getByRole("button", { name: /^Série mixte/ }).click();
  await expect(question).toHaveText("Quel niveau d’entraînement ?");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  // The planner's subject is offered as the theme; « Surprise » leaves it out.
  await expect(page.getByLabel("Votre thème")).toHaveValue("L’intelligence artificielle à l’école");
  await page.getByRole("button", { name: /^Surprise/ }).click();
  const recap = await toRecap(page);
  await expect(recap.locator("li").filter({ hasText: "Thème" })).toContainText("Surprise");
  await expect(page.getByLabel(/Objectif de votre programme/)).toHaveValue(/Relevez les craintes/);
  await expect(page.getByText(/Cet objectif sera adapté au format choisi/)).toBeVisible();
  await page.getByRole("button", { name: "Créer la séance", exact: true }).click();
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
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "reading" } })));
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
  const recap = await toRecap(page);
  await expect(recap.locator("li").filter({ hasText: "Thème" })).toContainText("L’intelligence artificielle à l’école");
  await page.getByRole("button", { name: "Créer la séance", exact: true }).click();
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
  await page.getByRole("button", { name: "Créer la séance", exact: true }).click();
  await expect(
    page.getByText(/Questions vérifiées : 3\/20 · unités de lecture : 3\/15/),
  ).toBeVisible();
  expect(configs[2].draftId).toBe("test-reading-draft");
});
