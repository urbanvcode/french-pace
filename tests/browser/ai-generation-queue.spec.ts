// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { queueOf, queueButton, queueWindow, openQueue, closeQueue, queueRules } from "./shelf-helpers";
import { test, expect } from "./fixtures";

test("queue keeps its layout and controls inside nested generation dialogs", async ({ page }) => {
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: {
    jobs: [{ id: "layout-job", label: "Série de vocabulaire", status: "processing", createdAt: new Date().toISOString() }],
    words: [], settings: { paused: false, autoClose: false },
  } }));
  await page.goto("/vocabulary?mode=daily");
  const queue = queueOf(page);
  await expect(queue).toBeVisible();
  await page.evaluate(() => {
    const rule = Array.from(document.styleSheets).flatMap((sheet) => {
      try { return Array.from(sheet.cssRules); } catch { return []; }
    }).find((rule) => rule instanceof CSSStyleRule && /^\.VocabularyProgressDialog.*__dialog$/.test(rule.selectorText)) as CSSStyleRule;
    if (!rule) throw new Error("Progress dialog styles were not loaded");
    for (let i = 0; i < 2; i++) {
      const dialog = document.createElement("dialog");
      dialog.className = rule.selectorText.slice(1);
      dialog.dataset.queueLayoutTest = "true";
      dialog.innerHTML = "<header><div><span>VOTRE SÉRIE</span><h2>Préparation des fiches</h2></div><button>×</button></header><p>Préparation…</p>";
      document.body.append(dialog);
      dialog.showModal();
    }
  });
  await expect(page.locator("dialog:modal").last().locator("[data-shelf-button='queue']")).toBeVisible();
  await openQueue(page);
  await expect(queue.getByRole("button", { name: "Mettre en pause Série de vocabulaire", exact: true })).toBeVisible();
  await page.evaluate(() => document.querySelectorAll<HTMLDialogElement>("[data-queue-layout-test]").forEach((dialog) => dialog.remove()));
  await expect(queue).toBeVisible();
});

test("shared AI queue controls lessons, series and quizzes and remembers automatic closing", async ({
  page,
}) => {
  let jobs = [
    {
      id: "lesson-job",
      label: "Leçon de grammaire",
      status: "processing",
      provider: "codex-cli",
      model: "gpt-6-luna",
      createdAt: new Date().toISOString(),
    },
    {
      id: "series-job",
      label: "Série de vocabulaire",
      status: "queued",
      provider: "gemini",
      createdAt: new Date().toISOString(),
    },
    {
      id: "quiz-job",
      label: "Quiz",
      status: "queued",
      provider: "openai",
      createdAt: new Date().toISOString(),
    },
  ];
  const settings = { paused: false, autoClose: false };
  await page.route("**/api/ai/queue", (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      if (body.action === "settings") Object.assign(settings, body.choices);
      else {
        const selected = jobs.filter((job) => !body.id || job.id === body.id);
        for (const job of selected) {
          if (body.action === "pause") job.status = "paused";
          if (body.action === "resume") job.status = "queued";
          if (body.action === "stop") job.status = "stopped";
        }
        if (!body.id && ["pause", "resume"].includes(body.action))
          settings.paused = body.action === "pause";
        if (body.action === "delete")
          jobs = jobs.filter((job) => body.id && job.id !== body.id);
      }
    }
    return route.fulfill({ json: { jobs, words: [], settings } });
  });
  await page.goto("/vocabulary?mode=dictionary");
  const queue = queueOf(page);
  await openQueue(page);
  await expect(queue).toContainText("Leçon de grammaire");
  await queue.getByRole("button", { name: "2 attendent leur tour" }).click();
  await expect(queue).toContainText("Série de vocabulaire");
  await expect(queue).toContainText("Quiz");
  await queue
    .getByRole("button", {
      name: "Mettre en pause Leçon de grammaire",
      exact: true,
    })
    .click();
  await expect(
    queue.getByRole("button", {
      name: "Reprendre Leçon de grammaire",
      exact: true,
    }),
  ).toBeVisible();
  await queue
    .getByRole("button", { name: "Reprendre Leçon de grammaire", exact: true })
    .click();
  // Nothing runs now, so the line of what waits is open by itself.
  await queue
    .getByRole("button", { name: "Arrêter Quiz", exact: true })
    .click();
  await expect(
    queue.getByRole("button", { name: "Réessayer Quiz", exact: true }),
  ).toBeVisible();
  await queue
    .getByRole("button", { name: "Retirer Quiz", exact: true })
    .click();
  await expect(queue.getByText("Quiz", { exact: true })).toHaveCount(0);
  await queue
    .getByRole("button", { name: "Tout mettre en pause", exact: true })
    .click();
  await page.reload();
  // The learner left the queue open, so after the reload it is still open (their choice is kept).
  await expect(queueWindow(page)).toBeVisible();
  await queue
    .getByRole("button", { name: "Tout reprendre", exact: true })
    .click();
  await queueRules(page);
  const toggle = queue.getByRole("switch", { name: "Refermer quand tout est terminé" });
  await queue.locator("label", { hasText: "Refermer quand tout est terminé" }).click();
  await expect(toggle).toBeChecked();
  await page.reload();
  await expect(queueWindow(page)).toBeVisible();
  await queueRules(page);
  await expect(toggle).toBeChecked();
  jobs.forEach((job) => (job.status = "completed"));
  await expect(queueButton(page)).toHaveCount(0);
  jobs.push({
    id: "new-quiz",
    label: "Nouveau quiz",
    status: "processing",
    provider: "openai",
    createdAt: new Date().toISOString(),
  });
  await openQueue(page);
  await expect(queue).toContainText("Nouveau quiz");
  await queue
    .getByRole("button", { name: "Arrêter Nouveau quiz", exact: true })
    .click();
  await expect(
    queue.getByRole("button", { name: "Arrêter Nouveau quiz", exact: true }),
  ).toHaveCount(0);
  for (const title of ["Leçon de grammaire", "Nouveau quiz"]) {
    const out = queue.getByRole("button", { name: `Retirer ${title}`, exact: true });
    if (await out.count()) await out.click();
  }
  jobs = [];
  await expect(queueButton(page)).toHaveCount(0);
});

test("activity pill stays compact, groups history and reveals details on mobile", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  let label = "Studio · Composer la leçon et ses exemples";
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [
          {
            id: "active",
            label,
            status: "processing",
            model: "test-model",
            provider: "openai",
          },
          {
            id: "queued",
            label: "Quiz · Futur antérieur",
            status: "queued",
            provider: "openai",
          },
          {
            id: "done",
            label: "Leçon · Les pronoms",
            status: "completed",
            href: "/grammar",
            provider: "openai",
          },
          {
            id: "failed",
            label: "Exercices · Le passé",
            status: "failed",
            error: "Réponse interrompue",
            provider: "openai",
          },
        ],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.goto("/vocabulary?mode=dictionary");
  const queue = queueOf(page);
  // Running and failed work no longer reopens the queue after a load: it starts as the pill.
  await expect(queueButton(page)).toHaveAttribute("aria-expanded", "false");
  await expect(
    queue.getByText("Quiz · Futur antérieur", { exact: true }),
  ).not.toBeVisible();
  await openQueue(page);
  await queue.getByRole("button", { name: "1 attend son tour" }).click();
  await expect(
    queue.getByText("Quiz · Futur antérieur", { exact: true }),
  ).toBeVisible();
  await expect(
    queue.getByRole("link", { name: /^Leçon · Les pronoms/ }),
  ).toHaveAttribute("href", "/grammar");
  await expect(queue.getByText("test-model", { exact: true })).toHaveCount(0);
  await queue
    .getByRole("button", { name: `Actions pour ${label}`, exact: true })
    .click();
  // Provider and model names are no longer shown to the learner, even in the actions menu.
  await expect(queue.getByText("test-model", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(queue.getByText("test-model", { exact: true })).toHaveCount(0);
  await expect(
    queue.getByRole("button", {
      name: "Réessayer Exercices · Le passé",
      exact: true,
    }),
  ).toBeVisible();
  const bounds = await queueWindow(page).boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await closeQueue(page);
  label = "Studio · Vérifier les points pédagogiques";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(queueWindow(page)).toHaveCount(0);
  await expect(queueButton(page)).toHaveAttribute("aria-expanded", "false");
});
