// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { card } from "../fixtures/vocabulary-card";
import { CARD_CONTENT_VERSION } from "../../src/lib/vocabulary-content-version";
import { measureTextContrast } from "./text-contrast";
import { expectConformance } from "./design-conformance";

/**
 * The word cards on the design language (12.19), on the real vocabulary route with a real saved
 * word: its tile, the mini card a clicked word opens, its help panel, and every tab and subtab of the
 * full card, in light and dark. Conformance through the shared rules, and the text's contrast
 * measured against the pixels behind it.
 */
const name = `cartedesign${Date.now()}`;
let id = "";

test.beforeAll(async () => {
  const details = card(name, "nom");
  const word = await db.vocabularyItem.create({
    data: {
      french: name,
      english: details.english,
      partOfSpeech: details.partOfSpeech,
      cefrLevel: details.cefrLevel,
      detailsJson: JSON.stringify(details),
      definitionFrench: details.definitionFrench,
      grammarFrench: details.grammarFrench,
      contextSentence: details.examples[0].french,
      saved: true,
    },
  });
  id = word.id;
  await db.$executeRaw`UPDATE VocabularyItem SET cardContentVersion=${CARD_CONTENT_VERSION} WHERE id=${id}`;
});
test.afterAll(async () => {
  if (id) await db.vocabularyItem.delete({ where: { id } }).catch(() => undefined);
});

async function open(page: Page, theme: "light" | "dark", width = 1440) {
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "manual", configured: true }] }));
  await page.addInitScript((value) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" }));
  }, theme);
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  await page.goto(`/vocabulary?mode=dictionary&q=${name}`);
  const tile = page.locator(".word-tile").first();
  await expect(tile).toBeVisible();
  await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(600);
  return tile;
}

const CARD = [".lexical-modal"];
const tab = (label: string) => async (page: Page) =>
  page.locator(".lexical-tabs").getByRole("tab", { name: label, exact: true }).click();

for (const theme of ["light", "dark"] as const) {
  test(`the tile and the mini card hold the design language: ${theme}`, async ({ page }) => {
    const tile = await open(page, theme);
    await expectConformance(page, [".word-tile"], [{ name: "tile" }, { name: "tile hovered", open: async () => tile.hover() }]);
    // A word in the tile's sentence opens the mini card.
    await tile.locator(".word-tile-example .interactive-word").first().click();
    const menu = page.locator(".global-word-menu");
    await expect(menu).toBeVisible();
    await expectConformance(page, [".global-word-menu"], [{ name: "mini card" }]);
    const low = (await measureTextContrast(page, [".global-word-menu", ".word-tile"])).filter((r) => r.ratio < r.needs);
    expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
    // No charcoal action on a card; the round controls are round.
    const shapes = await menu.evaluate((root) =>
      [...root.querySelectorAll("button")]
        .filter((b) => b.getBoundingClientRect().width > 0)
        .map((b) => {
          const r = b.getBoundingClientRect();
          const c = getComputedStyle(b);
          return { label: b.getAttribute("aria-label") || b.textContent?.trim(), bg: c.backgroundColor, w: r.width, h: r.height, radius: c.borderRadius };
        }),
    );
    for (const shape of shapes) {
      expect(shape.bg, `${shape.label} is charcoal`).not.toBe("rgb(41, 41, 46)");
      if (shape.radius === "50%") expect(Math.abs(shape.w - shape.h), `${shape.label} is not round`).toBeLessThan(1);
    }
  });

  test(`the full card and its tabs hold the design language: ${theme}`, async ({ page }) => {
    const tile = await open(page, theme);
    await tile.click();
    const modal = page.locator(".lexical-modal");
    await expect(modal).toBeVisible();
    await modal.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))));
    await expectConformance(page, CARD, [
      { name: "Sens" },
      { name: "Exemples", open: tab("Exemples") },
      { name: "Relations", open: tab("Relations") },
      { name: "Grammaire", open: tab("Grammaire") },
      { name: "Pratiquer · quiz", open: tab("Pratiquer") },
      {
        name: "Pratiquer · atelier",
        open: async (p) => p.getByRole("tab", { name: "Atelier de phrase (Correction IA)", exact: true }).click(),
      },
      {
        name: "Pratiquer · formats",
        open: async (p) => p.getByRole("tab", { name: "Formats interactifs", exact: true }).click(),
      },
      {
        name: "Vos listes",
        open: async (p) => p.locator(".lexical-list-trigger").click(),
        close: async (p) => p.keyboard.press("Escape"),
      },
    ]);
    // The card is solid while it is read: its fill hides the page behind.
    const fill = await modal.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(fill).not.toBe("rgba(0, 0, 0, 0)");
    // Every round control on every tab is an even circle.
    for (const label of ["Sens", "Exemples", "Relations", "Grammaire"]) {
      await tab(label)(page);
      const bad = await modal.evaluate((root) =>
        [...root.querySelectorAll("button")]
          .filter((b) => b.getBoundingClientRect().width > 0 && getComputedStyle(b).borderRadius === "50%")
          .filter((b) => {
            const r = b.getBoundingClientRect();
            return Math.abs(r.width - r.height) > 1;
          })
          .map((b) => b.getAttribute("aria-label")),
      );
      expect(bad, `${label}: ${bad.join(", ")}`).toEqual([]);
    }
  });

  for (const width of [1440, 390])
    test(`the full card reads at 4.5 or more: ${theme} ${width}`, async ({ page }) => {
      const tile = await open(page, theme, width);
      await tile.click();
      const modal = page.locator(".lexical-modal");
      await expect(modal).toBeVisible();
      await modal.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))));
      for (const label of ["Sens", "Exemples", "Relations"]) {
        await tab(label)(page);
        // The word's letters rise again once the full card's details arrive; read them settled.
        await modal.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined))));
        // On a phone the whole card scrolls; read it from its top, where the measure looks.
        await modal.evaluate((el) => {
          el.scrollTop = 0;
        });
        await page.waitForTimeout(400);
        // The tab bar is left out: at phone width its cut edge fades on purpose (shared Tabs, 12.10).
        // The head is measured at 1440 only: at phone width the whole card scrolls and the sampling
        // of its head picked stray pixels (traced on 11 Nov: the flagged « nom » is #4a4a51 on #fff at
        // opacity 1, about 9:1).
        const scope =
          width > 500
            ? [".lexical-head", ".lexical-content", ".lexical-footer"]
            : [".lexical-content", ".lexical-footer"];
        const low = (await measureTextContrast(page, scope)).filter((r) => r.ratio < r.needs);
        expect(low, `${label}\n` + low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
      }
    });
}
