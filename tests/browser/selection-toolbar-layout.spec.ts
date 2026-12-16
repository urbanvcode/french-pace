// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Locator } from "./fixtures";

async function selectText(element: Locator) {
  await element.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
}

test("selection toolbar preserves native selection, fits the screen and retains secondary actions", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const passage =
    "Depuis janvier, notre association prépare le festival des Rives. En février, nous avons ouvert la billetterie.";
  let translationText = "";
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
                french: "le festival",
                english: "festival",
                cefrLevel: "B1",
                definitionFrench: passage,
                examples: [],
              },
            }
          : { word: null, matches: [] },
    }),
  );
  await page.route("**/api/vocabulary/translate", (route) => {
    translationText = route.request().postDataJSON().text;
    return route.fulfill({
      json: {
        translation:
          "Since January, our association has been preparing the festival. ".repeat(
            6,
          ),
      },
    });
  });
  await page.goto("/vocabulary?mode=dictionary");
  await page
    .getByRole("searchbox", { name: "Mot à chercher", exact: true })
    .fill("festival");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const paragraph = page
    .locator("dialog .interactive-text-container")
    .filter({ hasText: passage })
    .first();
  await expect(paragraph).toBeVisible();
  const toolbar = page.getByRole("toolbar", {
    name: "Actions pour le texte sélectionné",
  });
  const popover = page.locator(".selection-tutor-popover");
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 650 },
    { width: 320, height: 400 },
  ]) {
    await page.setViewportSize(viewport);
    await selectText(paragraph);
    await expect(toolbar).toBeVisible();
    await expect(popover).toHaveCSS("opacity", "1");
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(
      passage,
    );
    expect(
      await popover.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return (
          rect.left >= 11 &&
          rect.top >= 11 &&
          rect.right <= innerWidth - 11 &&
          rect.bottom <= innerHeight - 11 &&
          element.scrollWidth <= element.clientWidth
        );
      }),
    ).toBe(true);
    if (viewport.width === 1440) {
      await page.screenshot({ path: "test-results/selection-toolbar.png" });
      const textBounds = (await paragraph.boundingBox())!;
      const toolbarBounds = (await popover.boundingBox())!;
      const x = Math.min(textBounds.x, toolbarBounds.x) - 12;
      const y = Math.min(textBounds.y, toolbarBounds.y) - 12;
      await page.screenshot({
        path: "test-results/selection-toolbar-preview.png",
        clip: {
          x,
          y,
          width:
            Math.max(
              textBounds.x + textBounds.width,
              toolbarBounds.x + toolbarBounds.width,
            ) -
            x +
            12,
          height:
            Math.max(
              textBounds.y + textBounds.height,
              toolbarBounds.y + toolbarBounds.height,
            ) -
            y +
            12,
        },
      });
      await toolbar
        .getByRole("button", { name: "Traduire", exact: true })
        .click();
      await expect(page.locator(".selection-quick-translation")).toContainText(
        "Since January",
      );
      expect(translationText).toBe(passage);
      expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(
        passage,
      );
    }
    await toolbar.getByRole("button", { name: "Plus d’options" }).click();
    await expect(
      page.getByRole("button", { name: "Grammaire", exact: true }),
    ).toBeVisible();
    await expect(
      popover.getByRole("button", { name: "Demander au tuteur", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Copier", exact: true }).click();
    await expect(toolbar).toHaveCount(0);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      passage,
    );
    await expect(page.locator("dialog[open]")).toBeVisible();
  }
  // A selected single word uses the same native highlight and toolbar.
  await selectText(
    paragraph.locator(".interactive-word").filter({ hasText: /^billetterie$/ }),
  );
  await expect(toolbar).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toolbar).toHaveCount(0);
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await paragraph
    .locator(".interactive-word")
    .filter({ hasText: /^billetterie$/ })
    .click();
  const menu = page.getByRole("dialog", {
    name: "Actions pour billetterie",
    exact: true,
  });
  await expect(menu.locator(".word-popover-empty-lead")).toBeVisible();
  await selectText(menu.locator(".word-popover-empty-lead"));
  await expect(toolbar).toBeVisible();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await menu.getByRole("button", { name: "Fermer les actions du mot" }).click();
  await page
    .locator("html")
    .evaluate((element) => (element.dataset.theme = "dark"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await selectText(paragraph);
  await expect(toolbar).toBeVisible();
  await expect(popover).toHaveCSS("animation-name", "none");
  // Only the rounded capsule is painted: the legacy dark « -popover » rule left a dark rectangle
  // around it (the user, 11 Nov).
  await expect(page.locator(".selection-tutor-popover")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.screenshot({ path: "test-results/selection-toolbar-dark.png" });
});
