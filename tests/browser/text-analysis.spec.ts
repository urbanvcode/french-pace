// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import { segmentAnalysis } from "../../src/lib/text-analysis";
import { analysisSentence } from "../fixtures/text-analysis";

test("text analysis explores words, sentences and both languages with persistent history", async ({
  page,
}) => {
  const sources = segmentAnalysis("Je lis un livre.\n\nJe lis encore."),
    rows = sources.map(analysisSentence);
  const record = {
    id: "analysis-fixture",
    requestId: "fixture",
    title: "Une lecture quotidienne",
    source: "Je lis un livre.\n\nJe lis encore.",
    provider: "gemini",
    status: "complete",
    error: null,
    vocabularyJobId: null,
    createdAt: "2026-10-13T10:00:00.000Z",
    chunks: [
      {
        id: "chunk",
        position: 0,
        kind: "passage",
        sourceJson: JSON.stringify(sources),
        resultJson: JSON.stringify({ sentences: rows }),
      },
      {
        id: "summary",
        position: 1,
        kind: "summary",
        sourceJson: "[]",
        resultJson: JSON.stringify({
          title: "Une lecture quotidienne",
          translation: "I read a book.\n\nI read again.",
          meaning: {
            fr: "Une personne lit et recommence.",
            en: "Someone reads and reads again.",
          },
        }),
      },
    ],
  };
  let requests = 0,
    cardRequests = 0,
    deleted = false;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/vocabulary/search?**", (route) =>
    route.fulfill({ json: { word: null, matches: [], formAnalysis: null } }),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/text-analysis**", async (route) => {
    const url = new URL(route.request().url()),
      method = route.request().method();
    if (url.pathname === "/api/text-analysis/word")
      return route.fulfill({
        json:
          method === "GET"
            ? {
                gloss: {
                  french: "lecture",
                  english: "reading",
                  explanation: "Le fait de lire.",
                  pronunciationSimple: "lek-toor",
                },
              }
            : {
                french: "lecture",
                english: "reading",
                explanation: "Le fait de lire.",
                pronunciationSimple: "lek-toor",
              },
      });
    if (url.pathname.endsWith("/advance")) {
      requests++;
      return route.fulfill({ json: record });
    }
    if (url.pathname.endsWith("/vocabulary")) {
      cardRequests++;
      const b = route.request().postDataJSON();
      return route.fulfill({
        json:
          b.action === "preview"
            ? { total: 1, generate: 1 }
            : {
                jobId: "cards",
                ready: true,
                total: 1,
                completed: 1,
                skipped: 0,
                failed: 0,
                failures: [],
              },
      });
    }
    if (method === "DELETE") {
      deleted = true;
      return route.fulfill({ json: { success: true } });
    }
    if (method === "PATCH") {
      const b = route.request().postDataJSON();
      if (b.title) record.title = b.title;
      return route.fulfill({ json: record });
    }
    if (url.pathname === "/api/text-analysis" && method === "POST")
      return route.fulfill({
        json: {
          ...record,
          status: "paused",
          chunks: record.chunks.map((c) => ({ ...c, resultJson: null })),
        },
      });
    if (url.pathname === "/api/text-analysis")
      return route.fulfill({
        json: {
          items: deleted ? [] : [record],
          total: deleted ? 0 : 1,
          page: 1,
        },
      });
    return route.fulfill({ json: record });
  });
  await page.route("**/api/text-workspace/history?**", (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: record.id,
            title: record.title,
            mode: "reading",
            status: record.status,
            date: record.createdAt,
          },
        ],
        total: 1,
      },
    }),
  );
  await page.goto("/text-analysis");
  await expect(
    page.getByRole("link", { name: "Analyse de texte" }),
  ).toBeVisible();
  await whenHydrated(page.locator("h1 .interactive-word"));
  await page.locator("h1 .interactive-word").first().hover();
  await expect(page.locator(".interactive-word-hover-tooltip")).toBeVisible();
  await page.locator("h1 .interactive-word").first().click();
  await expect(
    page.getByRole("dialog", { name: "Actions pour Que" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await page
    .getByRole("textbox", { name: "Texte français à analyser" })
    .fill(record.source);
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "Texte français à analyser" }),
  ).toHaveValue(record.source);
  await page
    .getByRole("button", { name: "Analyser le texte", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Une lecture quotidienne" }).last(),
  ).toBeVisible();
  await expect(
    page.getByText("Someone reads and reads again.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Afficher ou masquer l’historique",
      exact: true,
    })
    .click();
  const history = page.getByRole("dialog", { name: "Historique des textes" });
  await expect(history).toBeVisible();
  await expect(history).not.toContainText(record.source);
  await expect(
    history.getByRole("searchbox", { name: "Rechercher dans l’historique" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(history).toHaveCount(0);
  expect(requests).toBe(1);
  expect(cardRequests).toBe(0);
  await expect(page.locator(".analysis-word-popup")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Explorer le paragraphe 1", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "L’idée principale" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Traduction", exact: true }).click();
  await expect(
    page.locator('[aria-label="Détail de l’analyse"] [lang="en"]').first(),
  ).toBeVisible();
  await page
    .locator('[aria-label="Détail de l’analyse"] [lang="en"] .interactive-word')
    .first()
    .click();
  await expect(page.locator(".tutor-word-menu")).toContainText("lecture");
  await page.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await page.getByRole("tab", { name: "Aide en français", exact: true }).click();
  await expect(page.getByText("Une personne lit et recommence.")).toBeVisible();
  await page
    .getByRole("button", { name: "Surligner : Vocabulaire", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Surligner : Vocabulaire", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("tab", { name: "À retenir", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByText("Chaque mot en contexte", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Vocabulaire à retenir/ }).click();
  await page
    .getByRole("button", { name: "Ajouter lire", exact: true })
    .last()
    .click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "1 fiches complètes",
  );
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByText("1/1", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Renommer", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Titre de l’analyse" })
    .fill("Mon passage");
  await page.getByRole("button", { name: "Enregistrer le titre" }).click();
  await expect(
    page.getByRole("heading", { name: "Mon passage" }).last(),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Mon passage" }).last(),
  ).toBeVisible();
  expect(requests).toBe(1);
  await page
    .getByRole("button", { name: "Explorer le paragraphe 1", exact: true })
    .click();
  await page.screenshot({
    path: "test-results/text-analysis-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/text-analysis-mobile.png",
    fullPage: true,
  });
  await page.evaluate(() => {
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ theme: "dark", accent: "green" }),
    );
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: "test-results/text-analysis-dark.png",
    fullPage: true,
  });
  expect(await page.locator("main [title]").count()).toBe(0);
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "Les mots ajoutés au vocabulaire sont conservés",
  );
  await page.getByRole("button", { name: "Confirmer", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Texte français à analyser" }),
  ).toBeVisible();
  expect(deleted).toBe(true);
  expect(errors).toEqual([]);
});

test("reopening a running analysis follows saved progress without starting a duplicate request", async ({
  page,
}) => {
  const sources = segmentAnalysis("Je lis un livre.");
  const row = analysisSentence(sources[0]);
  let finished = false,
    advances = 0;
  const base = {
    id: "running-fixture",
    title: "Lecture",
    source: sources[0].text,
    provider: "gemini",
    error: null,
    vocabularyJobId: null,
    createdAt: "2026-10-13T10:00:00.000Z",
  };
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/text-analysis**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/advance")) {
      advances++;
      return route.fulfill({
        status: 409,
        json: { error: "Duplicate request" },
      });
    }
    if (url.pathname === "/api/text-analysis")
      return route.fulfill({ json: { items: [], total: 0, page: 1 } });
    const complete = finished;
    return route.fulfill({
      json: {
        ...base,
        status: complete ? "complete" : "processing",
        chunks: [
          {
            id: "c",
            position: 0,
            kind: "passage",
            sourceJson: JSON.stringify(sources),
            resultJson: complete ? JSON.stringify({ sentences: [row] }) : null,
          },
        ],
      },
    });
  });
  await page.goto("/text-analysis?id=running-fixture");
  await expect(
    page.getByRole("button", { name: "Arrêter l’analyse", exact: true }),
  ).toBeVisible();
  finished = true;
  await expect(
    page.getByRole("heading", { name: "L’idée principale" }),
  ).toBeVisible({ timeout: 10000 });
  await expect(
    page.getByRole("button", { name: "Reprendre l’analyse", exact: true }),
  ).toHaveCount(0);
  expect(advances).toBe(0);
});

test("French learning labels open a single formatted lesson and all filter text is clickable", async ({
  page,
}) => {
  const source =
    "Ce projet nous apporterait des avantages, car les vélos seraient protégés.";
  const sources = segmentAnalysis(source);
  const row = analysisSentence(sources[0]);
  const expression = "des avantages";
  const expressionStart = source.indexOf(expression);
  row.features.push({
    category: "expressions",
    title: { fr: "Des avantages", en: "Advantages" },
    explanation: {
      fr: "Ce groupe décrit les bénéfices du projet.",
      en: "This phrase describes the project's benefits.",
    },
    anchors: [
      {
        start: expressionStart,
        end: expressionStart + expression.length,
        text: expression,
      },
    ],
    vocabulary: {
      ...row.words.find((word) => word.text === "avantages")!,
      lemma: expression,
      text: expression,
      start: expressionStart,
      end: expressionStart + expression.length,
    },
  });
  row.features.push({
    category: "connectors",
    title: { fr: "La cause avec car", en: "Cause introduced by car" },
    explanation: {
      fr: "« car » introduit la cause. Il explique pourquoi le projet est utile.",
      en: '"car" introduces a reason. It explains why the project is useful.',
    },
    anchors: [
      {
        start: source.indexOf("car"),
        end: source.indexOf("car") + 3,
        text: "car",
      },
    ],
  });
  const record = {
    id: "paragraph-fixture",
    title: "Le projet",
    source,
    provider: "gemini",
    status: "complete",
    error: null,
    vocabularyJobId: null,
    createdAt: "2026-10-13T10:00:00.000Z",
    chunks: [
      {
        id: "c",
        position: 0,
        kind: "passage",
        sourceJson: JSON.stringify(sources),
        resultJson: JSON.stringify({ sentences: [row] }),
      },
      {
        id: "sum",
        position: 1,
        kind: "summary",
        sourceJson: "[]",
        resultJson: JSON.stringify({
          title: "Le projet",
          translation: "The project",
          meaning: { fr: "Un projet utile.", en: "A useful project." },
          vocabularyLemmas: ["projet", "avantages"],
        }),
      },
    ],
  };
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/text-analysis**", (route) =>
    route.fulfill({
      json:
        new URL(route.request().url()).pathname === "/api/text-analysis"
          ? { items: [], total: 0, page: 1 }
          : record,
    }),
  );
  await page.goto("/text-analysis?id=paragraph-fixture");
  await expect(
    page.getByRole("button", { name: "Explorer le paragraphe 1", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Surligner : Tout", exact: true })
    .click();
  const combined = page
    .locator(
      '[data-analysis-highlight="combined"][data-categories~="connectors"] .interactive-word',
    )
    .first();
  await combined.click();
  await expect(
    page
      .locator('[aria-label="Détail de l’analyse"]')
      .getByText("Connecteurs", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Retour aux points", exact: true }),
  ).toBeVisible();
  await combined.click({ button: "right" });
  await expect(
    page.getByRole("dialog", { name: "Actions pour car", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await page
    .getByRole("button", { name: "Surligner : Connecteurs", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "car", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Cause introduced by car", { exact: true }),
  ).toHaveCount(0);
  const connectorHighlight = page
    .locator('[data-analysis-highlight="connectors"] .interactive-word')
    .first();
  await connectorHighlight.click();
  await expect(page.locator(".tutor-word-menu")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Comment ça fonctionne", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Dans le texte", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "car", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Retour aux points", exact: true }),
  ).toBeVisible();
  await connectorHighlight.click({ button: "right" });
  await expect(
    page.getByRole("dialog", { name: "Actions pour car", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await page
    .getByRole("button", { name: "Retour aux points", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "car", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Surligner : Vocabulaire", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Vocabulaire à retenir (2)", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Vocabulaire à retenir" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Ajouter Ce", exact: true }),
  ).toHaveCount(0);
  await page
    .locator('[data-analysis-highlight="vocabulary"] .interactive-word')
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Le sens ici", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Surligner : Grammaire", exact: true })
    .click();
  const grammarHighlight = page
    .locator('[data-analysis-highlight="grammar"] .interactive-word')
    .first();
  await grammarHighlight.focus();
  await grammarHighlight.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Comment ça fonctionne", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator('[aria-label="Détail de l’analyse"]')
      .getByText("Grammaire", { exact: true }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Surligner : Expressions", exact: true })
    .click();
  await page
    .locator('[data-analysis-highlight="expressions"] .interactive-word')
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: expression, exact: true }),
  ).toBeVisible();
});

test("12.17: text-analysis holds the design language in light and dark", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  for (const theme of ["light", "dark"] as const) {
    for (const path of ["/text-analysis"]) {
      await page.goto(path);
      if (theme === "dark") await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
      // A disabled control is exempt from contrast; a text makes the composer's actions live.
      await page.getByRole("textbox", { name: "Texte français à analyser" }).fill("Je lis un livre.");
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.mouse.move(2, 2);
      await page.waitForFunction(() =>
        document
          .getAnimations()
          .every((animation) => animation.playState !== "running" || animation.effect?.getTiming().iterations === Infinity),
      );
      await page.waitForTimeout(400);
      // AccentKeyboard's row look (the writing session's component) is listed for 14.0; set aside here.
      const keys = await page.addStyleTag({ content: ".accent-keyboard { visibility: hidden !important; }" });
      await expectConformance(page, ['[data-screen="text-analysis"]'], [{ name: `${theme} ${path}` }]);
      // The app's floating bottom row lies over what scrolls under it and has its own checks.
      await keys.evaluate((element) => (element as Element).remove());
      const shelf = await page.addStyleTag({ content: "[data-shelf], [data-floating-piece] { visibility: hidden !important; }" });
      const low = (await measureTextContrast(page, ['[data-screen="text-analysis"]'])).filter((reading) => reading.ratio < reading.needs);
      await shelf.evaluate((element) => (element as Element).remove());
      expect(low, `${theme} ${path}`).toEqual([]);
    }
  }
});
