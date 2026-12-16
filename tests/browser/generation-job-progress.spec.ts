// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

// Fake recipes make no model call and exist only in this test setup (see
// src/lib/generation/api/recipes.ts). Each part takes ~2.5 s here.
const REVIEW = process.env.FRENCHPREP_REVIEW_SHOTS === "1";

test.beforeEach(async () => {
  await db.generationJob.deleteMany({});
});

async function shot(page: Page, name: string) {
  if (!REVIEW) return;
  const dock = page.locator(".ai-job-bar");
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    await dock.screenshot({ path: `private/docs/overhaul/REVIEW/4.4-${name}-${theme}.png` });
  }
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
}

const view = async (page: Page, id: string) =>
  (await (await page.request.get(`/api/generation/jobs/${id}`)).json()) as {
    status: string;
    partial: Record<string, unknown>;
    result: unknown;
    stages: { key: string; status: string }[];
  };

test("a fake recipe shows content before it finishes, and the bar follows it", async ({ page }) => {
  await page.goto("/schedule");
  const started = await page.request.post("/api/generation/jobs", {
    data: { recipe: "test.stream", input: { label: "Texte de démonstration" } },
  });
  expect(started.status()).toBe(201);
  const { id } = await started.json();

  // The outline is readable while the job is still running and has no result yet.
  await expect
    .poll(async () => {
      const job = await view(page, id);
      return job.status === "processing" && "outline" in job.partial && job.result === null && !("draft" in job.partial);
    })
    .toBe(true);

  const queue = page.getByRole("region", { name: "File des générations IA" });
  await expect(queue).toBeVisible();
  await queue.getByRole("button", { name: "Afficher la file", exact: true }).click();
  await expect(queue).toContainText("Texte de démonstration");
  await expect(queue.locator("[data-generation-progress]")).toContainText("sur 4");
  await expect(queue).not.toContainText(/gpt|codex|modèle|model|provider|test\.stream/iu);
  await shot(page, "running");

  // The second stage lands before the last one does.
  await expect
    .poll(async () => {
      const job = await view(page, id);
      return job.status === "processing" && "draft" in job.partial && !("closing" in job.partial);
    })
    .toBe(true);
  await expect(queue.locator("[data-generation-progress]")).toContainText("Conclusion");
  await shot(page, "partial");

  await expect(queue).toContainText("Prêt · enregistré");
  const done = await view(page, id);
  expect(done.status).toBe("completed");
  expect(done.partial).toEqual({});
  expect(done.result).toMatchObject({ body: "Premier paragraphe du texte de test.", closing: "Conclusion du texte de test." });
  await shot(page, "completed");
});

test("a failed fake job shows a plain sentence, and Retry finishes it", async ({ page }) => {
  await page.goto("/schedule");
  const started = await page.request.post("/api/generation/jobs", {
    data: { recipe: "test.stream-fail-once", input: { label: "Essai avec échec" } },
  });
  expect(started.status()).toBe(201);
  const { id } = await started.json();

  const queue = page.getByRole("region", { name: "File des générations IA" });
  await expect.poll(async () => (await view(page, id)).status, { timeout: 30_000 }).toBe("failed");
  await expect(queue).toBeVisible();
  if ((await queue.getAttribute("data-expanded")) !== "true")
    await queue.getByRole("button", { name: "Afficher la file", exact: true }).click();
  await expect(queue).toContainText("Interrompu · réessayez pour reprendre");
  await expect(queue).toContainText("La génération n’a pas abouti");
  await expect(queue).not.toContainText(/secret|gpt|codex|model|Détail technique/iu);
  await shot(page, "failed");

  await queue.getByRole("button", { name: "Réessayer Essai avec échec" }).click();
  await expect.poll(async () => (await view(page, id)).status, { timeout: 30_000 }).toBe("completed");
  await expect(queue).toContainText("Prêt · enregistré");
});
