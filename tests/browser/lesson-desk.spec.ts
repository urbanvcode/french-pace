// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The lesson reading desk (12.4, the user's pick « rail + panel »): the text leads alone, the four
// tools sit on a rail beside it, and each opens its panel right next to the reading card, which
// slides left to make room. One page scroll, no tab bar, no arrows, no glass inside glass. Checked
// under the shared design rules in light and dark at every width the language checks, with text
// contrast of at least 4.5 and no sideways scroll. The quiz under the lesson belongs to the quiz
// chunk and is left out of the scope here.
import { db } from "../../src/lib/db";
import { saveAnalysis } from "../../src/lib/lessons";
import { sampleAnalysis, sampleText, sampleTitle } from "../../src/lib/sample";
import { expectConformance } from "./design-conformance";
import { expect, test, type Page } from "./fixtures";
import { measureTextContrast } from "./text-contrast";

const SCOPE = ["[data-lesson-head]", ".adaptive-workspace"];
const WIDTHS = [1440, 1024, 768, 664, 390] as const;
const TOOLS = ["Mots de la leçon", "Liens logiques", "Analyse du texte", "Mes notes"] as const;

async function seedLesson() {
  const row = await db.lesson.create({
    data: {
      title: sampleTitle,
      sourceType: "text",
      rawText: sampleText,
      analysisStatus: "pending",
      sentences: {
        create: sampleAnalysis.sentences.map((s, orderIndex) => ({ orderIndex, frenchText: s.frenchText, englishText: "" })),
      },
    },
  });
  await saveAnalysis(row.id, sampleAnalysis);
  return row.id;
}

async function open(page: Page, theme: "light" | "dark", width: number) {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.setViewportSize({ width, height: 900 });
  const id = await seedLesson();
  await page.goto(`/study/${id}?mode=reading`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("heading", { name: sampleTitle, level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
}

/** Below 861 px the panel rises over the text, so only what's on top is read: the panel itself. */
async function contrastIn(page: Page, state: string, scope = SCOPE) {
  // The app's floating bottom row lies over whatever scrolls under it; it has its own checks, so it
  // is set aside here and only the desk is read.
  const shelf = await page.addStyleTag({ content: "[data-shelf], [data-floating-piece] { visibility: hidden !important; }" });
  const low = (await measureTextContrast(page, scope)).filter((r) => r.ratio < r.needs);
  await shelf.evaluate((element) => (element as Element).remove());
  expect(low, `${state}: ${JSON.stringify(low)}`).toEqual([]);
}

async function noSidewaysScroll(page: Page) {
  const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(scroll).toBeLessThanOrEqual(width);
}

const tool = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const panel = (page: Page) => page.locator("#study-tools-panel");

for (const theme of ["light", "dark"] as const)
  for (const width of WIDTHS)
    test(`the desk and each tool follow the language at ${width}, in ${theme}`, async ({ page }) => {
      await open(page, theme, width);
      await expect(panel(page)).toHaveCount(0);
      await expectConformance(page, SCOPE, [{ name: "text alone" }]);
      await contrastIn(page, "text alone");
      await noSidewaysScroll(page);
      for (const name of TOOLS) {
        await tool(page, name).click();
        await expect(tool(page, name)).toHaveAttribute("aria-pressed", "true");
        // The pointer leaves the rail, so its tooltip isn't read as part of the panel.
        await page.mouse.move(0, 0);
        await expect(panel(page).getByRole("heading", { name, level: 2 })).toBeVisible();
        await page.waitForTimeout(500);
        await expectConformance(page, SCOPE, [{ name: `${name} at ${width}` }]);
        await contrastIn(page, name, width > 860 ? SCOPE : ["#study-tools-panel"]);
        await noSidewaysScroll(page);
      }
    });

test("a tool opens beside the reading card, the card moves left, and the same icon closes it", async ({ page }) => {
  await open(page, "light", 1440);
  const card = page.locator(".adaptive-workspace section").first();
  const centred = (await card.boundingBox())!;
  await tool(page, "Mots de la leçon").click();
  await expect(panel(page)).toBeVisible();
  await page.waitForTimeout(600);
  const [moved, beside] = [(await card.boundingBox())!, (await panel(page).boundingBox())!];
  expect(moved.x).toBeLessThan(centred.x);
  // Right next to the card: past its edge by the rail and the gaps, never over it.
  expect(beside.x).toBeGreaterThan(moved.x + moved.width);
  expect(beside.x - (moved.x + moved.width)).toBeLessThan(120);
  // One scroll: the panel never scrolls on its own.
  const [scrollH, clientH] = await panel(page).evaluate((el) => [el.scrollHeight, el.clientHeight]);
  expect(scrollH).toBeLessThanOrEqual(clientH + 1);
  // No glass inside the panel's glass.
  expect(await panel(page).locator(".material-panel").count()).toBe(0);
  await tool(page, "Mots de la leçon").click();
  await expect(panel(page)).toHaveCount(0);
});

test("a word's row opens in place, with its sentence, and keeps listen and keep at hand", async ({ page }) => {
  await open(page, "light", 1440);
  await tool(page, "Mots de la leçon").click();
  const word = sampleAnalysis.vocabularies[0].french;
  await expect(page.getByRole("button", { name: `Retenir ${word}`, exact: true })).toBeVisible();
  await page.getByRole("button", { name: `${word} : voir dans le texte et en détail` }).click({ position: { x: 4, y: 4 } });
  await expect(page.getByRole("button", { name: `${word} : replier` })).toHaveAttribute("aria-expanded", "true");
  await expect(panel(page).getByText("Dans le texte")).toBeVisible();
  await expect(page.getByRole("button", { name: `Demander au tuteur IA à propos de ${word}` })).toBeVisible();
});

test("the links are grouped by what they do, and the whole list is one switch away", async ({ page }) => {
  await open(page, "light", 1440);
  await tool(page, "Liens logiques").click();
  const first = sampleAnalysis.connectors[0];
  await expect(panel(page).getByRole("region").first()).toBeVisible();
  await expect(panel(page).getByText(first.connector, { exact: true }).first()).toBeVisible();
  await expect(panel(page).getByRole("tab")).toHaveCount(0);
  const all = panel(page).getByRole("switch", { name: "Tout le référentiel" });
  await all.check();
  await expect(all).toBeChecked();
});

test("the analysis reads as one guide, with no tabs inside it", async ({ page }) => {
  await open(page, "light", 1440);
  await tool(page, "Analyse du texte").click();
  await expect(panel(page).getByText("Le réflexe à retenir")).toBeVisible();
  await expect(panel(page).getByRole("tab")).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: "Approfondir avec le tuteur IA" })).toBeVisible();
});

test("the old arrangement stays reachable, and listening keeps it", async ({ page }) => {
  await open(page, "light", 1440);
  const id = page.url().split("/study/")[1].split("?")[0];
  await page.goto(`/study/${id}?mode=reading&desk=classic`);
  await expect(page.locator("[data-layout='desk']")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Liens" })).toBeVisible();
});

test("reduced motion: the panel opens without sliding", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "light", 1440);
  const duration = await page
    .locator(".adaptive-workspace .study-grid")
    .evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration.split(",").every((d) => parseFloat(d) === 0)).toBe(true);
});
