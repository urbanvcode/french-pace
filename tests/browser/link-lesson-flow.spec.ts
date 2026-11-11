import { mkdirSync } from "node:fs";
import { test, expect } from "./fixtures";
import type { Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { saveAnalysis } from "../../src/lib/lessons";
import { sampleAnalysis, sampleText } from "../../src/lib/sample";

// Chunk 7.6: one field, a lesson that opens at once and fills in place. Run once with the flag as
// it is (v2), with FRENCHPREP_LESSON_BUILD_HOLD_MS, and once with FRENCHPREP_ENGINE_LINK_LESSON=legacy
// (the test hold keeps a lesson visibly filling in). Shots only when FRENCHPREP_BUILD_SHOTS names a folder.

const v2 = process.env.FRENCHPREP_ENGINE_LINK_LESSON !== "legacy";
const shots = process.env.FRENCHPREP_BUILD_SHOTS;
const ids: string[] = [];
test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { id: { in: ids } } });
});

const TEXT =
  "Le maire a annoncé hier un bilan public de l’expérience menée dans la rue du marché. Pourtant, plusieurs commerçants craignaient de perdre leurs clients. En effet, les voitures ont laissé la place aux vélos dès le printemps. Par conséquent, la boulangerie du coin a vu sa fréquentation augmenter.";

async function openCreator(page: Page, skill: "reading" | "listening" = "reading") {
  await page.goto(`/${skill}`);
  await expect(async () => {
    // 12.2: each landing names its create button for its skill.
    await page.getByRole("button", { name: skill === "listening" ? "Créer une séance" : "Créer une lecture", exact: true }).first().click();
    await expect(page.locator(".lesson-creator")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
}
async function toTheField(page: Page, skill: "reading" | "listening" = "reading") {
  await openCreator(page, skill);
  // 12.1: one question at a time. The course, then « Votre document », and the one field.
  const creator = page.locator(".lesson-creator");
  await creator.getByRole("button", { name: /^TCF Canada/ }).click();
  await creator.getByRole("button", { name: /^Votre document/ }).click();
  await expect(creator.locator("[data-question] h3").last()).toHaveText("Votre document");
}
/** From the field to « Créer la séance »: the level and the quiz keep their defaults. */
async function createNow(page: Page) {
  const create = page.getByRole("button", { name: "Créer la séance", exact: true });
  for (let i = 0; i < 6 && !(await create.isVisible()); i++) {
    await page.getByRole("button", { name: "Continuer", exact: true }).click();
    await page.waitForTimeout(450);
  }
  await create.click();
}
async function savedLesson(status: string, parts: { part: string; status: string }[] = []) {
  const row = await db.lesson.create({
    data: {
      title: "Un bilan à la mairie",
      sourceType: "text",
      rawText: sampleText,
      analysisStatus: status,
      sentences: { create: sampleAnalysis.sentences.map((s, orderIndex) => ({ orderIndex, frenchText: s.frenchText, englishText: status === "ready" ? s.englishText : "" })) },
      parts: { create: parts },
    },
  });
  ids.push(row.id);
  return row.id;
}
const lessonIdFromUrl = (url: string) => url.match(/\/study\/([^?/]+)/)![1];
const done = (...names: string[]) => names.map((part) => ({ part, status: "done" }));

test("the older steps stay as they are while the flag is on legacy", async ({ page }) => {
  test.skip(v2, "Legacy only.");
  // On legacy a document's quiz stays optional: its switch is on the quiz question.
  await toTheField(page);
  await page.getByLabel("Lien ou texte").fill(TEXT);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(page.getByText("Analyse et quiz complets")).toBeVisible();
  const id = await savedLesson("pending");
  await page.goto(`/study/${id}?mode=reading`);
  await expect(page.getByText("MAKE THIS LESSON YOURS")).toBeVisible();
  await expect(page.getByTestId("lesson-build")).toHaveCount(0);
});

test("one field takes a link, a text or a file, and says what it understood", async ({ page }) => {
  test.skip(!v2, "v2 only.");
  await toTheField(page);
  const field = page.getByLabel("Lien, texte ou fichier");
  await expect(page.getByText("Collez un lien ou un texte, ou joignez un fichier audio.")).toBeVisible();
  await field.fill("https://www.rfi.fr/fr/france/20260101-un-titre");
  await expect(page.getByText("Lien RFI reconnu")).toBeVisible();
  await field.fill("https://www.youtube.com/watch?v=abcdefghijk");
  await expect(page.getByText("Vidéo YouTube reconnue")).toBeVisible();
  await field.fill("https://www.lemonde.fr/societe/article/x.html");
  await expect(page.getByText("Article reconnu")).toBeVisible();
  await field.fill("Bonjour");
  await expect(page.getByText(/un peu court/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuer", exact: true })).toBeDisabled();
  await field.fill(TEXT);
  await expect(page.getByText(/Texte reconnu · \d+ mots/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuer", exact: true })).toBeEnabled();
  await expect(page.getByText("Analyse et quiz complets")).toHaveCount(0);
});

test("a file turns the field into its transcript, and never promises one that can't be made", async ({ page }) => {
  test.skip(!v2, "v2 only.");
  await toTheField(page, "listening");
  // A text typed first is kept: it becomes the file's transcript.
  await page.getByLabel("Lien, texte ou fichier").fill(TEXT);
  await page.getByLabel("Fichier audio", { exact: true }).setInputFiles({ name: "entretien.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("ID3") });
  await expect(page.getByText(/Fichier audio · entretien\.mp3/)).toBeVisible();
  const field = page.getByLabel("Transcription");
  await expect(field).toHaveValue(TEXT);
  await field.fill("");
  // Tests run with no connection able to listen: the box asks for the text instead.
  await expect(field).toHaveAttribute("placeholder", "Collez ici la transcription du fichier.");
  await expect(page.getByText("Laissez vide pour la transcrire automatiquement.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continuer", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Retirer le fichier" }).click();
  await expect(page.getByLabel("Lien, texte ou fichier")).toBeVisible();
});

test("one action opens the lesson at once, with its text and the rest filling in", async ({ page }) => {
  test.skip(!v2, "v2 only.");
  await toTheField(page);
  await page.getByLabel("Lien, texte ou fichier").fill(TEXT);
  const started = Date.now();
  await createNow(page);
  await page.waitForURL(/\/study\//, { timeout: 15000 });
  await expect(page.locator(".lesson-creator")).toHaveCount(0);
  await expect(page.getByText("Le maire a annoncé hier").first()).toBeVisible({ timeout: 15000 });
  expect(Date.now() - started).toBeLessThan(8000);
  const id = lessonIdFromUrl(page.url());
  ids.push(id);
  // The page shows the build as it is when it renders. With FRENCHPREP_LESSON_BUILD_HOLD_MS (see the
  // header) it is still filling in. Without it, under FRENCHPREP_BLOCK_AI every part fails within
  // about 1 to 2.5 s, often before a cold page has rendered and polled once (1.5 s): then the honest
  // state is the stopped parts with their retry. Either way the lesson opened at once with its text.
  const filling = page.getByTestId("lesson-build");
  const stopped = page.locator("[data-partial-state]");
  await expect(filling.or(stopped)).toBeVisible();
  await expect(page.getByText("MAKE THIS LESSON YOURS")).toHaveCount(0);
  if (process.env.FRENCHPREP_LESSON_BUILD_HOLD_MS) {
    await expect(filling).toBeVisible();
    await expect(page.getByText(/Le reste de la leçon se prépare|Votre leçon se prépare/)).toBeVisible();
  }
});

test("a link that can't be read opens an empty lesson with a French sentence, and pasting the text finishes it", async ({ page }) => {
  test.skip(!v2, "v2 only.");
  await toTheField(page);
  await page.getByLabel("Lien, texte ou fichier").fill("https://exemple.invalid/article-protege");
  await createNow(page);
  await page.waitForURL(/\/study\//, { timeout: 15000 });
  ids.push(lessonIdFromUrl(page.url()));
  // No check on « Votre leçon se prépare » here: a link that can't be read can fail before the page paints, and then the
  // card never shows, which is right. What the learner must end up with is below. The two specs that hold a lesson filling in check the card.
  await expect(page.getByRole("heading", { name: "Cette leçon n’a pas encore de texte" })).toBeVisible({ timeout: 40000 });
  await expect(page.getByText("Cette source n’a pas pu être lue. Vérifiez le lien ou collez le texte, puis réessayez.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ajouter le texte" })).toBeDisabled();
  // Nothing to study yet: no empty reading desk under the card.
  await expect(page.getByText("Lire entre les mots")).toHaveCount(0);
  await page.getByLabel("Texte de la leçon").fill(TEXT);
  await page.getByRole("button", { name: "Ajouter le texte" }).click();
  // The reading desk appears in place, with the lesson's own sentences.
  await expect(page.locator('[id^="sentence-"]').first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Lire entre les mots")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cette leçon n’a pas encore de texte" })).toHaveCount(0);
});

test("a part that can't be made leaves the others, offers its own retry, and a retry touches only that part", async ({ page }) => {
  test.skip(!v2, "v2 only.");
  // No connection works in tests, so the parts fail on their own, which is the case to see.
  const id = await savedLesson("partial", done("translations", "vocabulary"));
  await db.lessonPart.createMany({ data: [{ lessonId: id, part: "questions", status: "failed" }, { lessonId: id, part: "connectors", status: "failed" }] });
  await page.goto(`/study/${id}?mode=reading`);
  await expect(page.getByTestId("lesson-build")).toHaveCount(0);
  const card = page.locator("[data-partial-state]");
  await expect(card).toBeVisible();
  await expect(card.getByText("Une partie du travail est prête")).toBeVisible();
  await expect(card.getByText("2 sur 4")).toBeVisible();
  // The card replaces the older note, so the same thing isn't said twice.
  await expect(page.getByText(/Cette leçon est prête en partie/)).toHaveCount(0);
  // The finished parts still work.
  await expect(page.locator('[id^="sentence-"]').first()).toBeVisible();
  const before = Object.fromEntries((await db.lessonPart.findMany({ where: { lessonId: id } })).map((p) => [p.part, p.updatedAt.getTime()]));
  await page.getByRole("button", { name: "Réessayer : Connecteurs" }).click();
  await expect.poll(async () => (await db.lessonPart.findUnique({ where: { lessonId_part: { lessonId: id, part: "connectors" } } }))!.updatedAt.getTime(), { timeout: 40000 }).toBeGreaterThan(before.connectors);
  const after = Object.fromEntries((await db.lessonPart.findMany({ where: { lessonId: id } })).map((p) => [p.part, p.updatedAt.getTime()]));
  for (const part of ["questions", "translations", "vocabulary"]) expect(after[part], `${part} was not touched`).toBe(before[part]);
});

test("stop works, and what is on screen after it is what is really left", async ({ page }) => {
  test.skip(!v2 || !process.env.FRENCHPREP_LESSON_BUILD_HOLD_MS, "v2 with the test hold only.");
  await toTheField(page);
  await page.getByLabel("Lien, texte ou fichier").fill(TEXT);
  await createNow(page);
  await page.waitForURL(/\/study\//, { timeout: 15000 });
  ids.push(lessonIdFromUrl(page.url()));
  await page.getByRole("button", { name: "Arrêter" }).click();
  await expect(page.locator("[data-partial-state]")).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("button", { name: "Réessayer", exact: true })).toBeVisible();
  await expect(page.getByText(/Cette action n’a pas abouti/)).toHaveCount(0);
});

test("leaving the page and coming back shows the live state", async ({ page }) => {
  test.skip(!v2 || !process.env.FRENCHPREP_LESSON_BUILD_HOLD_MS, "v2 with the test hold only.");
  await toTheField(page);
  await page.getByLabel("Lien, texte ou fichier").fill(TEXT);
  await createNow(page);
  await page.waitForURL(/\/study\//, { timeout: 15000 });
  const url = page.url();
  ids.push(lessonIdFromUrl(url));
  await expect(page.getByTestId("lesson-build")).toBeVisible();
  await page.goto("/reading");
  await page.goto(url);
  await expect(page.getByTestId("lesson-build")).toBeVisible();
  await expect(page.getByText(/Le reste de la leçon se prépare|Votre leçon se prépare/)).toBeVisible();
});

test("saved lessons open and read the same, with no card and no English panel", async ({ page }) => {
  const ready = await savedLesson("ready", done("questions", "translations", "vocabulary", "connectors"));
  await page.goto(`/study/${ready}?mode=reading`);
  await expect(page.locator('[id^="sentence-"]').first()).toBeVisible();
  await expect(page.getByTestId("lesson-build")).toHaveCount(0);
  await expect(page.locator("[data-partial-state]")).toHaveCount(0);
  await expect(page.getByText("MAKE THIS LESSON YOURS")).toHaveCount(0);
});

test("a lesson made the old way and waiting gets the new card instead of the English panel", async ({ page }) => {
  test.skip(!v2, "v2 only.");
  const id = await savedLesson("pending");
  await page.goto(`/study/${id}?mode=reading`);
  await expect(page.getByText("MAKE THIS LESSON YOURS")).toHaveCount(0);
  await expect(page.locator("[data-partial-state]")).toBeVisible();
  await expect(page.getByRole("button", { name: "Réessayer", exact: true })).toBeVisible();
});

test("what the learner reads has no technical word", async ({ page }) => {
  test.skip(!v2, "v2 only.");
  const id = await savedLesson("partial", done("translations"));
  await page.goto(`/study/${id}?mode=reading`);
  await expect(page.locator("[data-partial-state]")).toBeVisible();
  const text = await page.locator("[data-partial-state]").innerText();
  expect(text).not.toMatch(/\b(?:Gemini|Codex|OpenAI|Claude|API|token|job|provider|JSON|erreur|error|undefined)\b/i);
});

// ---------- shots ----------

test("shots for review", async ({ page }) => {
  test.skip(!shots, "Only when FRENCHPREP_BUILD_SHOTS names a folder.");
  test.setTimeout(900_000);
  const out = shots!;
  mkdirSync(out, { recursive: true });
  const settle = async () => {
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(700);
  };
  const lessons = {
    partial: await savedLesson("partial", done("translations", "vocabulary")),
    finished: await savedLesson("ready", done("questions", "translations", "vocabulary", "connectors")),
    waiting: await savedLesson("pending"),
  };
  await db.lessonPart.createMany({ data: [{ lessonId: lessons.partial, part: "questions", status: "failed" }, { lessonId: lessons.partial, part: "connectors", status: "failed" }] });
  for (const [width, height] of [[1280, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    for (const theme of ["light", "dark"]) {
      await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value })), theme);
      const name = (state: string) => `${out}/${state}-${width}-${theme}.png`;
      // The creator, at the field.
      await toTheField(page);
      await settle();
      await page.screenshot({ path: name("creator-empty") });
      await page.getByLabel(v2 ? "Lien, texte ou fichier" : "Lien ou texte").first().fill("https://www.rfi.fr/fr/france/20260101-un-titre");
      await settle();
      await page.screenshot({ path: name("creator-link") });
      // The lessons.
      for (const [state, id] of [["waiting", lessons.waiting], ["partial", lessons.partial], ["finished", lessons.finished]] as const) {
        await page.goto(`/study/${id}?mode=reading`);
        await settle();
        await page.screenshot({ path: name(`lesson-${state}`) });
        if (v2 && state === "partial") {
          // One part asked again: the progress comes back, and a stop returns to what was there.
          await page.getByRole("button", { name: "Réessayer : Connecteurs" }).click();
          await expect(page.getByTestId("lesson-build")).toBeVisible();
          await settle();
          await page.screenshot({ path: name("lesson-retry") });
          await page.getByRole("button", { name: "Arrêter" }).click();
          await expect(page.locator("[data-partial-state]")).toBeVisible({ timeout: 20000 });
        }
      }
      if (v2) {
        // Filling in place and an empty lesson, from a real start.
        await toTheField(page);
        await page.getByLabel("Lien, texte ou fichier").fill(TEXT);
        await createNow(page);
        await page.waitForURL(/\/study\//, { timeout: 15000 });
        ids.push(lessonIdFromUrl(page.url()));
        await settle();
        await page.screenshot({ path: name("lesson-filling") });
        await toTheField(page);
        await page.getByLabel("Lien, texte ou fichier").fill("https://exemple.invalid/article-protege");
        await createNow(page);
        await page.waitForURL(/\/study\//, { timeout: 15000 });
        ids.push(lessonIdFromUrl(page.url()));
        await settle();
        await page.screenshot({ path: name("lesson-source-running") });
        await expect(page.getByRole("heading", { name: "Cette leçon n’a pas encore de texte" })).toBeVisible({ timeout: 40000 });
        await settle();
        await page.screenshot({ path: name("lesson-empty") });
      }
    }
  }
});
