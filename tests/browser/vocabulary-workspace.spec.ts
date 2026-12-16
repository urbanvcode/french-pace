// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test, expect } from "@playwright/test";
import { skills } from "../../src/lib/skill-appearance";

test("vocabulary uses the shared rose palette and card-based icon filters preserve combinations", async ({
  page,
}) => {
  await page.goto("/vocabulary");
  // 12.9: the page carries the vocabulary wash, whose first colour is the competence's own.
  const workspace = page.locator('[data-page="vocabulary"]');
  expect(
    await page.locator(".page-wash").first().evaluate((element) =>
      getComputedStyle(element).getPropertyValue("--wash-a").trim().toLowerCase(),
    ),
  ).toBe(skills.vocabulary.colour.toLowerCase());
  await expect(
    page
      .getByRole("navigation", { name: "Espaces de vocabulaire" })
      .getByRole("link"),
  ).toHaveCount(4);
  await expect(
    page.getByRole("button", { name: "Vue en liste", exact: true }),
  ).toHaveCount(0);
  const toggle = page.getByRole("button", { name: /^Filtres/ });
  if ((await toggle.getAttribute("aria-expanded")) !== "true")
    await toggle.click();
  const categories = page.getByRole("group", {
    name: "Filtrer : Catégorie",
    exact: true,
  });
  await categories
    .getByRole("button")
    .filter({ hasText: /^Verbes/ })
    .click();
  await expect(page).toHaveURL(/pos=verbe/);
  await categories.getByRole("button").filter({ hasText: /^Noms/ }).click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("pos"))
    .toBe("verbe,nom");
  await page
    .getByRole("tab", { name: "Choisir le filtre Progression", exact: true })
    .click();
  const statuses = page.getByRole("group", {
    name: "Filtrer : Progression",
    exact: true,
  });
  await statuses
    .getByRole("button", { name: "À apprendre", exact: true })
    .click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("status"))
    .toBe("to_learn");
  expect(new URL(page.url()).searchParams.get("pos")).toBe("verbe,nom");
  await page
    .getByRole("tab", { name: "Choisir le filtre Thème", exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: "Filtrer : Thème", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await workspace.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    ),
  ).toBe(false);
});

test("all vocabulary destinations keep working and corner marks are hidden without removing resizing", async ({
  page,
}) => {
  await page.goto("/vocabulary?q=accompagner");
  await page
    .locator(".word-tile-modern")
    .first()
    .click({ position: { x: 12, y: 100 } });
  const handles = page.locator(".word-card-resize-corner");
  await expect(handles).toHaveCount(4);
  expect(
    await handles
      .locator("span")
      .evaluateAll((elements) =>
        elements.every(
          (element) => getComputedStyle(element).display === "none",
        ),
      ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Fermer la fiche", exact: true })
    .click();
  const nav = page.getByRole("navigation", { name: "Espaces de vocabulaire" });
  for (const mode of ["daily", "shortcuts", "essentials", "dictionary"]) {
    await nav.locator(`[data-destination="${mode}"]`).click();
    await expect(nav.locator(`[data-destination="${mode}"]`)).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
});
