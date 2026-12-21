// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import appPackage from "../../package.json";
import appUpdates from "../../src/lib/app-updates.json";
import { randomUUID } from "node:crypto";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { addDays, localDate } from "../../src/lib/schedule/planner";
import { shelfCovers } from "./shelf-helpers";

/**
 * U.9: the notification, message and profile buttons, on real screens with real rows. Shots only
 * with FRENCHPREP_U9_SHOTS_DIR. Nothing here calls an AI or spends anything.
 */
const shots = process.env.FRENCHPREP_U9_SHOTS_DIR;
const desk = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const minuteAgo = () => Date.now() - 72_000;

const button = (page: Page, kind: string) => page.locator(`[data-shelf-button="${kind}"]`);
const panel = (page: Page, kind: string) => page.locator(`[data-shelf-panel="${kind}"]`);
const noticeRow = (page: Page, kind: string) => page.locator(`[data-notice="${kind}"]`);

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
        input: { path: "/api/explain", method: "POST", body: "{}", contentType: "application/json" },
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

const prepare = (page: Page, theme = "light", look = "") =>
  page.addInitScript(
    ([theme, look]) => {
      localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green" }));
      sessionStorage.removeItem("frenchprep:job-bar-open");
      if (look) localStorage.setItem("frenchprep:mark-look", look);
    },
    [theme, look],
  );

let plan = "";
let active: string[] = [];
const word = `mot-due-${randomUUID()}`;

test.beforeEach(async () => {
  const today = localDate();
  active = (await db.studySchedule.findMany({ where: { active: true }, select: { id: true } })).map((row) => row.id);
  await db.studySchedule.updateMany({ data: { active: false } });
  const activity = (id: string) => ({ id, title: id, minutes: 10, skill: "grammar" });
  plan = (
    await db.studySchedule.create({
      data: {
        title: `U.9 ${randomUUID()}`,
        track: "learning",
        currentLevel: "A2",
        targetLevel: "B1",
        planMode: "pace",
        hoursPerDay: 1,
        startDate: addDays(today, -6),
        endDate: addDays(today, 6),
        profileJson: "{}",
        summaryJson: "{}",
        active: true,
        createdAt: new Date(`${addDays(today, -3)}T12:00:00`),
        days: {
          create: [
            { dateKey: today, weekNumber: 1, dayLabel: "Aujourd’hui", totalMinutes: 20, isRestDay: false, activitiesJson: JSON.stringify([activity("a"), activity("b")]) },
            { dateKey: addDays(today, -1), weekNumber: 1, dayLabel: "Hier", totalMinutes: 10, isRestDay: false, activitiesJson: JSON.stringify([activity("c")]) },
          ],
        },
      },
    })
  ).id;
  await db.vocabularyItem.create({ data: { french: word, english: "due", saved: true, nextReviewDate: new Date(Date.now() - 1000) } });
});

test.afterEach(async ({ request }) => {
  await request.patch("/api/ai/queue", { data: { action: "resume" } });
  await db.vocabularyItem.deleteMany({ where: { french: word } });
  await db.studySchedule.delete({ where: { id: plan } });
  await db.studySchedule.updateMany({ where: { id: { in: active } }, data: { active: true } });
});

test.describe("the capsule", () => {
  for (const size of [desk, phone, { width: 320, height: 640 }, { width: 1280, height: 640 }]) {
    test(`named, with tooltips, on the shelf at ${size.width} × ${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await prepare(page);
      await page.goto("/vocabulary");
      const capsule = page.locator("[data-shelf] [data-shelf-capsule]");
      await expect(capsule.getByRole("button")).toHaveCount(3);
      await expect(button(page, "bell")).toHaveAccessibleName(/^Notifications/);
      await expect(button(page, "mail")).toHaveAccessibleName("Messages");
      await expect(button(page, "user")).toHaveAccessibleName(/^Profil/);
      const spill = await page.evaluate(() =>
        [...document.querySelectorAll("[data-shelf], [data-shelf] *")]
          .filter((el) => el.getBoundingClientRect().right > innerWidth)
          .map((el) => el.tagName),
      );
      expect(spill).toEqual([]);
      for (const kind of ["bell", "mail", "user"]) {
        const box = (await button(page, kind).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      }
    });
  }

  test("each has a tooltip, opens its panel, says so and closes, by click and Escape", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await whenHydrated(button(page, "mail"));
    await button(page, "mail").hover();
    await expect(page.getByRole("tooltip")).toContainText("Messages");
    for (const kind of ["bell", "mail", "user"]) {
      await expect(button(page, kind)).toHaveAttribute("aria-expanded", "false");
      await button(page, kind).click();
      await expect(button(page, kind)).toHaveAttribute("aria-expanded", "true");
      await expect(panel(page, kind)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(panel(page, kind)).toHaveCount(0);
      await expect(button(page, kind)).toBeFocused();
    }
    await button(page, "user").click();
    await page.mouse.click(900, 300);
    await expect(panel(page, "user")).toHaveCount(0);
  });

  test("a quick hover and press still opens it, as the art never takes the pointer", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await whenHydrated(button(page, "bell"));
    const box = (await button(page, "bell").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await expect(panel(page, "bell")).toBeVisible();
  });

  test("the row is apart from the menu: every link is clear of it", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    const link = page.locator("#app-sidebar nav a").last();
    await link.scrollIntoViewIfNeeded();
    const top = (await page.locator("[data-shelf]").boundingBox())!.y;
    const box = (await link.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(top);
  });

  test("only one panel at a time: the queue's closes for ours, and ours for the queue's", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await seedJob("Une tâche", "paused");
    await page.goto("/vocabulary");
    const queue = page.getByRole("region", { name: "File des générations IA" });
    await queue.getByRole("button", { name: "Afficher la file", exact: true }).click();
    await expect(queue.getByRole("button", { name: "Réduire la file", exact: true })).toBeVisible();
    await button(page, "bell").click();
    await expect(panel(page, "bell")).toBeVisible();
    await expect(queue.getByRole("button", { name: "Afficher la file", exact: true })).toBeVisible();
    await queue.getByRole("button", { name: "Afficher la file", exact: true }).click();
    await expect(panel(page, "bell")).toHaveCount(0);
  });
});

test.describe("notifications", () => {
  test("a job that ends with the page open: the bell plays, one click goes to the result", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const id = await seedJob("Le subjonctif", "paused", { runStartedAt: minuteAgo() });
    await page.goto("/vocabulary");
    await expect(page.getByRole("region", { name: "File des générations IA" })).toBeVisible();
    await expect(button(page, "bell")).toHaveAccessibleName(/non lues/);
    const before = Number(await page.locator("[data-unread]").textContent());
    await setStatus(id, "completed", { href: "/grammar", finishedAt: new Date().toISOString() });
    await expect(page.locator("[data-unread]")).toHaveText(String(before + 1), { timeout: 15_000 });
    await button(page, "bell").click();
    const row = noticeRow(page, "ready").filter({ hasText: "Le subjonctif" });
    await expect(row).toContainText("Prêt · terminé en");
    await row.getByRole("link", { name: /^Ouvrir / }).click();
    await expect(page).toHaveURL(/\/grammar$/);
    await expect(panel(page, "bell")).toHaveCount(0);
  });

  test("a short job says nothing, as with the small notice", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const started = Date.now() - 2_000;
    const id = await seedJob("Une recherche", "paused", { runStartedAt: started });
    const other = await seedJob("Une balise", "paused", { runStartedAt: minuteAgo() });
    await page.goto("/vocabulary");
    await expect(page.getByRole("region", { name: "File des générations IA" })).toBeVisible();
    await page.waitForTimeout(800);
    await setStatus(id, "completed", { finishedAt: new Date(started + 1_500).toISOString() });
    await setStatus(other, "completed", { finishedAt: new Date().toISOString() });
    await expect(page.locator("[data-job-notice]")).toContainText("Une balise", { timeout: 15_000 });
    await button(page, "bell").click();
    await expect(noticeRow(page, "ready").filter({ hasText: "Une balise" })).toBeVisible();
    await expect(panel(page, "bell")).not.toContainText("Une recherche");
  });

  test("a failed job says so plainly and offers Retry, which puts it back in the queue", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const id = await seedJob("L’éditorial", "paused", { runStartedAt: minuteAgo() });
    await page.goto("/vocabulary");
    await expect(page.getByRole("region", { name: "File des générations IA" })).toBeVisible();
    await page.waitForTimeout(800);
    await setStatus(id, "failed", {
      finishedAt: new Date().toISOString(),
      error: { code: "x", message: '{"error":"HTTP 500 Gemini"}' },
    });
    await expect(page.locator("[data-job-notice='failed']")).toBeVisible({ timeout: 15_000 });
    await button(page, "bell").click();
    const row = noticeRow(page, "failed").filter({ hasText: "L’éditorial" });
    await expect(row).toContainText("n’a pas abouti");
    await expect(row).not.toContainText("Gemini");
    await page.route("**/api/ai/queue", async (route) => {
      if (route.request().method() === "PATCH") return route.fulfill({ status: 200, json: { jobs: [], words: [], settings: { paused: false, autoClose: false } } });
      return route.continue();
    });
    let sent: { action?: string; id?: string } = {};
    page.on("request", (request) => {
      if (request.method() === "PATCH" && request.url().includes("/api/ai/queue")) sent = request.postDataJSON();
    });
    await row.getByRole("button", { name: "Réessayer" }).click();
    await expect(row).toHaveCount(0);
    expect(sent).toMatchObject({ action: "retry", id });
  });

  test("what ended while the app was closed is announced on coming back", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const id = await seedJob("Pendant l’absence", "paused", { runStartedAt: minuteAgo() });
    await page.goto("/vocabulary");
    await expect
      .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("frenchprep:notifications") || "{}").known?.length ?? 0))
      .toBeGreaterThan(0);
    await page.goto("about:blank");
    await setStatus(id, "completed", { href: "/lessons", finishedAt: new Date().toISOString() });
    await page.goto("/vocabulary");
    await expect(page.locator("[data-job-notice]")).toHaveCount(0);
    await button(page, "bell").click();
    await noticeRow(page, "ready").filter({ hasText: "Pendant l’absence" }).getByRole("link", { name: /^Ouvrir / }).click();
    await expect(page).toHaveURL(/\/lessons$/);
  });

  test("today's plan, a missed day, words due and an update, each with its click target", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const targets: [string, RegExp][] = [
      ["plan", /\/schedule$/],
      ["missed", /\/schedule$/],
      ["review", /\/flashcards\?mode=vocabulary$/],
    ];
    for (const [kind, url] of targets) {
      await page.goto("/vocabulary");
      await button(page, "bell").click();
      await noticeRow(page, kind).getByRole("link", { name: /^Ouvrir / }).click();
      await expect(page, kind).toHaveURL(url);
    }
    await page.goto("/vocabulary");
    await button(page, "bell").click();
    await expect(noticeRow(page, "plan")).toContainText("2 activités à faire aujourd’hui");
    await expect(noticeRow(page, "missed")).toContainText("Un jour de votre programme");
    await expect(noticeRow(page, "review")).toContainText("à revoir");
    // In French, from its own file: a version with no lines announces nothing.
    const update = noticeRow(page, "update");
    const lines = (appUpdates as Record<string, string[]>)[appPackage.version];
    if (!lines) await expect(update).toHaveCount(0);
    else {
      await expect(update).toContainText("FrenchPace a changé");
      // Its own button opens it; the round one beside it takes it off the bell (11 Nov).
      const opener = update.getByRole("button", { name: /FrenchPace a changé/ });
      await expect(opener).toHaveAttribute("aria-expanded", "false");
      await opener.click();
      await expect(update.locator("[data-notice-details] li")).toHaveText(lines);
    }
  });

  test("mistakes still being made, from a real attempt, with one click to the trends", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const right = "Il ferme à midi";
    const wrong = "Il ouvre tôt";
    const questions = ["q1", "q2", "q3"].map((id) => ({
      id,
      question: `Quelle forme convient pour ${id} ?`,
      options: [wrong, right, "Il reste fermé", "Il change d’adresse"],
      correctIndex: 1,
      explanation: "La règle le dit.",
      explanationEnglish: "x",
      responseType: "choice",
      practiceFormat: "choice",
      questionType: "form_choice",
    }));
    const attempt = await db.scheduledActivityAttempt.create({
      data: {
        requestId: randomUUID(),
        scheduleId: plan,
        activityId: "a1",
        activityJson: JSON.stringify({ id: "a1", skill: "grammar", title: "Série U.9", minutes: 10, cefrLevel: "B1" }),
        format: "interactive",
        generatedJson: JSON.stringify({ format: "interactive", title: "Série U.9", instructions: "Faites les exercices.", questions, hints: [], positionsBalanced: true }),
        responseJson: JSON.stringify({ q1: wrong, q2: wrong, q3: right }),
        feedbackJson: JSON.stringify({
          summary: "Bilan",
          nextStep: "Suite",
          answers: [
            { questionId: "q1", verdict: "incorrect", correction: "x", explanation: "", alternatives: [] },
            { questionId: "q2", verdict: "incorrect", correction: "x", explanation: "", alternatives: [] },
            { questionId: "q3", verdict: "correct", correction: "x", explanation: "", alternatives: [] },
          ],
        }),
        status: "completed",
        provider: "openai",
        completedAt: new Date(),
      },
    });
    try {
      await page.goto("/vocabulary");
      await button(page, "bell").click();
      const row = noticeRow(page, "mistakes");
      await expect(row).toContainText(/\d+ points? à revoir/);
      await row.getByRole("link", { name: /^Ouvrir / }).click();
      await expect(page).toHaveURL(/\/analyser\/tendances$/);
    } finally {
      await db.scheduledActivityAttempt.delete({ where: { id: attempt.id } });
    }
  });

  test("dealing with the small notice reads its notification, across a reload", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const opened = await seedJob("Ouverte", "paused", { runStartedAt: minuteAgo() });
    const dismissed = await seedJob("Fermée", "paused", { runStartedAt: minuteAgo() });
    const left = await seedJob("Laissée", "paused", { runStartedAt: minuteAgo() });
    await page.goto("/vocabulary");
    await expect(page.getByRole("region", { name: "File des générations IA" })).toBeVisible();
    await expect(page.locator("[data-unread]")).toBeVisible();
    await page.waitForTimeout(800);
    const before = Number(await page.locator("[data-unread]").textContent());
    const notice = page.locator("[data-job-notice]");

    await setStatus(dismissed, "completed", { finishedAt: new Date().toISOString() });
    await expect(notice).toContainText("Fermée", { timeout: 15_000 });
    await expect(page.locator("[data-unread]")).toHaveText(String(before + 1));
    await notice.getByRole("button", { name: "Fermer la notification" }).click();
    await expect(page.locator("[data-unread]")).toHaveText(String(before));

    await setStatus(opened, "completed", { href: "/grammar", finishedAt: new Date().toISOString() });
    await expect(notice).toContainText("Ouverte", { timeout: 15_000 });
    await notice.getByRole("link", { name: "Ouvrir" }).click();
    await expect(page).toHaveURL(/\/grammar$/);
    await expect(page.locator("[data-unread]")).toHaveText(String(before));

    // A notice only left to time out hasn't been read, and the count holds across a reload.
    await setStatus(left, "completed", { finishedAt: new Date().toISOString() });
    await expect(page.locator("[data-unread]")).toHaveText(String(before + 1), { timeout: 15_000 });
    await page.reload();
    await expect(page.locator("[data-unread]")).toHaveText(String(before + 1));
    await button(page, "bell").click();
    await expect(page.locator('[data-notice="ready"]').filter({ hasText: "Laissée" }).locator("[data-new]")).toBeVisible();
    await expect(page.locator('[data-notice="ready"]').filter({ hasText: "Ouverte" }).locator("[data-new]")).toHaveCount(0);
  });

  test("read state survives a reload, and a new day's plan is new again", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await expect(page.locator("[data-unread]")).toBeVisible();
    await button(page, "bell").click();
    await expect(page.locator("[data-new]").first()).toBeVisible();
    await expect(page.locator("[data-unread]")).toHaveCount(0);
    await page.reload();
    await expect(button(page, "bell")).toHaveAccessibleName("Notifications");
    await expect(page.locator("[data-unread]")).toHaveCount(0);
    await button(page, "bell").click();
    await expect(noticeRow(page, "plan")).toBeVisible();
    await expect(page.locator("[data-new]")).toHaveCount(0);
    // Tomorrow's plan has another id, so it isn't covered by what was read today.
    await page.evaluate(() => {
      const store = JSON.parse(localStorage.getItem("frenchprep:notifications")!);
      store.read = store.read.filter((id: string) => !id.startsWith("plan:"));
      localStorage.setItem("frenchprep:notifications", JSON.stringify(store));
    });
    await page.reload();
    await expect(page.locator("[data-unread]")).toHaveText("1");
  });

  test("nothing covers a popup's buttons, and the small notice doesn't repeat the open panel", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const id = await seedJob("Répétition", "paused", { runStartedAt: minuteAgo() });
    await page.goto("/settings?tab=data");
    await expect(page.getByRole("region", { name: "File des générations IA" })).toBeVisible();
    await button(page, "bell").click();
    await setStatus(id, "completed", { finishedAt: new Date().toISOString() });
    await expect(noticeRow(page, "ready").filter({ hasText: "Répétition" })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("[data-job-notice]")).toHaveCount(0);
    await button(page, "bell").click();

    // A real modal with its own buttons, with each panel opened above it.
    await page.evaluate(() => {
      const dialog = document.createElement("dialog");
      dialog.className = "floating-clear";
      dialog.innerHTML = '<p>Popup</p><button data-popup-action>Annuler</button><button data-popup-action>Valider</button>';
      document.body.append(dialog);
      dialog.showModal();
    });
    for (const size of [desk, phone]) {
      await page.setViewportSize(size);
      for (const kind of ["bell", "mail", "user"]) {
        await button(page, kind).click();
        await expect(panel(page, kind)).toBeVisible();
        await page.waitForTimeout(150);
        const { touching, seen } = await shelfCovers(page, "[data-popup-action]");
        expect(seen, kind).toBe(2);
        expect(touching, `${kind} at ${size.width}`).toEqual([]);
        // By their boxes too, as what counts as a piece is what's on trial here.
        const onActions = await page.evaluate((kind) => {
          const a = document.querySelector(`[data-shelf-panel="${kind}"]`)!.getBoundingClientRect();
          return [...document.querySelectorAll("[data-popup-action]")].filter((action) => {
            const b = action.getBoundingClientRect();
            return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          }).length;
        }, kind);
        expect(onActions, `${kind} at ${size.width}`).toBe(0);
        await button(page, kind).click();
      }
    }
  });
});

test.describe("messages and profile", () => {
  test("messages: a coming-later panel, and no conversations", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await button(page, "mail").click();
    await expect(page.locator("[data-messages-later]")).toContainText("Bientôt");
    await expect(panel(page, "mail").getByRole("listitem")).toHaveCount(0);
  });

  test("profile: name and picture survive a reload, and theme, Réglages and backup are there", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await button(page, "user").click();
    const user = panel(page, "user");
    await user.locator("[data-profile-name]").fill("Camille");
    await user.locator("[data-profile-name]").press("Enter");
    await expect(button(page, "user")).toHaveAccessibleName("Profil : Camille");
    await user.locator("[data-profile-file]").setInputFiles(path.join(process.cwd(), "public/brand/app-icon-light-180.png"));
    await expect(button(page, "user").locator("[data-profile-picture]")).toBeVisible();
    await page.reload();
    await expect(button(page, "user")).toHaveAccessibleName("Profil : Camille");
    await expect(button(page, "user").locator("[data-profile-picture]")).toBeVisible();

    await button(page, "user").click();
    // 1.7.17+29: theme and menu are the popup's quick settings.
    await user.getByRole("tab", { name: "Sombre" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await user.getByRole("tab", { name: "Clair" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await user.getByRole("tab", { name: "Compact" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-sidebar-hidden", "true");
    await user.getByRole("tab", { name: "Complet" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-sidebar-hidden", "false");

    await user.getByRole("button", { name: "Retirer la photo" }).click();
    await expect(button(page, "user").locator("[data-profile-picture]")).toHaveCount(0);
    await user.locator("[data-profile-name]").fill("");
    await user.locator("[data-profile-name]").press("Enter");
    await expect(button(page, "user")).toHaveAccessibleName("Profil");

    await user.getByRole("link", { name: "Sauvegarde" }).click();
    await expect(page).toHaveURL(/\/settings\?tab=data$/);
    await expect(page.getByRole("button", { name: /sauvegarde/i }).first()).toBeVisible();
    await button(page, "user").click();
    await panel(page, "user").getByRole("link", { name: "Tous les réglages" }).click();
    await expect(page).toHaveURL(/\/settings$/);
  });
});

test.describe("looks and motion", () => {
  /** Lottie and CSS both end up here: the same text means the same picture. */
  const art = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll("[data-shelf-capsule] [data-mark]")]
        .map((mark) =>
          [mark, ...mark.querySelectorAll("*")]
            .map((part) => `${part.getAttribute("transform") ?? ""}|${getComputedStyle(part).transform}`)
            .join(";"),
        )
        .join("\n"),
    );
  const moving = (page: Page) =>
    page.evaluate(() =>
      document
        .querySelector("[data-shelf-capsule]")!
        .getAnimations({ subtree: true })
        .filter((item) => item.playState === "running").length,
    );

  for (const look of ["lottie", "drawn"]) {
    test(`${look}: nothing moves at rest, and a hover ends where it began`, async ({ page }) => {
      await page.setViewportSize(desk);
      await prepare(page, "light", look);
      await page.goto("/vocabulary");
      await whenHydrated(button(page, "bell"));
      // Icons pass (11 Nov): the shelf's marks are drawn in either look.
      await expect(page.locator('[data-mark="bell"][data-look="plain"]')).toBeVisible();
      // The count appears once as the page loads, then nothing moves.
      await expect.poll(() => moving(page), { timeout: 3000 }).toBe(0);
      await page.waitForTimeout(1000);
      expect(await moving(page)).toBe(0);
      const rest = await art(page);
      await button(page, "bell").hover();
      await page.waitForTimeout(150);
      expect(await moving(page)).toBeGreaterThan(0);
      expect(await art(page)).not.toBe(rest);
      await page.mouse.move(900, 300);
      await expect.poll(() => moving(page), { timeout: 3000 }).toBe(0);
      expect(await art(page)).toBe(rest);
    });

    test(`${look}: reduced motion moves nothing`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize(desk);
      await prepare(page, "light", look);
      await page.goto("/vocabulary");
      await whenHydrated(button(page, "mail"));
      const rest = await art(page);
      await button(page, "mail").hover();
      await page.waitForTimeout(150);
      expect(await moving(page)).toBe(0);
      expect(await art(page)).toBe(rest);
    });
  }

  test("the shelf's marks stay drawn in their tinted circles, whatever the animation setting", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await expect(page.locator('[data-shelf-capsule] [data-look="plain"]')).toHaveCount(3);
    await expect(page.locator('[data-shelf] [data-look="glass"], [data-shelf] .material-liquid')).toHaveCount(0);
    await page.evaluate(() => {
      localStorage.setItem("frenchprep:mark-look", "drawn");
    });
    await page.reload();
    await expect(page.locator('[data-shelf-capsule] [data-look="plain"]')).toHaveCount(3);
  });

  test("the flag colours tint the marks, and follow the language set", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await expect(button(page, "bell")).toBeVisible();
    const tint = (kind: string) =>
      page.evaluate(
        (kind) => getComputedStyle(document.querySelector(`[data-shelf-button="${kind}"]`)!).getPropertyValue("--icon-tint").trim(),
        kind,
      );
    await expect.poll(() => tint("bell")).toBe("#0b3aa8");
    expect(await tint("mail")).toBe("#e3283b");
    expect(await tint("user")).toBe("#0b3aa8");
    const aura = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return ["--aura-indigo", "--aura-rose", "--aura-violet"].map((name) => style.getPropertyValue(name).trim());
    });
    expect(aura).toEqual(["#0b3aa8", "#e3283b", "#c3c8d6"]);
    await page.evaluate(() => {
      document.documentElement.dataset.flagSet = "german";
    });
    expect(await tint("mail")).toBe("#f2b800");
  });

  for (const theme of ["light", "dark"]) {
    test(`at a short height the marks stay inside the menu, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 640 });
      await prepare(page, theme);
      await seedJob("Une tâche", "paused");
      await page.goto("/vocabulary");
      await expect(page.getByRole("region", { name: "File des générations IA" })).toBeVisible();
      await page.evaluate(() =>
        window.dispatchEvent(new CustomEvent("frenchprep_audio_state_changed", { detail: { playing: true, paused: false, text: "Une phrase." } })),
      );
      await page.waitForTimeout(500);
      const main = (await page.locator("main.main").boundingBox())!;
      const right = await page.locator("[data-shelf] [data-shelf-capsule]").evaluate((el) => el.getBoundingClientRect().right);
      expect(right, "clear of the page").toBeLessThanOrEqual(main.x);
      expect((await page.locator("[data-shelf]").boundingBox())!.height, "one row").toBeLessThanOrEqual(60);
    });

    test(`panels stay readable, ${theme}`, async ({ page }) => {
      await page.setViewportSize(desk);
      await prepare(page, theme);
      await page.goto("/vocabulary");
      for (const kind of ["bell", "mail", "user"]) {
        await button(page, kind).click();
        await expect(panel(page, kind)).toBeVisible();
        const low = await page.evaluate(() => {
          const scope = document.querySelector("[data-shelf-panel]")!;
          return [...scope.querySelectorAll("span, p, h2, a, li")]
            .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
            .map((el) => getComputedStyle(el).color)
            .filter((colour) => colour === "rgba(0, 0, 0, 0)");
        });
        expect(low, kind).toEqual([]);
        await button(page, kind).click();
      }
      expect(await lowContrast(page)).toEqual([]);
    });
  }
});

test.describe("evidence", () => {
  test.skip(!shots, "Set FRENCHPREP_U9_SHOTS_DIR to take shots");
  test.setTimeout(600_000);

  const name = (scene: string, width: number, theme: string, look: string) =>
    path.join(shots!, `${look === "drawn" ? "plain-" : ""}${scene}-${width}-${theme}.png`);

  test("shots on real screens", async ({ page }) => {
    const failed = await seedJob("L’éditorial de lundi", "failed", {
      runStartedAt: minuteAgo(),
      finishedAt: new Date().toISOString(),
      error: { code: "x", message: "La connexion s’est coupée." },
    });
    const ended = await seedJob("Le subjonctif présent", "paused", { runStartedAt: minuteAgo() });
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await expect(page.getByRole("region", { name: "File des générations IA" })).toBeVisible();
    await page.waitForTimeout(1200);
    await setStatus(ended, "completed", { href: "/grammar", finishedAt: new Date().toISOString() });
    await setStatus(failed, "paused");
    await page.waitForTimeout(3000);
    await setStatus(failed, "failed", { error: { code: "x", message: "La connexion s’est coupée." } });
    await expect(page.locator("[data-unread]")).toBeVisible();
    await page.waitForTimeout(4000);
    const store = await page.evaluate(() => localStorage.getItem("frenchprep:notifications")!);
    await page.addInitScript((store) => {
      localStorage.setItem("frenchprep:notifications", store);
    }, store);

    await page.waitForTimeout(3700); // the logo's reveal plays once a session
    for (const look of ["lottie", "drawn"])
      for (const theme of ["light", "dark"])
        for (const size of [desk, phone]) {
          await page.setViewportSize(size);
          await prepare(page, theme, look);
          await page.addInitScript(() => localStorage.setItem("frenchprep:sidebar-hidden", "false"));
          await page.goto("/grammar");
          await settle(page, theme);
          const end = [size.width, theme, look] as const;
          await page.screenshot({ path: name("repos", ...end) });
          if (look === "drawn" && size === phone) continue;
          for (const kind of ["bell", "mail", "user"]) {
            await button(page, kind).click();
            await expect(panel(page, kind)).toBeVisible();
            await page.waitForTimeout(400);
            await page.screenshot({ path: name(kind, ...end) });
            await button(page, kind).click();
          }
        }
    // The flag on the screens that had the old aura.
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize(desk);
      await prepare(page, theme, "lottie");
      for (const [scene, url] of [["news", "/easy-news"], ["daily", "/daily-french"], ["word", "/vocabulary"]]) {
        await page.goto(url);
        await settle(page, theme);
        await page.screenshot({ path: name(`aura-${scene}`, 1440, theme, "lottie") });
      }
    }
    // Sound playing, with the soft pause and stop, and at a short height.
    for (const [label, size] of [["sound", desk], ["sound-short", { width: 1280, height: 640 }], ["sound-phone", phone]] as const) {
      await page.setViewportSize(size);
      await prepare(page, "light", "lottie");
      await page.goto("/grammar");
      await settle(page, "light");
      await expect(async () => {
        await page.evaluate(() =>
          window.dispatchEvent(new CustomEvent("frenchprep_audio_state_changed", { detail: { playing: true, paused: false, text: "Bien que le télétravail séduise de nombreux salariés." } })),
        );
        await expect(page.locator(".global-audio-pill")).toBeVisible({ timeout: 800 });
      }).toPass();
      await page.waitForTimeout(500);
      await page.screenshot({ path: name(label, size.width, "light", "lottie") });
    }
  });
});
