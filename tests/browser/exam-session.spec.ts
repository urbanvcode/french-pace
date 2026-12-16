// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The exam pages on the 13.2 engine, read the way a browser receives them: every page and reply is
// searched for answer keys while a session is open, and attempts stored before versions still open.
import { db } from "../../src/lib/db";
import { test, expect, type Page } from "./fixtures";
import {
  competencyConfig,
  createCompetencySet,
  createReadingSet,
  expressionUnits,
  KEY_MARK,
  listeningUnits,
  readingConfig,
  readingUnits,
} from "../fixtures/exam-session";

/** Keeps the body of everything the app's own server sends this page: documents, page data and replies. */
function watchResponses(page: Page) {
  const bodies: Promise<{ url: string; text: string }>[] = [];
  page.on("response", (response) => {
    if (!response.url().startsWith(new URL(page.url() === "about:blank" ? process.env.FRENCHPREP_TEST_BASE_URL! : page.url()).origin)) return;
    const type = response.headers()["content-type"] ?? "";
    if (!/html|json|x-component|text\/plain/.test(type)) return;
    bodies.push(
      response
        .text()
        .then((text) => ({ url: response.url(), text }))
        .catch(() => ({ url: response.url(), text: "" })),
    );
  });
  return {
    async withKeys() {
      const seen = await Promise.all(bodies);
      // The marked text, and a key's bare field: a right answer is only "B" or 2, with no mark to find.
      return seen
        .filter((b) => b.text.includes(KEY_MARK) || /correctOption|distractorNotes|\\?"answer\\?":/.test(b.text))
        .map((b) => b.url);
    },
    async count() {
      return (await Promise.all(bodies)).filter((b) => b.text).length;
    },
  };
}

const shortReading = readingConfig();
const NOW = () => Date.now();

test("reading simulation: no key reaches the browser until it ends", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  const responses = watchResponses(page);
  await page.goto(`/study/${lessonId}?mode=reading`);
  await page.getByRole("radio", { name: /Simulation chronométrée/ }).or(page.getByRole("button", { name: /Simulation chronométrée/ })).first().click();
  await page.getByRole("button", { name: "Commencer ou reprendre" }).click();
  const options = page.getByRole("radiogroup").first().getByRole("radio");
  await expect(options).toHaveCount(4);
  const saved = page.waitForResponse((r) => r.url().includes("/api/reading/exam/session") && r.request().postDataJSON().action === "save");
  await options.nth(1).click();
  await saved;
  // Reloading while it is open resumes it, and still carries no key.
  await page.reload();
  await expect(page.getByRole("radiogroup").first().getByRole("radio").nth(1)).toHaveAttribute("aria-checked", "true");
  expect(await responses.count()).toBeGreaterThan(3);
  expect(await responses.withKeys()).toEqual([]);
  expect(await page.content()).not.toContain(KEY_MARK);

  // The shared quiz's capsule ends the attempt early, through its dialog (13.7).
  await page.locator("[data-quiz-finish-tool]").click();
  const finished = page.waitForResponse((r) => r.url().includes("/api/reading/exam/session") && r.request().postDataJSON().action === "finish");
  await page.getByRole("alertdialog").getByRole("button", { name: "Terminer l’épreuve" }).click();
  expect((await (await finished).json()).result.score).toBe(1);
  await expect(page.getByRole("heading", { name: "Votre résultat", exact: true })).toBeVisible();
  expect(await responses.withKeys()).toContainEqual(expect.stringContaining("/api/reading/exam/session"));
});

test("reading practice: a key only comes for the question just answered", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  await page.goto(`/study/${lessonId}?mode=reading`);
  await page.getByRole("button", { name: "Commencer ou reprendre" }).click();
  const options = page.getByRole("radiogroup").first().getByRole("radio");
  await expect(options).toHaveCount(4);
  // The check is the player's own, with immediate correction switched on.
  const reply = await page.request.post("/api/reading/exam/session", {
    data: { lessonId, action: "start" },
  });
  const { sessionId } = await reply.json();
  const unanswered = await page.request.post("/api/reading/exam/session", {
    data: { lessonId, sessionId, action: "correct", questionId: "u3q1" },
  });
  expect((await unanswered.json()).correction).toBeUndefined();
  const answered = await page.request.post("/api/reading/exam/session", {
    data: { lessonId, sessionId, action: "correct", questionId: "u3q1", answers: { u3q1: "A" } },
  });
  expect((await answered.json()).correction.correctOption).toBe("B");
});

test("listening and speaking pages carry no key, transcript or hidden option", async ({ page }) => {
  const listening = await createCompetencySet(db, competencyConfig({ exam: "tcf", skill: "listening" }), listeningUnits());
  const responses = watchResponses(page);
  await page.goto(`/exams/${listening.id}`);
  await expect(page.getByRole("button", { name: /Commencer|Chargement|audio/i }).first()).toBeVisible();
  const started = await page.request.post("/api/exams/session", { data: { setId: listening.id, action: "start" } });
  const body = await started.text();
  expect(body).not.toContain(KEY_MARK);
  const { sessionId } = JSON.parse(body);
  await page.goto(`/exams/${listening.id}?attempt=${sessionId}`);
  await page.waitForLoadState("domcontentloaded");
  const speakingConfig = competencyConfig({ exam: "tcf", skill: "speaking" });
  const speakingUnits = expressionUnits(speakingConfig).map((u) => ({ ...u, facts: [`${KEY_MARK} fact`] }));
  const speaking = await createCompetencySet(db, speakingConfig, speakingUnits);
  await page.goto(`/exams/${speaking.id}`);
  await page.waitForLoadState("domcontentloaded");
  expect(await responses.count()).toBeGreaterThan(1);
  expect(await responses.withKeys()).toEqual([]);
});

test("writing simulation: a draft survives a reload, and the set's page has no hidden facts", async ({ page }) => {
  const config = competencyConfig({ exam: "tcf", skill: "writing" });
  const units = expressionUnits(config).map((u) => ({ ...u, facts: [`${KEY_MARK} fact`] }));
  const set = await createCompetencySet(db, config, units);
  const responses = watchResponses(page);
  await page.goto(`/exams/${set.id}`);
  await page.getByRole("radio", { name: /Simulation chronométrée/ }).or(page.getByRole("button", { name: /Simulation chronométrée/ })).first().click();
  await page.getByRole("button", { name: /Commencer ou reprendre/ }).click();
  const editor = page.locator("textarea").first();
  await expect(editor).toBeVisible();
  const saved = page.waitForResponse((r) => r.url().includes("/api/exams/session") && r.request().postDataJSON().draft === "Mon brouillon");
  await editor.fill("Mon brouillon");
  await saved;
  // The page brings back the saved session by itself, which removes the start button: clicking
  // that button raced the restore (13.3 traced a 60 s hang to it), so wait for the restore instead.
  const restored = page.waitForResponse((r) => r.url().includes("/api/exams/session") && r.request().postDataJSON().action === "start");
  await page.reload();
  await restored;
  await expect(page.locator("textarea").first()).toHaveValue("Mon brouillon");
  expect(await responses.withKeys()).toEqual([]);
});

test("old attempts: a finished reading attempt opens on its results, as stored", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  const metaJson = JSON.stringify({
    mode: "simulation",
    startedAt: NOW() - 60000,
    deadlineAt: NOW() - 1000,
    flags: ["u2q1"],
    index: 1,
  });
  const attempt = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference: lessonId,
      status: "completed",
      questionsJson: JSON.stringify({ u1q1: "B" }),
      metaJson,
      questionCount: 12,
      score: 1,
      durationSeconds: 59,
      completedAt: new Date(),
    },
  });
  await page.goto(`/study/${lessonId}?attempt=${attempt.id}`);
  await expect(page.getByRole("heading", { name: "Votre résultat", exact: true })).toBeVisible();
  await expect(page.getByText("1/12").first()).toBeVisible();
  const stored = await db.practiceSession.findUniqueOrThrow({ where: { id: attempt.id } });
  expect(stored.metaJson).toBe(metaJson);
});

test("old attempts: a reading attempt in progress resumes with its answers", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  const attempt = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference: lessonId,
      questionsJson: JSON.stringify({ u1q1: "C" }),
      metaJson: JSON.stringify({ mode: "practice", startedAt: NOW() - 5000, deadlineAt: null, flags: [], index: 0 }),
      questionCount: 12,
    },
  });
  await page.goto(`/study/${lessonId}?attempt=${attempt.id}`);
  // The shared answer list (13.7) is named by its question.
  await expect(page.getByRole("radiogroup").first().getByRole("radio").nth(2)).toHaveAttribute("aria-checked", "true");
});

test("expired: opening a reading simulation past its deadline shows its results", async ({ page }) => {
  const lessonId = await createReadingSet(db, shortReading, readingUnits(shortReading));
  const attempt = await db.practiceSession.create({
    data: {
      kind: "reading_exam_attempt",
      reference: lessonId,
      questionsJson: JSON.stringify({ u1q1: "B" }),
      metaJson: JSON.stringify({ mode: "simulation", startedAt: NOW() - 3000000, deadlineAt: NOW() - 1000, flags: [], index: 0 }),
      questionCount: 12,
    },
  });
  await page.goto(`/study/${lessonId}?attempt=${attempt.id}`);
  await expect(page.getByRole("heading", { name: "Votre résultat", exact: true })).toBeVisible();
  const stored = await db.practiceSession.findUniqueOrThrow({ where: { id: attempt.id } });
  expect(stored.status).toBe("completed");
  expect(stored.score).toBe(1);
  expect(stored.durationSeconds).toBe(2999);
});

test("old attempts: a finished listening attempt and a finished writing attempt open", async ({ page }) => {
  const listening = await createCompetencySet(db, competencyConfig({ exam: "tcf", skill: "listening" }), listeningUnits());
  const old = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      reference: listening.id,
      status: "completed",
      questionsJson: "{}",
      durationSeconds: 90,
      metaJson: JSON.stringify({
        mode: "simulation",
        startedAt: NOW() - 90000,
        deadlineAt: NOW() - 1000,
        index: 1,
        phase: "finished",
        phaseDeadline: null,
        consumed: ["u1", "u2"],
        interrupted: false,
        flags: [],
        drafts: {},
        answers: { u1q1: 2 },
        turns: {},
        recordings: {},
        result: {
          score: 1,
          total: 3,
          unanswered: 2,
          breakdown: { dialogue: { correct: 1, total: 2 }, spoken: { correct: 0, total: 1 } },
          corrections: [],
          estimate: { status: "insufficient", cefr: "Estimation insuffisante", nclc: "—", scoreRange: null, scale: "/699", explanation: "Une série complète.", version: "practice-ability-v2" },
        },
      }),
    },
  });
  await page.goto(`/exams/${listening.id}?attempt=${old.id}`);
  await expect(page.getByRole("heading", { name: "Votre résultat", exact: true })).toBeVisible();

  const config = competencyConfig({ exam: "tef", skill: "writing" });
  const writing = await createCompetencySet(db, config, expressionUnits(config));
  const evaluated = await db.practiceSession.create({
    data: {
      kind: "competency_exam_attempt",
      reference: writing.id,
      status: "completed",
      questionsJson: "{}",
      durationSeconds: 90,
      metaJson: JSON.stringify({
        mode: "practice",
        startedAt: NOW() - 90000,
        deadlineAt: null,
        index: 1,
        phase: "finished",
        phaseDeadline: null,
        consumed: [],
        interrupted: false,
        flags: [],
        drafts: { u1: "Mon texte gardé" },
        answers: {},
        turns: {},
        recordings: {},
      }),
    },
  });
  await page.goto(`/exams/${writing.id}?attempt=${evaluated.id}`);
  // Each task's answer shows under it after the session (13.8).
  await expect(page.getByText("Mon texte gardé").first()).toBeVisible();
});
