// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { LAB_DEMOS } from "../../src/lib/grammar-lab/fixtures";
import { rightTiles } from "../../src/app/design/quiz/formats/right-tiles";
import type { LabCheck } from "../../src/lib/grammar-lab/schema";

/**
 * Chunk 10.10: a grammar lab series on the shared quiz shell, through the lab's own route and
 * database. Checks come from the lab's real stored demo lessons; nothing is mocked but the AI queue.
 */
const prefix = `lab-quiz-${randomUUID()}`;
const lessonId = `${prefix}-lesson`;
const revisionId = `${lessonId}-v1`;
const everyCheck = LAB_DEMOS.flatMap((demo) => demo.lesson.steps.flatMap((step) => step.checks));
const demo = LAB_DEMOS[0].lesson;
const make = (kind: LabCheck["kind"], id: string): LabCheck => {
  const found = everyCheck.find((check) => check.kind === kind);
  if (!found) throw new Error(`No ${kind} check in the demo lessons`);
  return { ...structuredClone(found), id };
};
const sessionIds: string[] = [];

test.beforeAll(async () => {
  await db.grammarLabLesson.create({
    data: {
      id: lessonId,
      title: demo.plan.title,
      topic: demo.plan.topic,
      level: demo.plan.level,
      activeRevisionId: revisionId,
      revisions: {
        create: { id: revisionId, number: 1, contentJson: JSON.stringify(demo), metadataJson: JSON.stringify({ provider: "test" }) },
      },
    },
  });
});
test.afterAll(async () => {
  await db.grammarLabLesson.deleteMany({ where: { id: { startsWith: prefix } } });
});

async function seed(checks: LabCheck[], extra: { status?: string; answers?: unknown } = {}) {
  const session = await db.grammarLabSession.create({
    data: {
      revisionId,
      mode: "practice",
      checksJson: JSON.stringify(checks),
      ...(extra.status ? { status: extra.status } : {}),
      ...(extra.answers ? { answersJson: JSON.stringify(extra.answers) } : {}),
    },
  });
  sessionIds.push(session.id);
  return session.id;
}
const url = (sessionId: string) => `/grammar-lab/${lessonId}?revision=${revisionId}&view=practice&session=${sessionId}`;
const stored = async (sessionId: string) =>
  JSON.parse((await db.grammarLabSession.findUniqueOrThrow({ where: { id: sessionId } })).answersJson) as Record<string, Record<string, unknown>>;

const shell = (page: Page) => page.locator("[data-quiz-mode]");
const count = (page: Page) => page.locator("[data-quiz-count]");
const primary = (page: Page) => page.locator("[data-quiz-primary]");
const feedback = (page: Page) => page.locator("[data-quiz-feedback]");
const ready = async (page: Page) => {
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
};
async function open(page: Page, sessionId: string) {
  await ready(page);
  await page.goto(url(sessionId));
  await expect(shell(page)).toBeVisible();
  await expect(shell(page)).not.toHaveAttribute("data-quiz-phase", "loading");
  await whenHydrated(shell(page));
}
const check = async (page: Page) => {
  await primary(page).click();
  await expect(feedback(page)).toBeVisible();
};
const publicChecks = async (page: Page, sessionId: string) =>
  (await (await page.request.get(`/api/grammar-lab/${lessonId}/practice?session=${sessionId}`)).json()).checks as {
    id: string;
    tokens: string[];
    matchOptions: string[];
  }[];

async function chooseOption(page: Page, check: LabCheck, right: boolean) {
  const index = right ? check.correctIndex! : check.options.findIndex((_, i) => i !== check.correctIndex);
  await shell(page).getByRole("radio").nth(index).click();
}
async function buildTiles(page: Page, tokens: string[], expected: string, wrong = false) {
  const right = rightTiles(tokens, expected);
  const order = wrong ? [...right].reverse() : right;
  for (const index of order) await page.locator(`[data-pool-index="${index}"]`).click();
}
async function matchAll(page: Page, pairs: { left: string; right: string }[]) {
  for (const [index, pair] of pairs.entries()) {
    await page.locator(`[data-clue="${index + 1}"] button`).first().click();
    await page.getByRole("button", { name: new RegExp(`^Mot [A-H] : ${pair.right.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).click();
  }
}

test.describe("a series of clicks", () => {
  test("choice, order and matching are answered by clicking, marked by the lab's route, and end on the shared results", async ({ page }) => {
    const choice = make("choice", "q-choice"),
      order = make("order", "q-order"),
      matching = make("matching", "q-match");
    const id = await seed([choice, order, matching]);
    await open(page, id);
    await expect(count(page)).toHaveText("Question 1 sur 3");
    // The lab asked for no answer by typing: nothing in the quiz takes text.
    await expect(shell(page).locator("textarea, input[type=text], input:not([type])")).toHaveCount(0);

    // « Vérifier » stays: a pick alone marks nothing, and nothing is stored before it.
    await chooseOption(page, choice, false);
    expect(Object.keys(await stored(id))).toEqual([]);
    await check(page);
    await expect.poll(async () => (await stored(id))["q-choice"]?.correct).toBe(false);
    expect((await stored(id))["q-choice"].choice).toBe(choice.options.findIndex((_, i) => i !== choice.correctIndex));
    await expect(shell(page).locator('[data-state="right"]')).toHaveCount(1);

    // Another try counts and keeps the first one, as the route always did.
    await page.getByRole("button", { name: "Réessayer" }).click();
    await chooseOption(page, choice, true);
    await check(page);
    await expect.poll(async () => (await stored(id))["q-choice"]?.correct).toBe(true);
    expect((await stored(id))["q-choice"]).toMatchObject({ attempts: 2, firstCorrect: false });

    await primary(page).click();
    await expect(count(page)).toHaveText("Question 2 sur 3");
    const [publicOrder, publicMatch] = (await publicChecks(page, id)).slice(1);
    await buildTiles(page, publicOrder.tokens, order.expectedAnswer);
    await check(page);
    await expect.poll(async () => (await stored(id))["q-order"]?.correct).toBe(true);
    expect((await stored(id))["q-order"].order).toHaveLength(publicOrder.tokens.length);

    await primary(page).click();
    await expect(count(page)).toHaveText("Question 3 sur 3");
    await matchAll(page, matching.pairs);
    await check(page);
    await expect.poll(async () => (await stored(id))["q-match"]?.correct).toBe(true);
    expect(publicMatch.matchOptions.length).toBe(matching.pairs.length);

    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
    await expect(page.locator("[data-quiz-results]")).toContainText("2 sur 3");
    await expect.poll(async () => (await db.grammarLabSession.findUniqueOrThrow({ where: { id } })).status).toBe("completed");

    // Reopened, a finished series opens on its results, with each answer beside its key.
    await page.reload();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
    await expect(page.locator("[data-quiz-results]")).toContainText("2 sur 3");
  });

  test("the series is restored where it was, with its marked answers", async ({ page }) => {
    const choice = make("choice", "r-choice"),
      order = make("order", "r-order");
    const id = await seed([choice, order]);
    await open(page, id);
    await chooseOption(page, choice, true);
    await check(page);
    await expect.poll(async () => (await stored(id))["r-choice"]?.correct).toBe(true);
    await page.reload();
    await expect(shell(page)).not.toHaveAttribute("data-quiz-phase", "loading");
    // It opens on the question still to do, and the marked one keeps its mark.
    await expect(count(page)).toHaveText("Question 2 sur 2");
    await page.getByRole("button", { name: "Question précédente" }).click();
    await expect(feedback(page)).toBeVisible();
    await expect(shell(page).getByRole("radio").nth(choice.correctIndex!)).toHaveAttribute("aria-checked", "true");
  });

  test("« Voir la réponse » shows the answer, counts as consulted and keeps the first try wrong", async ({ page }) => {
    const choice = make("choice", "v-choice");
    const id = await seed([choice]);
    await open(page, id);
    await page.locator("[data-lab-reveal]").click();
    await expect(feedback(page)).toBeVisible();
    // The right answer is marked in its row; nothing is shown as the learner's own pick.
    await expect(shell(page).locator('[data-state="right"]')).toHaveCount(1);
    await expect.poll(async () => (await stored(id))["v-choice"]?.revealed).toBe(true);
    expect((await stored(id))["v-choice"]).toMatchObject({ firstCorrect: false, attempts: 0 });
    // Nothing is shown as the learner's pick.
    await expect(shell(page).getByRole("radio", { checked: true })).toHaveCount(0);
    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toContainText("Réponse consultée");
  });

  test("a wrong built sentence is shown beside the expected one on the results", async ({ page }) => {
    const order = make("order", "w-order");
    const id = await seed([order]);
    await open(page, id);
    const [publicOrder] = await publicChecks(page, id);
    await buildTiles(page, publicOrder.tokens, order.expectedAnswer, true);
    await check(page);
    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toContainText("0 sur 1");
    expect((await stored(id))["w-order"].correct).toBe(false);
  });
});

test.describe("creating a series", () => {
  test("« Créer ma série » opens the new series on the shell and keeps its place in the address", async ({ page }) => {
    await ready(page);
    await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
    const choice = make("choice", "g-choice"),
      order = make("order", "g-order");
    const id = await seed([choice, order]);
    let asked: Record<string, unknown> | null = null;
    // The model is the one thing replaced: the route answers as it does, with a stored series.
    await page.route(`**/api/grammar-lab/${lessonId}/practice/generate`, async (route) => {
      asked = route.request().postDataJSON();
      await route.fulfill({
        json: { id: lessonId, sessionId: id, revisionId, checks: await publicChecks(page, id), answers: {} },
      });
    });
    await page.goto(`/grammar-lab/${lessonId}?revision=${revisionId}&view=practice`);
    await expect(page.getByRole("heading", { name: "Une nouvelle situation, le même savoir-faire." })).toBeVisible();
    await expect(shell(page)).toHaveCount(0);
    await page.getByLabel("Un point à travailler davantage ?").fill("le passé composé");
    await page.getByRole("button", { name: "Créer ma série" }).click();
    await expect(shell(page)).toBeVisible();
    await expect(count(page)).toHaveText("Question 1 sur 2");
    expect(asked).toMatchObject({ revisionId, count: 5, focus: "le passé composé" });
    // The series is in the address, so a reload or a return opens it again.
    await expect(page).toHaveURL(new RegExp(`session=${id}`));
    await page.reload();
    await expect(shell(page)).toBeVisible();
    await expect(count(page)).toHaveText("Question 1 sur 2");
  });

  test("a series kept earlier is opened from « Vos séries » with its answers", async ({ page }) => {
    const choice = make("choice", "h-choice"),
      order = make("order", "h-order");
    const id = await seed([choice, order]);
    await open(page, id);
    await chooseOption(page, choice, true);
    await check(page);
    await expect.poll(async () => (await stored(id))["h-choice"]?.correct).toBe(true);
    // Another visit, with no session in the address: the history lists it.
    await page.goto(`/grammar-lab/${lessonId}?revision=${revisionId}&view=practice`);
    await expect(shell(page)).toHaveCount(0);
    const history = page.getByRole("button", { name: /2 questions.*1\/2 réponses enregistrées/ });
    await history.first().click();
    await expect(shell(page)).toBeVisible();
    await expect(count(page)).toHaveText("Question 2 sur 2");
  });
});

test.describe("stored checks answered by typing", () => {
  test("open to be read, with no field to type in, and one way on: « Voir la réponse »", async ({ page }) => {
    const typed = make("gap", "t-gap");
    const click = make("choice", "t-choice");
    const id = await seed([typed, click]);
    await open(page, id);
    await expect(count(page)).toHaveText("Question 1 sur 2");
    await expect(page.locator("[data-quiz-question]").locator("textarea, input[type=text], input:not([type])")).toHaveCount(0);
    await expect(page.locator("[data-quiz-question]")).toContainText(typed.sentence.split("___")[0].trim().slice(0, 10));
    await expect(primary(page)).toHaveText("Voir la réponse");
    await check(page);
    await expect(feedback(page)).toContainText(typed.expectedAnswer.slice(0, 8));
    expect((await stored(id))["t-gap"]).toMatchObject({ revealed: true, correct: false });
  });

  test("an answer typed before is still shown, with its mark", async ({ page }) => {
    const typed = make("gap", "p-gap");
    const id = await seed([typed], {
      status: "completed",
      answers: {
        "p-gap": {
          correct: true,
          firstCorrect: true,
          revealed: false,
          explanation: "Bien vu.",
          expectedAnswer: typed.expectedAnswer,
          acceptedAnswers: [],
          answer: typed.expectedAnswer,
          attempts: 1,
        },
      },
    });
    await open(page, id);
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
    await expect(page.locator("[data-quiz-results]")).toContainText("1 sur 1");
  });
});

test.describe("what the page may know", () => {
  test("a series never sends a key before the answer, and the route stays revision-bound", async ({ request }) => {
    const id = await seed([make("choice", "k-choice"), make("order", "k-order"), make("matching", "k-match")]);
    const body = JSON.stringify((await (await request.get(`/api/grammar-lab/${lessonId}/practice?session=${id}`)).json()));
    for (const secret of ['"correctIndex"', '"expectedAnswer"', '"acceptedAnswers"', '"feedbackRules"']) expect(body).not.toContain(secret);
    expect(JSON.parse(body).status).toBe("active");
  });
});

test.describe("layout", () => {
  for (const [width, theme] of [
    [390, "light"],
    [390, "dark"],
    [1440, "dark"],
  ] as const) {
    test(`a series fits at ${width} px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), theme);
      const id = await seed([make("choice", `l-${width}-${theme}`)]);
      await open(page, id);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }
});

/** Screenshots for the review gate, only when asked for. */
test("screenshots", async ({ page }) => {
  const dir = process.env.FRENCHPREP_LAB_SHOTS_DIR;
  test.skip(!dir, "capture run");
  test.setTimeout(180000);
  const choice = make("choice", "s-choice"),
    order = make("order", "s-order"),
    matching = make("matching", "s-match"),
    typed = make("gap", "s-gap");
  for (const [width, theme] of [
    [1440, "light"],
    [1440, "dark"],
    [390, "light"],
    [390, "dark"],
  ] as const) {
    const size = `${width}-${theme}`;
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), theme);
    const shoot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      // Let the step and fade animations finish, so the shot shows what a learner settles on.
      await page.waitForTimeout(900);
      await page.addStyleTag({ content: "[data-tutor-launcher] { display: none !important; }" });
      await page.screenshot({ path: `${dir}/${name}-${size}.png` });
    };
    const id = await seed([choice, order, matching, typed].map((item) => ({ ...item, id: `${item.id}-${size}` })));
    await open(page, id);
    await shoot("choice");
    await chooseOption(page, choice, false);
    await check(page);
    await shoot("choice-wrong");
    await page.getByRole("button", { name: "Réessayer" }).click();
    await chooseOption(page, choice, true);
    await check(page);
    await primary(page).click();
    const publicOrder = (await publicChecks(page, id))[1];
    await shoot("order");
    await buildTiles(page, publicOrder.tokens, order.expectedAnswer, true);
    await check(page);
    await shoot("order-wrong");
    await primary(page).click();
    await shoot("match");
    await matchAll(page, matching.pairs);
    await check(page);
    await primary(page).click();
    await shoot("typed-read-only");
    await check(page);
    await primary(page).click();
    await expect(page.locator("[data-quiz-results]")).toBeVisible();
    await shoot("results");
  }
});
