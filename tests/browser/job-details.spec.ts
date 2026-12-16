// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * Chunk U.4: what each kind of job says, from real rows on the real server, the one click to its
 * result, and the small notice and the tab's title, which read one shared source.
 */
const SHOTS = process.env.FRENCHPREP_REVIEW_SHOTS === "1" ? "tmp/u4-shots" : "";

type Seed = { status: string; owner?: string; telemetry?: object; id?: string };
async function seedJob(label: string, { status, owner, telemetry = {}, id = `job-${randomUUID()}` }: Seed) {
  await db.generationJob.create({
    data: {
      id,
      owner: owner ?? "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status,
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({
        input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json", ...(owner ? { owner } : {}) },
        budgetMs: 86_400_000,
        label,
        ...telemetry,
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  return id;
}
const setStatus = async (id: string, status: string, telemetry: object = {}) => {
  const row = await db.generationJob.findUniqueOrThrow({ where: { id } });
  await db.generationJob.update({
    where: { id },
    data: { status, telemetryJson: JSON.stringify({ ...JSON.parse(row.telemetryJson), ...telemetry }) },
  });
};
const seedWord = (word: string, status: string, meta: object = {}) =>
  db.practiceSession.create({
    data: {
      id: `word-add-${randomUUID()}`,
      kind: "word_add_queue",
      status,
      ...(status === "completed" ? { completedAt: new Date() } : {}),
      questionsJson: JSON.stringify({ query: word, contextSentence: "", provider: "test" }),
      metaJson: JSON.stringify(meta),
    },
  });
const queueOf = (page: Page) => page.getByRole("region", { name: "File des générations IA" });
const open = (page: Page) => queueOf(page).getByRole("button", { name: "Afficher la file", exact: true }).click();
const detailsOf = (page: Page, title: string) =>
  queueOf(page).locator("[data-job]").filter({ has: page.getByRole("button", { name: `Actions pour ${title}`, exact: true }) });
const openDetails = (page: Page, title: string) =>
  queueOf(page).getByRole("button", { name: `Actions pour ${title}`, exact: true }).click();
const notice = (page: Page) => page.locator("[data-job-notice]");
const minuteAgo = () => Date.now() - 72_000;
/** The tab out of sight or back, as a browser says it. */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

test.afterEach(async ({ request }) => {
  await request.patch("/api/ai/queue", { data: { action: "resume" } });
  await db.practiceSession.deleteMany({ where: { kind: { in: ["ai_request_queue", "word_add_queue"] } } });
});

test("a paused request: its steps, its time so far, and only the actions it can take", async ({ page }) => {
  await seedJob("Grammar Studio · Nouvelle série", {
    status: "paused",
    telemetry: { runStartedAt: minuteAgo(), steps: { seen: ["Préparer", "Vérifier"] } },
  });
  await page.goto("/schedule");
  await open(page);
  const title = "Grammar Studio · Nouvelle série";
  await expect(queueOf(page).getByRole("button", { name: `Reprendre ${title}`, exact: true })).toBeVisible();
  await openDetails(page, title);
  const row = detailsOf(page, title);
  const steps = row.locator("ol[aria-label='Étapes'] li");
  await expect(steps).toHaveText(["Préparer", "Vérifier"]);
  await expect(steps.nth(0)).toHaveAttribute("data-state", "done");
  await expect(steps.nth(1)).toHaveAttribute("data-state", "todo");
  await expect(row.locator("[data-job-time]")).toHaveText(/1\smin\s1\d\ss\sjusqu’ici/u);
  await expect(row.getByRole("button", { name: `Arrêter ${title}`, exact: true })).toBeVisible();
  await expect(row.getByRole("button", { name: `Retirer ${title}`, exact: true })).toBeVisible();
  await expect(row.getByRole("button", { name: `Réessayer ${title}`, exact: true })).toHaveCount(0);
});

test("a failed request: the plain reason and Retry show at once, and its step says where it stopped", async ({ page }) => {
  const id = await seedJob("Analyse de texte", {
    status: "failed",
    telemetry: {
      runStartedAt: minuteAgo(),
      finishedAt: new Date().toISOString(),
      steps: { seen: ["Lire", "Vérifier"] },
      error: { code: "x", message: '{"error":"HTTP 500 Gemini"}' },
    },
  });
  await page.goto("/schedule");
  await open(page);
  const row = detailsOf(page, "Analyse de texte");
  await expect(row).not.toContainText("Gemini");
  await expect(row).not.toContainText("HTTP");
  await expect(row).toContainText("Réessayez");
  await expect(row.locator("[data-generation-progress]")).toHaveText("Vérifier");
  await openDetails(page, "Analyse de texte");
  await expect(row.locator("ol li").nth(1)).toHaveAttribute("data-state", "failed");
  await expect(row.locator("[data-job-time]")).toHaveText(/Arrêté après 1\smin/u);
  await row.getByRole("button", { name: "Réessayer Analyse de texte", exact: true }).click();
  await expect.poll(async () => JSON.parse((await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson).attempts?.length).toBe(1);
});

test("a finished request: one click on Ouvrir reaches the result, and its time is told", async ({ page }) => {
  await seedJob("Série prête", {
    status: "completed",
    telemetry: { runStartedAt: minuteAgo(), finishedAt: new Date().toISOString(), href: "/grammar" },
  });
  await page.goto("/schedule");
  await open(page);
  await queueOf(page).locator("summary").filter({ hasText: "Terminées" }).click();
  await openDetails(page, "Série prête");
  await expect(detailsOf(page, "Série prête").locator("[data-job-time]")).toHaveText(/Terminé en 1\smin/u);
  await queueOf(page).getByRole("link", { name: "Ouvrir Série prête", exact: true }).click();
  await expect(page).toHaveURL(/\/grammar/u);
});

test("a queued request: no time yet, and it says it starts when there's room", async ({ page }) => {
  await page.request.patch("/api/ai/queue", { data: { action: "pause" } });
  await seedJob("En file", { status: "queued" });
  await page.goto("/schedule");
  await open(page);
  await openDetails(page, "En file");
  const row = detailsOf(page, "En file");
  await expect(row).toContainText("Commence dès qu’une place se libère.");
  await expect(row.locator("[data-job-time]")).toHaveCount(0);
  await expect(row.locator("ol")).toHaveCount(0);
});

test("words: one being made shows under its word, one finished opens its card", async ({ page }) => {
  const saved = await seedWord("juge", "completed", { startedAt: Date.now() - 3_000, saved: { id: "s1", french: "juger" } });
  await page.goto("/schedule");
  await open(page);
  await queueOf(page).locator("summary").filter({ hasText: "Terminées" }).click();
  const row = detailsOf(page, "juger");
  await expect(row).toContainText("Mot · Prêt · enregistré");
  await expect(queueOf(page).getByRole("link", { name: "Ouvrir juger", exact: true })).toHaveAttribute("href", /open=s1/u);
  await expect(queueOf(page).getByRole("link", { name: "juger", exact: true })).toHaveAttribute("href", /open=s1/u);
  await openDetails(page, "juger");
  await expect(row.locator("[data-job-time]")).toHaveText(/Terminé en \d\ss/u);
  // Only a row the learner can clear offers it, and clearing keeps the word's card.
  await row.getByRole("button", { name: "Retirer juger", exact: true }).click();
  await expect.poll(async () => (await db.practiceSession.findUniqueOrThrow({ where: { id: saved.id } })).status).toBe("dismissed");
});

test("a word waiting for a reply keeps its manual reply", async ({ page }) => {
  await seedWord("attendre", "waiting_input", { prompt: "Rédigez la fiche." });
  await page.goto("/schedule");
  await open(page);
  const reply = queueOf(page).getByRole("button", { name: "Répondre pour attendre", exact: true });
  await reply.click();
  await expect(reply).toHaveAttribute("aria-expanded", "true");
  await expect(detailsOf(page, "attendre").getByRole("button", { name: "Préparer et enregistrer la fiche" })).toBeDisabled();
  await reply.click();
  await expect(detailsOf(page, "attendre").getByRole("button", { name: "Préparer et enregistrer la fiche" })).toHaveCount(0);
});

test("an old row stays read-only and says so", async ({ page }) => {
  await db.practiceSession.create({
    data: {
      kind: "ai_request_queue",
      status: "failed",
      questionsJson: JSON.stringify({ path: "/api/x", method: "POST", body: "{}", contentType: "application/json" }),
      metaJson: JSON.stringify({ label: "Ancienne génération", error: "Panne d’avant." }),
    },
  });
  await page.goto("/schedule");
  await open(page);
  const row = detailsOf(page, "Ancienne génération");
  await expect(row).toContainText("Panne d’avant.");
  await expect(row.getByRole("button", { name: "Réessayer Ancienne génération", exact: true })).toHaveCount(0);
  await openDetails(page, "Ancienne génération");
  await expect(row).toContainText("sans se relancer");
  await expect(row.getByRole("button", { name: "Retirer Ancienne génération", exact: true })).toBeVisible();
});

test("a staged job shows all its stages as it really runs, with its time moving", async ({ page }) => {
  await page.goto("/schedule");
  await page.request.post("/api/generation/jobs", { data: { recipe: "test.stream", input: { label: "Texte par étapes" } } });
  await open(page);
  await openDetails(page, "Texte par étapes");
  const row = detailsOf(page, "Texte par étapes");
  await expect(row.locator("ol li")).toHaveText(["Plan", "Rédaction", "Conclusion", "Assemblage"]);
  await expect(row.locator("ol li[data-state='running']")).toHaveCount(1);
  const time = row.locator("[data-job-time]");
  await expect(time).toHaveText(/jusqu’ici/u);
  const first = await time.textContent();
  await expect.poll(() => time.textContent()).not.toBe(first);
  await expect(queueOf(page).locator("[data-generation-progress]")).toContainText("sur 4");
  await queueOf(page).getByRole("button", { name: "Tout arrêter", exact: true }).click();
});

test("details stay open as a job moves on by itself: from waiting, through its steps, to the end", async ({ page }) => {
  // The job is held in the queue by the shared pause, so its details are open before it starts.
  await page.goto("/schedule");
  await page.request.patch("/api/ai/queue", { data: { action: "pause" } });
  await page.request.post("/api/generation/jobs", { data: { recipe: "test.stream", input: { label: "Tenu en attente" } } });
  await open(page);
  await openDetails(page, "Tenu en attente");
  const row = detailsOf(page, "Tenu en attente");
  await expect(row.locator("ol li")).toHaveCount(4);
  await expect(row.locator("ol li[data-state='running']")).toHaveCount(0);
  await page.request.patch("/api/ai/queue", { data: { action: "resume" } });
  await expect(row.locator("ol li[data-state='running']")).toHaveCount(1);
  await expect(row.locator("[data-job-time]")).toHaveText(/jusqu’ici/u);
  // Finished, it moves to its collapsed group, and its details are still there when that opens.
  await expect(queueOf(page).locator("summary").filter({ hasText: "Terminées" })).toBeVisible({ timeout: 30_000 });
  await queueOf(page).locator("summary").filter({ hasText: "Terminées" }).click();
  await expect(row.locator("[data-job-time]")).toHaveText(/Terminé en/u);
  await expect(row.locator("ol li[data-state='done']")).toHaveCount(4);
});

test("the learner's own action still closes a row's details", async ({ page }) => {
  await seedJob("Fermée par l’action", { status: "paused" });
  await page.goto("/schedule");
  await open(page);
  await openDetails(page, "Fermée par l’action");
  const row = detailsOf(page, "Fermée par l’action");
  await row.getByRole("button", { name: "Arrêter Fermée par l’action", exact: true }).click();
  await expect(row.getByRole("button", { name: "Réessayer Fermée par l’action", exact: true })).toBeVisible();
  await expect(row.locator("[data-job-details]")).toHaveCount(0);
});

test("the tutor's own turn is hidden from the bar and says nothing when it ends", async ({ page }) => {
  const turn = await seedJob("Tuteur", { status: "paused", owner: "tutor-turn" });
  const other = await seedJob("Une autre tâche", { status: "paused", telemetry: { runStartedAt: minuteAgo() } });
  await page.goto("/schedule");
  await open(page);
  await expect(queueOf(page)).toContainText("Une autre tâche");
  await expect(queueOf(page)).not.toContainText("Tuteur");
  await queueOf(page).getByRole("button", { name: "Réduire la file", exact: true }).click();
  await setStatus(turn, "failed", { error: { code: "x", message: "Panne." } });
  await page.waitForTimeout(2_500);
  await expect(notice(page)).toHaveCount(0);
  await setStatus(other, "completed");
  await expect(notice(page)).toContainText("Une autre tâche");
});

test("every job's title reads the same, whether or not it opens something", async ({ page }) => {
  await seedJob("Sans résultat", { status: "paused" });
  await seedJob("Avec résultat", { status: "completed", telemetry: { href: "/grammar" } });
  await page.goto("/schedule");
  await open(page);
  await queueOf(page).locator("summary").filter({ hasText: "Terminées" }).click();
  const read = (title: string, role: "link" | "text") =>
    (role === "link" ? queueOf(page).getByRole("link", { name: title, exact: true }) : queueOf(page).getByText(title, { exact: true })).evaluate((node) => {
      const style = getComputedStyle(node);
      return [style.fontSize, style.fontWeight, style.color];
    });
  expect(await read("Avec résultat", "link")).toEqual(await read("Sans résultat", "text"));
});

test("the panel and the notice keep a small gap from the menu, through the shelf's one value", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const id = await seedJob("Un écart", { status: "paused", telemetry: { runStartedAt: minuteAgo() } });
  await page.goto("/schedule");
  await expect(queueOf(page)).toBeVisible();
  const menuRight = () => page.locator("#app-sidebar").evaluate((menu) => menu.getBoundingClientRect().right);
  const gap = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.width = "var(--space-2)";
    document.body.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  });
  await open(page);
  const panel = queueOf(page).locator("div[data-open='true']");
  await expect(panel).toBeVisible();
  expect((await panel.boundingBox())!.x - (await menuRight())).toBeGreaterThanOrEqual(gap);
  await queueOf(page).getByRole("button", { name: "Réduire la file", exact: true }).click();
  await setStatus(id, "completed");
  await expect(notice(page)).toBeVisible();
  expect((await notice(page).boundingBox())!.x - (await menuRight())).toBeGreaterThanOrEqual(gap);
});

// ---- The small notice -----------------------------------------------------------------------

test("a long job ending brings the notice: one click to the result, and it can be closed", async ({ page }) => {
  const id = await seedJob("Leçon longue", { status: "paused", telemetry: { runStartedAt: minuteAgo() } });
  await page.goto("/schedule");
  await expect(queueOf(page)).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  await setStatus(id, "completed", { finishedAt: new Date().toISOString(), href: "/grammar" });
  await expect(notice(page)).toHaveAttribute("data-job-notice", "ready");
  await expect(notice(page)).toContainText("Leçon longue");
  await expect(notice(page)).toContainText(/Prêt · terminé en 1\smin/u);
  // On a phone's narrow line the time stays whole, and not split with a lone « s ».
  await expect(notice(page).locator("span", { hasText: "terminé en" }).last()).toHaveText(/1\u00a0min\u00a0\d\d\u00a0s/u);
  await notice(page).getByRole("link", { name: "Ouvrir" }).click();
  await expect(page).toHaveURL(/\/grammar/u);
  await expect(notice(page)).toHaveCount(0);
});

test("a failed job brings the notice with its reason and Retry", async ({ page }) => {
  const id = await seedJob("Série cassée", { status: "paused" });
  await page.goto("/schedule");
  await expect(queueOf(page)).toBeVisible();
  await setStatus(id, "failed", { error: { code: "x", message: "Le texte est trop long." } });
  await expect(notice(page)).toHaveAttribute("data-job-notice", "failed");
  await expect(notice(page)).toContainText("Série cassée n’a pas abouti");
  await expect(notice(page)).toContainText("Le texte est trop long.");
  await notice(page).getByRole("button", { name: "Réessayer" }).click();
  await expect(notice(page)).toHaveCount(0);
  await expect.poll(async () => JSON.parse((await db.generationJob.findUniqueOrThrow({ where: { id } })).telemetryJson).attempts?.length).toBe(1);
});

test("the notice closes by hand and by itself", async ({ page }) => {
  const first = await seedJob("Première", { status: "paused" });
  const second = await seedJob("Seconde", { status: "paused" });
  await page.goto("/schedule");
  await expect(queueOf(page)).toBeVisible();
  await setStatus(first, "failed");
  await notice(page).getByRole("button", { name: "Fermer la notification" }).click();
  await expect(notice(page)).toHaveCount(0);
  await setStatus(second, "failed");
  await expect(notice(page)).toContainText("Seconde");
  await expect(notice(page)).toHaveCount(0, { timeout: 14_000 });
});

test("the notice stays quiet for what's old, what's quick, an open list and an open popup", async ({ page }) => {
  await seedJob("Déjà prêt", { status: "completed", telemetry: { runStartedAt: minuteAgo(), finishedAt: new Date().toISOString() } });
  const quick = await seedJob("Traduction", { status: "paused", telemetry: { runStartedAt: Date.now() } });
  const listed = await seedJob("Vue dans la liste", { status: "paused", telemetry: { runStartedAt: minuteAgo() } });
  const behind = await seedJob("Derrière la fenêtre", { status: "paused", telemetry: { runStartedAt: minuteAgo() } });
  await page.goto("/schedule");
  await expect(queueOf(page)).toBeVisible();
  await page.waitForTimeout(2_500);
  await expect(notice(page), "what ended before the page opened").toHaveCount(0);

  await setStatus(quick, "completed", { finishedAt: new Date().toISOString() });
  await expect(queueOf(page)).toContainText("Vue dans la liste");
  await page.waitForTimeout(2_500);
  await expect(notice(page), "a quick job").toHaveCount(0);

  await open(page);
  await setStatus(listed, "completed", { finishedAt: new Date().toISOString() });
  await page.waitForTimeout(2_500);
  await expect(notice(page), "the list is open").toHaveCount(0);
  await queueOf(page).getByRole("button", { name: "Réduire la file", exact: true }).click();

  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    dialog.showModal();
  });
  await setStatus(behind, "completed", { finishedAt: new Date().toISOString() });
  await page.waitForTimeout(2_500);
  await expect(notice(page), "a popup is open").toHaveCount(0);
});

// ---- The tab's title ------------------------------------------------------------------------

test("in another tab, the title says a job ended, and goes once the tab is seen", async ({ page }) => {
  const ready = await seedJob("Prêt ailleurs", { status: "paused", telemetry: { runStartedAt: minuteAgo() } });
  const broken = await seedJob("Cassé ailleurs", { status: "paused" });
  await page.goto("/schedule");
  await expect(queueOf(page)).toBeVisible();
  const title = await page.title();
  expect(title).not.toContain("Prêt");

  await setHidden(page, true);
  await setStatus(ready, "completed");
  await expect.poll(() => page.title(), { timeout: 25_000 }).toBe(`✓ Prêt · ${title}`);
  await setStatus(broken, "failed");
  await expect.poll(() => page.title(), { timeout: 25_000 }).toBe(`⚠ À reprendre · ${title}`);

  await setHidden(page, false);
  await expect.poll(() => page.title()).toBe(title);
});

test("seen on screen, the title stays as it is; with nothing running, a hidden tab asks nothing", async ({ page }) => {
  const id = await seedJob("Vu à l’écran", { status: "paused", telemetry: { runStartedAt: minuteAgo() } });
  await page.goto("/schedule");
  await expect(queueOf(page)).toBeVisible();
  const title = await page.title();
  await setStatus(id, "completed");
  await expect(notice(page)).toBeVisible();
  expect(await page.title()).toBe(title);

  await setHidden(page, true);
  let asked = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === "/api/ai/queue") asked += 1;
  });
  // Past the 15 s a hidden tab with something running waits between reads.
  await page.waitForTimeout(17_000);
  expect(asked).toBe(0);
});

// ---- Review shots ----------------------------------------------------------------------------

test("shots for the review gate", async ({ page }) => {
  test.skip(!SHOTS, "only when asked for");
  test.setTimeout(240_000);
  await page.request.patch("/api/ai/queue", { data: { action: "pause" } });
  await seedJob("Le télétravail en France", {
    status: "paused",
    telemetry: { runStartedAt: minuteAgo(), steps: { seen: ["Rédaction", "Vérification"], plan: ["Rédaction", "Vérification", "Enregistrement"] } },
  });
  await seedJob("L’éditorial de lundi", {
    status: "failed",
    telemetry: {
      runStartedAt: minuteAgo(),
      finishedAt: new Date().toISOString(),
      steps: { seen: ["Rédaction", "Vérification"], plan: ["Rédaction", "Vérification", "Enregistrement"] },
      error: { code: "x", message: "La demande a pris trop de temps. Réessayez : ce qui est déjà prêt est conservé." },
    },
  });
  await seedJob("Le subjonctif présent", { status: "queued" });
  await seedWord("bouleverser", "completed", { startedAt: Date.now() - 42_000, saved: { id: "s2", french: "bouleverser" } });
  const last = await seedJob("Vie de bureau", { status: "paused", telemetry: { runStartedAt: minuteAgo() } });
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/schedule");
    await open(page);
    await queueOf(page).locator("summary").filter({ hasText: "Terminées" }).click();
    await openDetails(page, "Le télétravail en France");
    await openDetails(page, "L’éditorial de lundi");
    await page.waitForTimeout(600);
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/details-${width}-${theme}.png` });
    }
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    await queueOf(page).getByRole("button", { name: "Réduire la file", exact: true }).click();
    await page.waitForTimeout(500);
    await setStatus(last, "completed", { finishedAt: new Date().toISOString(), href: "/grammar" });
    await expect(notice(page)).toBeVisible();
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/notice-ready-${width}-${theme}.png` });
    }
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    await setStatus(last, "paused");
    await notice(page).getByRole("button", { name: "Fermer la notification" }).click();
    await page.waitForTimeout(2_500);
    await setStatus(last, "failed", { error: { code: "x", message: "Le service est très sollicité en ce moment. Réessayez dans un instant ; le travail déjà terminé est conservé." } });
    await expect(notice(page)).toBeVisible();
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/notice-failed-${width}-${theme}.png` });
    }
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    await notice(page).getByRole("button", { name: "Fermer la notification" }).click();
    await setStatus(last, "paused", { error: undefined });
    await page.waitForTimeout(2_500);
  }
});
