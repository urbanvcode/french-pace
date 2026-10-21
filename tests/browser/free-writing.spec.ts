import { test, expect } from "@playwright/test";
const result = {
  estimatedCefr: "A2",
  estimatedNclc: 4,
  scoreGrammar: 65,
  scoreVocabulary: 75,
  scoreCoherence: 80,
  taskAchievement: "Le message est clair.",
  summary: "Le sens est clair, revoyez le participe passé.",
  connectorAudit: "Aucun connecteur nécessaire.",
  nextSteps: ["Accordez le participe avec être."],
  rewrite: "Je suis allé au marché.",
  levelEvidence: "Cette phrase courte ne permet qu’une estimation provisoire.",
  corrections: [
    {
      original: "suis aller",
      corrected: "suis allé",
      explanation: "Être demande ici le participe passé.",
      kind: "error",
    },
  ],
};
test("free writing preserves drafts, inserts accents and shows tailored feedback and history", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:ai-provider", "manual"),
  );
  const entries: unknown[] = [];
  await page.route("**/api/writing/free", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { items: entries } });
    const body = route.request().postDataJSON();
    if (!body.response)
      return route.fulfill({
        json: { prompt: "Évaluez cette écriture libre." },
      });
    entries.push({
      id: "free-one",
      text: body.userText,
      date: "2026-10-21",
      result,
    });
    return route.fulfill({ json: { id: "free-one", result } });
  });
  await page.goto("/text-analysis");
  await page
    .getByRole("button", { name: "Écriture libre", exact: true })
    .click();
  const editor = page.getByRole("textbox", {
    name: "Votre texte libre en français",
  });
  await editor.fill("Je suis aller au march");
  await editor.press("End");
  await page
    .getByRole("button", { name: "Insérer é", exact: true })
    .filter({ visible: true })
    .click();
  await expect(editor).toHaveValue("Je suis aller au marché");
  await editor.fill("Je suis aller au marché.");
  await page
    .getByRole("button", { name: "Comprendre un texte", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Texte français à analyser" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Écriture libre", exact: true })
    .click();
  await expect(editor).toHaveValue("Je suis aller au marché.");
  await page.reload();
  await page
    .getByRole("button", { name: "Écriture libre", exact: true })
    .click();
  await expect(editor).toHaveValue("Je suis aller au marché.");
  await page
    .getByRole("button", { name: "Évaluer mon texte", exact: true })
    .click();
  await page
    .getByPlaceholder('{ "cefrLevel": ... }')
    .fill(JSON.stringify(result));
  await page
    .getByRole("button", { name: "Valider le bilan", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Niveau estimé A2" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Clarté de votre intention" }),
  ).toBeVisible();
  await expect(page.getByText("Ancien barème", { exact: true })).toHaveCount(0);
  await page.screenshot({
    path: "test-results/free-writing-desktop.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Version améliorée" }).click();
  await page
    .getByRole("button", { name: "Retravailler cette version" })
    .click();
  await expect(editor).toHaveValue(result.rewrite);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/free-writing-mobile.png",
    fullPage: true,
  });
});
test("activities open first and revision contains its own history", async ({
  page,
}) => {
  await page.goto("/flashcards");
  await expect(
    page.getByRole("heading", { name: "Activités & révision", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Activités du jour", exact: true }),
  ).toHaveClass(/active/);
  await expect(
    page.getByRole("navigation", { name: "Séances de révision" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Révision", exact: true }).click();
  await expect(
    page.getByRole("navigation", { name: "Séances de révision" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Historique/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Révision", exact: true }),
  ).toHaveClass(/active/);
});
