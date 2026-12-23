// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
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
  request,
}) => {
  // The server setting is authoritative; set it explicitly rather than via localStorage.
  const setting = await request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "codex-cli" },
  });
  expect(setting.ok()).toBe(true);
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "codex-cli", configured: true }] }),
  );
  const entries: {
    id: string;
    text: string;
    date: string;
    result: typeof result;
  }[] = [];
  await page.route("**/api/writing/free", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { items: entries } });
    const body = route.request().postDataJSON();
    expect(body.provider).toBe("codex-cli");
    entries.push({
      id: "free-one",
      text: body.userText,
      date: "2026-10-21",
      result,
    });
    return route.fulfill({ json: { id: "free-one", result } });
  });
  await page.route("**/api/text-workspace/history?**", (route) =>
    route.fulfill({
      json: {
        items: entries.map((entry) => ({
          id: entry.id,
          title: entry.text,
          mode: "writing",
          status: entry.result.estimatedCefr,
          date: entry.date,
        })),
        total: entries.length,
      },
    }),
  );
  await page.route("**/api/writing/free/free-one", (route) =>
    route.fulfill({ json: entries[0] }),
  );
  await page.goto("/text-analysis");
  await page
    .getByRole("tab", { name: "Écriture libre", exact: true })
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
    .getByRole("tab", { name: "Comprendre un texte", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Texte français à analyser" }),
  ).toBeVisible();
  await page
    .getByRole("tab", { name: "Écriture libre", exact: true })
    .click();
  await expect(editor).toHaveValue("Je suis aller au marché.");
  await page.reload();
  await page
    .getByRole("tab", { name: "Écriture libre", exact: true })
    .click();
  await expect(editor).toHaveValue("Je suis aller au marché.");
  await page
    .getByRole("button", { name: "Évaluer mon texte", exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: /niveau estimé A2$/ }),
  ).toBeVisible();
  const report = page.getByRole("complementary", { name: "Votre bilan" });
  await report.getByRole("button", { name: "Conseils", exact: true }).click();
  await expect(report.getByRole("heading", { name: "Votre intention" })).toBeVisible();
  await expect(page.getByText("Ancien barème", { exact: true })).toHaveCount(0);
  await page
    .getByRole("button", { name: "Afficher ou masquer l’historique" })
    .click();
  const history = page.getByRole("dialog", { name: "Historique des textes" });
  await expect(history).toBeVisible();
  await expect(
    history.getByRole("searchbox", { name: "Rechercher dans l’historique" }),
  ).toBeFocused();
  await history
    .getByRole("button", { name: /Je suis aller au marché/ })
    .click();
  await expect(history).toHaveCount(0);
  await expect(page).toHaveURL(/mode=writing&submission=free-one/);
  await expect(editor).toHaveValue("Je suis aller au marché.");
  await page.screenshot({
    path: "test-results/free-writing-desktop.png",
    fullPage: true,
  });
  await report.getByRole("button", { name: "Mieux dit", exact: true }).click();
  await page
    .getByRole("button", { name: "Partir de ce texte" })
    .click();
  await expect(editor).toHaveValue(result.rewrite);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: "test-results/free-writing-mobile.png",
    fullPage: true,
  });
});
test("activities open first and revision contains its own history", async ({
  page,
}) => {
  // 12.15: the two views and Révision's two parts are the shared Tabs.
  await page.goto("/flashcards");
  await expect(
    page.getByRole("tablist", { name: "Activités et révision" }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Activités", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("tablist", { name: "Séances de révision" }),
  ).toHaveCount(0);
  await page.getByRole("tab", { name: "Révision", exact: true }).click();
  await expect(
    page.getByRole("tablist", { name: "Séances de révision" }),
  ).toBeVisible();
  await page
    .getByRole("tab", { name: /Historique/ })
    .filter({ visible: true })
    .first()
    .click();
  await expect(
    page.getByRole("tab", { name: "Révision", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
});
