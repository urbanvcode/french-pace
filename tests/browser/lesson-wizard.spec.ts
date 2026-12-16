// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect, whenHydrated } from "./fixtures";
// The writing landing's own name for its create button (12.2), so a wording change can't break this.
import { landingCopy } from "../../src/components/landing/landing-copy";
import { preparePlannerLesson } from "../../src/lib/schedule/lesson-draft";
import { db } from "../../src/lib/db";
import { generateFullCurriculum } from "../../src/lib/ai/curriculum-generator";
import { addDays, localDate } from "../../src/lib/schedule/planner";

const planTitle = `Wizard plan ${Date.now()}`;
/** The schedule page needs an active plan with activities for today. */
async function seedPlan() {
  const today = localDate();
  const config = {
    track: "exam" as const,
    examType: "tcf",
    currentLevel: "B1",
    targetLevel: "B2",
    hoursPerDay: 1,
    startDate: addDays(today, -1),
    totalDays: 10,
    selectedWeekdays: [1, 2, 3, 4, 5, 6, 7],
  };
  await db.studySchedule.updateMany({ data: { active: false } });
  await db.studySchedule.create({
    data: {
      title: planTitle,
      track: "exam",
      examType: "tcf",
      currentLevel: "B1",
      targetLevel: "B2",
      hoursPerDay: 1,
      startDate: config.startDate,
      endDate: addDays(today, 9),
      planMode: "pace",
      profileJson: JSON.stringify({ ...config, version: 4 }),
      summaryJson: "{}",
      active: true,
      days: { create: generateFullCurriculum(config) },
    },
  });
}
test.afterAll(async () => {
  await db.studySchedule.deleteMany({ where: { title: planTitle } });
});

test("every competence opens in the same creator from its landing, one question at a time, with no dropdowns", async ({
  page,
}) => {
  await page.goto("/writing");
  const create = page
    .getByRole("button", { name: landingCopy.writing.create, exact: true })
    .first();
  await whenHydrated(create);
  await create.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText("Créer un exercice d’écriture");
  // Focus is inside the creator, and the window draws no outline of its own.
  await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  expect(await dialog.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");
  const question = dialog.locator("[data-question] h3").last();
  for (const [name, skill] of [
    ["Écoute", "listening"],
    ["Lecture", "reading"],
    ["Parole", "speaking"],
    ["Écriture", "writing"],
  ]) {
    await dialog.getByRole("button", { name: /^Modifier : Compétence/ }).click();
    await dialog.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await expect(dialog.locator("[data-creator-skill]")).toHaveAttribute("data-creator-skill", skill);
    await expect(question).toHaveText("Pour quel parcours ?");
    await expect(dialog.locator("select")).toHaveCount(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  // Writing, Français général: a task, a level and a theme, then the recap.
  await dialog.getByRole("button", { name: /^Français général/ }).click();
  await expect(question).toHaveText("Quel type d’écrit ?");
  for (let i = 0; i < 3; i++) await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(dialog.getByRole("list", { name: "Résumé de vos choix" })).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  // The main action is the competence's soft fill, never white and never charcoal.
  const main = dialog.getByRole("button", { name: "Créer la séance", exact: true });
  const fill = await main.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(fill).not.toBe("rgb(255, 255, 255)");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("planner oral and listening settings preserve their objective through generation", async ({
  page,
}) => {
  await seedPlan();
  await page.route("**/api/scheduled-activities/prepare", (r) =>
    r.fulfill({ json: { queued: 0 } }),
  );
  await page.goto("/schedule");
  // Planned activities open in Activités ("Ouvrir l’activité"), not in a creator.
  await page
    .getByRole("button", { name: /^Ouvrir l’activité : / })
    .first()
    .click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/flashcards" &&
      url.searchParams.get("tab") === "activities" &&
      !!url.searchParams.get("activity"),
  );
  // The wizard itself still opens from a planned brief, as the planner sends it.
  await page.goto("/schedule");
  await expect(
    page.getByRole("button", { name: /^Ouvrir l’activité : / }).first(),
  ).toBeVisible();
  const oral = preparePlannerLesson(
    {
      skill: "speaking",
      exam: "tef",
      level: "B1",
      step: 2,
      theme: "Expression orale: Un smartphone durable",
      instructions: "Convainquez votre ami de conserver son téléphone.",
    },
    {
      title: "Projet smartphone",
      deliverable: "Dialogue argumenté de quatre minutes",
      focusItems: ["impact environnemental"],
    },
  );
  // In a full run the page can still be hydrating: send the event again until the wizard hears it.
  await expect(async () => {
    await page.evaluate(
      (detail) =>
        window.dispatchEvent(
          new CustomEvent("frenchprep:create-lesson", { detail }),
        ),
      oral,
    );
    await expect(
      page.getByRole("dialog").getByLabel("Activité du planificateur"),
    ).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15000 });

  const dialog = page.getByRole("dialog");
  const question = dialog.locator("[data-question] h3").last();
  await expect(dialog.getByLabel("Activité du planificateur")).toContainText(
    "Projet smartphone",
  );
  // Everything is chosen by the planner: the creator opens on the recap.
  const recap = dialog.getByRole("list", { name: "Résumé de vos choix" });
  await expect(recap).toContainText("Section B · Convaincre");
  await dialog.getByRole("button", { name: "Modifier : Parcours", exact: true }).click();
  await dialog.getByRole("button", { name: /^TCF Canada/ }).click();
  await expect(question).toHaveText("Une tâche ou l’examen entier ?");
  await dialog.getByRole("button", { name: /^Entraînement ciblé/ }).click();
  await expect(question).toHaveText("Quelle épreuve orale ?");
  await expect(
    dialog.getByRole("button", { name: /^Tâche 3/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(dialog.getByLabel("Votre thème")).toHaveValue(
    "Un smartphone durable",
  );
  await dialog.getByRole("button", { name: "Fermer", exact: true }).click();
  let config: any;
  await page.route("**/api/exams/generate", async (route) => {
    config = route.request().postDataJSON().config;
    await route.fulfill({
      json: {
        draftId: "wizard-listening-test",
        prompt: "Test prompt",
        completed: 0,
        total: 12,
      },
    });
  });
  const listening = preparePlannerLesson(
    {
      skill: "listening",
      exam: "tcf",
      level: "B1",
      step: 2,
      theme: "La consommation durable",
      instructions: "Repérez six arguments sur la consommation.",
    },
    { title: "Écoute du programme", deliverable: "Six arguments" },
  );
  await page.evaluate(
    (detail) =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", { detail }),
      ),
    listening,
  );
  await expect(
    dialog.getByRole("list", { name: "Résumé de vos choix" }),
  ).toContainText("Série courte");
  await dialog
    .getByRole("button", { name: "Créer la séance", exact: true })
    .click();
  await expect.poll(() => config?.scope).toBe("short");
  expect(config.theme).toBe("La consommation durable");
  expect(config.instructions).toContain("Six arguments");
});
