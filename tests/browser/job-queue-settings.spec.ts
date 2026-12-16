// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "./fixtures";
import { db } from "../../src/lib/db";

/**
 * Chunk U.5: the short history and each setting, on the real server and database: it survives a
 * reload, it changes what happens, and cleaning up never touches a result or a running job.
 */
const SHOTS = process.env.FRENCHPREP_REVIEW_SHOTS === "1" ? "tmp/u5-shots" : "";
const HOUR = 3_600_000;

async function seedJob(label: string, status: string, { age = 0, telemetry = {} }: { age?: number; telemetry?: object } = {}) {
  const id = `job-${randomUUID()}`;
  const ended = new Date(Date.now() - age);
  await db.generationJob.create({
    data: {
      id,
      owner: "ai-request",
      recipe: "ai-request",
      provider: "codex-cli",
      status,
      deadlineAt: new Date(Date.now() + 86_400_000),
      updatedAt: ended,
      telemetryJson: JSON.stringify({
        input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json" },
        budgetMs: 86_400_000,
        label,
        runStartedAt: ended.getTime() - 72_000,
        ...(status === "completed" ? { finishedAt: ended.toISOString(), href: "/grammar" } : {}),
        ...telemetry,
      }),
      parts: { create: { key: "request", inputHash: "", status: "pending" } },
    },
  });
  return id;
}
const setStatus = async (id: string, status: string) => {
  await db.generationJob.update({ where: { id }, data: { status } });
};
const statusOf = async (id: string) => (await db.generationJob.findUniqueOrThrow({ where: { id } })).status;
const queueOf = (page: Page) => page.getByRole("region", { name: "File des générations IA" });
const openList = (page: Page) => queueOf(page).getByRole("button", { name: "Afficher la file", exact: true }).click();
const tab = (page: Page, name: string) => queueOf(page).getByRole("tab", { name, exact: true }).click();
const notice = (page: Page) => page.locator("[data-job-notice]");
const choose = (page: Page, choices: object) => page.request.patch("/api/ai/queue", { data: { action: "settings", choices } });
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

test.afterEach(async ({ request }) => {
  await request.patch("/api/ai/queue", {
    data: { action: "settings", choices: { show: "job", autoClose: false, cleanup: "7d", notice: true, tabTitle: true } },
  });
});

// ---- The history ------------------------------------------------------------------------------

test("the history lists finished jobs, newest first, each one click from its result", async ({ page }) => {
  await seedJob("Plus ancienne", "completed", { age: 3 * HOUR });
  await seedJob("Plus récente", "completed", { age: 20 * 60_000 });
  await seedJob("Toujours là", "paused");
  await page.goto("/schedule");
  await openList(page);
  await expect(queueOf(page)).toContainText("Toujours là");
  await expect(queueOf(page), "older work isn't under what's running").not.toContainText("Plus récente");
  await tab(page, "Historique");
  const rows = queueOf(page).locator("[data-queue-history] [data-job]");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Plus récente");
  await expect(rows.nth(0)).toContainText(/il y a 20\smin/u);
  await expect(rows.nth(1)).toContainText(/il y a 3\sh/u);
  await queueOf(page).getByRole("link", { name: "Ouvrir Plus récente", exact: true }).click();
  await expect(page).toHaveURL(/\/grammar/u);
  await expect(queueOf(page)).toHaveAttribute("data-expanded", "false");
});

test("a job just finished stays beside what's running, and the list opens on the history when nothing runs", async ({ page }) => {
  await seedJob("Ancienne", "completed", { age: HOUR });
  await page.goto("/schedule");
  await openList(page);
  await expect(queueOf(page).getByRole("tab", { name: "Historique", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(queueOf(page)).toContainText("Ancienne");
  await tab(page, "En cours");
  await expect(queueOf(page)).toContainText("Aucun travail en cours");

  await seedJob("Toute fraîche", "completed", { age: 1_000 });
  await expect(queueOf(page).locator("summary").filter({ hasText: "Terminées" })).toBeVisible();
});

test("emptying the history hides what finished and leaves a failure and running work", async ({ page }) => {
  const done = await seedJob("Finie", "completed", { age: HOUR });
  const failed = await seedJob("Échouée", "failed", { telemetry: { error: { code: "x", message: "Panne." } } });
  const running = await seedJob("En pause", "paused");
  await page.goto("/schedule");
  await openList(page);
  await tab(page, "Historique");
  await queueOf(page).getByRole("button", { name: "Vider l’historique", exact: true }).click();
  await expect(queueOf(page)).toContainText("Rien de terminé");
  expect(await statusOf(done)).toBe("deleted");
  expect(JSON.parse((await db.generationJob.findUniqueOrThrow({ where: { id: done } })).telemetryJson).clearedFrom).toBe("completed");
  expect([await statusOf(failed), await statusOf(running)]).toEqual(["failed", "paused"]);
});

// ---- Show always, during a job or hidden --------------------------------------------------------

test("show always: the bar stays with nothing to do, after a reload too", async ({ page }) => {
  await page.goto("/schedule");
  await expect(queueOf(page)).toHaveCount(0);
  await choose(page, { show: "always" });
  await page.reload();
  await expect(queueOf(page)).toContainText("Rien en cours");
  await openList(page);
  await expect(queueOf(page)).toContainText("Aucun travail en cours");
  await tab(page, "Réglages");
  await expect(queueOf(page).getByRole("tab", { name: "Toujours", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("hidden: running work shows nothing, a failure brings back the bar and the notice, and only a failure does", async ({ page }) => {
  await choose(page, { show: "hidden" });
  const quick = await seedJob("Longue et masquée", "paused");
  const broken = await seedJob("Cassée et masquée", "paused");
  await page.goto("/schedule");
  await page.waitForTimeout(2_500);
  await page.reload();
  await page.waitForTimeout(2_500);
  await expect(queueOf(page)).toHaveCount(0);

  await setStatus(quick, "completed");
  await page.waitForTimeout(2_500);
  await expect(notice(page), "hidden, a ready job says nothing").toHaveCount(0);
  await expect(queueOf(page)).toHaveCount(0);

  await db.generationJob.update({
    where: { id: broken },
    data: { status: "failed", telemetryJson: JSON.stringify({ label: "Cassée et masquée", error: { code: "x", message: "Panne." } }) },
  });
  await expect(notice(page)).toContainText("Cassée et masquée n’a pas abouti");
  await expect(queueOf(page)).toContainText("1 n’a pas abouti");
});

test("from Réglages, hidden can be turned back on", async ({ page }) => {
  await choose(page, { show: "hidden" });
  await seedJob("Revenue", "paused");
  await page.goto("/settings");
  const section = page.locator("[data-queue-settings-section]");
  await expect(section).toBeVisible();
  await expect(section.getByRole("tab", { name: "Masquée", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(queueOf(page)).toHaveCount(0);
  await section.getByRole("tab", { name: "Pendant un travail", exact: true }).click();
  await expect(queueOf(page)).toContainText("Revenue");
  await page.reload();
  await expect(page.locator("[data-queue-settings-section]").getByRole("tab", { name: "Pendant un travail", exact: true })).toHaveAttribute("aria-selected", "true");
});

test("an option track hugs its options, and the panel's own tabs share its width", async ({ page }) => {
  await seedJob("Une tâche", "paused");
  await page.goto("/settings");
  const section = page.locator("[data-queue-settings-section]");
  await expect(section).toBeVisible();
  const width = (name: string) =>
    section.getByRole("tablist", { name, exact: true }).evaluate((bar) => {
      const last = bar.lastElementChild!.getBoundingClientRect();
      // 12.10: in a settings row the control cell itself hugs the track, so compare with the row.
      return { bar: bar.getBoundingClientRect().right, last: last.right, parent: bar.closest("[data-queue-settings] > *")!.getBoundingClientRect().width, own: bar.getBoundingClientRect().width };
    });
  for (const name of ["Afficher la file", "Effacer les travaux terminés"]) {
    const seen = await width(name);
    expect(seen.bar - seen.last, name).toBeLessThanOrEqual(8);
    expect(seen.own, name).toBeLessThan(seen.parent);
  }
  await page.goto("/schedule");
  await openList(page);
  const tabs = queueOf(page).getByRole("tablist", { name: "Vos générations", exact: true });
  const shares = await tabs.evaluate((bar) => {
    const last = bar.lastElementChild!.getBoundingClientRect();
    return { gap: bar.getBoundingClientRect().right - last.right, own: bar.getBoundingClientRect().width, parent: bar.parentElement!.getBoundingClientRect().width };
  });
  expect(shares.gap).toBeLessThanOrEqual(8);
  expect(Math.abs(shares.own - (shares.parent - 32))).toBeLessThanOrEqual(2);
});

test("the panel has a way to Réglages", async ({ page }) => {
  await seedJob("Une tâche", "paused");
  await page.goto("/schedule");
  await openList(page);
  await tab(page, "Réglages");
  await queueOf(page).getByRole("link", { name: "Tous les réglages" }).click();
  await expect(page).toHaveURL(/\/settings/u);
});

// ---- Close by itself ------------------------------------------------------------------------------

test("close by itself: set in the panel, it survives a reload and takes the bar away when all is done", async ({ page }) => {
  const id = await seedJob("Dernière", "paused");
  await page.goto("/schedule");
  await openList(page);
  await tab(page, "Réglages");
  const toggle = queueOf(page).getByRole("switch", { name: "Refermer quand tout est terminé" });
  await expect(toggle).not.toBeChecked();
  await queueOf(page).locator("label", { hasText: "Refermer quand tout est terminé" }).click();
  await expect(toggle).toBeChecked();
  await page.reload();
  await queueOf(page).getByRole("tab", { name: "Réglages", exact: true }).click();
  await expect(queueOf(page).getByRole("switch", { name: "Refermer quand tout est terminé" })).toBeChecked();
  await setStatus(id, "completed");
  await expect(queueOf(page)).toHaveCount(0);
});

// ---- Clean up after 1 h, 1 day, 7 days or never ----------------------------------------------------

test("clean up: choosing a shorter time hides what's older at once, and nothing else; the choice survives", async ({ page }) => {
  await choose(page, { cleanup: "never" });
  const week = await seedJob("Il y a huit jours", "completed", { age: 192 * HOUR });
  const hours = await seedJob("Il y a trois heures", "completed", { age: 3 * HOUR });
  const recent = await seedJob("Il y a dix minutes", "completed", { age: 600_000 });
  const failed = await seedJob("Vieil échec", "failed", { age: 720 * HOUR, telemetry: { error: { code: "x", message: "Panne." } } });
  const running = await seedJob("Vieux travail", "paused", { age: 720 * HOUR });
  await page.goto("/schedule");
  await openList(page);
  await tab(page, "Réglages");
  const cleanup = (name: string) => queueOf(page).getByRole("tab", { name, exact: true });
  await expect(cleanup("Jamais")).toHaveAttribute("aria-selected", "true");

  await cleanup("7 jours").click();
  await expect.poll(() => statusOf(week)).toBe("deleted");
  expect(await statusOf(hours)).toBe("completed");

  await cleanup("Après 1 h").click();
  await expect.poll(() => statusOf(hours)).toBe("deleted");
  expect([await statusOf(recent), await statusOf(failed), await statusOf(running)]).toEqual(["completed", "failed", "paused"]);

  await page.reload();
  await queueOf(page).getByRole("tab", { name: "Réglages", exact: true }).click();
  await expect(cleanup("Après 1 h")).toHaveAttribute("aria-selected", "true");
});

// ---- Notice and tab title --------------------------------------------------------------------------

test("notice off: it survives a reload, and a long job ends in silence", async ({ page }) => {
  const id = await seedJob("Sans notification", "paused");
  await page.goto("/schedule");
  await openList(page);
  await tab(page, "Réglages");
  await queueOf(page).locator("label", { hasText: "Petite notification quand c’est prêt" }).click();
  await expect(queueOf(page).getByRole("switch", { name: "Petite notification quand c’est prêt" })).not.toBeChecked();
  await page.reload();
  await queueOf(page).getByRole("tab", { name: "Réglages", exact: true }).click();
  await expect(queueOf(page).getByRole("switch", { name: "Petite notification quand c’est prêt" })).not.toBeChecked();
  await queueOf(page).getByRole("button", { name: "Réduire la file", exact: true }).click();
  await setStatus(id, "failed");
  await page.waitForTimeout(2_500);
  await expect(notice(page)).toHaveCount(0);
});

test("tab title off: it survives a reload, and a hidden tab's title stays as it is", async ({ page }) => {
  const id = await seedJob("Sans titre", "paused");
  await page.goto("/schedule");
  await openList(page);
  await tab(page, "Réglages");
  await queueOf(page).locator("label", { hasText: "L’indiquer dans le titre de l’onglet" }).click();
  await expect(queueOf(page).getByRole("switch", { name: "L’indiquer dans le titre de l’onglet" })).not.toBeChecked();
  await page.reload();
  await queueOf(page).getByRole("tab", { name: "Réglages", exact: true }).click();
  await expect(queueOf(page).getByRole("switch", { name: "L’indiquer dans le titre de l’onglet" })).not.toBeChecked();
  const title = await page.title();
  // Read while it's still in view, so the choice has reached the bar.
  await setHidden(page, true);
  const second = await seedJob("Pour relire", "failed");
  await setStatus(id, "completed");
  await page.waitForTimeout(16_500);
  expect(await page.title()).toBe(title);
  expect(await statusOf(second)).toBe("failed");
});

test("a bad choice is refused and changes nothing, and this door can't reach the pause or the job limit", async ({ page }) => {
  for (const bad of [{ cleanup: "demain" }, { paused: true }, { maxConcurrent: 9 }]) {
    const reply = await choose(page, bad);
    expect(reply.status(), JSON.stringify(bad)).toBeGreaterThanOrEqual(400);
  }
  const body = await (await page.request.get("/api/ai/queue")).json();
  expect(body.settings.cleanup).toBe("7d");
  expect(body.settings.paused).toBe(false);
  expect(body.settings.maxConcurrent).not.toBe(9);
});

test("with nothing clicked, reading the list clears out what's past its time", async ({ page }) => {
  // The list sweeps at most once a minute, so this can wait about that long.
  test.setTimeout(120_000);
  const old = await seedJob("Il y a huit jours", "completed", { age: 192 * HOUR });
  await page.goto("/schedule");
  await expect.poll(() => statusOf(old), { timeout: 75_000, intervals: [1_000] }).toBe("deleted");
});

// ---- Review shots -----------------------------------------------------------------------------------

test("shots for the review gate", async ({ page }) => {
  test.skip(!SHOTS, "only when asked for");
  test.setTimeout(180_000);
  await seedJob("Vie de bureau", "completed", { age: 4 * 60_000 + 11 * 60_000 });
  await seedJob("s’engager à", "completed", { age: 18 * 60_000 });
  await seedJob("Les pronoms relatifs", "completed", { age: HOUR });
  await seedJob("Décrire un graphique", "completed", { age: 30 * HOUR });
  await seedJob("Le télétravail en France", "paused");
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/schedule");
    await openList(page);
    for (const [name, label] of [
      ["history", "Historique"],
      ["settings", "Réglages"],
    ]) {
      await tab(page, label);
      await page.waitForTimeout(300);
      for (const theme of ["light", "dark"]) {
        await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
      }
      await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));
    }
    await queueOf(page).getByRole("button", { name: "Réduire la file", exact: true }).click();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/settings");
  await expect(page.locator("[data-queue-settings-section]")).toBeVisible();
  await page.locator("[data-queue-settings-section]").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/reglages-1440-light.png` });
});

for (const theme of ["light", "dark"])
  for (const width of [1440, 390])
    test(`the panel's Réglages tab: no sideways scroll, and no toggle under the scrollbar: ${theme}, ${width}`, async ({ page }) => {
      // 12.10: Toggle rows once reached past their box, which drew a sideways bar and put the
      // switches under the vertical one. The rows stay inside, and the bar has its own lane.
      await seedJob("Une tâche", "paused");
      await page.addInitScript((theme) => localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" })), theme);
      await page.setViewportSize({ width, height: 640 });
      await page.goto("/schedule");
      await openList(page);
      await tab(page, "Réglages");
      const scroller = queueOf(page).locator(".scroll-gutter");
      await expect(scroller.locator("[data-queue-settings]")).toBeVisible();
      const seen = await scroller.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const lane = box.left + el.clientLeft + el.clientWidth;
        const switches = [...el.querySelectorAll("[role=switch]")].map((input) => input.closest("label")!.getBoundingClientRect().right);
        return { sideways: el.scrollWidth - el.clientWidth, lane, rightmost: Math.max(...switches), count: switches.length };
      });
      expect(seen.count).toBeGreaterThanOrEqual(3);
      expect(seen.sideways, "no sideways scroll").toBeLessThanOrEqual(0);
      expect(seen.rightmost, "toggles end before the scrollbar's lane").toBeLessThanOrEqual(seen.lane + 0.5);
    });
