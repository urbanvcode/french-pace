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

test("all competencies use the same wizard, with accessible steps and no dropdowns", async ({
  page,
}) => {
  await page.goto("/writing");
  const create = page
    .getByRole("button", { name: landingCopy.writing.create, exact: true })
    .first();
  await whenHydrated(create);
  await create.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeFocused();
  expect(await dialog.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
    "none",
  );
  for (const [skill, title] of [
    ["listening", "Compréhension orale"],
    ["reading", "Compréhension écrite"],
    ["writing", "Expression écrite"],
    ["speaking", "Expression orale"],
  ]) {
    await dialog.getByRole("button", { name: new RegExp(`^${title}`) }).click();
    await expect(dialog).toHaveAttribute("data-skill", skill);
    await expect(dialog.locator("select")).toHaveCount(0);
    await dialog
      .getByRole("button", { name: "Continuer", exact: true })
      .click();
    await expect(
      dialog
        .getByRole("navigation", { name: "Étapes de création" })
        .getByRole("button", { name: /Contenu/ }),
    ).toHaveAttribute("aria-current", "step");
    await dialog
      .getByRole("navigation", { name: "Étapes de création" })
      .getByRole("button", { name: "Format", exact: true })
      .click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(
    dialog.getByRole("region", { name: "Résumé de vos choix" }),
  ).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  const back = dialog.getByRole("button", { name: "Retour", exact: true });
  const contrast = await back.evaluate((el) => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundColor, ink: s.color };
  });
  expect(contrast.bg).not.toBe("rgb(255, 255, 255)");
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
  await expect(dialog.getByLabel("Activité du planificateur")).toContainText(
    "Projet smartphone",
  );
  await expect(
    dialog.getByRole("button", { name: /^Section B/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: /^TCF Canada/ }).click();
  await expect(
    dialog.getByRole("button", { name: /^Tâche 3/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByLabel("Sujet ou situation d’examen")).toHaveValue(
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
    dialog.getByRole("button", { name: /^Série courte/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    dialog.getByRole("button", { name: "Continuer", exact: true }),
  ).toBeEnabled();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Créer la leçon", exact: true })
    .click();
  await expect.poll(() => config?.scope).toBe("short");
  expect(config.theme).toBe("La consommation durable");
  expect(config.instructions).toContain("Six arguments");
});
