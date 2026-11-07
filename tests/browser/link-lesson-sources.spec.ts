import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

// Chunk 7.1: the lesson creator's import path, through the real screen and the real route.
// No network: a pasted text needs none, and the private address is refused before any fetch.

// With link-lesson on v2 one field replaces these steps; link-lesson-flow.spec.ts covers that path.
const v2 = process.env.FRENCHPREP_ENGINE_LINK_LESSON !== "legacy";
const lessonIds: string[] = [];
test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { id: { in: lessonIds } } });
});

async function openImport(page: import("@playwright/test").Page, skill: "reading" | "listening", source: RegExp) {
  await page.goto(`/${skill}`);
  // A click before the page has hydrated is lost, so click again until the creator is open.
  await expect(async () => {
    await page.getByRole("button", { name: "Créer une leçon", exact: true }).first().click();
    await expect(page.locator(".lesson-creator")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await page.getByRole("button", { name: source }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
}

test("a pasted text becomes a lesson from the creator, one sentence row per paragraph", async ({ page }) => {
  test.skip(v2, "The one-field creator replaces these steps.");
  await openImport(page, "reading", /^Importer un texte/);
  await page.getByLabel(/^Titre/).fill("Texte collé 7.1");
  await page
    .getByLabel("Texte français")
    .fill("Le matin, Claire prend le train pour Lyon.\n\nElle arrive à neuf heures et commence son travail.");
  await page.getByLabel(/Analyse et quiz complets/).uncheck();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Créer la leçon", exact: true }).click();
  await page.waitForURL(/\/study\/[^/?]+\?mode=reading/);
  const id = /\/study\/([^/?]+)/.exec(page.url())![1];
  lessonIds.push(id);
  const lesson = await db.lesson.findUniqueOrThrow({
    where: { id },
    include: { sentences: { orderBy: { orderIndex: "asc" } } },
  });
  expect(lesson.title).toBe("Texte collé 7.1");
  expect(lesson.sourceType).toBe("text");
  expect(lesson.primarySkill).toBe("reading");
  expect(lesson.sentences.map((sentence) => sentence.frenchText)).toEqual([
    "Le matin, Claire prend le train pour Lyon.",
    "Elle arrive à neuf heures et commence son travail.",
  ]);
});

test("a link that can't be imported is explained in the creator and nothing is saved", async ({ page }) => {
  test.skip(v2, "The one-field creator opens the lesson first; its empty state is tested in link-lesson-flow.spec.ts.");
  const before = await db.lesson.count();
  await openImport(page, "reading", /^Lien vers un article/);
  await page.getByLabel(/Lien de l’article/).fill("https://127.0.0.1/article");
  await page.getByLabel(/Analyse et quiz complets/).uncheck();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Créer la leçon", exact: true }).click();
  await expect(page.getByText("Cette adresse ne peut pas être importée.")).toBeVisible();
  expect(await db.lesson.count()).toBe(before);
});

test("the import route keeps its answers: bad RFI and YouTube links are refused in words, text needs text", async ({ request }) => {
  const rfi = await request.post("/api/ingest", { data: { type: "rfi", url: "https://example.com/x" } });
  expect(rfi.status()).toBe(400);
  expect((await rfi.json()).error).toBe("Use an HTTPS RFI article or rfi.my link.");
  const youtube = await request.post("/api/ingest", { data: { type: "youtube", url: "http://www.youtube.com/watch?v=abcdefghijk" } });
  expect((await youtube.json()).error).toBe("Use an HTTPS YouTube link.");
  const empty = await request.post("/api/ingest", { data: { type: "text", rawText: "   " } });
  expect(empty.status()).toBe(400);
  expect((await empty.json()).error).toBe("Paste a French text to continue.");
  const ok = await request.post("/api/ingest", { data: { type: "text", title: "API 7.1", rawText: "Un.\n\nDeux.", level: "A2" } });
  expect(ok.status()).toBe(200);
  const { id } = await ok.json();
  lessonIds.push(id);
  expect(await db.sentence.count({ where: { lessonId: id } })).toBe(2);
});
