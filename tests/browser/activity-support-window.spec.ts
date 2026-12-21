// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { card } from "../fixtures/vocabulary-card";
import { db } from "../../src/lib/db";
import { ATELIER_ADDRESS as address, openAtelier as open } from "./atelier-page";

/**
 * « Voir la série » and « Voir la leçon complète » (the user, 21 Dec 2026): over the exercise, with
 * no change of page, in a window with room for the cards. And « Vos mots du jour »: a long word is
 * never cut and never pushes anything past its card. Real series, no AI.
 */
const SHOTS = process.env.FRENCHPREP_SUPPORT_SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, animations: "disabled" });
};

const openAtelier = (page: Page, skill: "vocabulary" | "grammar", resource: { id: string; title: string; href: string }) => open(page, { skill, resource });

async function seedSeries() {
  const words = await Promise.all(
    ["un contrat", "un entretien", "une compétence", "postuler", "un salaire", "une embauche", "un poste"].map((french) => {
      const details = card(french);
      return db.vocabularyItem.create({ data: { french: `${french}`, english: details.english, definitionFrench: details.definitionFrench, partOfSpeech: details.partOfSpeech, cefrLevel: "B1", detailsJson: JSON.stringify(details), saved: true, contextSentence: `Elle parle d’${french} pendant la réunion.` } });
    }),
  );
  const set = await db.dailyWordSet.create({ data: { dateKey: `2099-12-21 #${randomUUID()}`, theme: "Découvrir les mots de l’annonce", cefrLevel: "B1", wordIdsJson: JSON.stringify(words.map((word) => word.id)) } });
  return {
    id: set.id,
    remove: async () => {
      await db.dailyWordSet.delete({ where: { id: set.id } });
      await db.vocabularyItem.deleteMany({ where: { id: { in: words.map((word) => word.id) } } });
    },
  };
}

test("« Voir la série » opens over the activity, wide, and closes back onto it", async ({ page }) => {
  const series = await seedSeries();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const activity = await openAtelier(page, "vocabulary", { id: series.id, title: "Découvrir les mots de l’annonce · un contrat, un entretien, une compétence", href: `/vocabulary?mode=daily&set=${series.id}` });
    const words = page.getByRole("heading", { name: "Vos mots du jour" });
    await expect(words).toBeVisible();
    const pages: string[] = [];
    page.on("framenavigated", (frame) => frame === page.mainFrame() && pages.push(frame.url()));
    await page.getByRole("button", { name: "Voir la série", exact: true }).click();
    // Only the theme: the words are in the window already.
    const dialog = page.getByRole("dialog", { name: "Découvrir les mots de l’annonce", exact: true });
    await expect(dialog.locator(".word-tile")).toHaveCount(7);
    await expect(dialog).toContainText("7 mots · créée le");
    await expect.poll(activity.remembered).toBe(series.id);
    // Room for three cards side by side; title, tools and « Fermer » on one line, clear of each other.
    const tops = await dialog.locator(".word-tile").evaluateAll((tiles) => tiles.map((tile) => Math.round(tile.getBoundingClientRect().top)));
    expect(tops.filter((top) => Math.abs(top - tops[0]) < 3).length).toBeGreaterThanOrEqual(3);
    const title = (await dialog.getByRole("heading", { name: "Découvrir les mots de l’annonce" }).boundingBox())!;
    const close = (await dialog.getByRole("button", { name: "Fermer" }).boundingBox())!;
    expect(title.x + title.width).toBeLessThan(close.x);
    expect(title.y).toBeLessThan(close.y + close.height);
    // The card's foot leaves what its top leaves (the user, 21 Dec 2026).
    const [above, below] = await dialog.locator(".word-tile").first().evaluate((tile) => {
      const box = tile.getBoundingClientRect();
      return [tile.querySelector(".word-tile-top")!.getBoundingClientRect().top - box.top, box.bottom - tile.querySelector(".word-tile-explore")!.getBoundingClientRect().bottom];
    });
    expect(Math.abs(above - below)).toBeLessThan(4);
    await shot(page, "series-light");
    // A word's own card opens above the series and closes back onto it.
    await dialog.getByRole("button", { name: /^Ouvrir la fiche/ }).first().click();
    await expect(page.locator(".word-card-modern[role=dialog]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".word-card-modern[role=dialog]")).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Fermer" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(words).toBeVisible();
    expect(pages).toEqual([]);
    expect(page.url()).toContain(address);
    // On a phone, nothing goes past the side.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Voir la série", exact: true }).click();
    await expect(dialog.locator(".word-tile")).toHaveCount(7);
    expect(await dialog.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(false);
    await shot(page, "series-phone");
    await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, "series-dark");
  } finally {
    await series.remove();
  }
});

test("« Voir la leçon complète » opens the lesson the same way, and it can be read there", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openAtelier(page, "grammar", { id: "studio:past", title: "Une leçon", href: "/grammar?lesson=past" });
  await page.getByRole("button", { name: "Voir la leçon complète", exact: true }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.locator("[data-studio-lesson]")).toBeVisible();
  // The window has the title, so the lesson doesn't repeat it.
  await expect(dialog.locator("h1")).toHaveCount(0);
  await shot(page, "lesson-light");
  const steps = dialog.getByRole("navigation", { name: "Sections de la leçon" });
  await dialog.getByRole("button", { name: "Suivant", exact: true }).click();
  await expect(steps.getByRole("button").nth(1)).toHaveAttribute("aria-current", "step");
  await dialog.getByRole("radio", { name: "Exercices" }).or(dialog.getByRole("tab", { name: "Exercices" })).or(dialog.getByRole("button", { name: "Exercices" })).first().click();
  expect(page.url()).toContain(address);
  expect(page.url()).not.toContain("mode=practice");
  await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(page.url()).toContain(address);
});

test("a long word in « Vos mots du jour » stays whole, and everything stays inside its card", async ({ page }) => {
  await openAtelier(page, "vocabulary", { id: "s", title: "Série", href: "/vocabulary" });
  await expect(page.getByRole("heading", { name: "Vos mots du jour" })).toBeVisible();
  for (const width of [1440, 1180, 820, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const size of ["default", "large"]) {
      await page.evaluate((size) => (document.documentElement.dataset.textSize = size), size);
      const problems = await page.locator("li", { has: page.getByRole("button", { name: /^Écouter / }) }).evaluateAll((cards) =>
        cards.flatMap((card) => {
          const box = card.getBoundingClientRect();
          const out = [...card.querySelectorAll("*")].filter((part) => part.getBoundingClientRect().right > box.right - 8).map((part) => `past the card: ${part.textContent}`);
          // Each part of the word on one line: a range over a cut word has two boxes at two heights.
          const title = card.querySelector("[style*='--longest']")!;
          const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode())
            for (const match of node.textContent!.matchAll(/\S+/gu)) {
              const range = document.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) out.push(`cut: ${match[0]}`);
            }
          return out;
        }),
      );
      expect(problems, `${width}px, ${size}`).toEqual([]);
    }
    await page.evaluate(() => (document.documentElement.dataset.textSize = "default"));
    if (width === 1440 || width === 390) await shot(page, `words-${width}`);
  }
});
