import { mkdirSync } from "node:fs";
import { test, expect } from "./fixtures";
import { db } from "../../src/lib/db";

// Chunk 7.3: what changes on screen with link-lesson on v2. Run once with the flag as it is and
// once with FRENCHPREP_ENGINE_LINK_LESSON=legacy. Screenshots only when FRENCHPREP_LINK_SHOTS names a folder.

const v2 = process.env.FRENCHPREP_ENGINE_LINK_LESSON !== "legacy";
const shots = process.env.FRENCHPREP_LINK_SHOTS;
const NOTE = "Ce document est trop court pour des questions de compréhension.";

const lessonIds: string[] = [];
test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { id: { in: lessonIds } } });
});

async function shortLesson(status: string, parts: { part: string; status: string }[]) {
  const text = "Le tramway de Lyon ouvre lundi.\n\nLa mairie est contente.";
  const lesson = await db.lesson.create({
    data: {
      title: "Une brève sur le tramway",
      sourceType: "text",
      rawText: text,
      analysisStatus: status,
      sentences: { create: text.split("\n\n").map((frenchText, orderIndex) => ({ orderIndex, frenchText, englishText: "In English." })) },
      parts: { create: parts },
    },
  });
  lessonIds.push(lesson.id);
  return lesson.id;
}
const allOthersDone = ["translations", "vocabulary", "connectors"].map((part) => ({ part, status: "done" }));

const TEXT =
  "Le matin, Claire prend le train pour Lyon. Elle arrive à neuf heures et commence son travail au bureau. Pourtant, ce jour-là, une grève bloque la gare et tout le monde attend sur le quai.";

/** 12.1: the course, « Votre document », a text in the one field, the level, then the quiz question. */
async function openOptions(page: import("@playwright/test").Page) {
  await page.goto("/reading");
  await expect(async () => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "reading" } })));
    await expect(page.locator(".lesson-creator")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await page.getByRole("button", { name: /^TCF Canada/ }).click();
  await page.getByRole("button", { name: /^Votre document/ }).click();
  await page.getByLabel(v2 ? "Lien, texte ou fichier" : "Lien ou texte").fill(TEXT);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(page.locator("[data-question] h3").last()).toHaveText("Combien de questions ?");
}

test("the questions choice is there on legacy, and gone on v2, with its depth setting kept", async ({ page }) => {
  await openOptions(page);
  await expect(page.getByLabel(/Analyse et quiz complets/)).toHaveCount(v2 ? 0 : 1);
  await expect(page.getByRole("group", { name: "Profondeur du quiz" })).toBeVisible();
});

test("the depth options: the whole surface, the keyboard, and an honest count", async ({ page }) => {
  await openOptions(page);
  const row = page.getByRole("group", { name: "Profondeur du quiz" });
  const option = (name: RegExp) => row.getByRole("button", { name });
  const auto = option(/^Adaptée à la durée/);
  const quick = option(/^Rapide/);
  const deep = option(/^Approfondie/);
  await expect(auto).toHaveAttribute("aria-pressed", "true");
  // A link lesson's count is a ceiling: a short source carries fewer questions.
  await expect(quick).toContainText(v2 ? "jusqu’à 5 questions" : "5 questions");
  await expect(deep).toContainText(v2 ? "jusqu’à 15 questions" : "15 questions");
  const [a, b] = [await auto.boundingBox(), await quick.boundingBox()];
  expect(a!.x + a!.width).toBeLessThan(b!.x);
  expect(await auto.evaluate((el) => getComputedStyle(el).borderRadius)).not.toBe("0px");
  // Mouse, at the very edge of the surface and not on its words: chosen, and on to the recap.
  const box = (await quick.boundingBox())!;
  await page.mouse.click(box.x + 3, box.y + box.height / 2);
  const recap = page.getByRole("list", { name: "Résumé de vos choix" });
  await expect(recap.locator("li").filter({ hasText: "Quiz" })).toContainText(v2 ? "Jusqu’à 5 questions" : "5 questions");
  // Keyboard: back with the pencil, Tab reaches the next option, Enter chooses it.
  await page.getByRole("button", { name: "Modifier : Quiz", exact: true }).click();
  await expect(quick).toHaveAttribute("aria-pressed", "true");
  await quick.focus();
  await page.keyboard.press("Tab");
  await expect(deep).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(recap.locator("li").filter({ hasText: "Quiz" })).toContainText(v2 ? "Jusqu’à 15 questions" : "15 questions");
});

test("a saved choice not to have questions can't skip them on v2", async ({ page }) => {
  // The choice is saved with a planned lesson's draft, which is where it could skip them unseen.
  await page.addInitScript((TEXT) =>
    localStorage.setItem(
      "frenchprep:planner-lesson:plan:activity",
      JSON.stringify({ step: 3, source: "text", title: "Un texte", text: TEXT, quiz: false }),
    ),
    TEXT,
  );
  await page.goto("/reading");
  await expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "reading", scheduleId: "plan", activityId: "activity" } })),
    );
    await expect(page.locator(".lesson-creator")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  // 12.1: the recap's quiz line says it.
  const recap = page.getByRole("list", { name: "Résumé de vos choix" });
  for (let i = 0; i < 8 && !(await recap.isVisible()); i++) {
    await page.getByRole("button", { name: "Continuer", exact: true }).click();
    await page.waitForTimeout(450);
  }
  await expect(recap.locator("li").filter({ hasText: "Quiz" })).toContainText(v2 ? "Adaptées au document" : "Sans quiz");
});

test("a short source's lesson says why it has no questions", async ({ page }) => {
  const id = await shortLesson("ready", [{ part: "questions", status: "too_short" }, ...allOthersDone]);
  await page.goto(`/study/${id}?mode=reading`);
  await expect(page.getByText(NOTE)).toBeVisible();
  await expect(page.getByText(/Cette leçon est prête en partie/)).toHaveCount(0);
  await expect(page.getByText("Le tramway de Lyon ouvre lundi.").first()).toBeVisible();
});

test("while the rest is missing, the note names only the rest and says why there are no questions", async ({ page }) => {
  const id = await shortLesson("partial", [{ part: "questions", status: "too_short" }, { part: "translations", status: "done" }, { part: "vocabulary", status: "done" }, { part: "connectors", status: "failed" }]);
  await page.goto(`/study/${id}?mode=reading`);
  await expect(page.getByText(NOTE)).toBeVisible();
  // On v2 the card that offers a retry says what is missing instead.
  if (v2) await expect(page.getByRole("button", { name: "Réessayer : Connecteurs" })).toBeVisible();
  else await expect(page.getByText("Les connecteurs ne sont pas encore disponibles ; le reste peut déjà être étudié.")).toBeVisible();
});

test("a longer finished lesson shows no such note", async ({ page }) => {
  const text = Array.from({ length: 50 }, () => "mot").join(" ");
  const lesson = await db.lesson.create({
    data: { title: "Sans note", sourceType: "text", rawText: text, analysisStatus: "ready", sentences: { create: [{ orderIndex: 0, frenchText: text, englishText: "x" }] } },
  });
  lessonIds.push(lesson.id);
  await page.goto(`/study/${lesson.id}?mode=reading`);
  await expect(page.getByRole("heading", { name: "Sans note" })).toBeVisible();
  await expect(page.getByText(NOTE)).toHaveCount(0);
});

test("shots for review", async ({ page }) => {
  test.skip(!shots, "Only when FRENCHPREP_LINK_SHOTS names a folder.");
  mkdirSync(shots!, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const ready = await shortLesson("ready", [{ part: "questions", status: "too_short" }, ...allOthersDone]);
  const partial = await shortLesson("partial", [{ part: "questions", status: "too_short" }, { part: "translations", status: "done" }, { part: "vocabulary", status: "done" }, { part: "connectors", status: "failed" }]);
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value })), theme);
    for (const [name, id] of [["short-ready", ready], ["short-partial", partial]]) {
      await page.goto(`/study/${id}?mode=reading`);
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${shots}/${name}-${theme}.png` });
    }
    await openOptions(page);
    // The whole section in the panel, not cut off at its bottom edge.
    await page.getByRole("button", { name: /Approfondi/ }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shots}/creator-${theme}.png` });
  }
});
