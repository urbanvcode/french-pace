// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
import type { Locator } from "@playwright/test";

// The queue never opens by itself: a load starts collapsed, or as the learner left it.
async function openQueue(queue: Locator) {
  const toggle = queue.getByRole("button", { name: /^(Afficher|Réduire) la file$/ });
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
}

test("queue keeps its layout and controls inside nested generation dialogs", async ({ page }) => {
  await page.route("**/api/ai/queue", (route) => route.fulfill({ json: {
    jobs: [{ id: "layout-job", label: "Série de vocabulaire", status: "processing", createdAt: new Date().toISOString() }],
    words: [], settings: { paused: false, autoClose: false },
  } }));
  await page.goto("/vocabulary?mode=daily");
  const queue = page.getByRole("region", { name: "File des générations IA" });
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
  await expect(page.locator("dialog:modal").last().locator(".ai-job-bar")).toBeVisible();
  await openQueue(queue);
  const summary = queue.getByRole("button", { name: "Réduire la file", exact: true });
  // The shelf shows the summary as a round mark: its text is the accessible name, not drawn.
  await expect(summary).toHaveText(/Vos générations/);
  const layout = await summary.evaluate((button) => {
    const text = button.querySelector("strong")!.getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    const drawn = text.width > 0 || text.height > 0;
    // Drawn text sits inside the button; a mark with no drawn text (the shelf's round one) has none to spill.
    return { fits: !drawn || (text.top >= bounds.top && text.bottom <= bounds.bottom && text.right <= bounds.right) };
  });
  // The text must sit inside the button; the display mode is a styling detail.
  expect(layout).toEqual({ fits: true });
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
  const queue = page.getByRole("region", { name: "File des générations IA" });
  await openQueue(queue);
  await expect(queue).toContainText("Leçon de grammaire");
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
  await queue
    .getByRole("button", { name: "Actions pour Quiz", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Arrêter Quiz", exact: true })
    .click();
  await expect(
    queue.getByRole("button", { name: "Réessayer Quiz", exact: true }),
  ).toBeVisible();
  await queue
    .getByRole("button", { name: "Actions pour Quiz", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Retirer Quiz", exact: true })
    .click();
  await expect(queue.getByText("Quiz", { exact: true })).toHaveCount(0);
  await queue
    .getByRole("button", { name: "Tout mettre en pause", exact: true })
    .click();
  await page.reload();
  // The learner left the queue open, so after the reload it is still open (their choice is kept).
  await expect(
    queue.getByRole("button", { name: "Réduire la file", exact: true }),
  ).toBeVisible();
  await expect(queue).toContainText("File en pause");
  await queue
    .getByRole("button", { name: "Tout reprendre", exact: true })
    .click();
  await queue.getByRole("tab", { name: "Réglages", exact: true }).click();
  const toggle = queue.getByRole("switch", { name: "Refermer quand tout est terminé" });
  await queue.locator("label", { hasText: "Refermer quand tout est terminé" }).click();
  await expect(toggle).toBeChecked();
  await page.reload();
  await expect(
    queue.getByRole("button", { name: "Réduire la file", exact: true }),
  ).toBeVisible();
  await queue.getByRole("tab", { name: "Réglages", exact: true }).click();
  await expect(toggle).toBeChecked();
  jobs.forEach((job) => (job.status = "completed"));
  await expect(queue).toHaveCount(0);
  jobs.push({
    id: "new-quiz",
    label: "Nouveau quiz",
    status: "processing",
    provider: "openai",
    createdAt: new Date().toISOString(),
  });
  await expect(queue).toContainText("Nouveau quiz");
  await queue
    .getByRole("button", { name: "Afficher la file", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Tout arrêter", exact: true })
    .click();
  await expect(
    queue.getByRole("button", { name: "Arrêter Nouveau quiz", exact: true }),
  ).toHaveCount(0);
  await queue
    .getByRole("button", { name: "Tout retirer de la file", exact: true })
    .click();
  await expect(queue).toHaveCount(0);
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
  const queue = page.getByRole("region", { name: "File des générations IA" });
  // Running and failed work no longer reopens the queue after a load: it starts as the pill.
  await expect(
    queue.getByRole("button", { name: "Afficher la file", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect(
    queue.getByText("Quiz · Futur antérieur", { exact: true }),
  ).not.toBeVisible();
  await queue
    .getByRole("button", { name: "Afficher la file", exact: true })
    .click();
  await expect(
    queue.getByText("Quiz · Futur antérieur", { exact: true }),
  ).toBeVisible();
  await expect(
    queue.getByRole("link", { name: "Leçon · Les pronoms", exact: true }),
  ).not.toBeVisible();
  await queue.locator("summary").filter({ hasText: "Terminées" }).click();
  await expect(
    queue.getByRole("link", { name: "Leçon · Les pronoms", exact: true }),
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
  const bounds = await queue.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await queue
    .getByRole("button", { name: "Réduire la file", exact: true })
    .click();
  label = "Studio · Vérifier les points pédagogiques";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(queue).toContainText(label);
  await expect(
    queue.getByRole("button", { name: "Afficher la file", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
});
