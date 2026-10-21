import { test, expect } from "@playwright/test";

test("planner creation resumes its edited settings and remembers the generated lesson", async ({
  page,
}) => {
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/writing/generate", (route) =>
    route.fulfill({ json: { id: "saved-planner-writing" } }),
  );
  const detail = {
    origin: "planner",
    scheduleId: "recovery-programme",
    activityId: "recovery-writing",
    activityTitle: "Rédiger une proposition",
    skill: "writing",
    exam: "tcf",
    step: 2,
    theme: "Mobilité",
    instructions: "Proposez une amélioration des transports.",
  };
  await page.goto("/writing");
  await page
    .getByRole("button", { name: "Créer une leçon", exact: true })
    .first()
    .click();
  await page.evaluate(
    (detail) =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", { detail }),
      ),
    detail,
  );
  await page
    .getByLabel("Thème ou objectif personnalisé")
    .fill("Des pistes cyclables dans ma ville");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Créer la leçon", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Créer une leçon", exact: true })
    .first()
    .click();
  await page.evaluate(
    (detail) =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", { detail }),
      ),
    detail,
  );
  await expect(
    page.getByRole("button", { name: "Créer la leçon", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".lesson-creator")).toContainText(
    "Des pistes cyclables dans ma ville",
  );
  await page
    .getByRole("button", { name: "Créer la leçon", exact: true })
    .click();
  await expect(page).toHaveURL(/writing\?prompt=saved-planner-writing/);
  const saved = await page.evaluate(() =>
    JSON.parse(
      localStorage.getItem("frenchprep:planner-progress:recovery-programme") ||
        "{}",
    ),
  );
  expect(saved["recovery-writing"].href).toBe(
    "/writing?prompt=saved-planner-writing",
  );
});
