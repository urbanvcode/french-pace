// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { segmentAnalysis } from "../../src/lib/text-analysis";
import { analysisSentence } from "../fixtures/text-analysis";

test("text studio shares drafts, history controls, pagination and deletion across both modes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.addInitScript(() =>
    localStorage.setItem("frenchprep:sidebar-hidden", "true"),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "manual", configured: true }] }),
  );
  const result = {
    estimatedCefr: "B1",
    estimatedNclc: 5,
    scoreGrammar: 75,
    scoreVocabulary: 85,
    scoreCoherence: 80,
    taskAchievement: "Le message est clair.",
    summary: "Une progression claire et des idées bien reliées.",
    connectorAudit: "Les idées s’enchaînent clairement.",
    nextSteps: ["Variez les temps du récit."],
    rewrite: "Je lis un livre chaque soir.",
    levelEvidence: "Ce court texte donne une estimation indicative.",
    corrections: [],
  };
  const source = "Je lis un livre.";
  const sources = segmentAnalysis(source);
  const record = {
    id: "reading-one",
    requestId: "reading-one",
    title: "Une lecture quotidienne",
    source,
    provider: "manual",
    status: "complete",
    error: null,
    vocabularyJobId: null,
    createdAt: "2026-11-01T09:00:00.000Z",
    chunks: [
      {
        id: "c",
        position: 0,
        kind: "passage",
        sourceJson: JSON.stringify(sources),
        resultJson: JSON.stringify({
          sentences: sources.map(analysisSentence),
        }),
      },
    ],
  };
  let items = [
    {
      id: record.id,
      title: record.title,
      mode: "reading",
      status: "complete",
      date: record.createdAt,
    },
    ...Array.from({ length: 22 }, (_, i) => ({
      id: `writing-${i}`,
      title: `Promenade au musée ${i}`,
      mode: "writing",
      status: "B1",
      date: "2026-10-31T08:00:00.000Z",
    })),
  ];
  await page.route("**/api/text-workspace/history?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const filtered = items.filter(
      (item) =>
        (params.get("mode") === "all" || item.mode === params.get("mode")) &&
        item.title
          .toLowerCase()
          .includes((params.get("q") || "").toLowerCase()),
    );
    const offset = (Number(params.get("page")) - 1) * 20;
    return route.fulfill({
      json: {
        items: filtered.slice(offset, offset + 20),
        total: filtered.length,
      },
    });
  });
  await page.route("**/api/text-analysis/reading-one", async (route) => {
    if (route.request().method() === "DELETE")
      items = items.filter((item) => item.id !== record.id);
    return route.fulfill({
      json: route.request().method() === "DELETE" ? { ok: true } : record,
    });
  });
  await page.route("**/api/writing/free/writing-*", (route) =>
    route.fulfill({
      json: {
        id: new URL(route.request().url()).pathname.split("/").at(-1),
        text: "Mon ancien texte enregistré.",
        result,
      },
    }),
  );
  await page.route("**/api/writing/submissions/writing-*", async (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1);
    items = items.filter((item) => item.id !== id);
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/text-analysis");
  const reading = page.getByRole("textbox", {
    name: "Texte français à analyser",
  });
  const writing = page.getByRole("textbox", {
    name: "Votre texte libre en français",
  });
  const readingDraft =
    "Nous avons passé la journée au musée. Les œuvres racontent des histoires de différents pays. Après la visite, nous avons partagé nos impressions autour d’un café.";
  await expect(reading).toBeEnabled();
  await reading.fill(readingDraft);
  await page
    .getByRole("button", { name: "Passer à l’écriture" })
    .click();
  await expect(writing).toHaveValue(readingDraft);
  await writing.fill("Un brouillon personnel à conserver.");
  await page
    .getByRole("tab", { name: "Comprendre un texte", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Passer à l’écriture" })
    .click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "Remplacer le brouillon d’écriture",
  );
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(reading).toBeVisible();
  await page.mouse.move(1400, 50);
  await page.screenshot({
    path: "test-results/text-studio-editor-desktop.png",
    fullPage: true,
  });

  const historyButton = page.getByRole("button", {
    name: "Afficher ou masquer l’historique",
  });
  await historyButton.click();
  let library = page.getByRole("dialog", { name: "Historique des textes" });
  await expect(library.getByText("23 textes", { exact: true })).toBeVisible();
  await library.getByRole("button", { name: "Page suivante" }).click();
  await expect(
    library.getByRole("button", { name: /Promenade au musée 21/ }),
  ).toBeVisible();
  await library.getByRole("button", { name: "Page précédente" }).click();
  await library
    .getByRole("tab", { name: "Compréhension", exact: true })
    .click();
  await expect(library.getByText("1 texte", { exact: true })).toBeVisible();
  await library
    .getByRole("button", { name: /Une lecture quotidienne/ })
    .click();
  await expect(page).toHaveURL(/id=reading-one/);
  await expect(
    page.getByRole("heading", { name: "Une lecture quotidienne" }),
  ).toBeVisible();
  await historyButton.click();
  await library
    .getByRole("button", { name: "Supprimer cette analyse" })
    .click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(reading).toBeVisible();
  // 12.17: the history stays open after a delete, so tidying goes on in place.
  library = page.getByRole("dialog", { name: "Historique des textes" });
  await library.getByRole("tab", { name: "Écriture", exact: true }).click();
  await library.getByRole("searchbox").fill("musée 21");
  await expect(library.getByText("1 texte", { exact: true })).toBeVisible();
  await page.screenshot({
    path: "test-results/text-studio-history-desktop.png",
    fullPage: true,
  });
  await library.getByRole("button", { name: /Promenade au musée 21/ }).click();
  await expect(page).toHaveURL(/mode=writing&submission=writing-21/);
  await expect(writing).toHaveValue("Un brouillon personnel à conserver.");
  await expect(
    page.getByRole("heading", { name: "Niveau estimé B1" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Niveau estimé B1" }),
  ).toBeVisible();
  await expect(writing).toHaveValue("Un brouillon personnel à conserver.");
  await page.evaluate(() =>
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme: "dark", accent: "green" }),
    ),
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("heading", { name: "Niveau estimé B1" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/text-studio-writing-dark.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await historyButton.click();
  await expect(library).toBeVisible();
  await page.screenshot({
    path: "test-results/text-studio-history-mobile.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(library).toHaveCount(0);
  await expect(historyButton).toBeFocused();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "test-results/text-studio-writing-mobile-dark.png",
    fullPage: true,
  });
  await historyButton.click();
  await library.getByRole("tab", { name: "Écriture", exact: true }).click();
  await library.getByRole("searchbox").fill("musée 21");
  await expect(library.getByText("1 texte", { exact: true })).toBeVisible();
  await library.getByRole("button", { name: "Supprimer cet écrit" }).click();
  await page.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Niveau estimé B1" }),
  ).toHaveCount(0);
  await expect(writing).toHaveValue("Un brouillon personnel à conserver.");
});
