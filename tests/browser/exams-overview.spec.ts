// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The exams page and a finished exam's bilan (13.9, the user's pick « B · Repenser », 11 Nov 2026),
// on the real routes over rows this spec seeds in the isolated database. Workers run one at a time,
// so each test starts from no exam rows at all.
import { db } from "../../src/lib/db";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { prepare, settle } from "./activites-fixture";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";
import {
  competencyConfig,
  createCompetencySet,
  createReadingSet,
  expressionUnits,
  listeningUnits,
  readingConfig,
  readingUnits,
} from "../fixtures/exam-session";

const EXAM_KINDS = ["competency_exam_set", "competency_exam_attempt", "reading_exam_set", "reading_exam_attempt"];
const PAGE = "[data-exams-overview]";
const BILAN = "[data-exam-bilan]";

const attemptMeta = (over: Record<string, unknown>) => ({
  mode: "practice",
  startedAt: Date.now() - 600_000,
  deadlineAt: null,
  index: 1,
  phase: "finished",
  phaseDeadline: null,
  consumed: ["u1", "u2"],
  interrupted: false,
  flags: [],
  drafts: {},
  answers: {},
  turns: {},
  recordings: {},
  ...over,
});

/** A TCF listening set with one finished attempt (1 right, 1 wrong, 1 blank) and one still open, a TEF
 * writing set and a TCF reading set, neither tried. */
async function seed() {
  await db.practiceSession.deleteMany({ where: { kind: { in: EXAM_KINDS } } });
  const listening = await createCompetencySet(db, competencyConfig({ exam: "tcf", skill: "listening" }), listeningUnits(), 1800);
  await db.practiceSession.update({
    where: { id: listening.id },
    data: { metaJson: JSON.stringify({ config: competencyConfig({ exam: "tcf", skill: "listening" }), title: "Écoute du marché" }) },
  });
  const finished = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      reference: listening.id,
      status: "completed",
      completedAt: new Date(Date.now() - 86_400_000),
      durationSeconds: 540,
      questionsJson: "{}",
      metaJson: JSON.stringify(
        attemptMeta({
          answers: { u1q1: 2, u1q2: 1 },
          result: {
            score: 1,
            total: 3,
            unanswered: 1,
            breakdown: { dialogue: { correct: 1, total: 2 }, spoken: { correct: 0, total: 1 } },
            corrections: [],
            estimate: {
              status: "provisional",
              cefr: "B1",
              nclc: "5",
              scoreRange: [380, 420],
              scale: "/699",
              explanation: "Repère de pratique basé sur la difficulté des questions.",
              version: "practice-ability-v3",
            },
          },
        }),
      ),
    },
  });
  const open = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      reference: listening.id,
      status: "in_progress",
      questionsJson: "{}",
      metaJson: JSON.stringify(attemptMeta({ phase: "response", index: 0, consumed: ["u1"] })),
    },
  });
  const writingConfig = competencyConfig({ exam: "tef", skill: "writing" });
  const writing = await createCompetencySet(db, writingConfig, expressionUnits(writingConfig));
  await db.practiceSession.update({
    where: { id: writing.id },
    data: { metaJson: JSON.stringify({ config: writingConfig, title: "Lettre au voisinage" }) },
  });
  const reading = readingConfig();
  const lessonId = await createReadingSet(db, reading, readingUnits(reading));
  return { listening, finished, open, writing, lessonId };
}

async function openPage(page: Page, theme: "light" | "dark" = "light", width = 1440, path = "/exams") {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await prepare(page, theme);
  await page.setViewportSize({ width, height: width > 500 ? 1000 : 844 });
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await expect(page.locator(path === "/exams" ? PAGE : BILAN)).toBeVisible();
  if (path !== "/exams") await expect(page.locator("[data-results-list]")).toBeVisible();
  await settle(page);
  return errors;
}

/** Presses Tab until the focused element is the one named, so a run uses the keyboard only. */
async function tabTo(page: Page, name: RegExp, max = 120) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el ? `${el.getAttribute("aria-label") ?? ""} ${el.textContent ?? ""}`.trim() : "";
    });
    if (name.test(label)) return;
  }
  throw new Error(`Never reached ${name} with Tab`);
}

test.beforeEach(async () => {
  await db.practiceSession.deleteMany({ where: { kind: { in: EXAM_KINDS } } });
});

test("an empty page says where series will come from", async ({ page }) => {
  await openPage(page);
  await expect(page.locator('[data-exams-empty="sets"]')).toContainText("Aucune série pour l’instant");
  await expect(page.locator("[data-exams-board] [data-exams-cell]")).toHaveCount(4);
  await expect(page.locator("[data-exams-cell][data-empty]")).toHaveCount(4);
  await page.getByRole("tab", { name: /Tentatives/ }).click();
  await expect(page.locator('[data-exams-empty="attempts"]')).toContainText("Aucune tentative pour l’instant");
});

test("where you stand leads, one head over the wash, no eyebrow", async ({ page }) => {
  await seed();
  const errors = await openPage(page);
  await expect(page.locator(".page-wash")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Examens", exact: true })).toBeVisible();
  await expect(page.getByText("TCF ET TEF CANADA · QUATRE COMPÉTENCES")).toHaveCount(0);
  const board = page.locator("[data-exams-board]");
  await expect(board.getByRole("tab", { name: "TCF Canada" })).toHaveAttribute("aria-selected", "true");
  const listening = board.locator('[data-exams-cell="listening"]');
  await expect(listening).toContainText("B1");
  await expect(listening).toContainText("NCLC 5");
  await expect(listening.getByRole("link", { name: /Voir le bilan/ })).toHaveAttribute("href", /\/exams\/.+attempt=/);
  await expect(board.locator('[data-exams-cell="reading"]')).toContainText("Pas encore passé");
  // TEF has no attempt yet: every competence offers to start.
  await board.getByRole("tab", { name: "TEF Canada" }).click();
  await expect(board.locator("[data-exams-cell][data-empty]")).toHaveCount(4);
  // The open attempt waits under « À reprendre ».
  await expect(page.locator("[data-exams-open]")).toContainText("Écoute du marché");
  expect(errors).toEqual([]);
});

test("« Commencer » and « Nouvelle série » open the creator on an exam series", async ({ page }) => {
  await seed();
  await openPage(page);
  await page.evaluate(() => {
    (window as unknown as { asked: unknown[] }).asked = [];
    window.addEventListener("frenchprep:create-lesson", (event) =>
      (window as unknown as { asked: unknown[] }).asked.push((event as CustomEvent).detail),
    );
  });
  await whenHydrated(page.getByRole("button", { name: /Créer une série : Compréhension écrite/ }));
  await page.getByRole("button", { name: /Créer une série : Compréhension écrite/ }).click();
  const creator = page.locator("dialog.lesson-creator[open]");
  await expect(creator).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(creator).toHaveCount(0);
  await page.getByRole("button", { name: "Nouvelle série" }).first().click();
  await expect(creator).toBeVisible();
  const asked = await page.evaluate(() => (window as unknown as { asked: unknown[] }).asked);
  expect(asked).toEqual([
    { skill: "reading", exam: "tcf", examFormat: true, readingFormat: "exam" },
    { chooseSkill: true, examFormat: true, readingFormat: "exam" },
  ]);
});

test("series as cards: filters, search and its reset", async ({ page }) => {
  await seed();
  await openPage(page);
  const cards = page.locator("[data-exams-sets] article");
  await expect(cards).toHaveCount(3);
  const listening = page.locator("[data-exams-sets] article", { hasText: "Écoute du marché" });
  await expect(listening).toHaveAttribute("data-state", "progress");
  await expect(listening.getByRole("button", { name: "Reprendre : Écoute du marché" })).toBeVisible();
  await expect(listening).toContainText("1 sur 2 tentatives terminées");
  await page.getByRole("button", { name: "Filtrer : Compétence" }).click();
  await page.getByRole("radio", { name: "Compréhension orale" }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: "Filtrer : Examen" }).click();
  await page.getByRole("radio", { name: "TEF Canada" }).click();
  await expect(page.locator('[data-exams-empty="filters"]')).toBeVisible();
  await page.locator('[data-exams-empty="filters"]').getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await expect(cards).toHaveCount(3);
  await page.getByRole("searchbox", { name: "Rechercher une série" }).fill("voisinage");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Lettre au voisinage");
});

test("selecting series and deleting them asks first", async ({ page }) => {
  const { writing } = await seed();
  await openPage(page);
  await page.getByRole("button", { name: "Sélectionner", exact: true }).click();
  await page.getByRole("button", { name: "Sélectionner : Lettre au voisinage" }).click();
  await expect(page.locator("[data-exams-sets] article[data-selected]")).toHaveCount(1);
  await page.getByRole("button", { name: "Supprimer la sélection" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Supprimer cette série ?");
  await dialog.getByRole("button", { name: "Supprimer la série" }).click();
  await expect(page.locator("[data-exams-sets] article")).toHaveCount(2);
  expect(await db.practiceSession.findUnique({ where: { id: writing.id } })).toBeNull();
});

test("every attempt in one list, with its result, filters and delete", async ({ page }) => {
  const { finished } = await seed();
  await openPage(page);
  await page.getByRole("tab", { name: /Tentatives/ }).click();
  const rows = page.locator("[data-exams-attempts] li");
  await expect(rows).toHaveCount(2);
  const done = page.locator(`[data-exams-attempt="${finished.id}"]`);
  await expect(done).toContainText("B1 · NCLC 5");
  await expect(done).toContainText("9 min 00 s");
  await expect(page.locator('[data-exams-attempt][data-state="open"]')).toContainText("En cours");
  await page.getByRole("button", { name: "Filtrer : Statut" }).click();
  await page.getByRole("radio", { name: "Terminée" }).click();
  await expect(rows).toHaveCount(1);
  await done.getByRole("button", { name: /Supprimer la tentative/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer la tentative" }).click();
  await expect(page.locator('[data-exams-empty="filters"]')).toBeVisible();
  expect(await db.practiceSession.findUnique({ where: { id: finished.id } })).toBeNull();
});

test("the bilan: score, the shared answers, Analyser, the series beside", async ({ page }) => {
  const { listening, finished, open } = await seed();
  const errors = await openPage(page, "light", 1440, `/exams/${listening.id}?attempt=${finished.id}`);
  const bilan = page.locator(BILAN);
  await expect(bilan.getByRole("heading", { name: "Votre bilan", exact: true })).toBeVisible();
  await expect(bilan.getByRole("heading", { name: "Votre résultat", exact: true })).toBeVisible();
  await expect(bilan.locator("[data-results-cefr]")).toContainText("B1");
  await expect(bilan.getByRole("link", { name: "Analyser mes réponses" })).toHaveAttribute(
    "href",
    `/analyser?source=competency_exam&id=${finished.id}`,
  );
  // The shared list: what to look at first, then all.
  await expect(bilan.locator('[data-results-filter="review"]')).toContainText("2");
  await bilan.locator('[data-results-filter="all"]').click();
  await expect(bilan.locator("[data-results-list] > li")).toHaveCount(3);
  // The series beside: its attempts and the next one.
  const rail = bilan.getByRole("complementary", { name: "Cette série" });
  await expect(rail.getByRole("heading", { name: "Mes tentatives" })).toBeVisible();
  await expect(rail.getByRole("button", { name: /Reprendre : tentative/ })).toHaveCount(1);
  await expect(rail.getByRole("tab", { name: "Simulation chronométrée" })).toBeVisible();
  await expect(rail.getByRole("button", { name: "Refaire l’épreuve" })).toBeVisible();
  // Each answer opens again in the player's own review (13.7: the shared quiz, with the audio's transcript).
  await bilan.getByRole("button", { name: "Revoir la question 1" }).click();
  await expect(page.locator("[data-quiz-question]")).toBeVisible();
  expect(open.id).toBeTruthy();
  expect(errors).toEqual([]);
});

test("a reading bilan opens a question in the player's review", async ({ page }) => {
  const reading = readingConfig();
  const lessonId = await createReadingSet(db, reading, readingUnits(reading));
  const start = await page.request.post("/api/reading/exam/session", { data: { lessonId, action: "start" } });
  const { sessionId } = await start.json();
  await page.request.post("/api/reading/exam/session", { data: { lessonId, sessionId, action: "finish", answers: {} } });
  await openPage(page, "light", 1440, `/study/${lessonId}?mode=reading&attempt=${sessionId}`);
  const bilan = page.locator(BILAN);
  await expect(bilan.getByRole("heading", { name: "Votre bilan", exact: true })).toBeVisible();
  await expect(bilan.locator("[data-results-list] > li").first()).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`the design language holds on the page: ${theme}`, async ({ page }) => {
    await seed();
    await openPage(page, theme);
    await expectConformance(page, [PAGE], [
      { name: "series" },
      { name: "TEF", open: (p) => p.getByRole("tab", { name: "TEF Canada" }).click() },
      { name: "a card hovered", open: (p) => p.locator("[data-exams-sets] article").first().hover() },
      {
        name: "a filter open",
        open: (p) => p.getByRole("button", { name: "Filtrer : Compétence" }).click(),
        close: (p) => p.keyboard.press("Escape"),
      },
      {
        name: "selecting",
        open: (p) => p.getByRole("button", { name: "Sélectionner", exact: true }).click(),
        close: (p) => p.getByRole("button", { name: "Terminer la sélection" }).click(),
      },
      { name: "attempts", open: (p) => p.getByRole("tab", { name: /Tentatives/ }).click() },
      {
        name: "delete asked",
        open: (p) => p.locator("[data-exams-attempts] li").getByRole("button", { name: /Supprimer la tentative/ }).first().click(),
        close: (p) => p.keyboard.press("Escape"),
      },
    ]);
  });

  test(`the design language holds on the bilan: ${theme}`, async ({ page }) => {
    const { listening, finished } = await seed();
    await openPage(page, theme, 1440, `/exams/${listening.id}?attempt=${finished.id}`);
    // The player's own review inside the bilan is 13.7's and 13.8's to rebuild.
    await page.evaluate(() => document.querySelectorAll("[data-exam-bilan] details, [data-exam-bilan] nav").forEach((el) => el.setAttribute("data-conformance-skip", "")));
    await expectConformance(page, [BILAN], [
      { name: "to review" },
      { name: "all answers", open: (p) => p.locator('[data-results-filter="all"]').click() },
      { name: "simulation next", open: (p) => p.getByRole("tab", { name: "Simulation chronométrée" }).click() },
    ]);
  });

  for (const width of [1440, 390])
    test(`text reads at 4.5 or more: ${theme} ${width}`, async ({ page }) => {
      const { listening, finished } = await seed();
      await openPage(page, theme, width);
      for (const view of ["Séries", "Tentatives"]) {
        await page.getByRole("tab", { name: new RegExp(view) }).click();
        await page.waitForTimeout(500);
        const low = (await measureTextContrast(page, [PAGE])).filter((r) => r.ratio < r.needs);
        expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
      }
      await openPage(page, theme, width, `/exams/${listening.id}?attempt=${finished.id}`);
      const low = (await measureTextContrast(page, ["[data-exam-bilan] > header", "[data-exam-bilan] aside", "[data-exam-results]", "[data-results-list]"])).filter(
        (r) => r.ratio < r.needs,
      );
      expect(low, low.map((r) => `${r.text}: ${r.ratio.toFixed(2)}`).join("\n")).toEqual([]);
    });
}

for (const width of [1440, 1024, 768, 664, 390])
  test(`no sideways scroll: ${width}`, async ({ page }) => {
    const { listening, finished } = await seed();
    await openPage(page, "light", width);
    for (const view of ["Séries", "Tentatives"]) {
      await page.getByRole("tab", { name: new RegExp(view) }).click();
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${view} at ${width}`).toBe(true);
    }
    await openPage(page, "light", width, `/exams/${listening.id}?attempt=${finished.id}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `bilan at ${width}`).toBe(true);
  });

test("a keyboard-only run: the page, its views and filters, then a bilan", async ({ page }) => {
  const { listening, finished } = await seed();
  await openPage(page);
  // The exam switch: one stop in the Tab order, the arrows move.
  await tabTo(page, /^TCF Canada/);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "TEF Canada" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft");
  // The collection's views, then a filter chosen from its popover with the keys.
  await tabTo(page, /^Séries/);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /Tentatives/ })).toHaveAttribute("aria-selected", "true");
  await tabTo(page, /Filtrer : Compétence/);
  await page.keyboard.press("Enter");
  await tabTo(page, /Compréhension orale/, 10);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-exams-attempts] li")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Filtrer : Compétence" })).toHaveText(/Compréhension orale/);
  // A bilan, opened from its row with Enter.
  await tabTo(page, new RegExp(`Voir le bilan : Écoute du marché`));
  await page.keyboard.press("Enter");
  await page.waitForURL(new RegExp(`attempt=${finished.id}`));
  await expect(page.locator("[data-results-list]")).toBeVisible();
  expect(listening.id).toBeTruthy();
  await tabTo(page, /^Tout/);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-results-list] > li")).toHaveCount(3);
  await tabTo(page, /Refaire l’épreuve/);
  await expect(page.locator(":focus")).toBeVisible();
});
