import { mkdirSync } from "node:fs";
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";
import { saveAnalysis, saveAnalysisByParts } from "../../src/lib/lessons";
import { sampleAnalysis, sampleText } from "../../src/lib/sample";

// Chunk 7.2: what StudyDesk shows for a lesson whose parts arrived separately, and that a lesson
// saved the old way shows none of it. Screenshots only when FRENCHPREP_PARTS_SHOTS names a folder.

const created: string[] = [];
test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { id: { in: created } } });
});

async function lesson(status = "pending") {
  const row = await db.lesson.create({
    data: {
      title: "Leçon en parties",
      sourceType: "text",
      rawText: sampleText,
      analysisStatus: status,
      sentences: {
        create: sampleAnalysis.sentences.map((s, orderIndex) => ({ orderIndex, frenchText: s.frenchText, englishText: "" })),
      },
    },
  });
  created.push(row.id);
  return row.id;
}
function without(...keys: ("connectors" | "vocabularies" | "quizQuestions" | "sentences")[]) {
  const analysis = structuredClone(sampleAnalysis) as unknown as Record<string, unknown>;
  for (const key of keys) analysis[key] = "bad";
  return analysis;
}
const NOTE = /Cette leçon est prête en partie/;
// With link-lesson on v2 a lesson with parts missing shows the card that offers a retry, not the note.
const v2 = process.env.FRENCHPREP_ENGINE_LINK_LESSON !== "legacy";
async function expectMissing(page: import("@playwright/test").Page, legacyNote: string, ...labels: string[]) {
  if (!v2) return expect(page.getByText(legacyNote)).toBeVisible();
  const card = page.locator("[data-partial-state]");
  await expect(card).toBeVisible();
  for (const label of labels) await expect(card.getByRole("button", { name: `Réessayer : ${label}` })).toBeVisible();
}
const shots = process.env.FRENCHPREP_PARTS_SHOTS;

test("shots for review", async ({ page }) => {
  test.skip(!shots, "Only when FRENCHPREP_PARTS_SHOTS names a folder.");
  mkdirSync(shots!, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const connectors = await lesson();
  await saveAnalysisByParts(connectors, without("connectors"));
  const translations = await lesson();
  await saveAnalysisByParts(translations, without("sentences", "vocabularies"));
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value })), theme);
    for (const [name, id] of [["no-connectors", connectors], ["no-translations-words", translations]]) {
      await page.goto(`/study/${id}?mode=reading`);
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.screenshot({ path: `${shots}/${name}-${theme}.png` });
    }
    await page.goto("/reading");
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.screenshot({ path: `${shots}/library-${theme}.png` });
  }
});

test("a lesson missing its connectors shows what it has and says what's missing", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const id = await lesson();
  await saveAnalysisByParts(id, without("connectors"));
  const sentenceIds = (await db.sentence.findMany({ where: { lessonId: id }, orderBy: { orderIndex: "asc" } })).map((s) => s.id);
  await page.goto(`/study/${id}?mode=reading`);
  await expectMissing(page, "Les connecteurs ne sont pas encore disponibles ; le reste peut déjà être étudié.", "Connecteurs");
  // No analysis card on a partial lesson.
  await expect(page.getByText("MAKE THIS LESSON YOURS")).toHaveCount(0);
  // The sentences render on their saved IDs, the questions and word list are there.
  await expect(page.locator(`#sentence-${sentenceIds[0]}`)).toBeVisible();
  await expect(page.locator('[id^="sentence-"]')).toHaveCount(sentenceIds.length);
  await expect(page.locator("[data-lesson-quiz] [data-choice-rows]").first()).toBeVisible();
  await page.getByRole("button", { name: "Mots de la leçon", exact: true }).click();
  await expect(page.getByRole("button", { name: "Retenir la gratuité", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a lesson missing translations and words says so in the panel and under each sentence", async ({ page }) => {
  const id = await lesson();
  await saveAnalysisByParts(id, without("sentences", "vocabularies"));
  await page.goto(`/study/${id}?mode=reading`);
  await expectMissing(page, "Les traductions et le vocabulaire ne sont pas encore disponibles ; le reste peut déjà être étudié.", "Traductions", "Vocabulaire");
  await page.getByRole("button", { name: "Mots de la leçon", exact: true }).click();
  await expect(page.getByText(/^Le vocabulaire n’est pas encore disponible\. Survolez/)).toBeVisible();
  await page.getByRole("button", { name: /Afficher la traduction/ }).first().click();
  await expect(page.locator(".translation").first()).toHaveText("Traduction pas encore disponible.");
  await expect(page.getByText("Analysez cette leçon pour ajouter la traduction.")).toHaveCount(0);
});

test("a lesson missing its questions has no quiz, and the rest reads", async ({ page }) => {
  const id = await lesson();
  await saveAnalysisByParts(id, without("quizQuestions"));
  await page.goto(`/study/${id}?mode=reading`);
  await expectMissing(page, "Les questions ne sont pas encore disponibles ; le reste peut déjà être étudié.", "Questions de compréhension");
  await expect(page.locator("[data-lesson-quiz]")).toHaveCount(0);
  await page.getByRole("button", { name: "Mots de la leçon", exact: true }).click();
  await expect(page.getByRole("button", { name: "Retenir la gratuité", exact: true })).toBeVisible();
});

test("word interactions work on a partial lesson", async ({ page }) => {
  const id = await lesson();
  await saveAnalysisByParts(id, without("connectors"));
  await page.route("**/api/vocabulary/enrich", (route) => route.fulfill({ json: { reused: true } }));
  await page.goto(`/study/${id}?mode=reading`);
  const word = page.locator(".interactive-word").first();
  await word.hover();
  await expect(page.locator(".interactive-word-hover-tooltip").first()).toBeVisible();
  await page.getByRole("button", { name: "Mots de la leçon", exact: true }).click();
  await page.getByRole("button", { name: "Retenir la gratuité", exact: true }).click();
  await expect.poll(() => db.vocabularyItem.count({ where: { lessonId: id, saved: true } })).toBe(1);
});

test("finishing the missing part removes the note and keeps the sentences", async ({ page }) => {
  const id = await lesson();
  await saveAnalysisByParts(id, without("connectors"));
  const before = await db.sentence.findMany({ where: { lessonId: id }, orderBy: { orderIndex: "asc" } });
  await page.goto(`/study/${id}?mode=reading`);
  if (v2) await expect(page.locator("[data-partial-state]")).toBeVisible();
  else await expect(page.getByText(NOTE)).toBeVisible();
  await saveAnalysisByParts(id, sampleAnalysis);
  await page.reload();
  await expect(page.locator(`#sentence-${before[0].id}`)).toBeVisible();
  await expect(page.getByText(NOTE)).toHaveCount(0);
  expect(await db.sentence.findMany({ where: { lessonId: id }, orderBy: { orderIndex: "asc" } })).toEqual(before);
});

test("lessons saved the old way, ready or waiting, show no note and read as before", async ({ page }) => {
  const ready = await lesson();
  await saveAnalysis(ready, sampleAnalysis);
  await page.goto(`/study/${ready}?mode=reading`);
  await page.getByRole("button", { name: "Mots de la leçon", exact: true }).click();
  await expect(page.getByRole("button", { name: "Retenir la gratuité", exact: true })).toBeVisible();
  await expect(page.getByText(NOTE)).toHaveCount(0);
  await expect(page.getByText("MAKE THIS LESSON YOURS")).toHaveCount(0);

  const waiting = await lesson();
  await page.goto(`/study/${waiting}?mode=reading`);
  // On v2 the English card is gone and the card that offers to fill the lesson in takes its place.
  if (v2) await expect(page.locator("[data-partial-state]")).toBeVisible();
  else await expect(page.getByText("MAKE THIS LESSON YOURS")).toBeVisible();
  await expect(page.getByText(NOTE)).toHaveCount(0);
  await page.getByRole("button", { name: /Afficher la traduction/ }).first().click();
  await expect(page.locator(".translation").first()).toHaveText(v2 ? "Traduction pas encore disponible." : "Analysez cette leçon pour ajouter la traduction.");
});

test("the library says a partial lesson is ready in part", async ({ page }) => {
  const id = await lesson();
  await db.lesson.update({ where: { id }, data: { primarySkill: "reading", title: "Leçon en parties, bibliothèque" } });
  await saveAnalysisByParts(id, without("connectors"));
  await page.goto("/reading");
  await expect(page.getByText("Prêt en partie").first()).toBeVisible();
});
