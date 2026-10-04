import { test, expect } from "@playwright/test";

test("dictionary preview words create and open a full collection card", async ({
  page,
}) => {
  let creation: Record<string, unknown> | undefined;
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/vocabulary/search*", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { word: null } });
    const body = route.request().postDataJSON();
    if (body.requireFullDetails) {
      creation = body;
      return route.fulfill({
        json: {
          word: {
            id: "word-popup-test",
            french: "égale",
            english: "equal",
            cefrLevel: "A2",
            definitionFrench: "Qui a la même valeur.",
            detailsJson: null,
          },
        },
      });
    }
    return route.fulfill({
      json: {
        preview: {
          french: "à mi-chemin",
          english: "halfway",
          cefrLevel: "B1",
          definitionFrench: "À distance égale entre deux points.",
          examples: [
            { french: "Nous sommes à mi-chemin.", english: "We are halfway." },
          ],
        },
      },
    });
  });
  await page.goto("/vocabulary?mode=dictionary");
  await page
    .getByRole("textbox", { name: "Mot à chercher", exact: true })
    .fill("à mi-chemin");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await page
    .locator("dialog .interactive-word")
    .filter({ hasText: /^égale$/ })
    .click();
  const menu = page.getByRole("dialog", { name: "Actions pour égale" });
  await menu.getByRole("button", { name: "Ajouter à ma collection" }).click();
  await expect(page.locator("#lexical-word-title")).toHaveText("égale");
  expect(creation?.query).toBe("égale");
  expect(creation?.requireFullDetails).toBe(true);
  expect(creation?.contextSentence).toBeUndefined();
});
