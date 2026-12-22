// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("revision panels do not overlap in any mode, at any width", async ({
  page,
}) => {
  await page.route("**/api/practice**", (route) =>
    route.fulfill({
      json: {
        savedCount: 100,
        dueCount: 100,
        active: null,
        history: { items: [], page: 1, pageSize: 20, total: 0, pageCount: 1 },
      },
    }),
  );
  await page.goto("/flashcards?tab=revision");
  const modes = page.getByRole("group", { name: "Contenu de la révision" });
  for (const width of [1600, 1024, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const name of [
      /^Vocabulaire/,
      /^Grammaire/,
      /^Un mélange/,
      /^Cartes mémoire/,
    ]) {
      await modes.getByRole("button", { name }).click();
      const overlaps = await page
        .locator("[data-revision-part]")
        .evaluateAll((nodes) => {
          const rects = nodes
            .map((el) => el.getBoundingClientRect())
            .filter((r) => r.width && r.height);
          return rects.flatMap((a, i) =>
            rects
              .slice(i + 1)
              .filter(
                (b) =>
                  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
              ),
          );
        });
      expect(overlaps).toHaveLength(0);
    }
  }
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
});
