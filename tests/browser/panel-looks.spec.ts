// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * « Vos générations » and the bell (the user, 21 Dec 2026): one line per activity, named after it,
 * with its competence's icon, and a round « Ouvrir » button wherever there is a result to open.
 * Real rows, no AI. FRENCHPREP_PANEL_SHOTS_DIR keeps pictures.
 */
const SHOTS = process.env.FRENCHPREP_PANEL_SHOTS_DIR;
const created: string[] = [];
test.afterAll(async () => {
  await db.generationJob.deleteMany({ where: { id: { in: created } } });
});

async function seed(label: string, status: string, minutesAgo: number, extra: object = {}, path = "/api/scheduled-activities") {
  const id = `job-${randomUUID()}`;
  const ended = Date.now() - minutesAgo * 60_000;
  await db.generationJob.create({
    data: {
      id, owner: "ai-request", recipe: "ai-request", provider: "codex-cli", status,
      deadlineAt: new Date(Date.now() + 86_400_000), createdAt: new Date(ended - 40_000),
      telemetryJson: JSON.stringify({
        input: { path, method: "POST", body: "{}", contentType: "application/json" },
        budgetMs: 86_400_000, label, runStartedAt: ended - 40_000,
        ...(["completed", "failed"].includes(status) ? { finishedAt: new Date(ended).toISOString() } : {}),
        ...(status === "failed" ? { error: { code: "x", message: "La connexion s’est coupée." } } : {}),
        ...extra,
      }),
      parts: { create: { key: "request", inputHash: "", status: status === "completed" ? "completed" : "pending" } },
    },
  });
  created.push(id);
}
const activity = (skill: string, work = "making") => ({ activity: { skill, work }, href: "/schedule" });
const notice = (title: string, line: string, subject: string, minutesAgo: number, extra: object = {}) => {
  const id = randomUUID();
  return { id: `job:${id}:ready`, kind: "ready", title, line, subject, href: "/schedule", job: { id, target: "ai" }, at: Date.now() - minutesAgo * 60_000, ...extra };
};
const NOTICES = [
  notice("Candidatures et entretiens", "Activité prête · terminé en 2 min", "vocabulary", 3),
  notice("Raconter un imprévu au travail", "Correction prête · terminé en 40 s", "writing", 70),
  notice("Annonces à la gare", "Activité prête · terminé en 3 min", "listening", 150),
  notice("Le plus-que-parfait", "Prêt · terminé en 1 min", "grammar", 300, { href: undefined }),
];

async function open(page: Page, theme: string, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript(
    ([theme, jobs]) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      localStorage.setItem("frenchprep:notifications", JSON.stringify({ read: [], jobs, known: [] }));
    },
    [theme, NOTICES] as const,
  );
  await page.goto("/");
}

test.setTimeout(30_000);
test.beforeEach(async () => {
  await seed("Candidatures et entretiens", "paused", 0, activity("vocabulary"));
  await seed("Raconter un imprévu au travail", "completed", 70, activity("writing", "marking"));
  await seed("Annonces à la gare", "completed", 150, activity("listening"));
  await seed("Le plus-que-parfait", "failed", 300, activity("grammar"));
});

for (const [theme, width] of [["light", 1440], ["dark", 1440], ["light", 390]] as const)
  test(`both panels read well in ${theme} at ${width}`, async ({ page }) => {
    await open(page, theme, width);
    await page.locator('[data-shelf-button="bell"]').click();
    const bell = page.locator('[data-shelf-panel="bell"]');
    await expect(bell.getByRole("link", { name: "Ouvrir Candidatures et entretiens" })).toBeVisible();
    // Nothing to open: no button.
    await expect(bell).toContainText("Le plus-que-parfait");
    await expect(bell.getByRole("link", { name: "Ouvrir Le plus-que-parfait" })).toHaveCount(0);
    expect(await bell.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.waitForTimeout(500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/bell-${theme}-${width}.png` });
    await page.locator('[data-shelf-button="bell"]').click();
    await page.getByRole("button", { name: "Afficher la file" }).click({ timeout: 8_000 });
    const queue = page.locator('[aria-label="File des générations IA"]');
    // Under way and to resume, each line named after its activity.
    await expect(queue.getByText("Candidatures et entretiens").first()).toBeVisible();
    await page.waitForTimeout(500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/queue-${theme}-${width}.png` });
    await page.getByRole("tab", { name: "Historique" }).click();
    await expect(queue.getByRole("link", { name: "Ouvrir Annonces à la gare" })).toBeVisible();
    await page.waitForTimeout(500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/history-${theme}-${width}.png` });
  });
