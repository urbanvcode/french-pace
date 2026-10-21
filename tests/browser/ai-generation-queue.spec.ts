import { test, expect } from "@playwright/test";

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
      if (body.action === "auto_close") settings.autoClose = body.enabled;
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
    .getByRole("button", { name: "Actions de la file", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Tout mettre en pause", exact: true })
    .click();
  await page.reload();
  await expect(queue).toContainText("File en pause");
  await queue
    .getByRole("button", { name: "Actions de la file", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Tout reprendre", exact: true })
    .click();
  const toggle = queue.getByRole("button", {
    name: "Fermer automatiquement une fois terminé",
  });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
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
    .getByRole("button", { name: "Actions de la file", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Tout arrêter", exact: true })
    .click();
  await expect(
    queue.getByRole("button", { name: "Arrêter Nouveau quiz", exact: true }),
  ).toHaveCount(0);
  await queue
    .getByRole("button", { name: "Actions de la file", exact: true })
    .click();
  await queue
    .getByRole("button", { name: "Tout retirer de la file", exact: true })
    .click();
  await expect(queue).toHaveCount(0);
});
