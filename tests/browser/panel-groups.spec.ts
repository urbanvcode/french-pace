// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { lowContrast } from "./capture-helpers";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * The bottom row's lists (fixes desk, 11 Nov, the user's picks): similar rows fold by kind and time
 * or by work session, every row and group can be taken off the list, the bell clears in one go, and
 * the panels open as a compact popup or the long panel. Taking a row off never stops a running job,
 * and a notification leaves the bell only. Real rows, no AI.
 */
const desk = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const MINUTE = 60_000;

const tag = () => randomUUID().slice(0, 6);
const created: string[] = [];

async function seedJob(label: string, status: string, endedAgoMs: number) {
  const id = `job-${randomUUID()}`;
  const ended = new Date(Date.now() - endedAgoMs);
  await db.generationJob.create({
    data: {
      id,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status,
      deadlineAt: new Date(Date.now() + 86_400_000),
      createdAt: new Date(ended.getTime() - 20_000),
      telemetryJson: JSON.stringify({
        input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json" },
        budgetMs: 86_400_000,
        label,
        runStartedAt: ended.getTime() - 20_000,
        ...(status === "completed" ? { finishedAt: ended.toISOString() } : {}),
      }),
      parts: { create: { key: "request", inputHash: "", status: status === "completed" ? "completed" : "pending" } },
    },
  });
  created.push(id);
  return id;
}
const statusOf = async (id: string) => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;

/** The bell's own list on this device: job notices as the app writes them. */
const notice = (title: string, endedAgoMs: number, id: string = randomUUID()) => ({
  id: `job:${id}:ready`,
  kind: "ready",
  title,
  line: "Prêt · terminé en 40 s",
  job: { id, target: "ai" },
  at: Date.now() - endedAgoMs,
});

const prepare = (page: Page, { theme = "light", notices = [] as object[], prefs = null as object | null } = {}) =>
  page.addInitScript(
    ([theme, notices, prefs]) => {
      if (sessionStorage.getItem("panel-groups-ready")) return;
      sessionStorage.setItem("panel-groups-ready", "1");
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      sessionStorage.removeItem("frenchprep:job-bar-open");
      localStorage.setItem("frenchprep:notifications", JSON.stringify({ read: [], jobs: notices, known: [] }));
      if (prefs) localStorage.setItem("frenchprep:panel-prefs", JSON.stringify(prefs));
      else localStorage.removeItem("frenchprep:panel-prefs");
    },
    [theme, notices, prefs] as const,
  );

const bellPanel = (page: Page) => page.locator('[data-shelf-panel="bell"]');
const history = (page: Page) => page.getByRole("list", { name: "Historique des générations" });
const group = (scope: ReturnType<Page["locator"]>, name: string) =>
  scope.locator("[data-row-group]").filter({ hasText: name });
/** A group's own row: the button that opens it. */
const groupHead = (scope: ReturnType<Page["locator"]>) => scope.locator(":scope > div > button[aria-expanded]");

async function openHistory(page: Page) {
  // The panel stays open through a reload: open it only when it's closed.
  const summary = page.getByRole("button", { name: /^(Afficher|Réduire) la file$/ });
  if ((await summary.getAttribute("aria-label")) === "Afficher la file") await summary.click();
  await page.getByRole("tab", { name: "Historique" }).click();
  await expect(history(page)).toBeVisible();
}

test.afterEach(async () => {
  await db.generationJob.deleteMany({ where: { id: { in: created.splice(0) } } });
});

test("the history folds by kind, or by work session, and a group opens from the keyboard", async ({ page }) => {
  const t = tag();
  for (const ago of [2, 4, 6]) await seedJob(`Correction ${t}`, "completed", ago * MINUTE);
  for (const ago of [3, 5]) await seedJob(`Relecture ${t}`, "completed", ago * MINUTE);
  await page.setViewportSize(desk);
  await prepare(page);
  await page.goto("/");
  await openHistory(page);
  const corrections = group(history(page), `Correction ${t}`);
  await expect(corrections.locator("[data-group-count]")).toHaveText("3");
  await expect(group(history(page), `Relecture ${t}`).locator("[data-group-count]")).toHaveText("2");
  // Enter opens it, its rows set in under it; Enter again closes it.
  const head = groupHead(corrections);
  await head.focus();
  await page.keyboard.press("Enter");
  await expect(head).toHaveAttribute("aria-expanded", "true");
  await expect(corrections.locator("[data-group-items] [data-job]")).toHaveCount(3);
  await page.keyboard.press("Enter");
  await expect(head).toHaveAttribute("aria-expanded", "false");
  // By work session: the five fold into one.
  await page.getByRole("button", { name: "Regrouper par séance de travail" }).click();
  await expect(page.getByRole("button", { name: "Regrouper par séance de travail" })).toHaveAttribute("aria-pressed", "true");
  const session = history(page).locator("[data-row-group]").filter({ hasText: "Séance de travail" }).first();
  await expect(session.locator("[data-group-count]")).toHaveText(/^\d+$/);
  expect(Number(await session.locator("[data-group-count]").textContent())).toBeGreaterThanOrEqual(5);
  // The choice is kept, and shared with the bell.
  await page.reload();
  await openHistory(page);
  await expect(page.getByRole("button", { name: "Regrouper par séance de travail" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Regrouper par type" }).click();
  await expect(corrections.locator("[data-group-count]")).toHaveText("3");
});

test("dismissing a history row or group hides only those finished jobs, and never stops a running one", async ({ page }) => {
  const t = tag();
  const corrections = await Promise.all([2, 4, 6].map((ago) => seedJob(`Correction ${t}`, "completed", ago * MINUTE)));
  const single = await seedJob(`Fiche ${t}`, "completed", 30 * MINUTE);
  // Unfinished and left alone by the queue: a paused job (a processing one would really be run).
  const running = await seedJob(`Rédaction ${t}`, "paused", 0);
  await page.setViewportSize(desk);
  await prepare(page);
  await page.goto("/");
  await openHistory(page);
  // One row: its own round button, named by the job.
  await page.getByRole("button", { name: `Retirer Fiche ${t} de l’historique` }).click();
  await expect(history(page).locator(`[data-job="${single}"]`)).toHaveCount(0);
  await expect.poll(() => statusOf(single)).toBe("deleted");
  // A group: all of it in one go.
  await group(history(page), `Correction ${t}`).getByRole("button", { name: "Retirer ces 3 générations de l’historique" }).click();
  await expect(group(history(page), `Correction ${t}`)).toHaveCount(0);
  for (const id of corrections) await expect.poll(() => statusOf(id)).toBe("deleted");
  expect(await statusOf(running)).toBe("paused");
  // The server refuses to hide anything that hasn't finished, even when asked by name.
  await page.request.patch("/api/ai/queue", { data: { action: "hide", ids: [running] } });
  expect(await statusOf(running)).toBe("paused");
});

test("the bell folds, dismisses one or a group, and clears all, leaving the history alone", async ({ page }) => {
  const t = tag();
  const jobs = await Promise.all([2, 3, 4].map((ago) => seedJob(`Rédaction ${t}`, "completed", ago * MINUTE)));
  const notices = [
    ...jobs.map((id, index) => notice(`Rédaction ${t}`, (index + 2) * MINUTE, id)),
    notice(`Activité ${t}`, 40 * MINUTE),
  ];
  await page.setViewportSize(desk);
  await prepare(page, { notices });
  await page.goto("/");
  await page.locator('[data-shelf-button="bell"]').click();
  const panel = bellPanel(page);
  const drafts = group(panel, `Rédaction ${t}`);
  await expect(drafts.locator("[data-group-count]")).toHaveText("3");
  // One row inside the group.
  await groupHead(drafts).click();
  await drafts.locator("[data-group-items] [data-notice]").first().getByRole("button", { name: "Retirer la notification" }).click();
  await expect(drafts.locator("[data-group-count]")).toHaveText("2");
  // The whole group.
  await drafts.getByRole("button", { name: "Retirer ces 2 notifications" }).click();
  await expect(group(panel, `Rédaction ${t}`)).toHaveCount(0);
  await expect(panel.getByText(`Activité ${t}`)).toBeVisible();
  // Everything, from the foot.
  await panel.getByRole("button", { name: "Vider les notifications" }).click();
  await expect(panel.locator("[data-notices-empty]")).toBeVisible();
  // Off the bell only: the jobs are still in the history, as they were.
  for (const id of jobs) expect(await statusOf(id)).toBe("completed");
  await page.reload();
  await page.locator('[data-shelf-button="bell"]').click();
  await expect(bellPanel(page).getByText(`Rédaction ${t}`)).toHaveCount(0);
});

test("compact popup or long panel, by the expand button, remembered", async ({ page }) => {
  const t = tag();
  const notices = Array.from({ length: 14 }, (_, index) => notice(`Tâche ${index} ${t}`, (index * 45 + 2) * MINUTE));
  // The job bar shows with something in its list.
  await seedJob(`Fiche ${t}`, "completed", 2 * MINUTE);
  await page.setViewportSize(desk);
  await prepare(page, { notices });
  await page.goto("/");
  await page.locator('[data-shelf-button="bell"]').click();
  const panel = bellPanel(page);
  await expect(panel).toHaveAttribute("data-panel-size", "compact");
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const compact = (await panel.boundingBox())!.height;
  expect(compact).toBeLessThanOrEqual(35 * rem + 1);
  await panel.getByRole("button", { name: "Agrandir le panneau" }).click();
  await expect(panel).toHaveAttribute("data-panel-size", "long");
  await expect.poll(async () => (await panel.boundingBox())!.height).toBeGreaterThan(compact + 100);
  await page.reload();
  await page.locator('[data-shelf-button="bell"]').click();
  await expect(bellPanel(page)).toHaveAttribute("data-panel-size", "long");
  // The generations panel follows the same choice.
  await page.locator('[data-shelf-button="bell"]').click();
  await page.getByRole("button", { name: "Afficher la file" }).click();
  await expect(page.locator('[aria-label="File des générations IA"] div[data-panel-size]')).toHaveAttribute("data-panel-size", "long");
  await page.getByRole("button", { name: "Réduire en fenêtre compacte" }).click();
  await expect(page.locator('[aria-label="File des générations IA"] div[data-panel-size]')).toHaveAttribute("data-panel-size", "compact");
});

for (const theme of ["light", "dark"] as const)
  for (const size of [desk, phone])
    test(`the grouped bell reads well in ${theme} at ${size.width}: in the window, nothing cut, contrast`, async ({ page }) => {
      const t = tag();
      const notices = [2, 3, 4].map((ago) => notice(`Correction d’une activité ${t}`, ago * MINUTE));
      await page.setViewportSize(size);
      await prepare(page, { theme, notices });
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.locator('[data-shelf-button="bell"]').click();
      const panel = bellPanel(page);
      const drafts = group(panel, t);
      await groupHead(drafts).click();
      await expect(drafts.locator("[data-group-items] [data-notice]")).toHaveCount(3);
      await page.waitForTimeout(500);
      const fit = await panel.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const out = [...element.querySelectorAll("button, [data-row-group]")].filter((child) => {
          const r = child.getBoundingClientRect();
          return r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5);
        }).length;
        return { out, inside: box.left >= 0 && box.right <= window.innerWidth, sideways: element.scrollWidth > element.clientWidth + 1 };
      });
      expect(fit).toEqual({ out: 0, inside: true, sideways: false });
      // Only the panel's own words: the page behind it is checked by its own specs.
      await page.addStyleTag({ content: "main { visibility: hidden !important; }" });
      expect(await lowContrast(page)).toEqual([]);
      await panel.screenshot({ path: test.info().outputPath(`bell-${theme}-${size.width}.png`) });
    });
