// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { dailyFrenchSchema } from "../../src/lib/daily-french";

/**
 * Chunk 10.10: a daily French conversation's replies on the shared quiz shell, through the
 * conversation's own attempt route and database. Nothing is replaced but the AI queue.
 */
const prefix = `daily-quiz-${randomUUID()}`;
const lines = [
  "Bonjour ! Vous voulez une table près de la fenêtre ?",
  "Bien sûr. Vous souhaitez un café ou plutôt un thé ?",
  "Le café vient d’un petit torréfacteur de la région.",
  "Vous pouvez aussi goûter notre gâteau du jour.",
  "Je vous apporte cela tout de suite.",
  "Merci de votre visite, à bientôt !",
];
const content = dailyFrenchSchema.parse({
  titleFrench: "Le café du matin",
  settingFrench: "Vous entrez dans un café de quartier. Camille vous accueille et vous aide à choisir.",
  objectiveFrench: "Commander au café et échanger quelques mots avec votre interlocuteur.",
  turns: lines.map((partnerFrench, i) => ({
    speaker: "Camille",
    partnerFrench,
    partnerEnglish: `A friendly line from Camille, turn ${i + 1}.`,
    promptFrench: `Comment répondre au tour ${i + 1} ?`,
    promptEnglish: `Choose the most natural reply for turn ${i + 1}.`,
    correctIndex: i % 3,
    options: [0, 1, 2].map((option) => ({
      french: `Réponse ${i + 1}${"abc"[option]} pour le café.`,
      english: `Reply ${i + 1}${"abc"[option]}.`,
      feedbackFrench: `Le conseil du tour ${i + 1} pour la réponse ${"abc"[option]}.`,
    })),
    coach: [{ type: "word", target: partnerFrench.split(" ")[0], title: "Une salutation", explanationFrench: "Une formule simple et polie." }],
  })),
});
const ids: Record<string, string> = {};
// Right at 0, 1 and 5; wrong at 2, 3 and 4.
const all = { "0": 0, "1": 1, "2": 0, "3": 1, "4": 2, "5": 2 };
/** Every test has its own attempt: a conversation is changed by being played. */
async function fresh(name: string, kind: "open" | "done") {
  const row = await db.dailyConversationAttempt.create({
    data: {
      conversationId: ids[name],
      answersJson: JSON.stringify(kind === "open" ? { "0": 0, "1": 1 } : all),
      currentTurn: kind === "open" ? 2 : 5,
      completedAt: kind === "done" ? new Date() : null,
    },
  });
  return row.id;
}
test.beforeAll(async () => {
  for (const name of ["open", "done", "review"]) {
    const row = await db.dailyConversation.create({
      data: {
        seriesKey: prefix,
        titleFrench: `Le café ${name}`,
        topic: `Commander ${name}`,
        category: "Sorties",
        level: "B1",
        version: 1,
        settingFrench: content.settingFrench,
        objectiveFrench: content.objectiveFrench,
        conversationJson: JSON.stringify({ ...content, titleFrench: `Le café ${name}` }),
      },
    });
    ids[name] = row.id;
  }
});
test.afterAll(async () => {
  await db.dailyConversation.deleteMany({ where: { seriesKey: prefix } });
});
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("frenchprep:sidebar-hidden", "true"));
  await page.route("**/api/providers", (route) => route.fulfill({ json: [{ id: "gemini", configured: true }] }));
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: { jobs: [], words: [], settings: { paused: false, autoClose: true } } }));
});

const shell = (page: Page) => page.locator("[data-quiz-mode]");
const count = (page: Page) => page.locator("[data-quiz-count]");
const rows = (page: Page) => shell(page).getByRole("radio");
const attempt = (id: string) => db.dailyConversationAttempt.findUniqueOrThrow({ where: { id } });
async function open(page: Page, name: string, kind: "open" | "done" = "open") {
  const id = await fresh(name, kind);
  await page.goto(`/daily-french/${ids[name]}?attemptId=${id}`);
  await expect(shell(page)).toBeVisible();
  await expect(shell(page)).not.toHaveAttribute("data-quiz-phase", "loading");
  await whenHydrated(shell(page));
  return id;
}

test("an attempt left half way opens on its turn, with the exchange so far and the shell's count", async ({ page }) => {
  await open(page, "open");
  await expect(count(page)).toHaveText("Tour 3 sur 6");
  await expect(page.getByRole("heading", { name: "Comment répondre au tour 3 ?" })).toBeVisible();
  // Two earlier exchanges with their replies, then the line to answer.
  const thread = shell(page).getByRole("region", { name: "Fil de la conversation" });
  await expect(thread.getByRole("article", { name: /^Échange / })).toHaveCount(3);
  await expect(thread.locator('[data-passage="votre message 1"]')).toContainText("Réponse 1a");
  await expect(thread.locator('[data-passage="votre message 2"]')).toContainText("Réponse 2b");
  await expect(rows(page)).toHaveCount(3);
});

test("a reply is marked at once with the coach's word, another may be tried, and the way on is the shell's", async ({ page }) => {
  const id = await open(page, "open");
  await expect(shell(page).getByRole("button", { name: "Vérifier" })).toHaveCount(0);
  // Turn 3's natural reply is « c » (index 2): choose « a ».
  await rows(page).nth(0).click();
  await expect.poll(async () => (await attempt(id)).answersJson).toBe('{"0":0,"1":1,"2":0}');
  const feedback = page.locator("[data-conversation-feedback]");
  await expect(feedback).toHaveAttribute("data-conversation-feedback", "other");
  await expect(feedback).toContainText("Le conseil du coach");
  await expect(feedback).toContainText("Le conseil du tour 3 pour la réponse a.");
  await expect(feedback.locator('[data-passage="formulation plus naturelle"]')).toContainText("Réponse 3c");
  await shell(page).getByRole("button", { name: "Réessayer" }).click();
  await rows(page).nth(2).click();
  await expect(feedback).toHaveAttribute("data-conversation-feedback", "natural");
  await expect(feedback).toContainText("Bien dans la conversation");
  await expect.poll(async () => (await attempt(id)).answersJson).toBe('{"0":0,"1":1,"2":2}');
  // Where the learner is is saved with the reply, and survives a reload.
  await page.locator('[data-quiz-primary="next"]').click();
  await expect(count(page)).toHaveText("Tour 4 sur 6");
  await expect.poll(async () => (await attempt(id)).currentTurn).toBe(3);
  await page.reload();
  await expect(count(page)).toHaveText("Tour 4 sur 6");
  expect((await attempt(id)).completedAt).toBeNull();
});

test("a finished conversation opens on its results and its whole exchange, and reading it again never reopens it", async ({ page }) => {
  const id = await open(page, "review", "done");
  await expect(page.locator("[data-quiz-results]")).toContainText("3 sur 6");
  await expect(page.locator("[data-quiz-results]")).toContainText("réponses naturelles");
  await expect(page.getByRole("region", { name: "Conversation complète" }).getByRole("article", { name: /^Échange / })).toHaveCount(6);
  await expect(page.getByRole("region", { name: "Conversation complète" }).locator('[data-passage^="suggestion du coach"]')).toHaveCount(3);
  const done = (await attempt(id)).completedAt;
  expect(done).not.toBeNull();
  // Reading the questions again moves around without saving anything that could undo the end.
  await page.getByRole("button", { name: "Revoir les questions" }).click();
  await expect(count(page)).toHaveText("Tour 1 sur 6");
  await page.getByRole("button", { name: "Question suivante" }).click();
  await page.getByRole("button", { name: "Question suivante" }).click();
  await expect(count(page)).toHaveText("Tour 3 sur 6");
  await page.waitForTimeout(500);
  const after = await attempt(id);
  expect(after.completedAt?.getTime()).toBe(done?.getTime());
  expect(after.currentTurn).toBe(5);
  await page.reload();
  await expect(page.locator("[data-quiz-results]")).toBeVisible();
});

test("« Recommencer la conversation » starts a fresh attempt from the results", async ({ page }) => {
  const old = await open(page, "done", "done");
  const before = await db.dailyConversationAttempt.count({ where: { conversationId: ids.done } });
  await page.getByRole("button", { name: "Recommencer la conversation", exact: true }).click();
  await expect(page).toHaveURL(/attemptId=(?!attempt)/);
  await expect(count(page)).toHaveText("Tour 1 sur 6");
  expect(await db.dailyConversationAttempt.count({ where: { conversationId: ids.done } })).toBe(before + 1);
  // The old attempt still holds its end.
  expect((await attempt(old)).completedAt).not.toBeNull();
});

test("the last reply ends the conversation through the shell, once, with every answer saved", async ({ page }) => {
  const id = await open(page, "open");
  for (let turn = 2; turn < 6; turn++) {
    await rows(page).nth(0).click();
    await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    await page.locator(turn === 5 ? '[data-quiz-primary="finish"]' : '[data-quiz-primary="next"]').click();
  }
  await expect(page.locator("[data-quiz-results]")).toBeVisible();
  const done = await attempt(id);
  expect(done.completedAt).not.toBeNull();
  expect(Object.keys(JSON.parse(done.answersJson))).toHaveLength(6);
});

for (const [width, theme] of [
  [390, "light"],
  [390, "dark"],
] as const) {
  test(`the scene fits at ${width} px in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((value) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme: value, accent: "green" })), theme);
    await open(page, "open");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await rows(page).nth(0).click();
    await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("screenshots", async ({ page }) => {
  const dir = process.env.FRENCHPREP_DAILY_SHOTS_DIR;
  test.skip(!dir, "capture run");
  test.setTimeout(180000);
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
    await open(page, "open");
    await shoot("turn");
    await rows(page).nth(0).click();
    await expect(page.locator("[data-quiz-feedback]")).toBeVisible();
    await shoot("turn-wrong");
    await open(page, "review", "done");
    await shoot("results");
    await page.getByRole("button", { name: "Revoir les questions" }).click();
    await shoot("review");
  }
});
