// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "../../src/lib/db";
import { saveAnalysis } from "../../src/lib/lessons";
import { sampleAnalysis, sampleText, sampleTitle } from "../../src/lib/sample";
import { expect, test, type Page } from "./fixtures";

/**
 * T.3g: a reply shown as it is written, in both forms. AI is blocked here, so the turn's request is
 * answered by a stream the test writes into line by line (`window.__turn.push`), as the route does
 * for a connection that streams.
 */
const turn = { push: (page: Page, event: object) => page.evaluate((event) => (window as unknown as { __turn: { push(e: object): void } }).__turn.push(event), event) };
const end = (page: Page) => page.evaluate(() => (window as unknown as { __turn: { end(): void } }).__turn.end());

async function streamTurns(page: Page) {
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    const state: { controller: ReadableStreamDefaultController<Uint8Array> | null; bodies: unknown[]; accept: string[] } = { controller: null, bodies: [], accept: [] };
    const encoder = new TextEncoder();
    (window as unknown as { __turn: unknown }).__turn = {
      state,
      push(event: object) {
        state.controller?.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      },
      end() {
        state.controller?.close();
      },
    };
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!url.endsWith("/api/tutor") || init?.method !== "POST") return original(input, init);
      state.bodies.push(JSON.parse(String(init.body)));
      state.accept.push(new Headers(init.headers).get("accept") ?? "");
      const signal = init.signal;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          state.controller = controller;
          signal?.addEventListener("abort", () => controller.error(new DOMException("aborted", "AbortError")));
        },
      });
      return new Response(body, { headers: { "content-type": "application/x-ndjson" } });
    };
  });
  await page.route("**/api/tutor/stage**", (route) => route.fulfill({ json: { stage: null } }));
}

const now = () => new Date().toISOString();
const rule = { kind: "rule", title: "Le temps", lines: [{ use: "depuis + durée", sample: "« Depuis » deux ans." }] };
const quiz = {
  kind: "quiz",
  question: "Quel mot complète la phrase ?",
  sentence: "J’habite ici ___ deux ans.",
  options: ["depuis", "il y a", "pendant"],
  answer: 0,
  why: "Une durée qui continue.",
};
const intro = { kind: "text", text: "« Depuis » dit une durée qui continue encore aujourd’hui." };
const done = (question: string, parts: unknown[]) => ({
  type: "done",
  status: 200,
  body: {
    version: 2,
    conversationId: "conv-stream",
    title: "Depuis et il y a",
    replayed: false,
    stats: null,
    learner: { id: "l1", role: "learner", text: question, parts: [], attached: [], hadImage: false, createdAt: now() },
    tutor: { id: "t1", role: "tutor", text: "ok", parts, next: null, attached: [], hadImage: false, createdAt: now() },
  },
});

const pageBox = (page: Page) => page.getByRole("textbox", { name: "Votre message au tuteur" });

async function openPage(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/tutor");
  await expect(page.locator("[data-tutor-surface][data-ready]")).toBeVisible();
}

async function ask(page: Page, question: string) {
  await pageBox(page).fill(question);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-wait]")).toBeVisible();
}

test.beforeEach(async () => {
  await db.tutorConversation.deleteMany();
});

test("full page: the text shows as it is written, each card when it is whole, the quiz only with the finished reply", async ({ page }) => {
  await streamTurns(page);
  await openPage(page);
  const question = "Quelle différence entre depuis et il y a ?";
  await ask(page, question);
  expect(await page.evaluate(() => (window as unknown as { __turn: { state: { accept: string[] } } }).__turn.state.accept[0])).toBe("application/x-ndjson");
  // Nothing written yet: today's wait line, and no reply.
  await expect(page.locator("[data-draft]")).toHaveCount(0);

  await turn.push(page, { type: "preview", writing: "« Depuis » dit une", parts: [] });
  const draft = page.locator("[data-draft]");
  await expect(draft.locator("[data-writing]")).toHaveText(/^\s*Depuis\s+dit une\s*$/u);
  await expect(draft.locator("[data-writing] .inline-quoted-term")).toHaveText("Depuis");
  await expect(page.locator("[data-wait]")).toContainText("Le tuteur écrit sa réponse");
  await expect(page.getByRole("button", { name: "Annuler" })).toBeVisible();

  await turn.push(page, { type: "preview", writing: "« Depuis » dit une durée qui continue" });
  await expect(draft.locator("[data-writing]")).toContainText("durée qui continue");

  // The text part closes and a rule card is whole: both show; the text now has its word hover.
  await turn.push(page, { type: "preview", writing: null, parts: [intro, rule] });
  await expect(draft.locator('[data-part="rule"]')).toBeVisible();
  await expect(draft.locator("[data-writing]")).toHaveCount(0);
  await expect(draft.locator('[data-part="text"] .interactive-word').first()).toBeVisible();
  await expect(draft.locator('[data-part="quiz"]')).toHaveCount(0);

  await turn.push(page, done(question, [intro, rule, quiz]));
  await end(page);
  await expect(page.locator("[data-draft]")).toHaveCount(0);
  await expect(page.locator("[data-wait]")).toHaveCount(0);
  const reply = page.locator('[data-role="tutor"]');
  await expect(reply).toHaveCount(1);
  await expect(reply.locator('[data-part="quiz"]')).toBeVisible();
  await expect(reply.locator('[data-part="rule"]')).toBeVisible();
  // The parts seen while it was written don't arrive a second time.
  await expect(reply.locator("[data-reply-parts] > div").nth(0)).not.toHaveClass(/motion-enter/u);
  await expect(reply.locator("[data-reply-parts] > div").nth(2)).toHaveClass(/motion-enter/u);
  // Word cards work on the finished text.
  await reply.locator('[data-part="text"] .interactive-word').first().click();
  await expect(page.getByRole("dialog", { name: /Actions pour/u })).toBeVisible();
});

test("a reply asked again starts from nothing, and a failure mid-stream leaves no reply and the typed error", async ({ page }) => {
  await streamTurns(page);
  await openPage(page);
  await ask(page, "Une question");
  await turn.push(page, { type: "preview", writing: "Première tentative", parts: [] });
  await expect(page.locator("[data-draft] [data-writing]")).toHaveText("Première tentative");
  await turn.push(page, { type: "reset" });
  await expect(page.locator("[data-draft]")).toHaveCount(0);
  await turn.push(page, { type: "preview", writing: "Deuxième", parts: [] });
  await expect(page.locator("[data-draft] [data-writing]")).toHaveText("Deuxième");
  await turn.push(page, { type: "done", status: 502, body: { version: 2, error: { code: "service", message: "Le service ne répond pas.", retryable: true } } });
  await end(page);
  await expect(page.locator('[data-failure="service"]')).toBeVisible();
  await expect(page.locator("[data-draft]")).toHaveCount(0);
  await expect(page.locator('[data-role="tutor"]')).toHaveCount(0);
  await expect(pageBox(page)).toHaveValue("Une question");
});

test("cancel mid-stream stops the turn, takes the draft away and gives the question back", async ({ page }) => {
  await streamTurns(page);
  const stops: { turnId: string }[] = [];
  await page.route("**/api/tutor/cancel", async (route) => {
    stops.push(route.request().postDataJSON());
    await route.fulfill({ json: { stopped: 1 } });
  });
  await openPage(page);
  await ask(page, "Et « quoique » ?");
  await turn.push(page, { type: "preview", writing: "« Quoique » demande", parts: [] });
  await expect(page.locator("[data-draft]")).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.locator("[data-cancelled]")).toBeVisible();
  await expect(page.locator("[data-draft]")).toHaveCount(0);
  await expect(pageBox(page)).toHaveValue("Et « quoique » ?");
  await expect.poll(() => stops.length).toBeGreaterThan(0);
});

test("reduced motion: the draft and the finished reply are shown whole, with nothing left moving", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await streamTurns(page);
  await openPage(page);
  await ask(page, "Une question");
  await turn.push(page, { type: "preview", writing: null, parts: [intro, rule] });
  await expect(page.locator('[data-draft] [data-part="rule"]')).toBeVisible();
  await turn.push(page, done("Une question", [intro, rule]));
  await end(page);
  await expect(page.locator('[data-role="tutor"] [data-part="rule"]')).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().filter((one) => one.effect?.getTiming().iterations !== Infinity).every((animation) => animation.playState !== "running"));
  const opacity = await page.locator('[data-role="tutor"] [data-part="rule"]').evaluate((node) => getComputedStyle(node.closest("[data-reply-parts] > div")!).opacity);
  expect(opacity).toBe("1");
});

/* The docked mini form shares the same conversation and the same stream. */

let lessonId = "";
test.describe("the docked tutor", () => {
  test.beforeAll(async () => {
    const row = await db.lesson.create({
      data: {
        title: sampleTitle,
        sourceType: "text",
        rawText: sampleText,
        analysisStatus: "pending",
        sentences: { create: sampleAnalysis.sentences.map((s, orderIndex) => ({ orderIndex, frenchText: s.frenchText, englishText: "" })) },
      },
    });
    await saveAnalysis(row.id, sampleAnalysis);
    lessonId = row.id;
  });
  test.afterAll(async () => {
    await db.lesson.deleteMany({ where: { id: lessonId } });
  });

  test("mini: the reply is written into the docked window, then saved as the full page shows it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await streamTurns(page);
    await page.route("**/api/ai/queue", (route) =>
      route.request().method() === "GET" ? route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }) : route.fallback(),
    );
    await page.goto(`/study/${lessonId}?mode=reading`);
    await expect(page.getByRole("heading", { name: sampleTitle, level: 1 }).first()).toBeVisible();
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: "Demander au tuteur", exact: true }).click();
    const dock = page.locator("[data-tutor-dock]");
    await expect(dock.locator("[data-tutor-surface][data-ready]")).toBeVisible();
    await dock.getByRole("textbox", { name: "Votre message au tuteur" }).fill("De quoi parle ce texte ?");
    await page.keyboard.press("Enter");
    await expect(dock.locator("[data-wait]")).toBeVisible();
    const body = (await page.evaluate(() => (window as unknown as { __turn: { state: { bodies: { form: string }[] } } }).__turn.state.bodies[0]));
    expect(body.form).toBe("mini");
    await turn.push(page, { type: "preview", writing: "Ce texte parle", parts: [] });
    await expect(dock.locator("[data-draft] [data-writing]")).toHaveText("Ce texte parle");
    await turn.push(page, done("De quoi parle ce texte ?", [{ kind: "text", text: "Ce texte parle d’un voyage." }]));
    await end(page);
    await expect(dock.locator("[data-draft]")).toHaveCount(0);
    await expect(dock.locator('[data-role="tutor"]')).toContainText("Ce texte parle d’un voyage.");
  });
});
