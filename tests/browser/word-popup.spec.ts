// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("dictionary preview words queue cards without trapping the preview dialog", async ({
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
  let jobs: {
    id: string;
    word: string;
    status: string;
    createdAt: string;
    saved: { id: string; french: string };
  }[] = [];
  await page.route("**/api/vocabulary/queue", (route) => {
    if (route.request().method() === "POST") {
      creation = route.request().postDataJSON();
      const job = {
        id: "preview-queue-job",
        word: String(creation!.query),
        status: "completed",
        createdAt: new Date().toISOString(),
        saved: { id: "word-popup-test", french: "égale" },
      };
      jobs = [job];
      return route.fulfill({ json: { job } });
    }
    return route.fulfill({ json: { jobs } });
  });
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: jobs,
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.goto("/vocabulary?mode=dictionary");
  await page
    .getByRole("searchbox", { name: "Mot à chercher", exact: true })
    .fill("à mi-chemin");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await page
    .locator("dialog .interactive-word")
    .filter({ hasText: /^égale$/ })
    .click();
  const menu = page.getByRole("dialog", { name: "Actions pour égale" });
  await menu.getByRole("button", { name: "Ajouter à ma collection" }).click();
  await expect(menu).toBeVisible();
  const queue = page.getByRole("region", { name: "File des générations IA" });
  await queue.getByRole("button", { name: "Afficher la file" }).click();
  // Finished generations sit in the collapsed "Terminées" group.
  await queue.locator("summary").filter({ hasText: "Terminées" }).click();
  await expect(
    queue.getByRole("link", { name: "Ouvrir égale" }),
  ).toHaveAttribute("href", /open=word-popup-test/);
  expect(creation?.query).toBe("égale");
  expect(creation?.provider).toBeTruthy();
  expect(creation?.contextSentence).toContain("À distance égale");
});
