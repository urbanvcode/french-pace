import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * Chunk Q.1: every control of the bar, against the real server and its real database, with
 * no mocked queue. The browser run blocks AI calls, so a job that reaches its route ends
 * failed there: enough to prove the route was really reached.
 */
const ROUTE = "/api/explain";

async function seedJob(label: string, status: string, telemetry: object = {}) {
  const id = `job-${randomUUID()}`;
  await db.generationJob.create({
    data: {
      id,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status,
      deadlineAt: new Date(Date.now() + 86_400_000),
      telemetryJson: JSON.stringify({
        input: { path: ROUTE, method: "POST", body: JSON.stringify({ provider: "codex-cli" }), contentType: "application/json" },
        budgetMs: 86_400_000,
        label,
        ...telemetry,
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  return id;
}
const stored = (id: string) => db.generationJob.findUniqueOrThrow({ where: { id } });
const statusOf = async (id: string) => (await stored(id)).status;
const telemetryOf = async (id: string) => JSON.parse((await stored(id)).telemetryJson);
const oldRows = () => db.practiceSession.count({ where: { kind: { in: ["ai_request_queue", "ai_queue_checkpoint"] } } });
const queueOf = (page: Page) => page.getByRole("region", { name: "File des générations IA" });
const open = (page: Page) => queueOf(page).getByRole("button", { name: "Afficher la file", exact: true }).click();

test.afterEach(async ({ request }) => {
  await request.patch("/api/ai/queue", { data: { action: "resume" } });
  await db.practiceSession.deleteMany({ where: { kind: "ai_request_queue" } });
});

test("a request through a real route makes one job with one part and no old queue row", async ({ page }) => {
  const before = await oldRows();
  const reply = await page.request.post(ROUTE, { data: { provider: "codex-cli", word: "maison", sentence: "La maison." } });
  expect(reply.status()).toBeGreaterThanOrEqual(400);
  const jobs = await db.generationJob.findMany({ where: { recipe: "ai-request" }, include: { parts: true } });
  expect(jobs).toHaveLength(1);
  expect(jobs[0].parts.map((part) => part.key)).toEqual(["request"]);
  expect(jobs[0].status).toBe("failed");
  expect(await oldRows()).toBe(before);

  await page.goto("/schedule");
  await expect(queueOf(page)).toHaveAttribute("data-queue-state", "failed");
  await expect(queueOf(page)).toContainText("1 n’a pas abouti");
});

test("Stop: one click from the list ends the job, and the pill says it can be resumed", async ({ page }) => {
  const id = await seedJob("Leçon à arrêter", "paused");
  await page.goto("/schedule");
  const queue = queueOf(page);
  await open(page);
  await queue.getByRole("button", { name: "Actions pour Leçon à arrêter", exact: true }).click();
  await queue.getByRole("button", { name: "Arrêter Leçon à arrêter", exact: true }).click();
  await expect.poll(() => statusOf(id)).toBe("stopped");
  await expect(queue.getByRole("button", { name: "Réessayer Leçon à arrêter", exact: true })).toBeVisible();
  await queue.getByRole("button", { name: "Réduire la file", exact: true }).click();
  await expect(queue).toContainText("1 à reprendre");
});

test("Retry: the job reaches its route again, and its history grows", async ({ page }) => {
  const id = await seedJob("Série à relancer", "failed", { error: { code: "x", message: "Panne d’essai." }, responseStatus: 500 });
  await page.goto("/schedule");
  const queue = queueOf(page);
  await expect(queue).toContainText("1 n’a pas abouti");
  await open(page);
  await queue.getByRole("button", { name: "Réessayer Série à relancer", exact: true }).click();
  // It ran: the route answered this time, so the saved status is no longer the seeded 500.
  await expect
    .poll(async () => {
      const telemetry = await telemetryOf(id);
      return [await statusOf(id), telemetry.attempts?.length, telemetry.responseStatus !== 500 && !!telemetry.responseStatus];
    }, { timeout: 30_000 })
    .toEqual(["failed", 1, true]);
  const telemetry = await telemetryOf(id);
  expect(telemetry.attempts[0]).toMatchObject({ status: "failed", error: "Panne d’essai.", responseStatus: 500 });
  await expect(queue.getByRole("button", { name: "Réessayer Série à relancer", exact: true })).toBeVisible();
});

test("Pause and resume: one job, then the whole list", async ({ page }) => {
  await page.request.patch("/api/ai/queue", { data: { action: "pause" } });
  const id = await seedJob("Quiz à suspendre", "queued");
  await page.goto("/schedule");
  const queue = queueOf(page);
  await expect(queue).toContainText("File en pause");
  await open(page);
  await queue.getByRole("button", { name: "Mettre en pause Quiz à suspendre", exact: true }).click();
  await expect.poll(() => statusOf(id)).toBe("paused");
  await queue.getByRole("button", { name: "Reprendre Quiz à suspendre", exact: true }).click();
  await expect.poll(() => statusOf(id)).toBe("queued");
  await expect(queue.getByRole("button", { name: "Mettre en pause Quiz à suspendre", exact: true })).toBeVisible();
  // The shared pause keeps it from running until the whole list resumes.
  await page.waitForTimeout(2_500);
  expect(await statusOf(id)).toBe("queued");

  await queue.getByRole("button", { name: "Actions de la file", exact: true }).click();
  await queue.getByRole("button", { name: "Tout reprendre", exact: true }).click();
  await expect.poll(() => statusOf(id), { timeout: 30_000 }).toBe("failed");
});

test("Pause all and stop all reach request jobs from the list's own menu", async ({ page }) => {
  const paused = await seedJob("Tâche suspendue", "paused");
  const second = await seedJob("Autre tâche", "paused");
  await page.goto("/schedule");
  const queue = queueOf(page);
  await open(page);
  await queue.getByRole("button", { name: "Actions de la file", exact: true }).click();
  await queue.getByRole("button", { name: "Tout mettre en pause", exact: true }).click();
  await expect(queue).toContainText("File en pause");
  await queue.getByRole("button", { name: "Actions de la file", exact: true }).click();
  await queue.getByRole("button", { name: "Tout arrêter", exact: true }).click();
  await expect.poll(() => statusOf(paused)).toBe("stopped");
  await expect.poll(() => statusOf(second)).toBe("stopped");
});

test("Reload: the bar stays a pill, keeps the learner's choice, and its controls still work", async ({ page }) => {
  const id = await seedJob("Lecture en cours", "paused");
  await page.goto("/schedule");
  const queue = queueOf(page);
  await expect(queue).toHaveAttribute("data-expanded", "false");
  await page.reload();
  await expect(queue).toBeVisible();
  await expect(queue).toHaveAttribute("data-expanded", "false");

  await open(page);
  await page.reload();
  await expect(queue.getByRole("button", { name: "Réduire la file", exact: true })).toBeVisible();
  await queue.getByRole("button", { name: "Actions pour Lecture en cours", exact: true }).click();
  await queue.getByRole("button", { name: "Arrêter Lecture en cours", exact: true }).click();
  await expect.poll(() => statusOf(id)).toBe("stopped");

  await queue.getByRole("button", { name: "Réduire la file", exact: true }).click();
  await page.reload();
  await expect(queue).toHaveAttribute("data-expanded", "false");
  await expect(queue).toContainText("1 à reprendre");
});

test("Clear hides a job from the list and keeps what it was", async ({ page }) => {
  const id = await seedJob("Tâche à retirer", "failed", { error: { code: "x", message: "Panne." } });
  await page.goto("/schedule");
  const queue = queueOf(page);
  await open(page);
  await queue.getByRole("button", { name: "Actions pour Tâche à retirer", exact: true }).click();
  await queue.getByRole("button", { name: "Retirer Tâche à retirer", exact: true }).click();
  await expect(queue).toHaveCount(0);
  expect(await statusOf(id)).toBe("deleted");
  expect((await telemetryOf(id)).clearedFrom).toBe("failed");
});

test("The bar reads one answer: staged jobs arrive with the rest, and their Stop goes the same way", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(`${request.method()} ${new URL(request.url()).pathname}`));
  await page.goto("/schedule");
  const started = await page.request.post("/api/generation/jobs", { data: { recipe: "test.stream", input: { label: "Texte par étapes" } } });
  const { id } = await started.json();
  const queue = queueOf(page);
  await expect(queue).toBeVisible();
  await open(page);
  await expect(queue).toContainText("Texte par étapes");
  await queue.getByRole("button", { name: "Actions pour Texte par étapes", exact: true }).click();
  const change = page.waitForRequest((request) => request.method() === "PATCH" && new URL(request.url()).pathname === "/api/ai/queue");
  await queue.getByRole("button", { name: "Arrêter Texte par étapes", exact: true }).click();
  expect((await change).postDataJSON()).toMatchObject({ action: "stop", id, target: "generation" });
  await expect.poll(() => statusOf(id)).toBe("stopped");
  expect(asked.filter((line) => line.includes("/api/generation/jobs")), "the bar has no second source or second control path").toEqual([]);
  expect(asked.some((line) => line === "GET /api/ai/queue")).toBe(true);
});

test("An old queue row stays readable beside new jobs, offers no retry, and can be cleared", async ({ page }) => {
  const old = await db.practiceSession.create({
    data: {
      kind: "ai_request_queue",
      status: "failed",
      createdAt: new Date(Date.now() - 60_000),
      questionsJson: JSON.stringify({ path: ROUTE, method: "POST", body: "{}", contentType: "application/json" }),
      metaJson: JSON.stringify({ label: "Ancienne génération", error: "Panne d’avant." }),
    },
  });
  await seedJob("Nouvelle génération", "paused");
  await page.goto("/schedule");
  const queue = queueOf(page);
  await open(page);
  await expect(queue).toContainText("Ancienne génération");
  await expect(queue).toContainText("Panne d’avant.");
  await expect(queue).toContainText("Nouvelle génération");
  await expect(queue.getByRole("button", { name: "Réessayer Ancienne génération", exact: true })).toHaveCount(0);
  await queue.getByRole("button", { name: "Actions pour Ancienne génération", exact: true }).click();
  await queue.getByRole("button", { name: "Retirer Ancienne génération", exact: true }).click();
  await expect(queue).not.toContainText("Ancienne génération");
  expect((await db.practiceSession.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("deleted");
});
