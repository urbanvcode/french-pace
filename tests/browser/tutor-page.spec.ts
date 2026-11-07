import fs from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { lowContrast, settle } from "./capture-helpers";
import { expectControlRowsMatch } from "./control-rows";
import { expect, test, type Page } from "./fixtures";

/**
 * T.3b: the new tutor page at /design/tutor/live, on its real routes and the test database. Behaviour
 * tests always run. Screenshots run only when FRENCHPREP_TUTOR_PAGE_SHOTS_DIR is set:
 *   FRENCHPREP_TUTOR_PAGE_SHOTS_DIR=... node scripts/run-isolated-tests.mjs browser tests/browser/tutor-page.spec.ts
 * AI is blocked in this run, so a real send fails for real; a good reply is the one thing mocked.
 */
const PAGE = "/design/tutor/live";
const dir = process.env.FRENCHPREP_TUTOR_PAGE_SHOTS_DIR;

const box = (page: Page) => page.getByRole("textbox", { name: "Votre message au tuteur" });
const sendButton = (page: Page) => page.getByRole("button", { name: "Envoyer" });

async function open(page: Page, theme = "light") {
  await page.addInitScript((theme) => {
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
  }, theme);
  await page.goto(PAGE);
  await expect(page.locator("[data-tutor-page] [data-ready]")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

async function seedConversation(title: string, turns: [string, string][], updatedAt = new Date()) {
  return db.tutorConversation.create({
    data: {
      title,
      updatedAt,
      messages: {
        create: turns.flatMap(([question, answer], index) => [
          { role: "learner", text: question, createdAt: new Date(updatedAt.getTime() - 10_000 + index * 2) },
          {
            role: "tutor",
            text: answer,
            partsJson: JSON.stringify([{ kind: "text", text: answer }]),
            createdAt: new Date(updatedAt.getTime() - 10_000 + index * 2 + 1),
          },
        ]),
      },
    },
  });
}

const goodReply = (turnId: string, text: string, conversationId = "conv-from-mock") => ({
  version: 2,
  conversationId,
  title: text.slice(0, 40),
  replayed: false,
  stats: null,
  learner: { id: `${turnId}-l`, role: "learner", text, parts: [], attached: [], hadImage: false, createdAt: new Date().toISOString() },
  tutor: {
    id: `${turnId}-t`,
    role: "tutor",
    text: "Avec plaisir.",
    parts: [{ kind: "text", text: "Avec plaisir, parlons-en." }],
    attached: [],
    hadImage: false,
    createdAt: new Date().toISOString(),
  },
});

test("the wait line says what the server is doing, and the reply shows only when it's there", async ({ page }) => {
  let stage: string | null = "check";
  await page.route("**/api/tutor/stage**", (route) => route.fulfill({ json: { stage } }));
  const { release } = await holdTurns(page);
  await open(page);
  await page.getByRole("textbox", { name: /message/iu }).fill("Un quiz, s'il vous plaît.");
  await page.keyboard.press("Enter");
  const wait = page.locator("[data-wait]");
  await expect(wait).toContainText("Le tuteur vérifie son quiz");
  stage = "rewrite";
  await expect(wait).toContainText("Le tuteur réécrit son quiz");
  stage = "recheck";
  await expect(wait).toContainText("Le tuteur vérifie son nouveau quiz");
  await expect(page.getByText("Avec plaisir, parlons-en.")).toHaveCount(0);
  release();
  await expect(page.getByText("Avec plaisir, parlons-en.")).toBeVisible();
  await expect(wait).toHaveCount(0);
});

/** Holds the turn until released, so the wait can be looked at. */
async function holdTurns(page: Page) {
  const bodies: { turnId: string; text: string; version: number; exclude: string[]; conversationId?: string }[] = [];
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/tutor", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON();
    bodies.push(body);
    await released;
    await route.fulfill({ json: goodReply(body.turnId, body.text) }).catch(() => {});
  });
  return { bodies, release };
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await db.tutorNote.deleteMany();
  await db.tutorConversation.deleteMany();
  await db.vocabularyItem.deleteMany({ where: { english: "t3b-test" } });
});

test("first open: empty, with starters, and the old floating tutor out of the way", async ({ page }) => {
  await open(page);
  await expect(page.locator("[data-empty]")).toBeVisible();
  await expect(page.locator("[data-starters] li")).toHaveCount(4);
  await expect(page.locator(".smart-tutor")).toBeHidden();
  await expect(page.locator("[data-starters]")).not.toContainText(/[«»]/);
  await expect(page.locator("[data-wait], [data-failure], [data-offline]")).toHaveCount(0);
  await expect(sendButton(page)).toBeDisabled();
});

test("today's tutor is untouched: /tutor is still the old page", async ({ page }) => {
  test.skip(process.env.FRENCHPREP_TUTOR_V2 !== "0", "Only with FRENCHPREP_TUTOR_V2=0.");
  await page.goto("/tutor");
  await expect(page.getByRole("heading", { name: "Tuteur IA Personnel" })).toBeVisible();
  await expect(page.locator("[data-tutor-page]")).toHaveCount(0);
  await expect(page.locator(".smart-tutor")).toBeAttached();
});

test("a turn sends version 2, Enter sends, Shift+Enter doesn't, and the reply appears", async ({ page }) => {
  const { bodies, release } = await holdTurns(page);
  await open(page);
  await box(page).fill("Une ligne");
  await box(page).press("Shift+Enter");
  expect(bodies).toHaveLength(0);
  await box(page).fill("Bonjour, comment allez-vous ?");
  await box(page).press("Enter");
  await expect(page.locator("[data-pending]")).toHaveText("Bonjour, comment allez-vous ?");
  await expect(box(page)).toHaveValue("");
  expect(bodies[0].version).toBe(2);
  expect(bodies[0].text).toBe("Bonjour, comment allez-vous ?");
  release();
  await expect(page.locator('[data-role="tutor"]')).toContainText("Avec plaisir, parlons-en.");
  await expect(page.locator("[data-wait]")).toHaveCount(0);
  await expect(page.locator("[data-pending]")).toHaveCount(0);
});

test("a starter sends itself", async ({ page }) => {
  const { bodies, release } = await holdTurns(page);
  await open(page);
  const first = page.locator("[data-starters] button").first();
  const offered = await first.innerText();
  await first.click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(offered).toContain(bodies[0].text.replace(/[«»]\s?|\s?[«»]/gu, ""));
  release();
  await expect(page.locator("[data-empty]")).toHaveCount(0);
});

test("waiting shows what's happening, the time and a cancel, on one line", async ({ page }) => {
  const { release } = await holdTurns(page);
  await open(page);
  await box(page).fill("Une question");
  await sendButton(page).click();
  const wait = page.locator("[data-wait]");
  await expect(wait.getByRole("status")).toBeVisible();
  await expect(wait).toContainText("Le tuteur lit votre message");
  await expect(wait).toContainText("0 s");
  await expect(wait).toContainText(/[1-9] s/, { timeout: 5000 });
  await expect(wait).toContainText("Le tuteur rédige sa réponse", { timeout: 6000 });
  await expect(sendButton(page)).toBeDisabled();
  release();
});

test("cancel uses the job's Stop, gives the question back and shows no reply", async ({ page }) => {
  const { bodies, release } = await holdTurns(page);
  const stops: { turnId: string }[] = [];
  await page.route("**/api/tutor/cancel", async (route) => {
    stops.push(route.request().postDataJSON());
    await route.fallback();
  });
  await open(page);
  await box(page).fill("Et « quoique » ?");
  await sendButton(page).click();
  await expect(page.locator("[data-wait]")).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.locator("[data-cancelled]")).toBeVisible();
  await expect(box(page)).toHaveValue("Et « quoique » ?");
  await expect(page.locator("[data-pending]")).toHaveCount(0);
  await expect(page.locator("[data-wait]")).toHaveCount(0);
  await expect.poll(() => stops.length).toBeGreaterThan(0);
  expect(stops[0].turnId).toBe(bodies[0].turnId);
  // A reply that comes anyway is not shown.
  release();
  await page.waitForTimeout(300);
  await expect(page.locator('[data-role="tutor"]')).toHaveCount(0);
  await expect(page.locator("[data-empty]")).toBeVisible();
});

test("leaving a turn for a new conversation stops it, and nothing comes back later", async ({ page }) => {
  const { bodies, release } = await holdTurns(page);
  const stops: { turnId: string }[] = [];
  await page.route("**/api/tutor/cancel", async (route) => {
    stops.push(route.request().postDataJSON());
    await route.fallback();
  });
  await open(page);
  await box(page).fill("Une question laissée");
  await sendButton(page).click();
  await expect(page.locator("[data-wait]")).toBeVisible();
  await page.getByRole("button", { name: "Nouvelle conversation" }).click();
  await expect(page.locator("[data-empty]")).toBeVisible();
  await expect.poll(() => stops.length).toBeGreaterThan(0);
  expect(stops[0].turnId).toBe(bodies[0].turnId);
  release();
  await page.waitForTimeout(300);
  await expect(box(page)).toHaveValue("");
  await expect(page.locator("[data-cancelled], [data-failure], [data-wait]")).toHaveCount(0);
});

test("opening another conversation during a turn cancels it and opens that one", async ({ page }) => {
  await seedConversation("Une autre", [["Parlons d’autre chose", "Volontiers."]]);
  const { release } = await holdTurns(page);
  await open(page);
  await page.getByRole("button", { name: "Historique" }).click();
  await expect(page.locator("[data-history-row]")).toHaveCount(1);
  await box(page).fill("Une question");
  await sendButton(page).click();
  await expect(page.locator("[data-wait]")).toBeVisible();
  await page.locator("[data-history-row] button").first().click();
  await expect(page.getByRole("heading", { name: "Une autre", level: 1 })).toBeVisible();
  await expect(page.locator("[data-wait]")).toHaveCount(0);
  await expect(page.locator("[data-history]")).toHaveCount(0);
  release();
});

test("cancel really stops a job: seen by the job list, through the real route", async ({ page }) => {
  const turnId = "turn-browser-stop-1";
  const id = `job-${turnId}`;
  await db.generationJob.create({
    data: {
      id,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      // Paused, so no worker picks it up while this test looks at it.
      status: "paused",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({
        input: { path: "/api/tutor", method: "POST", body: JSON.stringify({ provider: "codex-cli", version: 2, turnId }), contentType: "application/json" },
        budgetMs: 86_400_000,
        label: "Tuteur",
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  const reply = await page.request.post("/api/tutor/cancel", { data: { turnId } });
  expect(await reply.json()).toEqual({ stopped: 1 });
  const queue = await (await page.request.get("/api/ai/queue")).json();
  expect(queue.jobs.find((job: { id: string }) => job.id === id)?.status).toBe("stopped");
  expect(await (await page.request.post("/api/tutor/cancel", { data: { turnId } })).json()).toEqual({ stopped: 0 });
});

test("stopped from the job list, the chat reads the same as a cancel", async ({ page }) => {
  await page.route("**/api/tutor", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 409, json: { error: "Génération arrêtée." } })
      : route.fallback(),
  );
  await open(page);
  await box(page).fill("Une question");
  await sendButton(page).click();
  await expect(page.locator("[data-cancelled]")).toBeVisible();
  await expect(box(page)).toHaveValue("Une question");
  await expect(page.locator("[data-failure]")).toHaveCount(0);
});

test("a real failure, through the real route: typed, not a chat turn, question kept, same turn on retry", async ({ page }) => {
  const turns: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/tutor") && request.method() === "POST") turns.push(request.postDataJSON().turnId);
  });
  await open(page);
  await box(page).fill("Une question perdue");
  await sendButton(page).click();
  const failure = page.locator("[data-failure]");
  await expect(failure).toHaveAttribute("data-failure", "service", { timeout: 30_000 });
  await expect(failure).toContainText("n’a pas pu répondre");
  await expect(failure).not.toContainText(/isolated|disabled|mock|codex|gemini|provider/i);
  await expect(box(page)).toHaveValue("Une question perdue");
  await expect(page.locator('[data-role="learner"], [data-role="tutor"]')).toHaveCount(0);
  expect(await db.tutorConversation.count()).toBe(0);
  await failure.getByRole("button", { name: "Réessayer" }).click();
  await expect.poll(() => turns.length).toBe(2);
  expect(turns[1]).toBe(turns[0]);
  await expect(page.locator("[data-failure]")).toBeVisible({ timeout: 30_000 });
  // The chat said so; the job list doesn't keep saying it, here or on any other page.
  await expect(page.getByRole("region", { name: "File des générations IA" })).toHaveCount(0);
});

test("other jobs stay in the bar during a turn, clear of Cancel and the writing area", async ({ page }) => {
  await db.generationJob.create({
    data: {
      id: "job-t3b-bar",
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status: "paused",
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({
        input: { path: "/api/tutor", method: "POST", body: "{}", contentType: "application/json" },
        budgetMs: 86_400_000,
        label: "Une autre génération",
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  const { release } = await holdTurns(page);
  const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const bar = page.getByRole("region", { name: "File des générations IA" });
    await expect(bar).toBeVisible();
    expect(overlap((await bar.boundingBox())!, (await page.locator("[data-composer]").boundingBox())!)).toBe(false);
    await box(page).fill("Une question");
    await sendButton(page).click();
    const cancel = page.getByRole("button", { name: "Annuler" });
    await expect(cancel).toBeVisible();
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("Une autre génération");
    expect(overlap((await bar.boundingBox())!, (await cancel.boundingBox())!)).toBe(false);
    expect(overlap((await bar.boundingBox())!, (await page.locator("[data-composer]").boundingBox())!)).toBe(false);
    await cancel.click();
  }
  release();
  await db.generationJob.deleteMany({ where: { id: "job-t3b-bar" } });
});

test("a changed question after a failure is a new turn", async ({ page }) => {
  const turns: string[] = [];
  await page.route("**/api/tutor", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    turns.push(route.request().postDataJSON().turnId);
    return route.fulfill({ status: 502, json: { version: 2, error: { code: "service", message: "Le tuteur n’a pas pu répondre.", retryable: true } } });
  });
  await open(page);
  await box(page).fill("Première");
  await sendButton(page).click();
  await expect(page.locator("[data-failure]")).toBeVisible();
  await box(page).fill("Seconde");
  await sendButton(page).click();
  await expect.poll(() => turns.length).toBe(2);
  expect(turns[1]).not.toBe(turns[0]);
});

test("no connection: says why, the writing area is off, and nothing can be sent", async ({ page }) => {
  await page.route("**/api/settings/ai-provider", (route) => route.fulfill({ status: 500, json: {} }));
  await open(page);
  const notice = page.locator("[data-offline]");
  await expect(notice).toContainText("Aucune connexion");
  await expect(notice).not.toContainText(/API|Codex|Gemini|modèle/);
  await expect(box(page)).toBeDisabled();
  await expect(page.locator("[data-starters]")).toHaveCount(0);
  await notice.getByRole("button", { name: "Ouvrir Réglages" }).click();
  await expect(page).toHaveURL(/\/settings/);
});

test("a connection refused during a turn shows the same no-connection state", async ({ page }) => {
  await page.route("**/api/tutor", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 409, json: { version: 2, error: { code: "no_connection", message: "Aucune connexion pour le tuteur.", retryable: false } } })
      : route.fallback(),
  );
  await open(page);
  await box(page).fill("Une question");
  await sendButton(page).click();
  await expect(page.locator("[data-offline]")).toBeVisible();
  await expect(box(page)).toHaveValue("Une question");
  await expect(page.getByRole("button", { name: "Réessayer" })).toHaveCount(0);
});

test("a conversation that's gone: the question stays and it starts afresh", async ({ page }) => {
  const seeded = await seedConversation("Bientôt partie", [["Bonjour", "Bonjour à vous."]]);
  await page.addInitScript((id) => localStorage.setItem("frenchprep:tutor-active-v2", id), seeded.id);
  await page.route("**/api/tutor", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 404, json: { version: 2, error: { code: "not_found", message: "Cette conversation n’existe plus.", retryable: false } } })
      : route.fallback(),
  );
  await open(page);
  await expect(page.locator('[data-role="learner"]')).toHaveCount(1);
  await box(page).fill("Encore une question");
  await sendButton(page).click();
  await expect(page.locator('[data-failure="not_found"]')).toBeVisible();
  await expect(box(page)).toHaveValue("Encore une question");
  await expect(page.locator('[data-role="learner"]')).toHaveCount(0);
});

test("the attached items come from the server, come off, go in the request, and come back", async ({ page }) => {
  await db.vocabularyItem.create({ data: { french: "néanmoins", english: "t3b-test", saved: true } });
  const { bodies, release } = await holdTurns(page);
  await open(page);
  const chip = page.locator("[data-attached]").getByText(/mots? enregistrés?/);
  await expect(chip).toBeVisible();
  await page.getByRole("button", { name: /Retirer : .*mots? enregistrés?/ }).click();
  await expect(chip).toHaveCount(0);
  await box(page).fill("Une question");
  await sendButton(page).click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0].exclude).toContain("words");
  release();
  await page.getByRole("button", { name: "Remettre ce que j’ai retiré" }).click();
  await expect(chip).toBeVisible();
});

test("level and French-only are one control, remembered, and sent", async ({ page }) => {
  const { bodies, release } = await holdTurns(page);
  await open(page);
  const control = page.locator("[data-level-control]");
  await expect(control).toContainText("· Français");
  await control.click();
  const popup = page.getByRole("dialog", { name: "Niveau et langue" });
  await popup.getByRole("button", { name: "C1", exact: true }).click();
  await popup.getByRole("switch").uncheck({ force: true });
  await expect(control).toHaveText("C1");
  await page.keyboard.press("Escape");
  await box(page).fill("Une question");
  await sendButton(page).click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toMatchObject({ level: "C1", frenchOnly: false });
  release();
  await page.reload();
  await expect(page.locator("[data-level-control]")).toHaveText("C1");
});

test("in the header row, the pill and the capsule are one height", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    const pill = await page.locator("[data-level-control]").boundingBox();
    const capsule = await page.locator("[data-head-capsule]").boundingBox();
    expect(pill!.height).toBe(capsule!.height);
    expect(pill!.y).toBe(capsule!.y);
    await expectControlRowsMatch(page);
  }
});

test("history: real conversations, grouped, searched, opened, kept across a reload, and deleted after asking", async ({ page }) => {
  const first = await seedConversation("Le subjonctif", [["Parlons du subjonctif", "Avec plaisir."]]);
  await seedConversation("Les chiffres", [["Soixante-dix", "Exactement."]], new Date(Date.now() - 3 * 86_400_000));
  await open(page);
  await page.getByRole("button", { name: "Historique" }).click();
  const history = page.locator("[data-history]");
  await expect(history.getByRole("heading", { name: "Aujourd’hui" })).toBeVisible();
  await expect(history.getByRole("heading", { name: "Cette semaine" })).toBeVisible();
  await expect(history.locator("[data-history-row]")).toHaveCount(2);

  await history.getByRole("searchbox").fill("soixante");
  await expect(history.locator("[data-history-row]")).toHaveCount(1);
  await expect(history).toContainText("Les chiffres");
  await history.getByRole("searchbox").fill("rien de tel");
  await expect(history.locator("[data-history-empty]")).toBeVisible();
  await history.getByRole("searchbox").fill("");

  await history.locator("[data-history-row]", { hasText: "Le subjonctif" }).locator("button").first().click();
  await expect(page.locator("[data-history]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Le subjonctif", level: 1 })).toBeVisible();
  await expect(page.locator('[data-role="learner"]')).toHaveText("Parlons du subjonctif");
  await page.reload();
  await expect(page.locator('[data-role="learner"]')).toHaveText("Parlons du subjonctif");

  await page.getByRole("button", { name: "Historique" }).click();
  await expect(page.locator("[data-history-row]").first()).toHaveAttribute("data-active", "true");
  await page.locator("[data-history-row]").first().hover();
  await page.getByRole("button", { name: "Supprimer : Le subjonctif" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Annuler" }).click();
  expect(await db.tutorConversation.count({ where: { id: first.id } })).toBe(1);
  await page.locator("[data-history-row]").first().hover();
  await page.getByRole("button", { name: "Supprimer : Le subjonctif" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirmer" }).click();
  await expect(page.locator("[data-history-row]")).toHaveCount(1);
  await expect.poll(() => db.tutorConversation.count({ where: { id: first.id } })).toBe(0);
  await expect(page.locator("[data-empty]")).toBeVisible();
});

test("a new conversation clears the page and forgets what's open", async ({ page }) => {
  const seeded = await seedConversation("Ancienne", [["Bonjour", "Bonjour à vous."]]);
  await page.addInitScript((id) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("frenchprep:tutor-active-v2", id);
      sessionStorage.setItem("seeded", "1");
    }
  }, seeded.id);
  await open(page);
  await expect(page.locator('[data-role="learner"]')).toHaveCount(1);
  await page.getByRole("button", { name: "Nouvelle conversation" }).click();
  await expect(page.locator("[data-empty]")).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-empty]")).toBeVisible();
});

test("the old browser history comes over once, without its errors", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "frenchprep:tutor-history-v1",
      JSON.stringify([
        { id: "old-1", title: "Mon ancienne discussion", updatedAt: Date.now(), messages: [
          { role: "assistant", text: "Bienvenue" },
          { role: "user", text: "Bonjour" },
          { role: "assistant", text: "Erreur : réseau" },
          { role: "assistant", text: "Bonjour à vous." },
        ] },
      ]),
    );
  });
  const imports: number[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/conversations/import")) imports.push(1);
  });
  await open(page);
  await expect.poll(() => db.tutorConversation.count({ where: { legacyId: "old-1" } })).toBe(1);
  const messages = await db.tutorMessage.findMany({ where: { conversation: { legacyId: "old-1" } } });
  expect(messages.map((m) => m.text).sort()).toEqual(["Bonjour", "Bonjour à vous."]);
  await page.reload();
  await expect(page.locator("[data-tutor-page]")).toBeVisible();
  await page.waitForTimeout(400);
  expect(imports).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem("frenchprep:tutor-history-v1"))).toBeTruthy();
});

test("a long reply opens at its start, and the page itself doesn't scroll", async ({ page }) => {
  const long = Array.from({ length: 40 }, (_, i) => `Paragraphe ${i} : une explication assez longue pour remplir la page entière.`).join("\n");
  const seeded = await seedConversation("Longue", [["Première question", "Courte."]]);
  await page.addInitScript((id) => localStorage.setItem("frenchprep:tutor-active-v2", id), seeded.id);
  await page.route("**/api/tutor", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          json: { ...goodReply("t", "Deuxième question", seeded.id), tutor: { ...goodReply("t", "x").tutor, parts: [{ kind: "text", text: long }] } },
        })
      : route.fallback(),
  );
  await open(page);
  await box(page).fill("Deuxième question");
  await sendButton(page).click();
  await expect(page.getByText("Paragraphe 0")).toBeVisible();
  await expect(page.locator('[data-role="learner"]').last()).toBeInViewport();
  const docScroll = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  expect(docScroll).toBeLessThanOrEqual(1);
});

test("on a phone: all height for the chat, no sideways scroll, and history takes the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedConversation("Le subjonctif", [["Parlons du subjonctif", "Avec plaisir."]]);
  await open(page);
  const root = await page.locator("[data-tutor-page]").boundingBox();
  expect(root!.y).toBe(0);
  expect(root!.height).toBe(844);
  const send = await sendButton(page).boundingBox();
  expect(send!.y + send!.height).toBeLessThanOrEqual(844);
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await sideways()).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Historique" }).click();
  await expect(page.locator("[data-history]")).toBeVisible();
  await expect(page.locator("[data-composer]")).toBeHidden();
  expect(await sideways()).toBeLessThanOrEqual(0);
  await page.locator("[data-history-row] button").first().click();
  await expect(page.locator("[data-history]")).toHaveCount(0);
  await expect(page.locator("[data-composer]")).toBeVisible();
});

test("every button is named and every labelled one has an icon; no guillemets show", async ({ page }) => {
  await seedConversation("Le subjonctif", [["Et « bien que » ?", "« Bien que » demande le subjonctif."]]);
  await open(page);
  await page.getByRole("button", { name: "Historique" }).click();
  await page.locator("[data-history-row] button").first().click();
  const report = await page.evaluate(() => {
    const root = document.querySelector("[data-tutor-page]")!;
    const buttons = [...root.querySelectorAll("button")];
    return {
      unnamed: buttons.filter((el) => !el.textContent?.trim() && !el.getAttribute("aria-label")).length,
      noIcon: buttons
        .filter((el) => el.textContent?.trim() && !el.querySelector("svg") && !el.closest("[data-history-row]"))
        .map((el) => el.textContent),
      text: (root as HTMLElement).innerText,
    };
  });
  expect(report.unnamed).toBe(0);
  expect(report.noIcon).toEqual([]);
  expect(report.text).not.toMatch(/[«»]/);
});

test("copy gives the reply's text, and says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const seeded = await seedConversation("Copie", [["Bonjour", "Une réponse à copier."]]);
  await page.addInitScript((id) => localStorage.setItem("frenchprep:tutor-active-v2", id), seeded.id);
  await open(page);
  await page.getByRole("button", { name: "Copier la réponse" }).click();
  await expect(page.getByRole("button", { name: "Copié" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Une réponse à copier.");
});

test("text stays readable in both themes", async ({ page }) => {
  const seeded = await seedConversation("Lisible", [["Bonjour", "Bonjour à vous."]]);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(() => localStorage.removeItem("frenchprep:tutor-active-v2")).catch(() => {});
    await open(page, theme);
    await settle(page, theme);
    expect(await lowContrast(page), `${theme} empty`).toEqual([]);
    await page.getByRole("button", { name: "Historique" }).click();
    await page.locator("[data-history-row]", { hasText: seeded.title }).locator("button").first().click();
    await expect(page.locator('[data-role="learner"]')).toHaveCount(1);
    expect(await lowContrast(page), `${theme} conversation`).toEqual([]);
    await page.getByRole("button", { name: "Nouvelle conversation" }).click();
  }
});

/* Screenshots */
const longAnswer = [
  "Bonne question ! Ces quatre mots marquent tous une opposition et, dans bien des phrases, on peut passer de l’un à l’autre sans changer le sens. Ce qui les sépare, c’est surtout le registre et la force de l’opposition.",
  "« Pourtant » est le plus courant. Il souligne une surprise : on attendait autre chose. « Il a beaucoup révisé, pourtant il a échoué. » Vous pouvez l’utiliser à l’oral comme à l’écrit, sans risque.",
  "« Cependant » est un peu plus soutenu et plus neutre. Il introduit une réserve, sans idée de surprise. C’est un très bon choix pour ouvrir une phrase dans un texte argumenté : « Cette mesure est utile. Cependant, elle coûte cher. »",
  "« Toutefois » nuance plus qu’il n’oppose : il apporte une limite à ce qui vient d’être dit. « Vous pouvez entrer ; toutefois, ne touchez à rien. » On le trouve surtout à l’écrit, et dans les consignes.",
  "« Néanmoins » est le plus soutenu des quatre. Il reconnaît ce qui précède, puis maintient l’idée malgré tout. « Le projet est risqué ; néanmoins, il mérite d’être tenté. » Gardez-le pour l’écrit soigné : une fois par texte suffit.",
  "En pratique, pour votre examen : « pourtant » à l’oral, « cependant » pour structurer vos paragraphes, et « néanmoins » pour une touche soignée dans la conclusion.",
].join("\n\n");

test.describe("screenshots", () => {
  test.skip(!dir, "Set FRENCHPREP_TUTOR_PAGE_SHOTS_DIR to capture.");
  test.setTimeout(1_200_000);
  test("each moment, at both widths and in both themes", async ({ page }) => {
    fs.mkdirSync(dir!, { recursive: true });
    await db.vocabularyItem.create({ data: { french: "néanmoins", english: "t3b-test", saved: true } });
    const middle = await seedConversation("Bien que et le subjonctif", [
      ["Bien que j’ai beaucoup de travail, je vais sortir ce soir.", "Sortir un peu vous fera du bien, vous avez raison ! Qu’est-ce que vous avez prévu ?"],
      ["Je vais au cinéma avec une amie. Pour le TCF, je cherche un mot plus soutenu que « mais ».", "Bon film ! Pour l’écrit, je vous propose « néanmoins » : il reconnaît une idée, puis la dépasse. « Le projet est risqué ; néanmoins, il mérite d’être tenté. »"],
    ]);
    const long = await seedConversation("Pourtant, cependant, toutefois", [
      ["Quelle est la différence entre « pourtant », « cependant », « toutefois » et « néanmoins » ?", longAnswer],
    ]);
    const shot = async (name: string, width: number, theme: string) => {
      // A held reply never lets the network go quiet, so this waits a fixed time instead.
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(900);
      await page.mouse.move(0, 0);
      await page.screenshot({ path: path.join(dir!, `${name}-${width}-${theme}.png`), animations: "disabled" });
    };
    const goto = async (active: string | null, theme: string) => {
      await page.goto("/settings", { waitUntil: "commit" });
      await page.evaluate(
        ({ active, theme }) => {
          localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
          if (active) localStorage.setItem("frenchprep:tutor-active-v2", active);
          else localStorage.removeItem("frenchprep:tutor-active-v2");
        },
        { active, theme },
      );
      await page.goto(PAGE);
      await expect(page.locator("[data-tutor-page] [data-ready]")).toBeVisible();
    };
    for (const theme of ["light", "dark"])
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await goto(null, theme);
        await shot("first", width, theme);
        await goto(middle.id, theme);
        await shot("middle", width, theme);
        await goto(long.id, theme);
        await page.locator("[data-tutor-scroller]").evaluate((el) => (el.scrollTop = 0));
        await shot("long", width, theme);
        await goto(middle.id, theme);
        await page.getByRole("button", { name: "Historique" }).click();
        await expect(page.locator("[data-history-row]").first()).toBeVisible();
        await shot("history", width, theme);
        // A real failure, through the real route.
        await goto(middle.id, theme);
        await box(page).fill("Et « quoique », c’est exactement pareil que « bien que » ?");
        await sendButton(page).click();
        await expect(page.locator("[data-failure]")).toBeVisible({ timeout: 30_000 });
        await shot("error", width, theme);
        const { release } = await holdTurns(page);
        await goto(middle.id, theme);
        await box(page).fill("Et « quoique », c’est exactement pareil que « bien que » ?");
        await sendButton(page).click();
        await expect(page.locator("[data-wait]")).toContainText("rédige", { timeout: 6000 });
        await shot("wait", width, theme);
        await page.getByRole("button", { name: "Annuler" }).click();
        await expect(page.locator("[data-cancelled]")).toBeVisible();
        await shot("cancel", width, theme);
        release();
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await page.route("**/api/settings/ai-provider", (route) => route.fulfill({ status: 500, json: {} }));
        await goto(middle.id, theme);
        await expect(page.locator("[data-offline]")).toBeVisible();
        await shot("offline", width, theme);
        await page.unrouteAll({ behavior: "ignoreErrors" });
        await goto(middle.id, theme);
        await page.locator("[data-level-control]").click();
        await shot("control", width, theme);
      }
  });
});
