// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { card } from "../fixtures/vocabulary-card";

test("word options use coloured action rows, animate from the word and keep small viewports scrollable", async ({
  page,
}) => {
  let longDefinition = false;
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
  await page.route("**/api/vocabulary/search*", async (route) => {
    if (route.request().method() === "POST")
      return route.fulfill({
        json: {
          preview: {
            french: "le spectacle",
            english: "show",
            cefrLevel: "B1",
            definitionFrench: "La billetterie ouvre avant le spectacle.",
            examples: [],
          },
        },
      });
    await new Promise((resolve) => setTimeout(resolve, 150));
    return route.fulfill({
      json: {
        word: {
          id: "word-options-fixture",
          saved: true,
          french: "la billetterie",
          english: "ticket office; ticketing service",
          partOfSpeech: "nom",
          cefrLevel: "B1",
          definitionFrench:
            "Service ou lieu chargé de vendre ou de délivrer des billets pour un spectacle, un transport ou un événement. ".repeat(
              longDefinition ? 25 : 1,
            ),
          detailsJson: JSON.stringify({
            ...card("la billetterie"),
            english: "ticket office; ticketing service",
            pronunciationSimple: "bee-yet-ree",
            register: "courant",
            usageFrequency: "common",
          }),
        },
        formAnalysis: {
          form: "billetterie",
          canonical: "billetterie",
          partOfSpeech: "nom",
          label: "forme attestée · féminin singulier",
          kind: "inflection",
        },
        matches: [],
      },
    });
  });
  await page.route("**/api/vocabulary/context", (route) =>
    route.fulfill({
      json: {
        help: {
          construction: "La billetterie",
          role: "sujet",
          meaning: "the ticket office",
          explanation: "Le lieu où acheter les billets.",
        },
      },
    }),
  );
  await page.route("**/api/learning-help", (route) =>
    route.fulfill({
      json: {
        help: {
          kind: "examples",
          examples: Array.from({ length: 3 }, (_, i) => ({
            french: `La billetterie ouvre à ${i + 8} heures.`,
            english: "The ticket office opens.",
            note: "Un horaire d’ouverture.",
          })),
        },
      },
    }),
  );
  await page.goto("/vocabulary?mode=dictionary");
  await page
    .getByRole("searchbox", { name: "Mot à chercher", exact: true })
    .fill("spectacle");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const word = page
    .locator("dialog .interactive-word")
    .filter({ hasText: /^billetterie$/ })
    .first();
  const menu = page.getByRole("dialog", {
    name: "Actions pour billetterie",
    exact: true,
  });
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 650 },
    { width: 390, height: 340 },
  ]) {
    await page.setViewportSize(viewport);
    await word.click();
    await expect(menu).toContainText("ticket office");
    await expect(
      menu.getByRole("img", {
        name: "Fréquence d’usage : Courant (estimation IA)",
        exact: true,
      }),
    ).toBeVisible();
    await expect(menu.locator(".word-frequency-bars .active")).toHaveCount(3);
    await expect(menu).toHaveCSS("opacity", "1");
    expect(
      await menu.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return (
          rect.left >= 11 &&
          rect.top >= 11 &&
          rect.right <= innerWidth - 11 &&
          rect.bottom <= innerHeight - 11
        );
      }),
    ).toBe(true);
    const actions = menu.locator(".tutor-word-actions");
    const rows = await actions
      .locator("[data-word-action]")
      .evaluateAll((elements) =>
        elements.map((element) => {
          const rect = element.getBoundingClientRect();
          return { left: rect.left, top: rect.top, width: rect.width };
        }),
      );
    expect(new Set(rows.map((row) => Math.round(row.left))).size).toBe(1);
    expect(
      rows.every((row, index) => !index || row.top > rows[index - 1].top),
    ).toBe(true);
    const colours = await actions
      .locator(
        '[data-word-action="audio"] > [data-icon-mark], [data-word-action="examples"] > [data-icon-mark]',
      )
      .evaluateAll((elements) =>
        elements.map((element) => getComputedStyle(element).color),
      );
    expect(new Set(colours).size).toBe(2);
    await expect(
      menu.getByRole("button", { name: "Expliquer", exact: true }),
    ).toHaveCount(0);
    await expect(
      menu.getByRole("button", { name: "Traduire", exact: true }),
    ).toHaveCount(0);
    if (viewport.width === 1440) {
      const bounds = (await menu.boundingBox())!;
      await page.screenshot({
        path: "test-results/word-options-preview.png",
        clip: {
          x: bounds.x - 15,
          y: bounds.y - 15,
          width: bounds.width + 30,
          height: bounds.height + 30,
        },
      });
      await menu.getByRole("button", { name: "Dans cette phrase", exact: true }).click();
      await expect(
        page.getByRole("region", { name: "Dans cette phrase", exact: true }),
      ).toContainText("Le lieu où acheter les billets.");
      await page.getByRole("button", { name: "Fermer l’explication" }).click();
      await expect(menu).toBeVisible();
    }
    const tutor = menu.getByRole("button", {
      name: "Demander au tuteur",
      exact: true,
    });
    await tutor.scrollIntoViewIfNeeded();
    await expect(tutor).toBeInViewport();
    await menu
      .getByRole("button", { name: "Fermer les actions du mot" })
      .click();
    await expect(menu).toHaveCount(0);
    longDefinition = true;
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  longDefinition = false;
  await page
    .locator("html")
    .evaluate((element) => (element.dataset.theme = "dark"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await word.click();
  await expect(menu).toContainText("ticket office");
  expect(
    await menu.evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
  const darkBounds = (await menu.boundingBox())!;
  await page.screenshot({
    path: "test-results/word-options-dark.png",
    clip: {
      x: darkBounds.x - 15,
      y: darkBounds.y - 15,
      width: darkBounds.width + 30,
      height: darkBounds.height + 30,
    },
  });
  await page.evaluate(() =>
    window.addEventListener(
      "frenchprep:open-tutor",
      (event) => {
        event.stopImmediatePropagation();
        (window as unknown as { wordOptionsTask: string }).wordOptionsTask = (
          event as CustomEvent
        ).detail.draft;
      },
      { once: true, capture: true },
    ),
  );
  await menu.getByRole("button", { name: "Exemples", exact: true }).click();
  await expect(menu).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Exemples en contexte", exact: true }),
  ).toContainText("La billetterie ouvre à 8 heures.");
  expect(
    await page.evaluate(
      () => (window as unknown as { wordOptionsTask?: string }).wordOptionsTask,
    ),
  ).toBeUndefined();
});
