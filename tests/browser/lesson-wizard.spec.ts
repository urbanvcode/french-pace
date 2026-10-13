import { test, expect } from "@playwright/test";
import { preparePlannerLesson } from "../../src/lib/schedule/lesson-draft";

test("all competencies use the same wizard, with accessible steps and no dropdowns", async ({
  page,
}) => {
  await page.goto("/writing");
  await page
    .getByRole("button", { name: "Créer une leçon", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeFocused();
  expect(await dialog.evaluate(el => getComputedStyle(el).outlineStyle)).toBe("none");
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
    await dialog.getByRole("button", { name: /ÉTAPE 1 Format/ }).click();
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
  await page.goto("/schedule");
  await page
    .getByRole("button", { name: "Préparer l’activité", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByLabel("Activité du planificateur"),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Fermer", exact: true })
    .click();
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
  await page.evaluate(
    (detail) =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", { detail }),
      ),
    oral,
  );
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
