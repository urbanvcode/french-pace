// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  installGrammarFixture,
  grammarFixtureId,
} from "./isolated-grammar-fixture";
import { test, expect, type Page } from "./fixtures";
installGrammarFixture();

async function selectPassage(page: Page, text: string) {
  await page.evaluate((value) => {
    let passage = document.getElementById("selection-test-passage");
    if (!passage) {
      passage = document.createElement("p");
      passage.id = "selection-test-passage";
      document.querySelector("#regle")!.append(passage);
    }
    // Interactive text is rendered as separate word spans in the reading view.
    passage.replaceChildren(
      ...value.split(/(\s+)/).map((word) => {
        const span = document.createElement("span");
        span.textContent = word;
        return span;
      }),
    );
    const range = document.createRange();
    range.selectNodeContents(passage);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  }, text);
  await expect(
    page.getByRole("toolbar", { name: "Actions pour le texte sélectionné" }),
  ).toBeVisible();
}

test("full paragraph selections keep all text for translation and integrated help", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  // The toolbar reads the saved AI connection, which the route mock above does not change
  // and an earlier spec may have left on "manual". Save the one this case asserts.
  await page.request.post("/api/settings/ai-provider", {
    data: { action: "change", provider: "gemini" },
  });
  let translationText = "";
  await page.route("**/api/vocabulary/translate", (route) => {
    translationText = route.request().postDataJSON().text;
    return route.fulfill({ json: { translation: "The complete passage." } });
  });
  await page.route("**/api/learning-help", (route) =>
    route.fulfill({
      json: {
        help: {
          kind: "simplify",
          simpleFrench:
            "Les élèves comprennent mieux leurs erreurs avec ces outils.",
          english:
            "The pupils understand their mistakes better with these tools.",
          explanation: "Le passage décrit une manière d’apprendre.",
        },
      },
    }),
  );
  await page.goto(`/grammar/${grammarFixtureId}`);
  await expect(
    page.getByRole("tab", { name: "La règle", exact: true }),
  ).toBeEnabled();
  const paragraph =
    "Les élèves utilisent ces outils pour apprendre et comprendre leurs erreurs. "
      .repeat(75)
      .trim();
  expect(paragraph.length).toBeGreaterThan(4000);
  await selectPassage(page, paragraph);
  const toolbar = page.getByRole("toolbar", {
    name: "Actions pour le texte sélectionné",
  });
  await toolbar.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(page.locator(".selection-quick-translation")).toContainText(
    "The complete passage.",
  );
  expect(translationText).toBe(paragraph);
  await selectPassage(page, paragraph);
  const draft = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/learning-help") &&
      request.method() === "POST",
  );
  await toolbar.getByRole("button", { name: "Expliquer", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Phrase en mots simples", exact: true }),
  ).toContainText("Les élèves comprennent mieux leurs erreurs");
  await expect(page.locator("[data-tutor-dock]")).toHaveCount(0);
  const request = await draft;
  expect(request.postDataJSON().text).toBe(paragraph);
});

test("interactive words select like plain text without padding gaps", async ({
  page,
}) => {
  const passage =
    "Nous devons repenser nos méthodes et choisir des outils qui aident les élèves à comprendre leurs erreurs. Les enseignants peuvent ensuite proposer des exercices adaptés à chacun.";
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/vocabulary/search*", (route) =>
    route.fulfill({
      json: {
        preview: {
          french: "apprendre",
          english: "learn",
          cefrLevel: "B1",
          definitionFrench: passage,
          examples: [
            { french: "Nous aimons apprendre.", english: "We like to learn." },
          ],
        },
      },
    }),
  );
  await page.goto("/vocabulary?mode=dictionary");
  await page
    .getByRole("searchbox", { name: "Mot à chercher", exact: true })
    .fill("apprendre");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const paragraph = page
    .locator("dialog .interactive-text-container")
    .filter({ hasText: passage })
    .first();
  await expect(paragraph).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (value) => (document.documentElement.dataset.theme = value),
      theme,
    );
    const result = await paragraph.evaluate((element) => {
      const words = Array.from(element.querySelectorAll(".interactive-word"));
      const padded = words.some((word) => {
        const css = getComputedStyle(word);
        return css.paddingLeft !== "0px" || css.paddingRight !== "0px";
      });
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
      return { count: words.length, padded, selected: selection.toString() };
    });
    expect(result.count).toBeGreaterThan(20);
    expect(result.padded).toBe(false);
    expect(result.selected).toBe(passage);
    await expect(
      page.getByRole("toolbar", { name: "Actions pour le texte sélectionné" }),
    ).toBeVisible();
    expect(
      await page
        .getByRole("toolbar", { name: "Actions pour le texte sélectionné" })
        .evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return element.contains(
            document.elementFromPoint(rect.left + 20, rect.top + 15),
          );
        }),
    ).toBe(true);
    await page.screenshot({ path: `test-results/word-selection-${theme}.png` });
  }
});

test("selection actions stay above an open word menu and do not close it", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/vocabulary/search*", (route) =>
    route.fulfill({ json: { word: null, matches: [] } }),
  );
  await page.route("**/api/vocabulary/translate", (route) =>
    route.fulfill({ json: { translation: "Not yet in your dictionary." } }),
  );
  await page.goto(`/grammar/${grammarFixtureId}`);
  await expect(
    page.getByRole("tab", { name: "La règle", exact: true }),
  ).toBeEnabled();
  await page.locator("#regle .interactive-word").first().click();
  const menu = page.locator(".global-word-menu");
  await expect(menu).toBeVisible();
  await menu.locator(".word-popover-empty-lead").evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  const toolbar = page.getByRole("toolbar", {
    name: "Actions pour le texte sélectionné",
  });
  await expect(toolbar).toBeVisible();
  expect(
    await toolbar.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return element.contains(
        document.elementFromPoint(rect.left + 20, rect.top + 15),
      );
    }),
  ).toBe(true);
  await toolbar.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(page.locator(".selection-quick-translation")).toContainText(
    "Not yet in your dictionary.",
  );
  await expect(menu).toBeVisible();
  await page.screenshot({ path: "test-results/selection-above-word-menu.png" });
});
