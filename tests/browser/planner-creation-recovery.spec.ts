// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "./fixtures";
// The writing landing's own name for its create button (12.2), so a wording change can't break this.
import { landingCopy } from "../../src/components/landing/landing-copy";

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
    .getByRole("button", { name: landingCopy.writing.create, exact: true })
    .first()
    .click();
  await page.evaluate(
    (detail) =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", { detail }),
      ),
    detail,
  );
  // 12.1: the planner's choices are all made, so the creator opens on its recap; the theme is
  // changed from there, and the recap comes back.
  const create = page.getByRole("button", { name: "Créer la séance", exact: true });
  await expect(create).toBeVisible();
  await page.getByRole("button", { name: "Modifier : Thème", exact: true }).click();
  await page.getByLabel("Votre thème").fill("Des pistes cyclables dans ma ville");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(create).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: landingCopy.writing.create, exact: true })
    .first()
    .click();
  await page.evaluate(
    (detail) =>
      window.dispatchEvent(
        new CustomEvent("frenchprep:create-lesson", { detail }),
      ),
    detail,
  );
  await expect(create).toBeVisible();
  await expect(page.locator(".lesson-creator")).toContainText(
    "Des pistes cyclables dans ma ville",
  );
  await create.click();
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
