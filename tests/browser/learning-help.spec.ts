// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { card } from "../fixtures/vocabulary-card";

test("direct help stays beside the source, reuses session results and isolates contexts", async ({
  page,
}) => {
  const original = "Pourtant, nous avons décidé de continuer la promenade.";
  let source = original;
  const calls: Record<string, number> = {};
  let failGrammar = true;
  const results = {
    explain: {
      kind: "explain",
      explanation: "Pourtant exprime une opposition avec l’idée précédente.",
      grammar: "Adverbe de liaison, généralement placé en début de phrase.",
      example: {
        french: "Le chemin est long. Pourtant, nous continuons.",
        english: "The path is long. Yet we keep going.",
      },
    },
    examples: {
      kind: "examples",
      examples: [
        {
          french: "Il était tard. Pourtant, elle est restée.",
          english: "It was late. Yet she stayed.",
          note: "Opposition à ce qu’on attendait.",
        },
        {
          french: "Ce livre est court. Pourtant, il est difficile.",
          english: "This book is short. Yet it is difficult.",
          note: "Contraste entre deux caractéristiques.",
        },
        {
          french: "Nous étions fatigués. Pourtant, nous avons continué.",
          english: "We were tired. Yet we continued.",
          note: "Une décision malgré une difficulté.",
        },
      ],
    },
    simplify: {
      kind: "simplify",
      simpleFrench: "Nous avons quand même choisi de continuer à marcher.",
      english: "We chose to keep walking anyway.",
      explanation:
        "« Pourtant » marque une opposition avec l’idée précédente, sans préciser ici la difficulté.",
    },
    grammar: {
      kind: "grammar",
      summary: "La phrase présente une décision passée et un contraste.",
      points: [
        {
          term: "avons décidé",
          explanation:
            "Passé composé : avoir au présent et le participe passé décidé.",
        },
        {
          term: "de continuer",
          explanation: "Décider est suivi de de et d’un infinitif.",
        },
      ],
    },
  };
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/vocabulary/queue", (route) =>
    route.fulfill({ json: { jobs: [] } }),
  );
  await page.route("**/api/vocabulary/search*", (route) =>
    route.fulfill({
      json:
        route.request().method() === "POST"
          ? {
              preview: {
                french: "la promenade",
                english: "walk",
                cefrLevel: "B1",
                definitionFrench: source,
                examples: [],
              },
            }
          : {
              word: {
                id: "pourtant-direct-help",
                saved: true,
                detailsJson: JSON.stringify({
                  ...card("pourtant", "adverbe"),
                  english: "however; yet",
                }),
                french: "pourtant",
                partOfSpeech: "adverbe",
                english: "however; yet",
                definitionFrench: "Marque une opposition entre deux idées.",
                cefrLevel: "B1",
              },
              matches: [],
            },
    }),
  );
  await page.route("**/api/vocabulary/context", (route) => {
    calls.context = (calls.context || 0) + 1;
    return route.fulfill({
      json: {
        help: {
          construction: "Pourtant",
          role: "adverbe de liaison",
          meaning: "however; yet",
          explanation:
            "La décision contraste avec ce qui précède. Le contexte ne précise pas ici de difficulté particulière.",
        },
      },
    });
  });
  await page.route("**/api/learning-help", async (route) => {
    const input = route.request().postDataJSON();
    calls[input.action] = (calls[input.action] || 0) + 1;
    if (input.action === "grammar" && failGrammar) {
      failGrammar = false;
      return route.fulfill({
        status: 503,
        json: { error: "Connexion interrompue. Réessayez." },
      });
    }
    if (input.action === "examples")
      await new Promise((resolve) => setTimeout(resolve, 500));
    return route.fulfill({
      json: {
        help: results[input.action as keyof typeof results],
        cached: false,
      },
    });
  });
  async function openPreview() {
    await page
      .getByRole("searchbox", { name: "Mot à chercher", exact: true })
      .fill("promenade");
    await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  }
  await page.goto("/vocabulary?mode=dictionary");
  await openPreview();
  const paragraph = page
    .locator("dialog .interactive-text-container")
    .filter({ hasText: original })
    .first();
  const word = paragraph
    .locator(".interactive-word")
    .filter({ hasText: /^Pourtant$/ });
  const menu = page.getByRole("dialog", {
    name: "Actions pour pourtant",
    exact: true,
  });
  const panels = page.locator("[data-learning-help-panel]");
  await word.click();
  await expect(menu).toContainText("however; yet");
  await expect(
    menu.getByRole("button", { name: "Traduire", exact: true }),
  ).toHaveCount(0);
  await expect(
    menu.getByRole("button", { name: "Expliquer", exact: true }),
  ).toHaveCount(0);
  for (const label of ["Dans cette phrase"]) {
    await menu.getByRole("button", { name: label, exact: true }).click();
    await expect(panels).toHaveCount(1);
    await expect(panels).toContainText("adverbe de liaison");
    await expect(panels).toHaveCSS("opacity", "1");
    // 12.19: the panel's title is on the type scale's --type-lg.
    await expect(panels.getByRole("heading", { level: 2 })).toHaveCSS(
      "font-size",
      "16px",
    );
    await expect(page.locator("[data-tutor-dock]")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(panels).toHaveCount(0);
    await expect(menu).toBeVisible();
  }
  await menu.getByRole("button", { name: "Exemples", exact: true }).click();
  await expect.poll(() => calls.examples).toBe(1);
  await panels.getByRole("button", { name: "Fermer l’explication" }).click();
  await menu.getByRole("button", { name: "Exemples", exact: true }).click();
  await expect(panels).toContainText("Il était tard.");
  await expect(panels.locator('li p[lang="fr"] strong')).toHaveCount(3);
  await expect(
    panels.locator('li p[lang="fr"] strong').first(),
  ).toHaveText("Pourtant");
  expect(calls.examples).toBe(1);
  await expect(panels).toHaveCSS("opacity", "1");
  await screenshotPanel(page, "test-results/integrated-word-examples.png");
  await panels.getByRole("button", { name: "Fermer l’explication" }).click();
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await word.click();
  await menu
    .getByRole("button", { name: "Dans cette phrase", exact: true })
    .click();
  await expect(panels).toContainText("La décision contraste");
  expect(calls.context).toBe(1);
  await screenshotPanel(page, "test-results/integrated-word-context.png");
  await panels.getByRole("button", { name: "Fermer l’explication" }).click();
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  const selectPassage = async () => {
    await paragraph.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
  };
  await selectPassage();
  const toolbar = page.getByRole("toolbar", {
    name: "Actions pour le texte sélectionné",
  });
  await toolbar.getByRole("button", { name: "Expliquer", exact: true }).click();
  await expect(panels).toContainText("Nous avons quand même choisi");
  await expect(panels).toContainText("En anglais");
  await expect(panels).not.toContainText("«");
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(
    original,
  );
  await expect(page.locator("[data-tutor-dock]")).toHaveCount(0);
  await expect(panels).toHaveCSS("opacity", "1");
  await screenshotPanel(page, "test-results/integrated-simple-phrase.png");
  await page.keyboard.press("Escape");
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole("button", { name: "Plus d’options" }).click();
  await page.getByRole("button", { name: "Grammaire", exact: true }).click();
  await expect(panels.getByRole("alert")).toContainText(
    "Connexion interrompue",
  );
  await panels.getByRole("button", { name: "Réessayer" }).click();
  await expect(panels).toContainText("Passé composé");
  expect(calls.grammar).toBe(2);
  await panels.getByRole("button", { name: "Fermer l’explication" }).click();
  await page.getByRole("button", { name: "Grammaire", exact: true }).click();
  await expect(panels).toContainText("Passé composé");
  expect(calls.grammar).toBe(2);
  await page.keyboard.press("Escape");
  await toolbar
    .getByRole("button", { name: "Fermer les actions de sélection" })
    .click();
  for (const viewport of [
    { width: 390, height: 650 },
    { width: 320, height: 400 },
  ]) {
    await page.setViewportSize(viewport);
    await selectPassage();
    await toolbar
      .getByRole("button", { name: "Expliquer", exact: true })
      .click();
    await expect(panels).toContainText("Nous avons quand même choisi");
    await expect(panels).toHaveCSS("opacity", "1");
    expect(
      await panels.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return (
          rect.left >= 11 &&
          rect.right <= innerWidth - 11 &&
          rect.top >= 11 &&
          rect.bottom <= innerHeight - 11
        );
      }),
    ).toBe(true);
    await panels.getByRole("button", { name: "Fermer l’explication" }).click();
    await toolbar
      .getByRole("button", { name: "Fermer les actions de sélection" })
      .click();
  }
  expect(calls.simplify).toBe(1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await word.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await toolbar.getByRole("button", { name: "Expliquer", exact: true }).click();
  await expect(panels).toContainText("Adverbe de liaison");
  expect(calls.explain).toBe(1);
  await page.keyboard.press("Escape");
  await toolbar
    .getByRole("button", { name: "Fermer les actions de sélection" })
    .click();
  await page.reload();
  await openPreview();
  await word.click();
  await menu.getByRole("button", { name: "Exemples", exact: true }).click();
  await expect(panels).toContainText("Il était tard.");
  expect(calls.examples).toBe(1);
  await panels.getByRole("button", { name: "Fermer l’explication" }).click();
  await menu
    .getByRole("button", { name: "Dans cette phrase", exact: true })
    .click();
  await expect(panels).toContainText("La décision contraste");
  expect(calls.context).toBe(1);
  await page
    .locator("html")
    .evaluate((element) => (element.dataset.theme = "dark"));
  await screenshotPanel(page, "test-results/integrated-context-dark.png");
  await panels.getByRole("button", { name: "Fermer l’explication" }).click();
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await page
    .locator("dialog[open]")
    .getByRole("button", { name: /Fermer/ })
    .first()
    .click();
  source = "Pourtant, il préfère rester ici.";
  await openPreview();
  await page
    .locator("dialog .interactive-word")
    .filter({ hasText: /^Pourtant$/ })
    .first()
    .click();
  await menu.getByRole("button", { name: "Exemples", exact: true }).click();
  await expect(panels).toContainText("Il était tard.");
  expect(calls.examples).toBe(2);
});

async function screenshotPanel(page: Page, path: string) {
  const panel = page.locator("[data-learning-help-panel]");
  await expect(panel).toHaveCSS("opacity", "1");
  const bounds = (await panel.boundingBox())!;
  await page.screenshot({
    path,
    clip: {
      x: Math.max(0, bounds.x - 10),
      y: Math.max(0, bounds.y - 10),
      width: bounds.width + 20,
      height: bounds.height + 20,
    },
  });
}
