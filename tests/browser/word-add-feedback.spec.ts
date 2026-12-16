// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";

test("adding multiple words leaves reading free and exposes queue status, retry, cancellation and dismissal", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  await page.route("**/api/vocabulary/search?**", (route) =>
    route.fulfill({ json: { word: null, matches: [] } }),
  );
  const activity = {
    id: "queue-mission",
    skill: "reading",
    title: "Une visite au musée",
    minutes: 20,
    learningStage: "discovery",
  };
  await page.route("**/api/scheduled-activities**", (route) =>
    route.fulfill({
      json: {
        task: { scheduleId: "queue-test", activity },
        resources: null,
        history: [],
        attempt: {
          id: "queue-attempt",
          scheduleId: "queue-test",
          activityId: "queue-mission",
          revision: 0,
          feedback: null,
          writingPrompt: null,
          submissions: [],
          activity,
          status: "in_progress",
          responses: {},
          exercise: {
            format: "reading",
            title: "Une visite",
            instructions: "Lisez le texte.",
            passages: [
              {
                title: "Texte A",
                text: "Karim juge la visite du musée intéressante.",
              },
            ],
            questions: [
              {
                id: "q1",
                question: "Quel lieu visitent-ils ?",
                practiceFormat: "choice",
                responseType: "choice",
                options: ["Le musée", "Le théâtre"],
              },
            ],
            hints: [],
          },
        },
      },
    }),
  );
  type Job = {
    id: string;
    word: string;
    status: string;
    createdAt: string;
    error?: string;
    saved?: { id: string; french: string };
  };
  let jobs: Job[] = [];
  let stopped = false;
  const settings = { paused: false, autoClose: false };
  await page.route("**/api/vocabulary/queue", (route) => {
    const body = route.request().postDataJSON();
    const job = {
      id: `job-${jobs.length}`,
      word: body.query,
      status: jobs.length ? "queued" : "processing",
      createdAt: new Date().toISOString(),
    };
    jobs.push(job);
    return route.fulfill({ json: { job } });
  });
  await page.route("**/api/ai/queue", (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      if (body.action === "settings") Object.assign(settings, body.choices);
      else {
        const affected = jobs.filter((job) => !body.id || job.id === body.id);
        for (const job of affected) {
          if (body.action === "retry") {
            job.status = "processing";
            delete job.error;
          } else if (body.action === "stop") {
            stopped = true;
            job.status = "stopped";
          } else if (body.action === "pause") job.status = "paused";
          else if (body.action === "resume") job.status = "queued";
        }
        if (!body.id && ["pause", "resume"].includes(body.action))
          settings.paused = body.action === "pause";
        if (body.action === "delete")
          jobs = jobs.filter((job) => body.id && job.id !== body.id);
      }
    }
    return route.fulfill({
      json: {
        words: jobs,
        jobs: jobs
          .filter((word) => word.status === "processing")
          .map((word) => ({
            id: `ai-${word.id}`,
            owner: word.id,
            label: "Fiche",
            status: "processing",
            model: "test-model",
            createdAt: word.createdAt,
          })),
        settings,
      },
    });
  });
  await page.goto(
    "/flashcards?tab=activities&schedule=queue-test&activity=queue-mission",
  );
  for (const word of ["juge", "visite", "musée"]) {
    await page
      .locator(".interactive-word", { hasText: new RegExp(`^${word}$`) })
      .first()
      .click();
    const menu = page.getByRole("dialog", {
      name: `Actions pour ${word}`,
      exact: true,
    });
    await menu.getByRole("button", { name: "Ajouter à ma collection" }).click();
    await expect(menu).toBeVisible();
    await menu
      .getByRole("button", { name: "Fermer les actions du mot" })
      .click();
  }
  const queue = page.getByRole("region", {
    name: "File des générations IA",
  });
  // After a reload the queue is as the learner left it: it never opens by itself, whatever is
  // running or has failed, and keeps a choice they made (kept for the browser session).
  const expectQueueAfterReload = async (leftOpen: boolean) => {
    await expect(queue.getByRole("button", { name: "Réduire la file" })).toHaveCount(
      leftOpen ? 1 : 0,
    );
    await expect(queue.getByRole("button", { name: "Afficher la file" })).toHaveCount(
      leftOpen ? 0 : 1,
    );
    if (!leftOpen) await queue.getByRole("button", { name: "Afficher la file" }).click();
  };
  await queue.getByRole("button", { name: "Afficher la file" }).click();
  await expect(queue.getByText("Moteur IA", { exact: true })).toHaveCount(0);
  // The engine detail lives in the row's actions menu.
  await queue
    .getByRole("button", { name: "Actions pour juge", exact: true })
    .click();
  // Provider and model names are no longer shown to the learner.
  await expect(queue).not.toContainText("test-model");
  await queue
    .getByRole("button", { name: "Arrêter juge", exact: true })
    .click();
  expect(stopped).toBe(true);
  await expect(queue).toContainText("juge");
  await expect(queue).toContainText("visite");
  await expect(queue).toContainText("musée");
  await queue
    .getByRole("button", { name: "Actions pour musée", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Retirer musée", exact: true })
    .click();
  await expect(queue.getByText("musée", { exact: true })).toHaveCount(0);
  await queue.getByRole("button", { name: "Réduire la file" }).click();
  await page.getByRole("radio", { name: /Le musée/ }).click();
  await expect(page.getByRole("radio", { name: /Le musée/ })).toHaveAttribute("aria-checked", "true");
  await queue.getByRole("button", { name: "Afficher la file" }).click();
  jobs[0].status = "failed";
  jobs[0].error = "La famille n’a pas pu être préparée.";
  await expect(queue).toContainText("La famille n’a pas pu être préparée");
  await queue
    .getByRole("button", { name: "Réessayer juge", exact: true })
    .click();
  await expect(queue).not.toContainText("La famille n’a pas pu être préparée");
  jobs[0].status = "completed";
  jobs[0].saved = { id: "saved-judge", french: "juger" };
  // Finished generations sit in the collapsed "Terminées" group.
  const finished = queue.locator("summary").filter({ hasText: "Terminées" });
  if (!(await finished.evaluate((summary) => (summary.parentElement as HTMLDetailsElement).open)))
    await finished.click();
  await expect(
    queue.getByRole("link", { name: "Ouvrir juger" }),
  ).toHaveAttribute("href", /open=saved-judge/);
  await page.reload();
  await expect(queue).toBeVisible();
  await expectQueueAfterReload(true);
  await expect(queue).toContainText("visite");
  await expect(queue).toContainText("juger");
  await queue
    .getByRole("button", { name: "Tout mettre en pause", exact: true })
    .click();
  await expect(queue).toContainText("File en pause");
  await queue
    .getByRole("button", { name: "Tout reprendre", exact: true })
    .click();
  await queue.getByRole("tab", { name: "Réglages", exact: true }).click();
  const autoClose = queue.getByRole("switch", { name: "Refermer quand tout est terminé" });
  await queue.locator("label", { hasText: "Refermer quand tout est terminé" }).click();
  await expect(autoClose).toBeChecked();
  await page.reload();
  await expect(queue).toBeVisible();
  await expectQueueAfterReload(true);
  await queue.getByRole("tab", { name: "Réglages", exact: true }).click();
  await expect(autoClose).toBeChecked();
  await queue.locator("label", { hasText: "Refermer quand tout est terminé" }).click();
  await queue.screenshot({
    path: test.info().outputPath("word-queue-desktop.png"),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  // Since U.3 the region is only the queue's mark on the shelf; the list the learner reads is
  // its floating panel, so that is what must fit the phone.
  const panel = queue.locator("[data-floating-piece]");
  await expect(panel).toBeVisible();
  await expect
    .poll(() =>
      panel.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return (
          element.scrollWidth <= element.clientWidth &&
          box.left >= 0 &&
          box.right <= innerWidth
        );
      }),
    )
    .toBe(true);
  await panel.screenshot({
    path: test.info().outputPath("word-queue-mobile.png"),
  });
  await queue.getByRole("tab", { name: "En cours", exact: true }).click();
  await queue
    .getByRole("button", { name: "Actions pour juger", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Retirer juger", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Actions pour visite", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Retirer visite", exact: true })
    .click();
  await expect(queue).toHaveCount(0);
});

for (const [state, status, pill, reachable] of [
  ["running work", "processing", "1 en cours ou en attente", "Mettre en pause juge"],
  ["failed work", "failed", "1 n’a pas abouti", "Réessayer juge"],
  ["nothing running", "completed", "1 prête", "Ouvrir juger"],
] as const) {
  test(`word queue after reload: ${state} stays a collapsed pill that says so, one click opens it`, async ({
    page,
  }) => {
    await page.route("**/api/ai/queue", (route) =>
      route.fulfill({
        json: {
          jobs: [],
          words: [
            {
              id: "w1",
              word: "juge",
              status,
              createdAt: new Date().toISOString(),
              error: status === "failed" ? "Interrompu." : undefined,
              saved: status === "completed" ? { id: "s1", french: "juger" } : undefined,
            },
          ],
          settings: { paused: false, autoClose: false },
        },
      }),
    );
    await page.goto("/");
    const queue = page.getByRole("region", { name: "File des générations IA" });
    await expect(queue).toBeVisible();
    await expect(queue).toHaveAttribute("data-expanded", "false");
    // Work that is running or has failed is still announced by the pill itself.
    await expect(queue).toContainText(pill);
    await queue.getByRole("button", { name: "Afficher la file", exact: true }).click();
    await expect(queue).toHaveAttribute("data-expanded", "true");
    // Stop and Retry (or the finished card) are reachable once it is open.
    if (status === "completed") {
      const finished = queue.locator("summary").filter({ hasText: "Terminées" });
      await finished.click();
    }
    if (status === "processing") {
      await queue.getByRole("button", { name: "Actions pour juge", exact: true }).click();
      await expect(queue.getByRole("button", { name: "Arrêter juge", exact: true })).toBeVisible();
    }
    await expect(
      queue.getByRole(status === "completed" ? "link" : "button", { name: reachable, exact: true }),
    ).toBeVisible();
  });
}
