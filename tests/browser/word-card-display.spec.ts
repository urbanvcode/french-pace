// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
test.beforeEach(async ({ page }) => {
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: true },
      },
    }),
  );
});

test("expanded tabs use the available width and adapt their columns", async ({
  page,
}) => {
  await page.route("**/api/vocabulary/evaluate-sentence", (route) =>
    route.fulfill({
      json: {
        verdict: "Très bien",
        score: 5,
        wordUsageStatus: "parfait",
        summaryFeedback: "La phrase est correcte.",
        errors: [],
        correctedSentence: "Je vais au travail.",
      },
    }),
  );
  for (const word of ["aller", "retrouvailles"]) {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(`/vocabulary?q=${word}`);
    await page
      .locator(".word-tile")
      .filter({
        has: page.getByRole("heading", {
          name: word === "retrouvailles" ? "des retrouvailles" : word,
          exact: true,
        }),
      })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("button", { name: "Agrandir la fiche", exact: true })
      .click();
    for (const width of [1920, 1280, 390]) {
      await page.setViewportSize({ width, height: 1080 });
      for (const tab of [
        "Sens",
        "Exemples",
        "Relations",
        word === "aller" ? "Conjugaison" : "Grammaire",
        "Pratiquer",
      ]) {
        await dialog.getByRole("tab", { name: tab, exact: true }).click();
        const layout = await dialog
          .locator(".lexical-content")
          .evaluate((element) => {
            const style = getComputedStyle(element);
            return {
              available:
                element.clientWidth -
                parseFloat(style.paddingLeft) -
                parseFloat(style.paddingRight),
              used: element.firstElementChild!.getBoundingClientRect().width,
              overflow: element.scrollWidth > element.clientWidth,
            };
          });
        expect(layout.used).toBeCloseTo(layout.available, 0);
        expect(layout.overflow).toBe(false);
      }
      await dialog
        .getByRole("tab", { name: "Formats interactifs", exact: true })
        .click();
      const setup = dialog.getByRole("region", {
        name: "Préparer votre exercice",
      });
      const columns = await setup.evaluate(
        (element) =>
          getComputedStyle(element).gridTemplateColumns.split(" ").length,
      );
      expect(columns).toBe(width > 1100 ? 2 : 1);
      expect(
        await setup.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      await dialog
        .getByRole("tab", {
          name: "Atelier de phrase (Correction IA)",
          exact: true,
        })
        .click();
      expect(
        await dialog
          .locator(".sentence-lab-card")
          .evaluate((element) => element.scrollWidth <= element.clientWidth),
      ).toBe(true);
    }
    if (word === "aller") {
      await page.setViewportSize({ width: 1920, height: 1080 });
      await dialog
        .locator("#sentence-lab-input")
        .fill("Je vais au travail.");
      await dialog
        .getByRole("button", {
          name: "Évaluer ma phrase avec l'IA",
          exact: true,
        })
        .click();
      await expect(dialog.locator(".sentence-eval-result")).toBeVisible();
      const input = await dialog
        .locator(".sentence-lab-card > .field")
        .boundingBox();
      const feedback = await dialog
        .locator(".sentence-eval-result")
        .boundingBox();
      expect(feedback!.x).toBeGreaterThan(input!.x + input!.width);
      await dialog.getByRole("tab", { name: "Exemples", exact: true }).click();
      const examples = dialog
        .getByRole("tabpanel", { name: "Exemples" })
        .locator("article");
      // The panel is still easing in when the tab opens, so both boxes are read in one frame and
      // checked until the columns have settled: two separate reads would catch it between frames.
      await expect
        .poll(() =>
          examples.evaluateAll((items) => {
            const [first, second] = items.slice(0, 2).map((item) => item.getBoundingClientRect());
            return Math.abs(second.x - first.x) < 0.5 && second.y >= first.y + first.height - 1;
          }),
        )
        .toBe(true);
      await dialog
        .getByRole("button", { name: "Réduire la fiche", exact: true })
        .click();
      await expect(dialog).not.toHaveClass(/lexical-modal-expanded/);
    }
    await dialog
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
  }
});

test("word cards highlight verb forms and open at their normal size", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const [word, forms] of [
    ["aller", ["vais", "allons"]],
    ["passer", ["passer", "passé", "passera"]],
  ] as const) {
    await page.goto(`/vocabulary?q=${word}`);
    const tile = page
      .locator(".word-tile")
      .filter({
        has: page.getByRole("heading", { name: word, exact: true }),
      })
      .first();
    await tile.click();
    const dialog = page.getByRole("dialog");
    await page.getByRole("tab", { name: "Exemples", exact: true }).click();
    await expect(
      dialog.locator('article [lang="fr"] .word-highlight'),
    ).toHaveText([...forms]);
    const normal = await dialog.boundingBox();
    expect(normal!.width).toBeLessThan(1440 - 16);
    const expand = dialog.getByRole("button", {
      name: "Agrandir la fiche",
      exact: true,
    });
    await expect(expand).toHaveAttribute("aria-pressed", "false");
    expect(
      // 12.19: the tools sit in one capsule and the round close follows it, last in the head.
      await expand.evaluate((button) =>
        [
          ...(button
            .closest(".lexical-head-actions")
            ?.querySelectorAll("button[aria-label]") || []),
        ]
          .at(-1)
          ?.getAttribute("aria-label"),
      ),
    ).toBe("Fermer la fiche");
    await expand.click();
    const expanded = await dialog.boundingBox();
    expect(expanded!.width).toBeGreaterThan(normal!.width);
    expect(expanded!.height).toBeGreaterThan(normal!.height);
    await dialog
      .getByRole("button", { name: "Réduire la fiche", exact: true })
      .click();
    expect((await dialog.boundingBox())!.width).toBe(normal!.width);
    await expand.click();
    await dialog
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
    await tile.click();
    await expect(expand).toHaveAttribute("aria-pressed", "false");
    await dialog
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".word-tile").first().click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Agrandir la fiche", exact: true })
    .click();
  const bounds = await dialog.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
});
