// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/** Chunk U.6: « Lancer ensuite » and « Monter d’une place », on the real server and database. */
const SHOTS = process.env.FRENCHPREP_REVIEW_SHOTS === "1" ? "tmp/u6-shots" : "";
let age = 0;
async function seedJob(label: string, status = "queued") {
  const id = `job-${randomUUID()}`;
  await db.generationJob.create({
    data: {
      id,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status,
      deadlineAt: new Date(Date.now() + 86_400_000),
      createdAt: new Date(Date.now() - 600_000 + ++age * 1_000),
      telemetryJson: JSON.stringify({
        input: { path: "/api/explain", method: "POST", body: JSON.stringify({ provider: "codex-cli" }), contentType: "application/json" },
        budgetMs: 86_400_000,
        label,
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  return id;
}
const queueOf = (page: Page) => page.getByRole("region", { name: "File des générations IA" });
const open = (page: Page) => queueOf(page).getByRole("button", { name: "Afficher la file", exact: true }).click();
const waiting = (page: Page) => queueOf(page).locator("[data-job][data-status='queued']");
const pause = (page: Page) => page.request.patch("/api/ai/queue", { data: { action: "pause" } });

test.afterEach(async ({ request }) => {
  await request.patch("/api/ai/queue", { data: { action: "delete" } });
  await request.patch("/api/ai/queue", { data: { action: "resume" } });
  await request.patch("/api/ai/queue", { data: { action: "concurrency", maxConcurrent: 3 } });
});

test("waiting jobs read in order, with their place, and Run next and Move up change it and survive a reload", async ({ page }) => {
  await pause(page);
  await seedJob("Première");
  await seedJob("Deuxième");
  const last = await seedJob("Troisième");
  await page.goto("/schedule");
  await open(page);
  await expect(waiting(page)).toHaveCount(3);
  await expect(waiting(page).nth(0)).toContainText("Première");
  await expect(waiting(page).nth(0)).toContainText("Passe ensuite");
  await expect(waiting(page).nth(1)).toContainText("En attente · 2ᵉ");
  await expect(waiting(page).nth(2)).toContainText("En attente · 3ᵉ");
  // The first has nowhere to go.
  await expect(queueOf(page).getByRole("button", { name: "Lancer ensuite Première", exact: true })).toHaveCount(0);

  await queueOf(page).getByRole("button", { name: "Monter d’une place Troisième", exact: true }).click();
  await expect(waiting(page).nth(1)).toContainText("Troisième");
  await queueOf(page).getByRole("button", { name: "Lancer ensuite Troisième", exact: true }).click();
  await expect(waiting(page).nth(0)).toContainText("Troisième");
  await expect(waiting(page).nth(0)).toContainText("Passe ensuite");
  expect((await db.generationJob.findUniqueOrThrow({ where: { id: last } })).queueRank).toBe(1);

  await page.reload();
  await expect(waiting(page)).toHaveCount(3);
  await expect(waiting(page).nth(0)).toContainText("Troisième");
  await expect(waiting(page).nth(1)).toContainText("Première");
  await expect(waiting(page).nth(2)).toContainText("Deuxième");
});

test("the jobs really run in the order chosen", async ({ page }) => {
  await pause(page);
  await page.request.patch("/api/ai/queue", { data: { action: "concurrency", maxConcurrent: 1 } });
  const ids = [await seedJob("Un"), await seedJob("Deux"), await seedJob("Trois")];
  await page.goto("/schedule");
  await open(page);
  await queueOf(page).getByRole("button", { name: "Lancer ensuite Trois", exact: true }).click();
  await expect(waiting(page).nth(0)).toContainText("Trois");
  await page.request.patch("/api/ai/queue", { data: { action: "resume" } });
  const started = async () => {
    const rows = await db.generationJob.findMany({ where: { id: { in: ids } } });
    return rows
      .map((row) => ({ id: row.id, at: JSON.parse(row.telemetryJson).runStartedAt as number | undefined }))
      .filter((row): row is { id: string; at: number } => !!row.at)
      .sort((a, b) => a.at - b.at)
      .map((row) => row.id);
  };
  await expect.poll(started, { timeout: 40_000 }).toEqual([ids[2], ids[0], ids[1]]);
});

test("one job alone offers no order, and neither does a running, failed or finished one", async ({ page }) => {
  await pause(page);
  await seedJob("Seule");
  await seedJob("En pause", "paused");
  await seedJob("Échouée", "failed");
  await seedJob("Finie", "completed");
  await page.goto("/schedule");
  await open(page);
  await expect(waiting(page)).toHaveCount(1);
  await expect(waiting(page).nth(0)).toContainText("En attente");
  await expect(waiting(page).nth(0)).not.toContainText("Passe ensuite");
  await expect(queueOf(page).getByRole("button", { name: /^Lancer ensuite / })).toHaveCount(0);
  await expect(queueOf(page).getByRole("button", { name: /^Monter d’une place / })).toHaveCount(0);
});

test("a job that has left the queue answers that it can't move", async ({ page }) => {
  const id = await seedJob("Déjà partie", "failed");
  const reply = await page.request.patch("/api/ai/queue", { data: { action: "run_next", id, target: "ai" } });
  expect(reply.status()).toBe(409);
  expect((await reply.json()).error).toContain("en attente");
  expect((await db.generationJob.findUniqueOrThrow({ where: { id } })).queueRank).toBeNull();
});

test("a word's order is its own: a word and a request are each next in their pool", async ({ page }) => {
  await pause(page);
  await seedJob("Une requête");
  await seedJob("Une autre requête");
  for (const word of ["alpha", "beta"])
    await db.practiceSession.create({
      data: {
        id: `word-add-${word}`,
        kind: "word_add_queue",
        status: "queued",
        createdAt: new Date(Date.now() - 600_000 + ++age * 1_000),
        questionsJson: JSON.stringify({ query: word, contextSentence: "", provider: "manual" }),
        metaJson: "{}",
      },
    });
  await page.goto("/schedule");
  await open(page);
  await queueOf(page).getByRole("button", { name: "Lancer ensuite beta", exact: true }).click();
  await expect(queueOf(page).locator("[data-job]").filter({ hasText: "beta" })).toContainText("Mot · Passe ensuite");
  await expect(queueOf(page).locator("[data-job]").filter({ hasText: "Une requête" })).toContainText("Passe ensuite");
  await expect(queueOf(page).locator("[data-job]").filter({ hasText: "alpha" })).toContainText("2ᵉ");
  await queueOf(page).getByRole("button", { name: "Actions pour beta", exact: true }).click();
  await expect(queueOf(page).locator("[data-job]").filter({ hasText: "beta" })).toContainText("du même genre");
  await db.practiceSession.deleteMany({ where: { kind: "word_add_queue" } });
});

test("shots for the review gate", async ({ page }) => {
  test.skip(!SHOTS, "only when asked for");
  test.setTimeout(120_000);
  await pause(page);
  await seedJob("Le télétravail en France");
  await seedJob("Le subjonctif présent");
  await seedJob("Vie de bureau");
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/schedule");
    await open(page);
    await queueOf(page).getByRole("button", { name: "Actions pour Vie de bureau", exact: true }).click();
    await page.waitForTimeout(400);
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/order-${width}-${theme}.png` });
    }
    await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    await queueOf(page).getByRole("button", { name: "Réduire la file", exact: true }).click();
  }
});
