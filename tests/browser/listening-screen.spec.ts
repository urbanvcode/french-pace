// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Compréhension orale. The Activités listening screen as one card (22 Dec 2026): the recording and its
// cast on top, the question under it, the conversation beside it on request. And the listening side of the lesson desk, kept
// in its layout and restyled on the shared player. Both under the shared design rules, in light and
// dark, at every width the language checks, with text contrast of at least 4.5 and no sideways scroll.
import { db } from "../../src/lib/db";
import { listeningWav } from "../../src/lib/server/listening-audio";
import { listeningExerciseSchema } from "../../src/lib/schedule/listening-content";
import { listeningActivity, listeningExercise } from "../fixtures/listening-activity";
import { test, expect, type Page } from "./fixtures";
import { expectConformance } from "./design-conformance";
import { measureTextContrast } from "./text-contrast";

const WIDTHS = [1440, 1024, 768, 664, 390] as const;
const DESK = "[data-listening-desk]";
const URL = "/flashcards?tab=activities&schedule=player-plan&activity=listening-mission";

async function useTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
}

async function contrastIn(page: Page, state: string, scope: string[]) {
  // The app's floating bottom row lies over whatever scrolls under it and has its own checks.
  const shelf = await page.addStyleTag({ content: "[data-shelf], [data-floating-piece] { visibility: hidden !important; }" });
  const low = (await measureTextContrast(page, scope)).filter((r) => r.ratio < r.needs);
  await shelf.evaluate((element) => (element as Element).remove());
  expect(low, `${state}: ${JSON.stringify(low)}`).toEqual([]);
}

async function noSidewaysScroll(page: Page) {
  const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  expect(scroll).toBeLessThanOrEqual(width);
}

/** A listening activity in progress (or finished), with one kept recording of its dialogue. */
async function activity(page: Page, { finished = false }: { finished?: boolean } = {}) {
  const exercise = listeningExerciseSchema.parse({ ...listeningExercise, turns: [...listeningExercise.turns] });
  const audio = {
    id: "mock",
    url: "/api/scheduled-activities/audio/mock-wav",
    duration: exercise.turns.length,
    segments: exercise.turns.map((turn, index) => ({ turnIndex: index, speakerId: turn.speakerId, start: index, end: index + 1 })),
  };
  const attempt = {
    id: "screen-test",
    requestId: "req-screen",
    scheduleId: "player-plan",
    activityId: listeningActivity.id,
    activity: listeningActivity,
    status: finished ? "completed" : "in_progress",
    provider: "gemini",
    responses: {} as Record<string, string>,
    revision: 0,
    feedback: null,
    helpUsed: false,
    error: null,
    createdAt: "2026-10-22T06:00:00Z",
    writingPrompt: null,
    submissions: [],
    exercise: {
      ...exercise,
      scene: { setting: "cafe", description: "Une discussion autour d’un café" },
      questions: exercise.questions.map((q) => ({
        id: q.id,
        question: q.question,
        responseType: q.responseType,
        options: q.options,
        practiceFormat: q.practiceFormat,
        purpose: q.purpose,
      })),
    },
  };
  await page.route("**/api/listening-ambience", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: false } } }),
  );
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({ json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } } }),
  );
  await page.route("**/api/audio-lab/elevenlabs", (route) => route.fulfill({ json: { configured: false } }));
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "save") {
        attempt.responses = body.responses;
        attempt.revision++;
      }
      return route.fulfill({ json: { revision: attempt.revision } });
    }
    return route.fulfill({
      json: {
        task: { scheduleId: attempt.scheduleId, dateKey: "2026-10-22", activity: listeningActivity },
        resources: null,
        history: [{ id: attempt.id, format: "listening", status: attempt.status, createdAt: attempt.createdAt }],
        attempt,
      },
    });
  });
  await page.route(/\/api\/scheduled-activities\/audio\/versions(?:\?|$)/, (route) =>
    route.fulfill({
      json: {
        versions: [
          {
            id: "saved",
            provider: "legacy",
            status: "ready",
            createdAt: "",
            stage: "Prêt à écouter",
            completed: 1,
            total: 1,
            estimatedCredits: 0,
            voiceNames: {},
            cues: [],
            audio,
          },
        ],
      },
    }),
  );
  await page.route("**/api/scheduled-activities/audio/mock-wav", (route) =>
    route.fulfill({ contentType: "audio/wav", body: listeningWav(Buffer.alloc(exercise.turns.length * 48000)) }),
  );
  return exercise;
}

const player = (page: Page) => page.getByRole("region", { name: "Document sonore" });

for (const theme of ["light", "dark"] as const)
  test(`the listening screen follows the language at every width, in ${theme}`, async ({ page }) => {
    await useTheme(page, theme);
    const exercise = await activity(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(URL);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(player(page).getByRole("button", { name: "Écouter le document", exact: true })).toBeEnabled();
      for (const speaker of exercise.speakers)
        await expect(player(page).getByRole("list", { name: "Personnages" })).toContainText(speaker.name);
      await page.mouse.move(0, 0);
      await expectConformance(page, [DESK], [
        { name: `closed at ${width}` },
        {
          name: `with the text at ${width}`,
          open: (page) => player(page).getByRole("button", { name: "Afficher la transcription" }).click(),
        },
      ]);
      await contrastIn(page, `with the text at ${width}`, [DESK]);
      await noSidewaysScroll(page);
    }
  });

test("the recording stands over the question; the text opens beside the question and pushes nothing", async ({ page }) => {
  await activity(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(URL);
  await expect(player(page).getByRole("button", { name: "Écouter le document", exact: true })).toBeEnabled();
  // An open listening activity has listening's wash, not the flags of the Activités list.
  await expect(page.locator('.page-wash[data-skill="listening"]')).toHaveCount(1);
  const question = page.locator("[data-choice-question] h2");
  await page.waitForTimeout(800);
  const before = (await question.boundingBox())!;
  await player(page).getByRole("button", { name: "Afficher la transcription" }).click();
  const text = page.locator("[data-listening-talk]");
  await expect(text).toBeVisible();
  await page.waitForTimeout(300);
  const [after, beside] = [(await question.boundingBox())!, (await text.boundingBox())!];
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
  expect(beside.x).toBeGreaterThan(after.x + after.width);
  // The chosen answer takes the listening colour, over white ones.
  await page.getByRole("radio").first().click();
  const [picked, other] = [page.getByRole("radio").first(), page.getByRole("radio").nth(1)];
  await expect(picked).toHaveAttribute("aria-checked", "true");
  const fill = (row: typeof picked) => row.evaluate((element) => getComputedStyle(element).backgroundColor);
  await expect.poll(async () => (await fill(picked)) !== (await fill(other))).toBe(true);
  // The path marks it, and goes to any question; the ring follows.
  const path = page.locator("[data-quiz-path]");
  await expect(path.getByRole("button", { name: "Question 1, faite" })).toBeVisible();
  await path.getByRole("button", { name: /^Question 3,/ }).click();
  await expect(page.locator("[data-quiz-count]")).toContainText("Question 3");
});

test("the correction starts from who said the answer, plays only that, and marks it on the line", async ({ page }) => {
  const exercise = await activity(page, { finished: true });
  const question = exercise.questions.find((q) => q.responseType === "choice")!;
  const turn = 1;
  const quote = exercise.turns[turn].text;
  const speaker = exercise.speakers.find((one) => one.id === exercise.turns[turn].speakerId)!;
  await page.route(/\/api\/scheduled-activities\?/, (route) =>
    route.fulfill({
      json: {
        task: { scheduleId: "player-plan", dateKey: "2026-10-22", activity: listeningActivity },
        resources: null,
        history: [{ id: "screen-test", format: "listening", status: "completed", createdAt: "2026-10-22T06:00:00Z" }],
        attempt: {
          id: "screen-test", requestId: "req-screen", scheduleId: "player-plan", activityId: listeningActivity.id, activity: listeningActivity,
          status: "completed", provider: "gemini", responses: { [question.id]: question.options[1] }, revision: 1, helpUsed: false, error: null,
          createdAt: "2026-10-22T06:00:00Z", writingPrompt: null, submissions: [],
          feedback: { summary: "Bien.", nextStep: "Continuez." },
          results: {
            review: [{
              id: question.id, number: 1, prompt: question.question, instruction: null, sourceText: null, errorRange: null, section: null, verdict: "incorrect",
              body: { kind: "choice", options: question.options.map((text, index) => ({ text, number: index + 1, rationale: null, correct: index === 0, chosen: index === 1 })) },
              explanation: "Le dialogue le dit clairement.", comment: null,
              evidence: [{ quote, itemLabel: null, reasoning: null, location: { documentId: "d", blockId: "b", turnNumber: turn + 1, start: 0, end: quote.length } }],
            }],
            grades: { [question.id]: { verdict: "incorrect", correctIndex: 0, why: "Le dialogue le dit clairement.", whyEnglish: "The dialogue says so clearly." } },
          },
          exercise: { ...exercise, questions: [{ id: question.id, question: question.question, responseType: "choice", options: question.options, practiceFormat: question.practiceFormat }] },
        },
      },
    }),
  );
  await page.goto(URL);
  await page.getByRole("button", { name: "Revoir mon erreur" }).click();
  const proof = page.locator("[data-listening-proof]");
  await expect(proof).toContainText(speaker.name);
  await expect(proof).toContainText(quote.slice(0, 30));
  await expect(player(page)).toContainText("La réponse");
  await proof.getByRole("button", { name: "Réécouter ce passage" }).click();
  await expect(player(page).locator("[data-speaking]")).toContainText(speaker.name);
  // It stops at the end of that reply.
  await expect(player(page).getByRole("button", { name: "Continuer l’écoute" })).toBeVisible({ timeout: 4000 });
  expect(Number(await player(page).getByRole("slider", { name: "Position d’écoute" }).inputValue())).toBeLessThanOrEqual(turn + 1.1);
  const why = page.locator("[data-review-why]");
  await page.getByRole("button", { name: "En anglais" }).click();
  await expect(why).toContainText("The dialogue says so clearly.");
  await contrastIn(page, "correction", [DESK]);
});

test("the speaking one is ringed in the bar while the audio plays, and nothing moves while idle", async ({ page }) => {
  await activity(page);
  await page.goto(URL);
  const play = player(page).getByRole("button", { name: "Écouter le document", exact: true });
  await expect(play).toBeEnabled();
  // Idle: no animation runs anywhere in the player.
  const running = () =>
    player(page).evaluate((el) =>
      el.getAnimations({ subtree: true }).filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length,
    );
  await page.waitForTimeout(800);
  expect(await running()).toBe(0);
  await play.click();
  await expect(player(page).locator("[data-speaking]")).toHaveCount(1);
  await player(page).getByRole("button", { name: "Pause", exact: true }).click();
});

test("the menu, the scene's dialog and the notes follow the language", async ({ page }) => {
  await activity(page);
  await page.goto(URL);
  await expect(player(page).getByRole("button", { name: "Écouter le document", exact: true })).toBeEnabled();
  const menu = (page: Page) => player(page).getByRole("button", { name: "Réglages", exact: true }).click();
  await expectConformance(page, [DESK, "[role=dialog]"], [
    { name: "menu", open: menu, close: (page) => page.keyboard.press("Escape") },
    {
      name: "scene",
      open: async (page) => {
        await menu(page);
        await page.getByRole("button", { name: "Décor et ambiance", exact: true }).click();
      },
      close: (page) => page.keyboard.press("Escape"),
    },
    {
      name: "notes",
      open: async (page) => {
        await menu(page);
        await page.getByRole("button", { name: "Mes notes d’écoute", exact: true }).click();
      },
    },
  ]);
});

// The lesson desk's listening side: same layout, the shared player instead of the browser's.
const created: string[] = [];
test.afterAll(async () => {
  await db.lesson.deleteMany({ where: { id: { in: created } } });
});

async function listeningLesson(page: Page) {
  const sentences = ["La bibliothèque ouvre lundi.", "Elle reste ouverte tard le jeudi.", "Les enfants ont leur propre salle."];
  const row = await db.lesson.create({
    data: {
      title: "Une nouvelle bibliothèque",
      sourceType: "text",
      rawText: sentences.join("\n\n"),
      analysisStatus: "ready",
      timingSource: "subtitles",
      audioUrl: "/uploads/audio/screen-lesson.wav",
      sentences: {
        create: sentences.map((frenchText, orderIndex) => ({
          orderIndex,
          frenchText,
          englishText: "",
          startTimeMs: orderIndex * 1000,
          endTimeMs: (orderIndex + 1) * 1000,
        })),
      },
    },
  });
  created.push(row.id);
  await page.route("**/uploads/audio/screen-lesson.wav", (route) =>
    route.fulfill({ contentType: "audio/wav", body: listeningWav(Buffer.alloc(3 * 48000)) }),
  );
  await page.route("**/api/lessons/*/audio", (route) => route.fulfill({ json: { versions: [], blocker: null } }));
  return row.id;
}

for (const theme of ["light", "dark"] as const)
  test(`the lesson's listening desk follows the language at every width, in ${theme}`, async ({ page }) => {
    await useTheme(page, theme);
    const id = await listeningLesson(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/study/${id}?mode=listening`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const lessonPlayer = page.getByRole("region", { name: "Lecteur de la leçon" });
      await expect(lessonPlayer.getByRole("slider", { name: "Position d’écoute" })).toBeEnabled();
      // No browser audio controls: the shared player draws them.
      await expect(page.locator("audio[controls]")).toHaveCount(0);
      // Karaoké and the speeds share the row height.
      const heights = await lessonPlayer.evaluate((el) =>
        [...el.querySelectorAll('[aria-label="Karaoké synchronisé"], [role="tablist"]')].map((n) => Math.round(n.getBoundingClientRect().height)),
      );
      expect(new Set(heights).size).toBe(1);
      await page.mouse.move(0, 0);
      await expectConformance(page, [".adaptive-workspace"], [
        { name: `text hidden at ${width}` },
        {
          name: `text shown at ${width}`,
          open: (page) => page.getByRole("button", { name: "Afficher le texte" }).click(),
          close: (page) => page.getByRole("button", { name: "Masquer le texte" }).click(),
        },
      ]);
      await contrastIn(page, `lesson at ${width}`, [".adaptive-workspace"]);
      await noSidewaysScroll(page);
    }
  });

test("the lesson player plays, changes speed and repeats a sentence", async ({ page }) => {
  const id = await listeningLesson(page);
  await page.goto(`/study/${id}?mode=listening`);
  const lessonPlayer = page.getByRole("region", { name: "Lecteur de la leçon" });
  await expect(lessonPlayer.getByRole("slider", { name: "Position d’écoute" })).toBeEnabled();
  await lessonPlayer.getByRole("tab", { name: "Vitesse 0.85×" }).click();
  expect(await page.locator("audio").evaluate((el: HTMLAudioElement) => el.playbackRate)).toBe(0.85);
  await lessonPlayer.getByRole("button", { name: "Écouter la leçon" }).click();
  await expect(lessonPlayer.getByRole("button", { name: "Pause" })).toBeVisible();
  await lessonPlayer.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Afficher le texte" }).click();
  await page.getByRole("button", { name: "Repeat sentence 2" }).click();
  await expect(page.getByRole("button", { name: /Arrêter la répétition · phrase 2/ })).toBeVisible();
});
