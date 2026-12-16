// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

// Pagination needs more than one page (36) of saved words in the empty test database.
const prefix = `zz-pagination-${Date.now()}`;
test.beforeAll(async () => {
  await db.vocabularyItem.createMany({
    data: Array.from({ length: 80 }, (_, i) => ({
      french: `${prefix}-${i}`,
      english: `word ${i}`,
      partOfSpeech: "nom",
      saved: true,
      normalizedKey: `${prefix}-${i}`,
    })),
  });
});
test.afterAll(async () => {
  await db.vocabularyItem.deleteMany({ where: { french: { startsWith: prefix } } });
});

test("dictionary pagination is centered and compact at the top and bottom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/vocabulary?mode=dictionary&view=collection");
  const bars = page.getByRole("navigation", {
    name: /Pagination du dictionnaire/,
  });
  await expect(bars).toHaveCount(2);
  for (const width of [1600, 1100, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const bar of await bars.all()) {
      const rects = await bar.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const pages = element.children[1].getBoundingClientRect();
        const input = element.querySelector("input")!.getBoundingClientRect();
        return {
          center: rect.x + rect.width / 2,
          pagesCenter: pages.x + pages.width / 2,
          inputWidth: input.width,
          overflow: element.scrollWidth > element.clientWidth,
        };
      });
      expect(Math.abs(rects.center - rects.pagesCenter)).toBeLessThan(2);
      expect(rects.inputWidth).toBeLessThanOrEqual(40);
      expect(rects.overflow).toBe(false);
    }
  }
  const top = bars.first();
  await top.getByRole("textbox", { name: "Aller à la page" }).fill("99999");
  await top
    .getByRole("button", { name: "Aller à cette page", exact: true })
    .click();
  await expect(top.getByRole("alert")).toContainText("Choisissez une page");
  await top.getByRole("textbox", { name: "Aller à la page" }).fill("2");
  await top
    .getByRole("button", { name: "Aller à cette page", exact: true })
    .click();
  await expect(page).toHaveURL(/page=2/);
  for (const bar of await bars.all())
    await expect(
      bar.getByRole("button", { name: "Page 2", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 1600, height: 1000 });
  await bars
    .first()
    .screenshot({ path: test.info().outputPath("pagination-desktop.png") });
});
