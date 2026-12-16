// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
// The writing landing's own name for its create button (12.2), so a wording change can't break this.
import { landingCopy } from "../../src/components/landing/landing-copy";
import { preparePlannerLesson } from "../../src/lib/schedule/lesson-draft";
test("planned writing task, theme and expected output reach the generator", async ({
  page,
}) => {
  let requestBody: any;
  await page.route("**/api/writing/generate", (route) => {
    requestBody = route.request().postDataJSON();
    return route.fulfill({ json: { prompt: "Test writing prompt" } });
  });
  await page.goto("/writing");
  await page
    .getByRole("button", { name: landingCopy.writing.create, exact: true })
    .first()
    .click();
  await expect(page.locator(".lesson-creator")).toBeVisible();
  const detail = preparePlannerLesson(
    {
      skill: "writing",
      exam: "tcf",
      level: "B1",
      step: 2,
      theme: "Expression écrite: Récit d’une sortie culturelle",
      instructions:
        "Racontez une expérience lors d’une sortie culturelle pour le journal de votre école.",
    },
    {
      deliverable: "Un récit de 130 mots",
      focusItems: ["passé composé", "imparfait"],
    },
  );
  await page.evaluate(
    (detail) =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", { detail }),
      ),
    detail,
  );
  // 12.1: from the planner the creator opens on its recap, every choice listed.
  const recap = page.getByRole("list", { name: "Résumé de vos choix" });
  await expect(recap.locator("li").filter({ hasText: "Épreuve choisie" })).toContainText("Tâche 2 · Récit ou compte rendu");
  await expect(recap.locator("li").filter({ hasText: "Thème" })).toContainText("Récit d’une sortie culturelle");
  await expect(page.getByLabel("Consigne de votre programme")).toHaveValue(
    /130 mots/,
  );
  await page
    .getByRole("button", { name: "Créer la séance", exact: true })
    .click();
  await expect.poll(() => requestBody?.task).toBe("task2");
  expect(requestBody.task).toBe("task2");
  expect(requestBody.instructions).toContain("130 mots");
  expect(requestBody.instructions).toContain("imparfait");
});

test("writing options show the requirements for each parcours and fit mobile", async ({
  page,
}) => {
  await page.goto("/writing");
  await page
    .getByRole("button", { name: landingCopy.writing.create, exact: true })
    .first()
    .click();
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("frenchprep:create-lesson", {
        detail: { skill: "writing", exam: "tcf", step: 2 },
      }),
    ),
  );
  // 12.1: the course is given, so the next question comes first: one task or the whole exam.
  await page.getByRole("button", { name: /^Entraînement ciblé/ }).click();
  const group = page.getByRole("group", { name: "Type d’exercice d’écriture" });
  await expect(group).toContainText("60–120");
  await expect(group).toContainText("120–150");
  await expect(group).toContainText("120–180");
  await page.getByRole("button", { name: /^Modifier : Parcours/ }).click();
  await page.getByRole("button", { name: /^TEF Canada/ }).click();
  await page.getByRole("button", { name: /^Entraînement ciblé/ }).click();
  await expect(group.getByRole("button", { name: /^Section A/ })).toContainText(
    "80 mots minimum",
  );
  await expect(group.getByRole("button", { name: /^Section A/ })).toContainText(
    "25 min",
  );
  await expect(group.getByRole("button", { name: /^Section B/ })).toContainText(
    "200 mots minimum",
  );
  await expect(group.getByRole("button", { name: /^Section B/ })).toContainText(
    "35 min",
  );
  await page.getByRole("button", { name: /^Modifier : Parcours/ }).click();
  await page.getByRole("button", { name: /^Français général/ }).click();
  await expect(group).toContainText("120–220");
  await expect(group).toContainText("fourchette de pratique");
  await page.setViewportSize({ width: 390, height: 844 });
  await group.getByRole("button", { name: /^Courriel/ }).click();
  // Chosen, and on to the level; the recap names it.
  await expect(page.locator("[data-question] h3").last()).toHaveText("Quel niveau visez-vous ?");
  await expect(page.getByRole("button", { name: /^Modifier : Épreuve choisie, Courriel/ })).toBeVisible();
  expect(
    await page
      .locator(".lesson-creator")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
