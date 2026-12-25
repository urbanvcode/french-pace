// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { db } from "../../src/lib/db";
import type { Guide, Renewed } from "../../src/lib/grammar-guide/format";
import { guideLesson } from "../../src/lib/grammar-guide/to-studio";
import { ensureStudioRevision } from "../../src/lib/grammar-lab/studio-exercises";
import { expect, test } from "./fixtures";

// The grammar lesson of 25 December 2026, on a real one: understood step by step, then a page to come back to.
const { renewed, ...guide } = JSON.parse(readFileSync("tests/fixtures/grammar-guide.json", "utf8")) as Guide & { renewed: Renewed };
const id = `g-${crypto.randomUUID()}`;
test.beforeAll(async () => { await ensureStudioRevision(guideLesson(guide as Guide, { id, level: "B1", category: "pronoms" }), { review: { approved: true }, provider: "test" }); });
test.afterAll(async () => { await db.grammarLabLesson.deleteMany({ where: { id: `studio:${id}` } }); });
/** As it is shown: no marks, curly apostrophes. */
const shown = (text: string) => text.replace(/\*/g, "").replace(/'/g, "’");
const learn = (page: Page) => page.getByRole("region", { name: "Comprendre" }), sheet = (page: Page) => page.getByRole("region", { name: "La fiche" });
const part = (page: Page, name: string) => page.getByRole("navigation", { name: "Parties de la leçon" }).getByRole("link", { name });

test("the steps lead to the page, which is where the lesson opens next time", async ({ page }) => {
  await page.goto(`/grammar?lesson=${id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Y et en" })).toBeVisible();
  await expect(learn(page)).toContainText("Vous allez à la boulangerie ?");
  await learn(page).getByRole("button", { name: "Continuer" }).click();
  await learn(page).getByRole("button", { name: /deux sandwichs/ }).first().click();
  await expect(learn(page)).toContainText("Sarah veut deux sandwichs");
  await learn(page).getByRole("button", { name: "Continuer" }).click();
  await page.reload();
  await expect(learn(page).getByRole("heading", { name: "La règle" })).toBeVisible();
  for (let step = 3; step < 10; step++) await learn(page).getByRole("button", { name: "Continuer" }).click();
  await expect(learn(page).getByRole("heading", { name: "À vous" })).toBeVisible();
  await learn(page).getByRole("button", { name: "Voir un exemple" }).click();
  await learn(page).getByRole("button", { name: "Ouvrir la fiche" }).click();
  await expect(sheet(page)).toBeVisible();
  await page.reload();
  await expect(sheet(page)).toBeVisible();
});
test("every chapter keeps the page's size, in French and in English", async ({ page }) => {
  await page.goto(`/grammar?lesson=${id}`);
  await part(page, "La fiche").click();
  const chapters = sheet(page).getByRole("navigation", { name: "Sommaire de la fiche" }).getByRole("button"), box = async () => { const { width, height } = (await sheet(page).boundingBox())!; return { width, height }; }, size = await box();
  // No conjugation in a lesson on pronouns.
  await expect(chapters).toHaveCount(12);
  for (const english of [false, true]) {
    if (english) await page.getByRole("switch", { name: "Explications en anglais" }).click();
    for (const chapter of await chapters.all()) {
      await chapter.click();
      expect(await box()).toEqual(size);
      expect(await sheet(page).getByRole("article").evaluate((node) => Math.round(node.getBoundingClientRect().bottom - node.parentElement!.getBoundingClientRect().bottom)), `${await chapter.textContent()} ${english}`).toBeLessThanOrEqual(0);
    }
  }
  await chapters.filter({ hasText: "Règles" }).click();
  await expect(sheet(page)).toContainText("Use y for where you are or where you’re going.".replace("’", "'"));
  await page.reload();
  await expect(page.getByRole("switch", { name: "Explications en anglais" })).toBeChecked();
});
test("a new scene is asked for, kept, and brings its own examples", async ({ page }) => {
  let scenes: Renewed[] = [];
  const asked: { lessonId: string }[] = [];
  await page.route("**/api/grammar-lab/studio/scene**", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { scenes } });
    asked.push(route.request().postDataJSON());
    if (asked.length === 1) return route.fulfill({ status: 503, json: { error: "Scène indisponible pour cet essai." } });
    scenes = [renewed];
    return route.fulfill({ json: { scene: renewed } });
  });
  await page.goto(`/grammar?lesson=${id}`);
  await learn(page).getByRole("button", { name: "Nouvelle scène" }).click();
  await expect(learn(page).getByRole("alert")).toContainText("Scène indisponible");
  await expect(learn(page)).toContainText("Vous allez à la boulangerie ?");
  await learn(page).getByRole("button", { name: "Nouvelle scène" }).click();
  await expect(learn(page)).toContainText(shown(renewed.scene.lines[0].fr));
  expect(asked.every((one) => one.lessonId === id)).toBe(true);
  await part(page, "La fiche").click();
  await sheet(page).getByRole("button", { name: "Exemples" }).click();
  await expect(sheet(page)).toContainText(shown(renewed.examples[0].fr));
  await sheet(page).getByRole("button", { name: "Précédent" }).click();
  await expect(sheet(page)).toContainText(shown(guide.examples[0].fr));
});
test("exercises, a text to have read, and a question to the tutor start from the lesson", async ({ page }) => {
  await page.goto(`/grammar?lesson=${id}&mode=practice`);
  await expect(page.getByRole("region", { name: "Exercices de grammaire" })).toContainText("Première mise en pratique");
  await part(page, "La fiche").click();
  await sheet(page).getByRole("button", { name: "En situation" }).click();
  await sheet(page).getByRole("button", { name: "L’écrire et le faire relire" }).click();
  await sheet(page).getByRole("textbox", { name: "Votre texte" }).fill("J’y vais lundi.");
  await expect(sheet(page).getByRole("button", { name: "Faire relire mon texte" })).toBeEnabled();
  await page.reload();
  await sheet(page).getByRole("button", { name: "L’écrire et le faire relire" }).click();
  await expect(sheet(page).getByRole("textbox", { name: "Votre texte" })).toHaveValue("J’y vais lundi.");
  await page.getByRole("button", { name: "Poser une question sur la leçon" }).click();
  await expect(page.getByRole("dialog").filter({ hasText: "Y et en" }).first()).toBeVisible();
});
