// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { db } from "../../src/lib/db";
import type { Guide, Renewed } from "../../src/lib/grammar-guide/format";
import { guideLesson } from "../../src/lib/grammar-guide/to-studio";
import { ensureStudioRevision, saveStudioSet } from "../../src/lib/grammar-lab/studio-exercises";
import { mixedSeries } from "../fixtures/grammar-series";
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
  await expect(page.getByRole("region", { name: "Exercices" })).toContainText("Première mise en pratique");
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

test("a series with every way of working: played, marked, its mistakes again, then deleted", async ({ page }) => {
  await saveStudioSet(id, mixedSeries as never, crypto.randomUUID());
  await page.goto(`/grammar?lesson=${id}&mode=practice`);
  const book = page.getByRole("region", { name: "Exercices", exact: true }), leaf = book.getByRole("article"), press = (name: string | RegExp) => leaf.getByRole("button", { name, exact: typeof name === "string" }).click();
  const height = async () => Math.round((await leaf.boundingBox())!.height);
  await book.getByRole("navigation").getByRole("button", { name: /Au travail/ }).click();
  await expect(leaf.getByRole("heading", { name: "Au travail" })).toBeVisible();
  const size = await height();
  await press(/Commencer/);
  // 1. A choice, wrong: the reason, then on.
  await leaf.getByRole("group", { name: "Réponses" }).getByRole("button").first().click();
  await expect(leaf).toContainText("dont remplace de + le dossier");
  expect(await height()).toBe(size);
  await press(/Continuer/);
  // 2. The pieces of a sentence.
  for (const piece of ["Voici", "l’outil", "dont", "j’ai besoin"]) await leaf.getByRole("group", { name: "Morceaux" }).getByRole("button", { name: piece, exact: true }).click();
  await press(/Vérifier/);
  await press(/Continuer/);
  // 3. Pairs.
  for (const [left, right] of [["la réunion dont", "tout le monde parle"], ["la collègue que", "tu as croisée"], ["le bureau où", "je travaille"]]) { await press(left); await press(right); }
  await press(/Vérifier/);
  await press(/Continuer/);
  // 4. Said aloud, never marked.
  await expect(leaf.getByRole("button", { name: /^Écouter : C.est un projet/ })).toBeVisible();
  await press(/Je l’ai dite/);
  await press(/Continuer/);
  // 5. Heard, then built: the sentence is not written before the answer.
  await expect(leaf).not.toContainText("Le client dont j’oublie le nom a rappelé");
  for (const piece of ["Le client", "dont", "j’oublie le nom", "a rappelé"]) await leaf.getByRole("group", { name: "Morceaux" }).getByRole("button", { name: piece, exact: true }).click();
  await press(/Vérifier/);
  await press(/Continuer/);
  // 6. A conversation with holes, one of them wrong.
  for (const word of ["que", "que", "qui"]) await leaf.getByRole("group", { name: /Pour le trou/ }).getByRole("button", { name: word, exact: true }).click();
  expect(await height()).toBe(size);
  await press(/Vérifier/);
  await expect(leaf.getByRole("listitem").nth(1)).toContainText("dont");
  await press(/Voir le bilan/);
  await expect(leaf.getByRole("heading", { name: "Le bilan" })).toBeVisible();
  await expect(leaf).toContainText("4/6");
  await expect(leaf).toContainText("C’est le dossier dont je t’ai parlé.");
  // Only the two mistakes come back.
  await press(/Refaire mes erreurs/);
  await expect(leaf.getByRole("group", { name: "Les questions" }).getByRole("button")).toHaveCount(2);
  await leaf.getByRole("group", { name: "Réponses" }).getByRole("button", { name: /dont/ }).click();
  await press(/Continuer/);
  // Kept: found again after leaving; then the series goes, and the lesson's own stays.
  await page.reload();
  await expect(leaf.getByRole("heading", { name: "Au travail" })).toBeVisible();
  await press("Supprimer la série");
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer la série" }).click();
  await expect(leaf.getByRole("heading", { name: "Première mise en pratique" })).toBeVisible();
});
test("a new series is asked for as chosen, and a refusal keeps the choices", async ({ page }) => {
  let asked: Record<string, unknown> = {};
  await page.route("**/api/grammar-lab/studio/exercises/generate", (route) => { asked = route.request().postDataJSON(); return route.fulfill({ status: 500, json: { error: "La série n’a pas pu être créée." } }); });
  await page.goto(`/grammar?lesson=${id}&mode=practice`);
  const book = page.getByRole("region", { name: "Exercices", exact: true });
  await expect(book.getByRole("heading", { name: "Première mise en pratique" })).toBeVisible();
  await book.getByRole("button", { name: "Nouvelle série" }).click();
  await book.getByRole("button", { name: "Dialoguer" }).click();
  await book.getByRole("radio", { name: /8/ }).click();
  await book.getByRole("button", { name: "Au travail" }).click();
  await book.getByRole("button", { name: /Créer 8 questions/ }).click();
  await expect(book.getByRole("alert")).toContainText("n’a pas pu être créée");
  expect(asked).toMatchObject({ format: "conversation_gaps", count: 8, focus: "Au travail" });
});
