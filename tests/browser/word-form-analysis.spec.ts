// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("tenons uses its source-backed infinitive and present tense in context", async ({
  request,
}) => {
  const response = await request.get("/api/vocabulary/search", {
    params: {
      query: "tenons",
      context: "Nous tenons à vous proposer un parcours adapté.",
    },
  });
  expect(response.ok()).toBe(true);
  const result = await response.json();
  expect(result.formAnalysis.canonical).toBe("tenir");
  expect(result.formAnalysis.kind).toBe("inflection");
  expect(result.formAnalysis.label).toContain("indicatif présent");
  expect(result.word?.french).not.toBe("retenir");
});

test("small and full cards explain the clicked conjugation consistently", async ({
  page,
}) => {
  const formAnalysis = {
    form: "tenons",
    canonical: "tenir",
    partOfSpeech: "verbe",
    label: "indicatif présent · 1re personne du pluriel",
    kind: "inflection",
  };
  const word = {
    id: "tenir-test",
    french: "tenir",
    english: "to hold",
    cefrLevel: "A2",
    partOfSpeech: "verbe",
    definitionFrench: "Garder quelque chose en main.",
    detailsJson: null,
  };
  await page.route("**/api/vocabulary/search?**", (route) =>
    route.fulfill({ json: { word, formAnalysis, matches: [] } }),
  );
  await page.route("**/api/vocabulary/tenir-test", (route) =>
    route.fulfill({ json: { word, details: null } }),
  );
  await page.route("**/api/vocabulary/lists?**", (route) =>
    route.fulfill({ json: { lists: [] } }),
  );
  await page.goto("/grammar/cmuwi4oma000pk6v45gpakjby");
  await expect(
    page.getByRole("tab", { name: "La règle", exact: true }),
  ).toBeEnabled();
  await page.locator("#regle .interactive-word").first().click();
  const small = page.locator(".global-word-menu");
  const analysis = small.getByLabel("Analyse de la forme cliquée");
  await expect(small.locator(".word-popover-title")).toHaveText("tenons");
  await expect(analysis).toContainText("Infinitif : tenir");
  await expect(analysis).toContainText("avec nous");
  await expect(analysis).not.toContainText("apparenté");
  await expect(small.locator(".word-popover-translation")).toContainText(
    "hold",
  );
  await small
    .getByRole("button", { name: "Ouvrir la fiche", exact: true })
    .click();
  const full = page
    .locator(".lexical-modal")
    .getByLabel("Analyse de la forme cliquée");
  await expect(full).toContainText("tenons");
  await expect(full).toContainText("Infinitif : tenir");
  await expect(full).toContainText("avec nous");
  await page.screenshot({ path: "test-results/tenons-full-card.png" });
});
