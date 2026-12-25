// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import appPackage from "../../package.json";
import { messagesFor } from "../../src/lib/app-messages";
import { randomUUID } from "node:crypto";
import { lowContrast, settle } from "./capture-helpers";
import { test, expect, whenHydrated, type Page } from "./fixtures";
import { db } from "../../src/lib/db";
import { addDays, localDate } from "../../src/lib/schedule/planner";
import { shelfCovers } from "./shelf-helpers";

/**
 * The row at the foot of every page and its windows (24 Dec 2026), on real screens with real rows.
 * The queue, the sound and the tutor have specs of their own. Nothing here calls an AI.
 */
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

const told = messagesFor(appPackage.version);
const prepare = (page: Page, theme = "light", look = "", rowStyle = "capsule", shelfSide = "left", messagesRead = true) =>
  page.addInitScript(
    ([theme, look, rowStyle, shelfSide, ...read]) => {
      if (!localStorage.getItem("frenchprep:appearance")) localStorage.setItem("frenchprep:appearance", JSON.stringify({ theme, accent: "green", rowStyle, shelfSide }));
      sessionStorage.removeItem("frenchprep:job-bar-open");
      if (look) localStorage.setItem("frenchprep:mark-look", look);
      // The messages are read, unless a test is about them: only the bell counts.
      if (!localStorage.getItem("frenchprep:messages")) localStorage.setItem("frenchprep:messages", JSON.stringify({ read, gone: [] }));
    },
    [theme, look, rowStyle, shelfSide, ...(messagesRead ? told.map((one) => one.version) : [])],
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

const spill = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-shelf] [data-floating-piece]")]
      .map((el) => el.getBoundingClientRect())
      .filter((box) => box.width && (box.right > innerWidth + 1 || box.left < -1 || box.bottom > innerHeight + 1 || box.top < -1)).length,
  );
/** Opens a window whatever the row's style: the single button unfolds first. */
async function openIn(page: Page, style: string, kind: string) {
  if (style === "button") await button(page, "hub").click();
  await button(page, kind).click();
  await expect(panel(page, kind)).toBeVisible();
}

test.describe("three styles, one set of windows", () => {
  for (const style of ["capsule", "button", "bar"])
    for (const size of [desk, phone, { width: 320, height: 640 }, { width: 1280, height: 640 }])
      test(`${style} at ${size.width} × ${size.height}: every window opens inside the screen, by click, and closes by Escape`, async ({ page }) => {
        await page.setViewportSize(size);
        await prepare(page, "light", "", style);
        await seedJob("Une tâche", "paused");
        await page.goto("/vocabulary");
        await expect(button(page, style === "button" ? "hub" : "queue")).toBeVisible();
        await page.waitForTimeout(400);
        expect(await spill(page)).toBe(0);
        for (const [kind, name] of [["queue", "Préparations"], ["bell", "Notifications"], ["mail", "Messages"], ["user", "Vous"]]) {
          await openIn(page, style, kind);
          await expect(page.locator("[data-shelf-panel]"), "one at a time").toHaveCount(1);
          await expect(page.getByRole("dialog", { name })).toBeVisible();
          await page.waitForTimeout(350);
          expect(await spill(page), kind).toBe(0);
          await page.keyboard.press("Escape");
          await expect(page.locator("[data-shelf-panel]")).toHaveCount(0);
          await expect(button(page, style === "button" ? "hub" : kind)).toBeFocused();
        }
      });

  test("the style and the side are chosen in « Vous » and in Réglages, at once and after a reload", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await button(page, "user").click();
    await panel(page, "user").getByRole("tab", { name: "L’application" }).click();
    await panel(page, "user").getByRole("button", { name: "Barre" }).click();
    const row = page.locator("[data-shelf]");
    await expect(row).toHaveAttribute("data-row", "bar");
    await page.reload();
    await expect(row).toHaveAttribute("data-row", "bar");
    await page.goto("/settings");
    const setting = page.locator("[data-menu-layout-setting]");
    await setting.getByRole("button", { name: "Capsule" }).click();
    await setting.getByRole("tab", { name: "Droite" }).click();
    await expect(row).toHaveAttribute("data-row", "capsule");
    await expect(row).toHaveAttribute("data-side", "right");
    const box = (await button(page, "user").boundingBox())!;
    expect(box.x).toBeGreaterThan(desk.width * 0.8);
  });

  test("the bar's own field asks the tutor", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, "light", "", "bar");
    await page.goto("/vocabulary");
    const field = page.getByRole("textbox", { name: "Votre question au tuteur" });
    await whenHydrated(field);
    await field.fill("Quand dit-on « an » ?");
    await field.press("Enter");
    await expect(panel(page, "tutor").getByRole("textbox", { name: "Votre message au tuteur" })).toHaveValue("Quand dit-on « an » ?");
    await expect(field).toHaveValue("");
  });

  test("a click elsewhere closes a window, and the row never covers the full menu's links", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await button(page, "bell").click();
    await expect(panel(page, "bell")).toBeVisible();
    await page.mouse.click(desk.width - 20, 300);
    await expect(panel(page, "bell")).toHaveCount(0);
    expect((await shelfCovers(page, "#app-sidebar a[href]")).touching).toEqual([]);
  });
});

test.describe("notifications", () => {
  test("many of a kind fold into one line, and each line, each group or all can be put away", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.addInitScript(() => {
      if (localStorage.getItem("frenchprep:notifications")) return;
      const jobs = ["Un", "Deux", "Trois", "Quatre"].map((title, index) => ({ id: `job:ready:${index}`, kind: "ready", title, line: "Prêt", at: Date.now() - index * 1000, job: { id: `n${index}`, target: "ai" } }));
      localStorage.setItem("frenchprep:notifications", JSON.stringify({ read: [], jobs, known: [] }));
    });
    await page.goto("/vocabulary");
    await button(page, "bell").click();
    const group = panel(page, "bell").locator('[data-group="ready"]');
    await expect(group).toContainText("4");
    await expect(noticeRow(page, "ready")).toHaveCount(0);
    await group.getByRole("button", { name: /préparations prêtes/ }).first().click();
    await expect(noticeRow(page, "ready")).toHaveCount(4);
    await page.getByRole("button", { name: "Ranger : Deux" }).click();
    await expect(noticeRow(page, "ready")).toHaveCount(3);
    await page.getByRole("button", { name: "Tout ranger : préparations prêtes" }).click();
    await expect(group).toHaveCount(0);
    await page.getByRole("button", { name: "Vider : À faire" }).click();
    await expect(noticeRow(page, "plan")).toHaveCount(0);
    await page.reload();
    await button(page, "bell").click();
    await expect(noticeRow(page, "plan")).toHaveCount(0);
  });

  test("a job that ends with the page open: the bell plays, one click goes to the result", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const id = await seedJob("Le subjonctif", "paused", { runStartedAt: minuteAgo() });
    await page.goto("/vocabulary");
    await expect(button(page, "queue")).toBeVisible();
    await expect(button(page, "bell")).toHaveAccessibleName(/non lues/);
    const before = Number(await page.locator("[data-unread]").textContent());
    await setStatus(id, "completed", { href: "/grammar", finishedAt: new Date().toISOString() });
    await expect(page.locator("[data-unread]")).toHaveText(String(before + 1), { timeout: 15_000 });
    await button(page, "bell").click();
    const row = noticeRow(page, "ready").filter({ hasText: "Le subjonctif" });
    await expect(row).toContainText("Prêt · terminé en");
    await row.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/grammar$/);
    await expect(panel(page, "bell")).toHaveCount(0);
  });

  test("one bell, however many arrivals and whatever its number", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.route("**/api/notifications", (route) => route.fulfill({ json: { notices: [] } }));
    const ids = [await seedJob("Une carte", "paused", { runStartedAt: minuteAgo() }), await seedJob("Une dictée", "paused", { runStartedAt: minuteAgo() })];
    await page.goto("/vocabulary");
    await expect(button(page, "queue")).toBeVisible();
    await page.waitForTimeout(800);
    for (const [index, id] of ids.entries()) {
      await setStatus(id, "completed", { finishedAt: new Date().toISOString() });
      // The number now equals the count of arrivals: that used to leave a second bell behind.
      await expect(button(page, "bell").locator("[data-unread]")).toHaveText(String(index + 1), { timeout: 15_000 });
      await expect(button(page, "bell").locator("svg")).toHaveCount(1);
    }
  });

  test("a short job says nothing, as with the small notice", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    const started = Date.now() - 2_000;
    const id = await seedJob("Une recherche", "paused", { runStartedAt: started });
    const other = await seedJob("Une balise", "paused", { runStartedAt: minuteAgo() });
    await page.goto("/vocabulary");
    await expect(button(page, "queue")).toBeVisible();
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
    await expect(button(page, "queue")).toBeVisible();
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
    await row.getByRole("button", { name: /^Réessayer/ }).click();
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
    await noticeRow(page, "ready").filter({ hasText: "Pendant l’absence" }).getByRole("link").first().click();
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
      await noticeRow(page, kind).getByRole("link").first().click();
      await expect(page, kind).toHaveURL(url);
    }
    await page.goto("/vocabulary");
    await button(page, "bell").click();
    await expect(noticeRow(page, "plan")).toContainText("2 activités à faire aujourd’hui");
    await expect(noticeRow(page, "missed")).toContainText("Un jour de votre programme");
    await expect(noticeRow(page, "review")).toContainText("à revoir");
    // What a version brings is told in « Messages ».
    await expect(noticeRow(page, "update")).toHaveCount(0);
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
      await row.getByRole("link").first().click();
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
    await expect(button(page, "queue")).toBeVisible();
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
    await panel(page, "bell").locator('[data-group="ready"]').getByRole("button", { name: /préparations prêtes/ }).first().click();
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
    await expect(button(page, "queue")).toBeVisible();
    await button(page, "bell").click();
    await setStatus(id, "completed", { finishedAt: new Date().toISOString() });
    await expect(noticeRow(page, "ready").filter({ hasText: "Répétition" })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("[data-job-notice]")).toHaveCount(0);
    await page.keyboard.press("Escape");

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
  for (const style of ["capsule", "button", "bar"])
    test(`${style}: the learner's picture is there, round, and on the tutor's page the row fits its marks`, async ({ page }) => {
      await page.setViewportSize(desk);
      const picture = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
      await page.route("**/api/settings/profile", (route) => route.fulfill({ json: { name: "Camille", picture, art: null, backdrop: null } }));
      await prepare(page, "light", "", style);
      await page.goto("/tutor");
      if (style === "button") await button(page, "hub").click();
      const face = button(page, "user").locator("[data-profile-picture]");
      await expect(face).toBeVisible();
      await expect(face).toHaveCSS("border-radius", "50%");
      const drawn = (await face.locator("img").boundingBox())!;
      expect(drawn.width).toBeGreaterThan(30);
      expect(Math.abs(drawn.width - drawn.height)).toBeLessThan(1);
      if (style !== "bar") return;
      const row = (await page.locator("[data-shelf-capsule]").boundingBox())!;
      const mail = (await button(page, "mail").boundingBox())!;
      expect(row.x + row.width - mail.x - mail.width, "nothing empty after the last mark").toBeLessThan(20);
    });

  test("messages: what this version brings, told in pictures, read, folded and deleted", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page, "light", "", "capsule", "left", false);
    await page.goto("/vocabulary");
    const [now] = told, mail = button(page, "mail"), window = panel(page, "mail");
    await expect(mail.locator("[data-unread]")).toHaveText(String(told.length));
    await mail.click();
    await expect(window).toContainText(`Mise à jour ${now.version.replace("+", ".")}`);
    await expect(window).toContainText("Bientôt");
    await expect(window.getByRole("heading", { level: 3 })).toHaveText(now.changes[0].title);
    const last = now.changes.at(-1)!;
    for (const _ of now.changes.slice(1)) await window.getByRole("button", { name: "Suivante" }).click();
    await expect(window.getByRole("heading", { level: 3 })).toHaveText(last.title);
    // In English, on each message; the choice is kept.
    await window.getByRole("button", { name: "English" }).click();
    await expect(window.getByRole("heading", { level: 3 })).toHaveText(last.en.title);
    await expect(window).toContainText(told[1].en);
    await page.reload();
    await mail.click();
    await expect(window.getByRole("heading", { level: 3 })).toHaveText(now.changes[0].en.title);
    await window.getByRole("button", { name: "Français" }).click();
    // In full: a chapter for each change, and the changelog on GitHub.
    await window.getByRole("button", { name: "Tout voir en détail" }).click();
    const story = page.getByRole("dialog", { name: /Mise à jour/ });
    await expect(story.getByRole("navigation").getByRole("listitem")).toHaveCount(now.changes.length);
    await expect(story.getByRole("link", { name: "Tout le journal" })).toHaveAttribute("href", /CHANGELOG\.md$/);
    for (const change of now.changes.slice(1)) await story.getByRole("article").getByRole("button", { name: change.title }).click();
    await story.getByRole("button", { name: "J’ai tout lu" }).click();
    await expect(story).toHaveCount(0);
    // Read once is read; put away and deleted stay as they were left.
    await page.reload();
    await expect(button(page, "bell")).toBeVisible();
    await expect(mail.locator("[data-unread]")).toHaveCount(0);
    await mail.click();
    await window.getByRole("button", { name: `Ranger : ${now.title}` }).click();
    await expect(window.getByRole("button", { name: "Tout voir en détail" })).toHaveCount(0);
    await window.getByRole("button", { name: `Supprimer : ${now.title}` }).click();
    await window.getByRole("button", { name: "Annuler" }).click();
    await expect(window.locator("[data-message]")).toHaveCount(told.length);
    await window.getByRole("button", { name: `Supprimer : ${now.title}` }).click();
    await page.reload();
    await mail.click();
    await expect(window).toContainText("Bientôt");
    await expect(window.locator(`[data-message="${now.version}"]`)).toHaveCount(0);
  });

  test("vous: name, photo, picture and backdrop survive a reload; the look, the streak and the ways out are there", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await page.goto("/vocabulary");
    await button(page, "user").click();
    const user = panel(page, "user");
    const mark = button(page, "user").locator("[data-profile-picture]");
    await user.locator("[data-profile-name]").fill("Camille");
    await user.locator("[data-profile-name]").press("Enter");
    await expect(button(page, "user")).toHaveAccessibleName("Vous : Camille");
    await user.getByRole("button", { name: "Image et décor" }).click();
    await user.locator("[data-profile-file]").setInputFiles(path.join(process.cwd(), "public/brand/app-icon-light-180.png"));
    await expect(mark.locator("img")).toHaveAttribute("src", /^data:image/);
    // One from the collections takes its place; one still to earn keeps its name, without its art.
    await user.locator('[data-art="gouache-renard-echarpe"], [data-art^="gouache-renard"]').first().click();
    await expect(mark.locator("img")).toHaveAttribute("src", /\/portraits\/gouache/);
    const locked = user.locator("[data-art]:disabled").first();
    await expect(locked).toHaveAccessibleName(/, \d+ (jours|h) /);
    await expect(user.locator("[data-art]:disabled img")).toHaveCount(0);
    await user.getByRole("tab", { name: "Le décor" }).click();
    await user.locator("[data-art]:enabled").first().click();
    await user.getByRole("button", { name: "Voilà" }).click();
    await page.reload();
    await expect(button(page, "user")).toHaveAccessibleName("Vous : Camille");
    await expect(mark.locator("img")).toHaveAttribute("src", /\/portraits\/gouache/);
    await button(page, "user").click();
    await expect(user.locator("[data-dressed]")).toBeVisible();
    await expect(user.getByRole("link", { name: /Ma série/ })).toHaveAttribute("href", "/serie");
    await expect(user.locator("[data-support-link]")).toHaveAttribute("target", "_blank");

    await user.getByRole("button", { name: "Image et décor" }).click();
    await user.getByRole("button", { name: "Sans image" }).click();
    await expect(mark).toHaveCount(0);
    await user.getByRole("button", { name: "Retour" }).click();
    await user.locator("[data-profile-name]").fill("");
    await user.locator("[data-profile-name]").press("Enter");
    await expect(button(page, "user")).toHaveAccessibleName("Vous");

    await user.getByRole("tab", { name: "L’application" }).click();
    const html = page.locator("html");
    await user.getByRole("button", { name: "Sombre" }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await user.getByRole("button", { name: "Clair" }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await user.getByRole("button", { name: "Grille" }).click();
    await expect(html).toHaveAttribute("data-menu", "grid");
    await user.getByRole("button", { name: "Rail" }).click();
    await expect(html).toHaveAttribute("data-menu", "rail");
    await user.getByRole("button", { name: "Complet" }).click();
    await expect(html).toHaveAttribute("data-menu", "full");
    await user.getByRole("link", { name: "Sauvegarde" }).click();
    await expect(page).toHaveURL(/\/settings\?tab=data$/);
    await expect(panel(page, "user")).toHaveCount(0);
  });
});

test.describe("looks and motion", () => {
  /** Where each mark's drawing sits, as one text: the same text means the same picture. */
  const art = (page: Page) =>
    page.evaluate(() => [...document.querySelectorAll("[data-shelf] [data-sign] > svg")].map((mark) => `${getComputedStyle(mark).transform}|${getComputedStyle(mark).rotate}`).join(";"));
  const moving = (page: Page) =>
    page.evaluate(() =>
      document
        .querySelector("[data-shelf]")!
        .getAnimations({ subtree: true })
        .filter((item) => item.playState === "running").length,
    );

  for (const look of ["drawn"]) {
    test(`${look}: nothing moves at rest, and a hover ends where it began`, async ({ page }) => {
      await page.setViewportSize(desk);
      await prepare(page, "light", look);
      await page.goto("/vocabulary");
      await whenHydrated(button(page, "bell"));
      // Icons pass (11 Nov): the shelf's marks are drawn in either look.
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

  test("each mark sits in the middle of its circle, at rest and pointed at", async ({ page }) => {
    await page.setViewportSize(desk);
    await prepare(page);
    await seedJob("Une tâche", "paused");
    await page.goto("/vocabulary");
    await whenHydrated(button(page, "queue"));
    for (const kind of ["tutor", "queue", "bell", "mail", "user"])
      for (const over of [false, true]) {
        if (over) await button(page, kind).hover();
        await page.waitForTimeout(over ? 900 : 100);
        const off = await button(page, kind).evaluate((el) => {
          const [a, b] = [el.getBoundingClientRect(), el.querySelector("svg")!.getBoundingClientRect()];
          return [Math.abs(a.x + a.width / 2 - b.x - b.width / 2), Math.abs(a.y + a.height / 2 - b.y - b.height / 2)];
        });
        expect(off[0], `${kind}, across`).toBeLessThan(0.75);
        expect(off[1], `${kind}, down`).toBeLessThan(2.6);
      }
  });

  for (const theme of ["light", "dark"]) {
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
